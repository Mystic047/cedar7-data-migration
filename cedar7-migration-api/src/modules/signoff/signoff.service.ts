import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Sprint 10 — Signoff & migration report.
 *
 * Assembles a complete migration report (project config, jobs, reconciliation,
 * errors, signoffs) for approval, and records the final approver signature.
 */
@Injectable()
export class SignoffService {
  constructor(private readonly prisma: PrismaService) {}

  async buildReport(projectId: string): Promise<SignoffReport> {
    const project = await this.prisma.client.migrationProject.findUnique({
      where: { id: projectId },
      include: {
        entities: {
          include: { mappings: true },
          orderBy: { sequenceNo: 'asc' },
        },
        jobs: {
          include: {
            reconciliations: true,
            batches: { include: { errors: { take: 5 } } },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!project) throw new NotFoundException(`Project ${projectId} not found`);

    const signoffs = await this.prisma.client.migrationSignoff.findMany({
      where: { projectId },
      orderBy: { signedAt: 'asc' },
    });

    const totalErrors = project.jobs.reduce(
      (a, j) =>
        a + j.batches.reduce((b, batch) => b + (batch.failedCount ?? 0), 0),
      0,
    );
    const totalMigrated = project.jobs.reduce(
      (a, j) =>
        a + j.batches.reduce((b, batch) => b + (batch.successCount ?? 0), 0),
      0,
    );
    const latestJob = project.jobs[0];
    const latestRecon = latestJob?.reconciliations ?? [];
    const mismatchTotal = latestRecon.reduce((a, r) => a + (r.mismatchCount ?? 0), 0);

    return {
      projectId,
      projectName: project.name,
      status: project.status,
      sourceType: project.sourceType,
      targetType: project.targetType,
      createdBy: project.createdBy,
      createdAt: project.createdAt.toISOString(),
      generatedAt: new Date().toISOString(),

      summary: {
        entityCount: project.entities.length,
        mappingCount: project.entities.reduce((a, e) => a + e.mappings.length, 0),
        jobCount: project.jobs.length,
        totalMigrated,
        totalErrors,
        reconciliationMismatches: mismatchTotal,
      },

      entities: project.entities.map((e) => ({
        id: e.id,
        entityName: e.entityName,
        sourceObject: e.sourceObject,
        targetObject: e.targetObject,
        sequenceNo: e.sequenceNo,
        enabled: e.enabled,
        mappingCount: e.mappings.length,
      })),

      jobs: project.jobs.map((j) => ({
        id: j.id,
        runType: j.runType,
        status: j.status,
        createdAt: j.createdAt.toISOString(),
        startedAt: j.startedAt?.toISOString() ?? null,
        finishedAt: j.finishedAt?.toISOString() ?? null,
        createdBy: j.createdBy,
        batchCount: j.batches.length,
        migrated: j.batches.reduce((a, b) => a + (b.successCount ?? 0), 0),
        failed: j.batches.reduce((a, b) => a + (b.failedCount ?? 0), 0),
      })),

      reconciliation: latestRecon.map((r) => ({
        entityName: r.entityName,
        sourceCount: r.sourceCount,
        targetCount: r.targetCount,
        mismatchCount: r.mismatchCount,
        checksumStatus: r.checksumStatus,
      })),

      signoffs: signoffs.map((s) => ({
        id: s.id,
        approver: s.approver,
        decision: s.decision,
        comments: s.comments,
        signedAt: s.signedAt.toISOString(),
      })),
    };
  }

  async sign(
    projectId: string,
    dto: { approver: string; decision: string; comments?: string },
  ) {
    const project = await this.prisma.client.migrationProject.findUnique({
      where: { id: projectId },
    });
    if (!project) throw new NotFoundException(`Project ${projectId} not found`);

    const latestJob = await this.prisma.client.migrationJob.findFirst({
      where: { projectId },
      orderBy: { createdAt: 'desc' },
    });

    const signoff = await this.prisma.client.migrationSignoff.create({
      data: {
        projectId,
        jobId: latestJob?.id ?? '',
        approver: dto.approver,
        decision: dto.decision,
        comments: dto.comments,
      },
    });

    if (dto.decision === 'APPROVED') {
      await this.prisma.client.migrationProject.update({
        where: { id: projectId },
        data: { status: 'ARCHIVED' },
      });
    }

    return signoff;
  }
}

export interface SignoffReport {
  projectId: string;
  projectName: string;
  status: string;
  sourceType: string;
  targetType: string;
  createdBy: string;
  createdAt: string;
  generatedAt: string;
  summary: {
    entityCount: number;
    mappingCount: number;
    jobCount: number;
    totalMigrated: number;
    totalErrors: number;
    reconciliationMismatches: number;
  };
  entities: Array<{
    id: string;
    entityName: string;
    sourceObject: string;
    targetObject: string;
    sequenceNo: number;
    enabled: boolean;
    mappingCount: number;
  }>;
  jobs: Array<{
    id: string;
    runType: string;
    status: string;
    createdAt: string;
    startedAt: string | null;
    finishedAt: string | null;
    createdBy: string;
    batchCount: number;
    migrated: number;
    failed: number;
  }>;
  reconciliation: Array<{
    entityName: string;
    sourceCount: number;
    targetCount: number;
    mismatchCount: number;
    checksumStatus: string;
  }>;
  signoffs: Array<{
    id: string;
    approver: string;
    decision: string;
    comments: string | null;
    signedAt: string;
  }>;
}
