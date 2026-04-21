import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { DiscoveryService } from '../discovery/discovery.service';
import { DependencyGraphService } from '../dependency-resolver/dependency-graph.service';
import { TopologicalSortService } from '../dependency-resolver/topological-sort.service';
import { OrphanDetectorService } from '../dependency-resolver/orphan-detector.service';
import type { CreateEntityDto } from './dto/create-entity.dto';
import type { UpdateEntityDto } from './dto/update-entity.dto';
import type { AutoDiscoverEntitiesDto } from './dto/auto-discover-entities.dto';
import { similarity } from '../mapping-engine/levenshtein';

/** Strip common CMMS / legacy table-name prefixes so tbl_work_order → work_order. */
function normalizeTableName(name: string): string {
  let n = name.toLowerCase();
  const prefixes = ['tbl_', 'tbl', 'tb_', 't_', 'v_', 'vw_', 'dbo_'];
  for (const p of prefixes) {
    if (n.startsWith(p)) { n = n.slice(p.length); break; }
  }
  // strip trailing plural 's' for comparison (work_orders ~ work_order)
  n = n.replace(/_+/g, '_').replace(/^_|_$/g, '');
  if (n.endsWith('s') && !n.endsWith('ss')) n = n.slice(0, -1);
  return n;
}

const SYSTEM_PREFIXES = ['sys_', 'sys.', 'pg_', 'information_schema', 'msys', 'trace_', 'sqlite_'];
function isSystemTable(schema: string, table: string): boolean {
  const full = `${schema}.${table}`.toLowerCase();
  return SYSTEM_PREFIXES.some((p) => full.includes(p));
}

/** Derive a PascalCase entity name from a table name. */
function toEntityName(table: string): string {
  const clean = normalizeTableName(table);
  return clean
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}

/** Parse "schema.table" → ['schema', 'table']. Falls back to ['', object]. */
function splitObject(obj: string): { schema: string; table: string } {
  const idx = obj.indexOf('.');
  if (idx < 0) return { schema: '', table: obj };
  return { schema: obj.slice(0, idx), table: obj.slice(idx + 1) };
}

function normalizeKey(schema: string | null | undefined, table: string): string {
  return `${(schema ?? '').toLowerCase()}.${table.toLowerCase()}`;
}

@Injectable()
export class EntitiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly discovery: DiscoveryService,
    private readonly graph: DependencyGraphService,
    private readonly topo: TopologicalSortService,
    private readonly orphans: OrphanDetectorService,
  ) {}

  async list(projectId: string) {
    return this.prisma.client.migrationEntity.findMany({
      where: { projectId },
      orderBy: [{ sequenceNo: 'asc' }, { entityName: 'asc' }],
    });
  }

  async findOne(id: string) {
    const entity = await this.prisma.client.migrationEntity.findUnique({ where: { id } });
    if (!entity) throw new NotFoundException(`Entity ${id} not found`);
    return entity;
  }

  async create(projectId: string, dto: CreateEntityDto) {
    const project = await this.prisma.client.migrationProject.findUnique({ where: { id: projectId } });
    if (!project) throw new NotFoundException(`Project ${projectId} not found`);
    const nextSeq =
      dto.sequenceNo ??
      ((await this.prisma.client.migrationEntity.count({ where: { projectId } })) + 1);
    return this.prisma.client.migrationEntity.create({
      data: {
        projectId,
        entityName: dto.entityName,
        sourceObject: dto.sourceObject,
        targetObject: dto.targetObject,
        sequenceNo: nextSeq,
        enabled: dto.enabled ?? true,
      },
    });
  }

  async update(id: string, dto: UpdateEntityDto) {
    await this.findOne(id);
    return this.prisma.client.migrationEntity.update({ where: { id }, data: dto });
  }

  async remove(id: string) {
    await this.findOne(id);
    await this.prisma.client.migrationEntity.delete({ where: { id } });
    return { deleted: true, id };
  }

  /**
   * Compute dependency order from source-side FKs and persist sequenceNo for each entity.
   * Returns the ordered list plus any detected orphans/cycles.
   */
  /**
   * Scan source + target catalogs and bulk-create entities. Each source table is matched
   * to the best-similarity target table; unmatched sources are skipped.
   */
  async autoDiscover(projectId: string, dto: AutoDiscoverEntitiesDto) {
    const project = await this.prisma.client.migrationProject.findUnique({ where: { id: projectId } });
    if (!project) throw new NotFoundException(`Project ${projectId} not found`);

    const threshold = dto.matchThreshold ?? 0.7;
    const skipSystem = dto.skipSystemTables ?? true;

    const [sourceTables, targetTables] = await Promise.all([
      this.discovery.listTables(projectId, 'source'),
      this.discovery.listTables(projectId, 'target'),
    ]);

    const sources = skipSystem ? sourceTables.filter((t) => !isSystemTable(t.schema, t.name)) : sourceTables;
    const targets = skipSystem ? targetTables.filter((t) => !isSystemTable(t.schema, t.name)) : targetTables;

    if (dto.overwrite) {
      await this.prisma.client.migrationEntity.deleteMany({ where: { projectId } });
    }

    const existing = await this.prisma.client.migrationEntity.findMany({ where: { projectId } });
    const takenSources = new Set(existing.map((e) => e.sourceObject.toLowerCase()));
    const takenTargets = new Set(existing.map((e) => e.targetObject.toLowerCase()));

    const matched: Array<{ entityName: string; sourceObject: string; targetObject: string; score: number }> = [];
    const skipped: Array<{ sourceObject: string; reason: string; bestTarget?: string; bestScore?: number }> = [];
    const usedTargets = new Set<string>();

    for (const src of sources) {
      const srcKey = `${src.schema}.${src.name}`.toLowerCase();
      if (takenSources.has(srcKey)) { skipped.push({ sourceObject: `${src.schema}.${src.name}`, reason: 'already mapped' }); continue; }

      const srcNorm = normalizeTableName(src.name);
      let best: { tgt: typeof targets[number]; score: number } | null = null;
      for (const tgt of targets) {
        const tgtKey = `${tgt.schema}.${tgt.name}`.toLowerCase();
        if (takenTargets.has(tgtKey) || usedTargets.has(tgtKey)) continue;
        const score = similarity(srcNorm, normalizeTableName(tgt.name));
        if (!best || score > best.score) best = { tgt, score };
      }

      if (!best || best.score < threshold) {
        skipped.push({
          sourceObject: `${src.schema}.${src.name}`,
          reason: best ? 'below threshold' : 'no candidate',
          bestTarget: best ? `${best.tgt.schema}.${best.tgt.name}` : undefined,
          bestScore: best ? Number(best.score.toFixed(3)) : undefined,
        });
        continue;
      }

      usedTargets.add(`${best.tgt.schema}.${best.tgt.name}`.toLowerCase());
      matched.push({
        entityName: toEntityName(src.name),
        sourceObject: `${src.schema}.${src.name}`,
        targetObject: `${best.tgt.schema}.${best.tgt.name}`,
        score: Number(best.score.toFixed(3)),
      });
    }

    let startSeq = existing.length;
    const created = await this.prisma.client.$transaction(
      matched.map((m, idx) =>
        this.prisma.client.migrationEntity.create({
          data: {
            projectId,
            entityName: m.entityName,
            sourceObject: m.sourceObject,
            targetObject: m.targetObject,
            sequenceNo: startSeq + idx + 1,
            enabled: true,
          },
        }),
      ),
    );
    void startSeq;

    return {
      createdCount: created.length,
      created,
      skipped,
      sourceScanned: sources.length,
      targetScanned: targets.length,
    };
  }

  async autoOrder(projectId: string) {
    const entities = await this.list(projectId);
    if (entities.length === 0) throw new BadRequestException('No entities to order');

    const entityByKey = new Map<string, (typeof entities)[number]>();
    for (const e of entities) {
      const { schema, table } = splitObject(e.sourceObject);
      entityByKey.set(normalizeKey(schema, table), e);
    }

    const edges: Array<{ from: string; to: string }> = [];
    await Promise.all(
      entities.map(async (e) => {
        const { schema, table } = splitObject(e.sourceObject);
        try {
          const details = await this.discovery.describeTable(projectId, 'source', schema, table, 0);
          for (const col of details.columns) {
            if (!col.isForeignKey || !col.referencedTable) continue;
            const parentKey = col.referencedTable.includes('.')
              ? col.referencedTable.toLowerCase()
              : normalizeKey(schema, col.referencedTable);
            const childKey = normalizeKey(schema, table);
            if (parentKey === childKey) continue;
            edges.push({ from: childKey, to: parentKey });
          }
        } catch {
          // Swallow describe errors so one bad table doesn't block the whole ordering.
        }
      }),
    );

    const graph = this.graph.build(
      entities.map((e) => {
        const { schema, table } = splitObject(e.sourceObject);
        return { id: e.id, name: e.entityName, key: normalizeKey(schema, table) };
      }),
      edges,
    );
    const { order, cycles } = this.topo.sort(graph);
    const orphanReport = this.orphans.detect(graph);

    await this.prisma.client.$transaction(
      order.map((node, idx) =>
        this.prisma.client.migrationEntity.update({
          where: { id: node.entityId },
          data: { sequenceNo: idx + 1 },
        }),
      ),
    );

    return {
      order: order.map((n, idx) => ({ entityId: n.entityId, entityName: n.entityName, sequenceNo: idx + 1 })),
      cycles,
      orphans: orphanReport.missingParents,
    };
  }
}
