import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { DiscoveryService } from '../discovery/discovery.service';
import type { ColumnInfo } from '../discovery/inspectors/inspector.interface';
import type { CreateMappingDto } from './dto/create-mapping.dto';
import type { UpdateMappingDto } from './dto/update-mapping.dto';
import { similarity } from './levenshtein';
import { classifyType, isCompatible, suggestTransform } from './type-compat';
import { TRANSFORM_CATALOG, isKnownTransform } from './transform-catalog';

function splitObject(obj: string): { schema: string; table: string } {
  const idx = obj.indexOf('.');
  if (idx < 0) return { schema: '', table: obj };
  return { schema: obj.slice(0, idx), table: obj.slice(idx + 1) };
}

export interface MappingSuggestion {
  sourceField: string;
  targetField: string;
  score: number;
  suggestedTransform: string;
  note?: string;
}

export interface CompletenessReport {
  total: number;
  mapped: number;
  percent: number;
  missingRequired: Array<{ targetField: string; dataType: string }>;
  unmappedTargets: Array<{ targetField: string; dataType: string; nullable: boolean }>;
}

export interface ValidationIssue {
  mappingId: string;
  sourceField: string;
  targetField: string;
  severity: 'error' | 'warning';
  message: string;
}

@Injectable()
export class MappingEngineService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly discovery: DiscoveryService,
  ) {}

  listTransforms() {
    return TRANSFORM_CATALOG;
  }

  async listForEntity(entityId: string) {
    await this.findEntity(entityId);
    return this.prisma.client.migrationMapping.findMany({
      where: { entityId },
      orderBy: { targetField: 'asc' },
    });
  }

  /** Return source + target column lists for dropdown pickers. */
  async fieldsForEntity(entityId: string) {
    const entity = await this.findEntity(entityId);
    const { sourceColumns, targetColumns } = await this.loadColumns(entity);
    return { source: sourceColumns, target: targetColumns };
  }

  async create(entityId: string, dto: CreateMappingDto) {
    await this.findEntity(entityId);
    if (dto.transformRule && !isKnownTransform(dto.transformRule)) {
      throw new BadRequestException(`Unknown transform rule: ${dto.transformRule}`);
    }
    return this.prisma.client.migrationMapping.create({
      data: {
        entityId,
        sourceField: dto.sourceField,
        targetField: dto.targetField,
        transformRule: dto.transformRule ?? 'identity',
        transformArgs: (dto.transformArgs ?? undefined) as Prisma.InputJsonValue | undefined,
        requiredFlag: dto.requiredFlag ?? false,
        defaultValue: dto.defaultValue ?? null,
      },
    });
  }

  async update(id: string, dto: UpdateMappingDto) {
    const existing = await this.prisma.client.migrationMapping.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Mapping ${id} not found`);
    if (dto.transformRule && !isKnownTransform(dto.transformRule)) {
      throw new BadRequestException(`Unknown transform rule: ${dto.transformRule}`);
    }
    return this.prisma.client.migrationMapping.update({
      where: { id },
      data: {
        sourceField: dto.sourceField ?? existing.sourceField,
        targetField: dto.targetField ?? existing.targetField,
        transformRule: dto.transformRule ?? existing.transformRule,
        transformArgs: (dto.transformArgs ?? existing.transformArgs ?? undefined) as Prisma.InputJsonValue | undefined,
        requiredFlag: dto.requiredFlag ?? existing.requiredFlag,
        defaultValue: dto.defaultValue ?? existing.defaultValue,
      },
    });
  }

  async remove(id: string) {
    const existing = await this.prisma.client.migrationMapping.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Mapping ${id} not found`);
    await this.prisma.client.migrationMapping.delete({ where: { id } });
    return { deleted: true, id };
  }

  /**
   * For every unmapped target column, find the best source-column match by name similarity.
   * Threshold = 0.6 to keep the suggestions meaningful.
   */
  async autoSuggest(entityId: string): Promise<MappingSuggestion[]> {
    const entity = await this.findEntity(entityId);
    const { sourceColumns, targetColumns } = await this.loadColumns(entity);
    const existing = await this.prisma.client.migrationMapping.findMany({ where: { entityId } });
    const takenTarget = new Set(existing.map((m) => m.targetField.toLowerCase()));
    const takenSource = new Set(existing.map((m) => m.sourceField.toLowerCase()));

    const suggestions: MappingSuggestion[] = [];
    for (const tgt of targetColumns) {
      if (takenTarget.has(tgt.name.toLowerCase())) continue;
      let best: { col: ColumnInfo; score: number } | null = null;
      for (const src of sourceColumns) {
        if (takenSource.has(src.name.toLowerCase())) continue;
        const score = similarity(src.name, tgt.name);
        if (!best || score > best.score) best = { col: src, score };
      }
      if (best && best.score >= 0.6) {
        const srcFam = classifyType(best.col.dataType);
        const tgtFam = classifyType(tgt.dataType);
        suggestions.push({
          sourceField: best.col.name,
          targetField: tgt.name,
          score: Number(best.score.toFixed(3)),
          suggestedTransform: suggestTransform(srcFam, tgtFam),
          note: isCompatible(srcFam, tgtFam) ? undefined : `Type ${srcFam} → ${tgtFam} needs conversion`,
        });
      }
    }
    return suggestions.sort((a, b) => b.score - a.score);
  }

  async completeness(entityId: string): Promise<CompletenessReport> {
    const entity = await this.findEntity(entityId);
    const { targetColumns } = await this.loadColumns(entity);
    const mappings = await this.prisma.client.migrationMapping.findMany({ where: { entityId } });
    const mappedTargets = new Set(mappings.map((m) => m.targetField.toLowerCase()));
    const total = targetColumns.length;
    const mapped = targetColumns.filter((c) => mappedTargets.has(c.name.toLowerCase())).length;
    const percent = total === 0 ? 0 : Math.round((mapped / total) * 100);
    const unmappedTargets = targetColumns
      .filter((c) => !mappedTargets.has(c.name.toLowerCase()))
      .map((c) => ({ targetField: c.name, dataType: c.dataType, nullable: c.nullable }));
    const missingRequired = unmappedTargets
      .filter((c) => !c.nullable)
      .map((c) => ({ targetField: c.targetField, dataType: c.dataType }));
    return { total, mapped, percent, missingRequired, unmappedTargets };
  }

  async validate(entityId: string): Promise<ValidationIssue[]> {
    const entity = await this.findEntity(entityId);
    const { sourceColumns, targetColumns } = await this.loadColumns(entity);
    const srcByName = new Map(sourceColumns.map((c) => [c.name.toLowerCase(), c]));
    const tgtByName = new Map(targetColumns.map((c) => [c.name.toLowerCase(), c]));
    const mappings = await this.prisma.client.migrationMapping.findMany({ where: { entityId } });

    const issues: ValidationIssue[] = [];
    for (const m of mappings) {
      const src = srcByName.get(m.sourceField.toLowerCase());
      const tgt = tgtByName.get(m.targetField.toLowerCase());
      if (!src) {
        issues.push({ mappingId: m.id, sourceField: m.sourceField, targetField: m.targetField, severity: 'error', message: 'Source field not found in source schema' });
      }
      if (!tgt) {
        issues.push({ mappingId: m.id, sourceField: m.sourceField, targetField: m.targetField, severity: 'error', message: 'Target field not found in target schema' });
      }
      if (src && tgt) {
        const srcFam = classifyType(src.dataType);
        const tgtFam = classifyType(tgt.dataType);
        const rule = m.transformRule ?? 'identity';
        if (rule === 'identity' && !isCompatible(srcFam, tgtFam)) {
          issues.push({ mappingId: m.id, sourceField: m.sourceField, targetField: m.targetField, severity: 'warning', message: `Incompatible types without transform: ${srcFam} → ${tgtFam}` });
        }
        if (src.nullable && !tgt.nullable && !m.defaultValue) {
          issues.push({ mappingId: m.id, sourceField: m.sourceField, targetField: m.targetField, severity: 'warning', message: 'Nullable source → non-nullable target without default value' });
        }
      }
    }

    for (const tgt of targetColumns) {
      if (tgt.nullable) continue;
      const mapped = mappings.some((m) => m.targetField.toLowerCase() === tgt.name.toLowerCase());
      if (!mapped) {
        issues.push({ mappingId: '-', sourceField: '-', targetField: tgt.name, severity: 'error', message: 'Required target field is unmapped' });
      }
    }

    return issues;
  }

  private async findEntity(entityId: string) {
    const entity = await this.prisma.client.migrationEntity.findUnique({ where: { id: entityId } });
    if (!entity) throw new NotFoundException(`Entity ${entityId} not found`);
    return entity;
  }

  private async loadColumns(entity: { projectId: string; sourceObject: string; targetObject: string }) {
    const src = splitObject(entity.sourceObject);
    const tgt = splitObject(entity.targetObject);
    const [sourceDetails, targetDetails] = await Promise.all([
      this.discovery.describeTable(entity.projectId, 'source', src.schema, src.table, 0),
      this.discovery.describeTable(entity.projectId, 'target', tgt.schema, tgt.table, 0),
    ]);
    return { sourceColumns: sourceDetails.columns, targetColumns: targetDetails.columns };
  }
}
