import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { KafkaProducerService } from '../kafka/kafka-producer.service';
import { JobOrchestratorService } from '../workers/job-orchestrator.service';
import { KAFKA_TOPICS } from '../../common/constants/kafka-topics';
import type { JobRunType, JobStatus } from '../../generated/prisma/client';

/**
 * Sprint 7 — Migration execution orchestrator.
 *
 * Creates a MigrationJob record, emits a `migration.jobs.command` event,
 * and hands the job off to the in-process `JobOrchestratorService` which
 * drives extract/transform/validate/load for each entity.
 *
 * Pause/resume/cancel delegate to the orchestrator's cooperative control
 * signal in addition to updating the job row.
 */
@Injectable()
export class ExecutionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly kafka: KafkaProducerService,
    private readonly orchestrator: JobOrchestratorService,
  ) {}

  async startJob(
    projectId: string,
    dto: { runType: JobRunType },
    startedBy: string,
  ): Promise<JobSummary> {
    const project = await this.prisma.client.migrationProject.findUnique({
      where: { id: projectId },
      include: { entities: { where: { enabled: true } } },
    });
    if (!project) throw new NotFoundException(`Project ${projectId} not found`);
    if (project.status === 'ARCHIVED')
      throw new BadRequestException('Cannot start a job on an archived project');
    if (project.entities.length === 0)
      throw new BadRequestException('No enabled entities to migrate');

    const job = await this.prisma.client.migrationJob.create({
      data: {
        projectId,
        runType: dto.runType,
        status: 'PENDING',
        createdBy: startedBy,
      },
    });

    // Flip project to ACTIVE on the first successful launch
    if (project.status === 'DRAFT') {
      await this.prisma.client.migrationProject.update({
        where: { id: projectId },
        data: { status: 'ACTIVE' },
      });
    }

    // Send a command so the orchestrator can start entity-level extract work.
    try {
      await this.kafka.send(KAFKA_TOPICS.JOBS_COMMAND, {
        type: 'START',
        jobId: job.id,
        projectId,
        runType: dto.runType,
        entityIds: project.entities.map((e) => e.id),
        timestamp: new Date().toISOString(),
      });
    } catch {
      // Kafka may be unavailable locally; swallow so the job record still exists
      // and the UI can continue to display status.
    }

    // Kick off the in-process pipeline. Fire-and-forget — the orchestrator
    // records failures on the job row itself.
    void this.orchestrator.run(job.id);

    return this.toJobSummary(job);
  }

  async listJobs(projectId: string): Promise<JobSummary[]> {
    const jobs = await this.prisma.client.migrationJob.findMany({
      where: { projectId },
      orderBy: { createdAt: 'desc' },
      include: { batches: true },
    });
    return jobs.map((j) => this.toJobSummary(j));
  }

  async getJob(jobId: string): Promise<JobSummary> {
    const job = await this.prisma.client.migrationJob.findUnique({
      where: { id: jobId },
      include: { batches: { include: { entity: true } } },
    });
    if (!job) throw new NotFoundException(`Job ${jobId} not found`);
    return this.toJobSummary(job);
  }

  async control(
    jobId: string,
    action: 'pause' | 'resume' | 'cancel',
  ): Promise<JobSummary> {
    const job = await this.prisma.client.migrationJob.findUnique({ where: { id: jobId } });
    if (!job) throw new NotFoundException(`Job ${jobId} not found`);

    const nextStatus: JobStatus = {
      pause: 'PAUSED',
      resume: 'RUNNING',
      cancel: 'CANCELLED',
    }[action] as JobStatus;

    const updated = await this.prisma.client.migrationJob.update({
      where: { id: jobId },
      data: {
        status: nextStatus,
        finishedAt: action === 'cancel' ? new Date() : job.finishedAt,
      },
    });

    // Forward to the in-process orchestrator so the batch loop reacts
    // cooperatively between batches.
    this.orchestrator.control(jobId, action);

    try {
      await this.kafka.send(KAFKA_TOPICS.JOBS_COMMAND, {
        type: action.toUpperCase(),
        jobId,
        timestamp: new Date().toISOString(),
      });
    } catch {
      /* non-fatal */
    }

    return this.toJobSummary(updated);
  }

  private toJobSummary(job: JobRecord): JobSummary {
    const batches = job.batches ?? [];
    const sourceTotal = batches.reduce((a, b) => a + (b.sourceCount ?? 0), 0);
    const successTotal = batches.reduce((a, b) => a + (b.successCount ?? 0), 0);
    const failedTotal = batches.reduce((a, b) => a + (b.failedCount ?? 0), 0);

    return {
      id: job.id,
      projectId: job.projectId,
      runType: job.runType,
      status: job.status,
      startedAt: job.startedAt?.toISOString() ?? null,
      finishedAt: job.finishedAt?.toISOString() ?? null,
      createdAt: job.createdAt.toISOString(),
      createdBy: job.createdBy,
      totals: {
        batches: batches.length,
        source: sourceTotal,
        success: successTotal,
        failed: failedTotal,
        progress: sourceTotal > 0 ? (successTotal + failedTotal) / sourceTotal : 0,
      },
    };
  }
}

interface JobRecord {
  id: string;
  projectId: string;
  runType: JobRunType;
  status: JobStatus;
  startedAt: Date | null;
  finishedAt: Date | null;
  createdAt: Date;
  createdBy: string;
  batches?: Array<{
    sourceCount: number;
    successCount: number;
    failedCount: number;
  }>;
}

export interface JobSummary {
  id: string;
  projectId: string;
  runType: JobRunType;
  status: JobStatus;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
  createdBy: string;
  totals: {
    batches: number;
    source: number;
    success: number;
    failed: number;
    progress: number;
  };
}
