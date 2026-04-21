import { Controller, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PrecheckService } from './precheck.service';

@ApiTags('Precheck')
@ApiBearerAuth()
@Controller('precheck')
export class PrecheckController {
  constructor(private readonly precheck: PrecheckService) {}

  @Post(':projectId/run')
  @ApiOperation({ summary: 'Run all pre-migration checks for a project' })
  run(@Param('projectId') projectId: string) {
    return this.precheck.run(projectId);
  }
}
