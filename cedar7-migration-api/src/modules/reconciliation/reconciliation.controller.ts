import { Controller, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ReconciliationService } from './reconciliation.service';

@ApiTags('Reconciliation')
@ApiBearerAuth()
@Controller('reconciliation')
export class ReconciliationController {
  constructor(private readonly reconciliation: ReconciliationService) {}

  @Post('projects/:projectId/jobs/:jobId')
  @ApiOperation({ summary: 'Run reconciliation for a completed job' })
  run(@Param('projectId') projectId: string, @Param('jobId') jobId: string) {
    return this.reconciliation.runForJob(projectId, jobId);
  }

  @Get('jobs/:jobId/latest')
  @ApiOperation({ summary: 'Latest reconciliation snapshot for a job' })
  latest(@Param('jobId') jobId: string) {
    return this.reconciliation.latestForJob(jobId);
  }
}
