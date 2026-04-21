import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { DiscoveryService } from '../discovery/discovery.service';
import { applyTransform } from './transform-runtime';
import type { Prisma } from '../../generated/prisma/client';

/**
 * Sprint 6 — Dry Run execution.
 *
 * Fetches sample rows per enabled entity via the source inspector, applies
 * every mapping's transform, and returns a side-by-side preview of the
 * resulting target records. No writes are performed.
 */
@Injectable()
export class DryRunService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly discovery: DiscoveryService,
  ) {}

  async preview(projectId: string, opts: DryRunOptions = {}): Promise<DryRunReport> {
    const sampleSize = Math.max(1, Math.min(50, opts.sampleSize ?? 5));
    const entityId = opts.entityId;

    const project = await this.prisma.client.migrationProject.findUnique({
      where: { id: projectId },
      include: {
        entities: {
          where: { enabled: true, ...(entityId ? { id: entityId } : {}) },
          include: { mappings: true },
          orderBy: { sequenceNo: 'asc' },
        },
      },
    });
    if (!project) throw new NotFoundException(`Project ${projectId} not found`);

    const entities: DryRunEntityPreview[] = [];

    for (const entity of project.entities) {
      const [schema, table] = entity.sourceObject.includes('.')
        ? entity.sourceObject.split('.', 2)
        : ['', entity.sourceObject];
      let sampleRows: Record<string, unknown>[] = [];
      let sourceError: string | undefined;

      try {
        const details = await this.discovery.describeTable(
          projectId,
          'source',
          schema,
          table,
          sampleSize,
        );
        sampleRows = (details.sample ?? []) as Record<string, unknown>[];
      } catch (e) {
        sourceError = (e as Error).message;
      }

      const rowPreviews: DryRunRowPreview[] = sampleRows.map((sourceRow) => {
        const transformed: Record<string, unknown> = {};
        const warnings: string[] = [];
        for (const m of entity.mappings) {
          const raw = sourceRow[m.sourceField];
          const result = applyTransform(raw, {
            rule: m.transformRule,
            args: m.transformArgs as Prisma.JsonValue,
            defaultValue: m.defaultValue,
          });
          transformed[m.targetField] = result.value;
          if (result.warning)
            warnings.push(`${m.sourceField} → ${m.targetField}: ${result.warning}`);
          if (m.requiredFlag && (result.value === null || result.value === undefined)) {
            warnings.push(`Required target "${m.targetField}" is null`);
          }
        }
        return { source: sourceRow, transformed, warnings };
      });

      entities.push({
        entityId: entity.id,
        entityName: entity.entityName,
        sourceObject: entity.sourceObject,
        targetObject: entity.targetObject,
        mappingCount: entity.mappings.length,
        sampleCount: rowPreviews.length,
        error: sourceError,
        rows: rowPreviews,
      });
    }

    const totalRows = entities.reduce((a, e) => a + e.sampleCount, 0);
    const totalWarnings = entities.reduce(
      (a, e) => a + e.rows.reduce((b, r) => b + r.warnings.length, 0),
      0,
    );

    return {
      projectId,
      runAt: new Date().toISOString(),
      sampleSize,
      summary: {
        entities: entities.length,
        totalRows,
        totalWarnings,
        failed: entities.filter((e) => !!e.error).length,
      },
      entities,
    };
  }
}

export interface DryRunOptions {
  sampleSize?: number;
  entityId?: string;
}

export interface DryRunRowPreview {
  source: Record<string, unknown>;
  transformed: Record<string, unknown>;
  warnings: string[];
}

export interface DryRunEntityPreview {
  entityId: string;
  entityName: string;
  sourceObject: string;
  targetObject: string;
  mappingCount: number;
  sampleCount: number;
  error?: string;
  rows: DryRunRowPreview[];
}

export interface DryRunReport {
  projectId: string;
  runAt: string;
  sampleSize: number;
  summary: { entities: number; totalRows: number; totalWarnings: number; failed: number };
  entities: DryRunEntityPreview[];
}
