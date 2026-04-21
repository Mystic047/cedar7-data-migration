import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CutoverService } from './cutover.service';
import { CommitCutoverDto, UpdateCutoverStepDto } from './dto/update-cutover-step.dto';

@ApiTags('Cutover')
@ApiBearerAuth()
@Controller('cutover')
export class CutoverController {
  constructor(private readonly cutover: CutoverService) {}

  @Get(':projectId/checklist')
  @ApiOperation({ summary: 'Get the cutover checklist for a project' })
  getChecklist(@Param('projectId') projectId: string) {
    return this.cutover.getChecklist(projectId);
  }

  @Patch(':projectId/checklist/:stepCode')
  @ApiOperation({ summary: 'Update a cutover checklist step' })
  updateStep(
    @Param('projectId') projectId: string,
    @Param('stepCode') stepCode: string,
    @Body() dto: UpdateCutoverStepDto,
  ) {
    return this.cutover.updateStep(projectId, stepCode, dto);
  }

  @Post(':projectId/commit')
  @ApiOperation({ summary: 'Commit the cutover (flip project to COMPLETED)' })
  commit(@Param('projectId') projectId: string, @Body() dto: CommitCutoverDto) {
    return this.cutover.commit(projectId, dto.approvedBy);
  }
}
