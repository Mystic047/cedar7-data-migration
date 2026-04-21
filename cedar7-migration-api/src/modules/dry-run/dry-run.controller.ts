import { Body, Controller, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { DryRunService } from './dry-run.service';
import { RunDryRunDto } from './dto/run-dry-run.dto';

@ApiTags('Dry Run')
@ApiBearerAuth()
@Controller('dry-run')
export class DryRunController {
  constructor(private readonly dryRun: DryRunService) {}

  @Post(':projectId')
  @ApiOperation({ summary: 'Run a dry-run preview for a project' })
  run(@Param('projectId') projectId: string, @Body() dto: RunDryRunDto) {
    return this.dryRun.preview(projectId, dto);
  }
}
