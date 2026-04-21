import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { ProjectsService } from '../projects/projects.service';
import { KafkaProducerService } from '../kafka/kafka-producer.service';
import { KAFKA_TOPICS } from '../../common/constants/kafka-topics';
import { MigrationGateway } from '../websocket/migration.gateway';
import { applyTransform } from '../dry-run/transform-runtime';
import { SourceReaderService } from './source-reader.service';
import { TargetWriterService } from './target-writer.service';
import type { ConnectionConfig } from '../../common/types/connection';
import type {
  JobRunType,
  MigrationEntity,
  MigrationJob,
  MigrationMapping,
  Prisma,
} from '../../generated/prisma/client';
import type { MigrationPhase, ProgressEvent } from '../../common/types';

type ControlSignal = {
  paused: boolean;
  cancelled: boolean;
};

type EntityWithMappings = MigrationEntity & { mappings: MigrationMapping[] };

/**
 * Job orchestrator — the heart of Sprint 7.
 *
 * Drives a single MigrationJob through extract → transform → validate → load
 * for each enabled entity in sequence order. Emits progress via both Kafka
 * (`migration.progress`) and the WebSocket gateway so the UI gets live updates.
 *
 * Control flow:
 *   - `run(jobId)` is called fire-and-forget by `ExecutionService.startJob()`.
 *   - `control(jobId, action)` is called by `ExecutionService.control()` to
 *     set a cooperative pause/cancel flag that's checked between batches.
 *
 * Resumability:
 *   - After every successful batch we persist `lastEntityId` / `lastBatchNo`
 *     on the job so a future "resume" can pick up from the right place.
 *
 * V1 constraints (documented for future sprints):
 *   - Source and target readers only support Postgres natively.
 *   - DELTA mode falls back to FULL until a watermark column is configured
 *     on MigrationEntity (schema change required — tracked for Sprint 9).
 *   - Upserts assume the first mapping marked `requiredFlag` is the PK if
 *     the target object declares no explicit conflict target.
 */
@Injectable()
export class JobOrchestratorService implements OnModuleDestroy {
  private readonly logger = new Logger(JobOrchestratorService.name);
  private readonly signals = new Map<string, ControlSignal>();
  private readonly running = new Set<string>();
  private readonly batchSize: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly projects: ProjectsService,
    private readonly kafka: KafkaProducerService,
    private readonly gateway: MigrationGateway,
    private readonly reader: SourceReaderService,
    private readonly writer: TargetWriterService,
    config: ConfigService,
  ) {
    this.batchSize = Number(config.get<number>('DEFAULT_BATCH_SIZE')) || 5000;
  }

  async onModuleDestroy(): Promise<void> {
    // Flag every active job as cancelled so their batch loops exit cleanly.
    for (const sig of this.signals.values()) sig.cancelled = true;
  }

  /** Set a cooperative pause/resume/cancel signal for an active job. */
  control(jobId: string, action: 'pause' | 'resume' | 'cancel'): void {
    const sig = this.signals.get(jobId) ?? { paused: false, cancelled: false };
    if (action === 'pause') sig.paused = true;
    if (action === 'resume') sig.paused = false;
    if (action === 'cancel') sig.cancelled = true;
    this.signals.set(jobId, sig);
  }

  /**
   * Entry point invoked by ExecutionService after a job record is created.
   * Never throws — all failures are recorded on the job row.
   */
  async run(jobId: string): Promise<void> {
    if (this.running.has(jobId)) {
      this.logger.warn(`Job ${jobId} is already running in-process — ignoring`);
      return;
    }
    this.running.add(jobId);
    this.signals.set(jobId, { paused: false, cancelled: false });

    try {
      await this.execute(jobId);
    } catch (err) {
      this.logger.error(
        `Job ${jobId} failed at the orchestrator level: ${(err as Error).message}`,
        (err as Error).stack,
      );
      await this.finishJob(jobId, 'FAILED', (err as Error).message);
    } finally {
      this.running.delete(jobId);
      this.signals.delete(jobId);
    }
  }

  // ── internal ───────────────────────────────────────────────────────

  private async execute(jobId: string): Promise<void> {
    const job = await this.prisma.client.migrationJob.findUnique({
      where: { id: jobId },
      include: {
        project: {
          include: {
            entities: {
              where: { enabled: true },
              orderBy: { sequenceNo: 'asc' },
              include: { mappings: true },
            },
          },
        },
      },
    });
    if (!job) {
      this.logger.error(`run(${jobId}): job not found`);
      return;
    }
    if (job.project.entities.length === 0) {
      await this.finishJob(jobId, 'FAILED', 'No enabled entities to migrate');
      return;
    }

    // Flip to RUNNING
    await this.prisma.client.migrationJob.update({
      where: { id: jobId },
      data: { status: 'RUNNING', startedAt: job.startedAt ?? new Date() },
    });
    this.gateway.emitJobStatus(jobId, 'RUNNING');

    const sourceCfg = (await this.projects.getConnectionConfig(
      job.projectId,
      'source',
    )) as ConnectionConfig;
    const targetCfg = (await this.projects.getConnectionConfig(
      job.projectId,
      'target',
    )) as ConnectionConfig;

    // Walk entities in sequence order, respecting resume checkpoint.
    const entities = job.project.entities;
    const startEntityIdx = job.lastEntityId
      ? Math.max(0, entities.findIndex((e) => e.id === job.lastEntityId))
      : 0;

    for (let i = startEntityIdx; i < entities.length; i++) {
      if (await this.shouldStop(jobId)) return;
      const entity = entities[i];
      try {
        await this.processEntity(job, entity, sourceCfg, targetCfg);
      } catch (err) {
        this.logger.error(
          `Job ${jobId} / entity ${entity.entityName} (source=${entity.sourceObject}) failed: ${(err as Error).message}`,
        );
        await this.finishJob(
          jobId,
          'FAILED',
          `Entity ${entity.entityName}: ${(err as Error).message}`,
        );
        return;
      }
    }

    // Done
    await this.finishJob(jobId, 'COMPLETED');
  }

  private async processEntity(
    job: MigrationJob,
    entity: EntityWithMappings,
    sourceCfg: ConnectionConfig,
    targetCfg: ConnectionConfig,
  ): Promise<void> {
    if (entity.mappings.length === 0) {
      this.logger.warn(
        `Entity ${entity.entityName} has no mappings — skipping`,
      );
      return;
    }

    const { schema: srcSchema, table: srcTable } = splitObjectName(entity.sourceObject);
    const { schema: tgtSchema, table: tgtTable } = splitObjectName(entity.targetObject);

    // Row count for progress math
    const total = await this.reader.countRows(sourceCfg, {
      schema: srcSchema,
      table: srcTable,
    });
    const totalBatches = Math.max(1, Math.ceil(total / this.batchSize));

    // Resume checkpoint: if this is the last entity from a previous run,
    // skip batches we've already completed.
    const startBatchNo =
      job.lastEntityId === entity.id && job.lastBatchNo ? job.lastBatchNo : 0;

    const targetColumns = entity.mappings.map((m) => m.targetField);
    const conflictTarget = entity.mappings
      .filter((m) => m.requiredFlag)
      .map((m) => m.targetField)
      .slice(0, 1); // use first required mapping as PK candidate

    for (let batchNo = startBatchNo; batchNo < totalBatches; batchNo++) {
      if (await this.shouldStop(job.id)) return;

      const offset = batchNo * this.batchSize;
      const batch = await this.prisma.client.migrationBatch.create({
        data: {
          jobId: job.id,
          entityId: entity.id,
          batchNo,
          status: 'EXTRACTING',
          startedAt: new Date(),
        },
      });

      try {
        // 1. EXTRACT
        const rawRows = await this.reader.readBatch(sourceCfg, {
          schema: srcSchema,
          table: srcTable,
          offset,
          limit: this.batchSize,
        });
        await this.prisma.client.migrationBatch.update({
          where: { id: batch.id },
          data: { status: 'EXTRACTED', sourceCount: rawRows.length },
        });
        this.emit(job, entity, batchNo, totalBatches, 'EXTRACT', rawRows.length, 0);

        // 2. TRANSFORM + 3. VALIDATE (combined per-row)
        await this.prisma.client.migrationBatch.update({
          where: { id: batch.id },
          data: { status: 'TRANSFORMING' },
        });
        const { transformed, rowErrors } = this.transformRows(
          rawRows,
          entity.mappings,
          batch.id,
          entity.entityName,
        );
        await this.prisma.client.migrationBatch.update({
          where: { id: batch.id },
          data: { status: 'VALIDATED' },
        });
        this.emit(
          job,
          entity,
          batchNo,
          totalBatches,
          'VALIDATE',
          transformed.length,
          rowErrors.length,
        );

        // Record transform/validate errors now so the UI can surface them
        if (rowErrors.length > 0) {
          await this.recordRowErrors(batch.id, entity.entityName, rowErrors);
        }

        // 4. LOAD (skipped for DRY_RUN)
        let inserted = 0;
        let loadErrors: Array<{ sourceKey: string; message: string }> = [];
        if (job.runType !== 'DRY_RUN' && transformed.length > 0) {
          await this.prisma.client.migrationBatch.update({
            where: { id: batch.id },
            data: { status: 'LOADING' },
          });
          const result = await this.writer.load(targetCfg, transformed, {
            schema: tgtSchema,
            table: tgtTable,
            columns: targetColumns,
            conflictTarget: conflictTarget.length > 0 ? conflictTarget : undefined,
          });
          inserted = result.inserted;
          loadErrors = result.rowErrors;

          if (loadErrors.length > 0) {
            await this.recordRowErrors(
              batch.id,
              entity.entityName,
              loadErrors.map((e) => ({
                sourceKey: e.sourceKey,
                errorCode: 'UNKNOWN' as const,
                errorMessage: e.message,
                rawPayload: {},
              })),
            );
          }
        } else if (job.runType === 'DRY_RUN') {
          inserted = transformed.length; // treat as virtual success
        }

        const totalFailed = rowErrors.length + loadErrors.length;
        await this.prisma.client.migrationBatch.update({
          where: { id: batch.id },
          data: {
            status: 'LOADED',
            successCount: inserted,
            failedCount: totalFailed,
            finishedAt: new Date(),
          },
        });
        this.emit(job, entity, batchNo, totalBatches, 'LOAD', inserted, totalFailed);

        // Persist checkpoint
        await this.prisma.client.migrationJob.update({
          where: { id: job.id },
          data: { lastEntityId: entity.id, lastBatchNo: batchNo + 1 },
        });
      } catch (err) {
        await this.prisma.client.migrationBatch.update({
          where: { id: batch.id },
          data: {
            status: 'FAILED',
            failedCount: this.batchSize,
            finishedAt: new Date(),
          },
        });
        throw err;
      }
    }
  }

  private transformRows(
    rawRows: Array<Record<string, unknown>>,
    mappings: MigrationMapping[],
    _batchId: string,
    _entityName: string,
  ): {
    transformed: Array<Record<string, unknown>>;
    rowErrors: Array<{
      sourceKey: string;
      errorCode: 'TRANSFORM_ERROR' | 'VALIDATION_ERROR';
      errorMessage: string;
      rawPayload: Record<string, unknown>;
    }>;
  } {
    const transformed: Array<Record<string, unknown>> = [];
    const rowErrors: Array<{
      sourceKey: string;
      errorCode: 'TRANSFORM_ERROR' | 'VALIDATION_ERROR';
      errorMessage: string;
      rawPayload: Record<string, unknown>;
    }> = [];

    for (let i = 0; i < rawRows.length; i++) {
      const raw = rawRows[i];
      const out: Record<string, unknown> = {};
      let firstError: { code: 'TRANSFORM_ERROR' | 'VALIDATION_ERROR'; msg: string } | null = null;

      for (const m of mappings) {
        const rawVal = raw[m.sourceField];
        const ctx = {
          rule: m.transformRule,
          args: m.transformArgs,
          defaultValue: m.defaultValue,
        };
        const { value, warning } = applyTransform(rawVal, ctx);
        const resolved = value ?? m.defaultValue ?? null;
        if (m.requiredFlag && (resolved === null || resolved === undefined || resolved === '')) {
          if (!firstError)
            firstError = {
              code: 'VALIDATION_ERROR',
              msg: `Required target field '${m.targetField}' is null/empty`,
            };
        }
        if (warning && !firstError) {
          firstError = { code: 'TRANSFORM_ERROR', msg: warning };
        }
        out[m.targetField] = resolved;
      }

      if (firstError) {
        rowErrors.push({
          sourceKey: this.deriveSourceKey(raw, i),
          errorCode: firstError.code,
          errorMessage: firstError.msg,
          rawPayload: raw,
        });
        // Note: we still push the row so the caller can decide; but
        // for load we want to skip it. We drop it here.
        continue;
      }
      transformed.push(out);
    }

    return { transformed, rowErrors };
  }

  private deriveSourceKey(row: Record<string, unknown>, idx: number): string {
    for (const k of ['id', 'Id', 'ID', 'uuid']) {
      if (k in row && row[k] != null) return String(row[k]);
    }
    const firstKey = Object.keys(row)[0];
    if (firstKey && row[firstKey] != null) return String(row[firstKey]);
    return `row#${idx}`;
  }

  private async recordRowErrors(
    batchId: string,
    entityName: string,
    errors: Array<{
      sourceKey: string;
      errorCode: 'TRANSFORM_ERROR' | 'VALIDATION_ERROR' | 'UNKNOWN';
      errorMessage: string;
      rawPayload: Record<string, unknown>;
    }>,
  ): Promise<void> {
    if (errors.length === 0) return;
    // Cap noisy payloads
    const CAP = 200;
    const capped = errors.slice(0, CAP);
    await this.prisma.client.migrationError.createMany({
      data: capped.map((e) => ({
        batchId,
        sourceKey: e.sourceKey,
        entityName,
        errorCode: e.errorCode,
        errorMessage: e.errorMessage,
        rawPayload: e.rawPayload as Prisma.InputJsonValue,
      })),
    });
  }

  private emit(
    job: MigrationJob,
    entity: EntityWithMappings,
    batchNo: number,
    totalBatches: number,
    phase: MigrationPhase,
    rowsProcessed: number,
    rowsFailed: number,
  ): void {
    const done = batchNo + 1;
    const percent = totalBatches > 0 ? Math.round((done / totalBatches) * 100) : 100;
    const evt: ProgressEvent = {
      jobId: job.id,
      entityName: entity.entityName,
      phase,
      batchNo,
      totalBatches,
      rowsProcessed,
      rowsFailed,
      percentComplete: percent,
      timestamp: new Date().toISOString(),
    };
    this.gateway.emitProgress(evt);
    this.kafka
      .send(KAFKA_TOPICS.PROGRESS, evt as unknown as Record<string, unknown>)
      .catch(() => undefined);
  }

  private async shouldStop(jobId: string): Promise<boolean> {
    const sig = this.signals.get(jobId);
    if (!sig) return false;
    if (sig.cancelled) {
      await this.finishJob(jobId, 'CANCELLED');
      return true;
    }
    // Cooperative pause — poll every 500ms until resumed or cancelled.
    while (sig.paused) {
      if (sig.cancelled) {
        await this.finishJob(jobId, 'CANCELLED');
        return true;
      }
      await new Promise((r) => setTimeout(r, 500));
    }
    return false;
  }

  private async finishJob(
    jobId: string,
    status: 'COMPLETED' | 'FAILED' | 'CANCELLED',
    _reason?: string,
  ): Promise<void> {
    await this.prisma.client.migrationJob.update({
      where: { id: jobId },
      data: { status, finishedAt: new Date() },
    });
    this.gateway.emitJobStatus(jobId, status);
  }
}

/**
 * Split "schema.table" into parts. Returns an empty schema when the ref has
 * no dot so the reader/writer can apply a dialect-appropriate default
 * (e.g. `public` for Postgres, `dbo` for MSSQL).
 */
function splitObjectName(ref: string): { schema: string; table: string } {
  const idx = ref.indexOf('.');
  if (idx === -1) return { schema: '', table: ref };
  return { schema: ref.slice(0, idx), table: ref.slice(idx + 1) };
}

// keep JobRunType type-referenced for docs
export type { JobRunType };
