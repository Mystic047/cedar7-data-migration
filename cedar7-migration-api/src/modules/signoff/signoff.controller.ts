import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SignoffService } from './signoff.service';
import { SignProjectDto } from './dto/sign-project.dto';

@ApiTags('Signoff')
@ApiBearerAuth()
@Controller('signoff')
export class SignoffController {
  constructor(private readonly signoff: SignoffService) {}

  @Get(':projectId/report')
  @ApiOperation({ summary: 'Build the end-of-migration report' })
  report(@Param('projectId') projectId: string) {
    return this.signoff.buildReport(projectId);
  }

  @Post(':projectId/sign')
  @ApiOperation({ summary: 'Sign off on a project (final approval)' })
  sign(@Param('projectId') projectId: string, @Body() dto: SignProjectDto) {
    return this.signoff.sign(projectId, dto);
  }
}
