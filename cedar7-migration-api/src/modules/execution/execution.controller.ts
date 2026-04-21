import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ExecutionService } from './execution.service';
import { StartJobDto } from './dto/start-job.dto';
import type { JobRunType } from '../../generated/prisma/client';

@ApiTags('Execution')
@ApiBearerAuth()
@Controller('execution')
export class ExecutionController {
  constructor(private readonly execution: ExecutionService) {}

  @Post(':projectId/jobs')
  @ApiOperation({ summary: 'Create and start a migration job' })
  start(@Param('projectId') projectId: string, @Body() dto: StartJobDto) {
    return this.execution.startJob(
      projectId,
      { runType: dto.runType as JobRunType },
      // TODO: pluck from the Keycloak access-token once AuthGuard is wired in
      'system',
    );
  }

  @Get(':projectId/jobs')
  @ApiOperation({ summary: 'List migration jobs for a project' })
  list(@Param('projectId') projectId: string) {
    return this.execution.listJobs(projectId);
  }

  @Get('jobs/:jobId')
  @ApiOperation({ summary: 'Get a job by id' })
  getOne(@Param('jobId') jobId: string) {
    return this.execution.getJob(jobId);
  }

  @Post('jobs/:jobId/pause')
  @ApiOperation({ summary: 'Pause a running job' })
  pause(@Param('jobId') jobId: string) {
    return this.execution.control(jobId, 'pause');
  }

  @Post('jobs/:jobId/resume')
  @ApiOperation({ summary: 'Resume a paused job' })
  resume(@Param('jobId') jobId: string) {
    return this.execution.control(jobId, 'resume');
  }

  @Post('jobs/:jobId/cancel')
  @ApiOperation({ summary: 'Cancel a job' })
  cancel(@Param('jobId') jobId: string) {
    return this.execution.control(jobId, 'cancel');
  }
}
