import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Sprint 9 — Delta sync & cutover.
 *
 * Manages the cutover checklist (project-level steps the operator must tick
 * off) and the final "commit" that flips the project to COMPLETED. Delta sync
 * itself is kicked off via the ExecutionService with runType=DELTA; this
 * module only manages the checklist + freeze transition.
 */
@Injectable()
export class CutoverService {
  private static readonly DEFAULT_STEPS: Array<{ stepCode: string; stepLabel: string }> = [
    { stepCode: 'source-frozen', stepLabel: 'Source system has been frozen / readonly' },
    { stepCode: 'final-delta', stepLabel: 'Final delta sync completed with zero mismatch' },
    { stepCode: 'backup-target', stepLabel: 'Pre-cutover backup of target database captured' },
    { stepCode: 'smoke-tests', stepLabel: 'Smoke tests passed against target environment' },
    { stepCode: 'dns-flip', stepLabel: 'DNS / app config flipped to target database' },
    { stepCode: 'stakeholder-notified', stepLabel: 'Stakeholders notified of go-live' },
  ];

  constructor(private readonly prisma: PrismaService) {}

  async getChecklist(projectId: string): Promise<CutoverChecklistItem[]> {
    const project = await this.prisma.client.migrationProject.findUnique({
      where: { id: projectId },
    });
    if (!project) throw new NotFoundException(`Project ${projectId} not found`);

    const existing = await this.prisma.client.cutoverChecklist.findMany({
      where: { projectId },
    });
    if (existing.length === 0) {
      await this.prisma.client.cutoverChecklist.createMany({
        data: CutoverService.DEFAULT_STEPS.map((s) => ({
          projectId,
          stepCode: s.stepCode,
          stepLabel: s.stepLabel,
        })),
      });
      return (
        await this.prisma.client.cutoverChecklist.findMany({
          where: { projectId },
          orderBy: { stepCode: 'asc' },
        })
      ).map(this.toItem);
    }
    return existing
      .sort((a, b) => a.stepCode.localeCompare(b.stepCode))
      .map(this.toItem);
  }

  async updateStep(
    projectId: string,
    stepCode: string,
    patch: { status?: string; assignee?: string; notes?: string; completedBy?: string },
  ): Promise<CutoverChecklistItem> {
    const existing = await this.prisma.client.cutoverChecklist.findUnique({
      where: { projectId_stepCode: { projectId, stepCode } },
    });
    if (!existing) throw new NotFoundException(`Step ${stepCode} not found`);

    const nextStatus = patch.status ?? existing.status;
    const updated = await this.prisma.client.cutoverChecklist.update({
      where: { projectId_stepCode: { projectId, stepCode } },
      data: {
        status: nextStatus,
        assignee: patch.assignee ?? existing.assignee,
        notes: patch.notes ?? existing.notes,
        completedBy:
          nextStatus === 'DONE'
            ? patch.completedBy ?? existing.completedBy ?? 'system'
            : existing.completedBy,
        completedAt:
          nextStatus === 'DONE' ? existing.completedAt ?? new Date() : null,
      },
    });
    return this.toItem(updated);
  }

  /**
   * Commit the cutover: requires all checklist steps to be DONE, then flips
   * the project to COMPLETED.
   */
  async commit(projectId: string, approvedBy: string): Promise<{ status: string }> {
    const project = await this.prisma.client.migrationProject.findUnique({
      where: { id: projectId },
    });
    if (!project) throw new NotFoundException(`Project ${projectId} not found`);
    if (project.status === 'COMPLETED' || project.status === 'ARCHIVED')
      throw new BadRequestException(`Project is already ${project.status}`);

    const steps = await this.getChecklist(projectId);
    const pending = steps.filter((s) => s.status !== 'DONE');
    if (pending.length > 0) {
      throw new BadRequestException(
        `Cannot commit — ${pending.length} step(s) incomplete: ${pending
          .map((s) => s.stepLabel)
          .join(', ')}`,
      );
    }

    await this.prisma.client.migrationProject.update({
      where: { id: projectId },
      data: { status: 'COMPLETED' },
    });

    // Record the commit as a signoff so the Sprint 10 report has a trail
    const latestJob = await this.prisma.client.migrationJob.findFirst({
      where: { projectId },
      orderBy: { createdAt: 'desc' },
    });
    if (latestJob) {
      await this.prisma.client.migrationSignoff.create({
        data: {
          projectId,
          jobId: latestJob.id,
          approver: approvedBy,
          decision: 'CUTOVER_COMMITTED',
          comments: 'All cutover checklist items completed',
        },
      });
    }

    return { status: 'COMPLETED' };
  }

  private toItem = (row: {
    stepCode: string;
    stepLabel: string;
    status: string;
    assignee: string | null;
    notes: string | null;
    completedAt: Date | null;
    completedBy: string | null;
  }): CutoverChecklistItem => ({
    stepCode: row.stepCode,
    stepLabel: row.stepLabel,
    status: row.status,
    assignee: row.assignee,
    notes: row.notes,
    completedAt: row.completedAt?.toISOString() ?? null,
    completedBy: row.completedBy,
  });
}

export interface CutoverChecklistItem {
  stepCode: string;
  stepLabel: string;
  status: string;
  assignee: string | null;
  notes: string | null;
  completedAt: string | null;
  completedBy: string | null;
}
