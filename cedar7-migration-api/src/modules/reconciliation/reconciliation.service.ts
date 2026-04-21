import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { DiscoveryService } from '../discovery/discovery.service';

/**
 * Sprint 8 — Reconciliation.
 *
 * For each enabled entity in a project, counts rows on the source and target
 * sides, persists the result in migration_reconciliation, and returns a report.
 *
 * Counts are obtained via DiscoveryService.describeTable (which returns rowCount
 * as part of its table stats) against both sides. When counts diverge beyond a
 * tolerance, the entity is marked MISMATCH.
 */
@Injectable()
export class ReconciliationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly discovery: DiscoveryService,
  ) {}

  async runForJob(projectId: string, jobId: string): Promise<ReconciliationReport> {
    const job = await this.prisma.client.migrationJob.findUnique({
      where: { id: jobId },
      include: {
        project: {
          include: { entities: { where: { enabled: true }, orderBy: { sequenceNo: 'asc' } } },
        },
      },
    });
    if (!job) throw new NotFoundException(`Job ${jobId} not found`);
    if (job.projectId !== projectId)
      throw new NotFoundException(`Job ${jobId} does not belong to project ${projectId}`);

    const entities: ReconciliationEntityRow[] = [];

    for (const e of job.project.entities) {
      const src = await this.safeCount(projectId, 'source', e.sourceObject);
      const tgt = await this.safeCount(projectId, 'target', e.targetObject);
      const mismatch = src.count != null && tgt.count != null ? Math.abs(src.count - tgt.count) : 0;
      const status: 'MATCH' | 'MISMATCH' | 'SKIPPED' =
        src.count == null || tgt.count == null
          ? 'SKIPPED'
          : mismatch === 0
          ? 'MATCH'
          : 'MISMATCH';

      await this.prisma.client.migrationReconciliation.create({
        data: {
          jobId,
          entityName: e.entityName,
          sourceCount: src.count ?? 0,
          targetCount: tgt.count ?? 0,
          mismatchCount: mismatch,
          checksumStatus: status,
          details: {
            sourceObject: e.sourceObject,
            targetObject: e.targetObject,
            sourceError: src.error,
            targetError: tgt.error,
          },
        },
      });

      entities.push({
        entityId: e.id,
        entityName: e.entityName,
        sourceObject: e.sourceObject,
        targetObject: e.targetObject,
        sourceCount: src.count,
        targetCount: tgt.count,
        mismatchCount: mismatch,
        status,
        sourceError: src.error,
        targetError: tgt.error,
      });
    }

    return {
      jobId,
      projectId,
      runAt: new Date().toISOString(),
      summary: {
        total: entities.length,
        match: entities.filter((e) => e.status === 'MATCH').length,
        mismatch: entities.filter((e) => e.status === 'MISMATCH').length,
        skipped: entities.filter((e) => e.status === 'SKIPPED').length,
      },
      entities,
    };
  }

  async latestForJob(jobId: string): Promise<ReconciliationReport | null> {
    const rows = await this.prisma.client.migrationReconciliation.findMany({
      where: { jobId },
      orderBy: { createdAt: 'desc' },
    });
    if (rows.length === 0) return null;
    const job = await this.prisma.client.migrationJob.findUnique({ where: { id: jobId } });
    if (!job) return null;

    const entities: ReconciliationEntityRow[] = rows.map((r) => {
      const d = (r.details as Record<string, unknown> | null) ?? {};
      return {
        entityId: '',
        entityName: r.entityName,
        sourceObject: String(d.sourceObject ?? ''),
        targetObject: String(d.targetObject ?? ''),
        sourceCount: r.sourceCount,
        targetCount: r.targetCount,
        mismatchCount: r.mismatchCount,
        status: r.checksumStatus as 'MATCH' | 'MISMATCH' | 'SKIPPED',
        sourceError: (d.sourceError as string | undefined) ?? undefined,
        targetError: (d.targetError as string | undefined) ?? undefined,
      };
    });

    return {
      jobId,
      projectId: job.projectId,
      runAt: rows[0].createdAt.toISOString(),
      summary: {
        total: entities.length,
        match: entities.filter((e) => e.status === 'MATCH').length,
        mismatch: entities.filter((e) => e.status === 'MISMATCH').length,
        skipped: entities.filter((e) => e.status === 'SKIPPED').length,
      },
      entities,
    };
  }

  private async safeCount(
    projectId: string,
    side: 'source' | 'target',
    object: string,
  ): Promise<{ count: number | null; error?: string }> {
    const [schema, table] = object.includes('.') ? object.split('.', 2) : ['', object];
    try {
      const details = await this.discovery.describeTable(projectId, side, schema, table, 0);
      const stats = details.table?.rowCount;
      return { count: typeof stats === 'number' ? stats : null };
    } catch (e) {
      return { count: null, error: (e as Error).message };
    }
  }
}

export interface ReconciliationEntityRow {
  entityId: string;
  entityName: string;
  sourceObject: string;
  targetObject: string;
  sourceCount: number | null;
  targetCount: number | null;
  mismatchCount: number;
  status: 'MATCH' | 'MISMATCH' | 'SKIPPED';
  sourceError?: string;
  targetError?: string;
}

export interface ReconciliationReport {
  jobId: string;
  projectId: string;
  runAt: string;
  summary: { total: number; match: number; mismatch: number; skipped: number };
  entities: ReconciliationEntityRow[];
}
