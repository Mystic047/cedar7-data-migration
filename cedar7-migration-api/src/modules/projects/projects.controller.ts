import { Body, Controller, Delete, Get, Param, Post, Put, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import { ProjectsService } from './projects.service';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';

interface AuthedRequest extends FastifyRequest {
  user?: { sub?: string; preferred_username?: string };
}

function actorFrom(req: AuthedRequest): string {
  return req.user?.preferred_username ?? req.user?.sub ?? 'system';
}

@ApiTags('Projects')
@ApiBearerAuth()
@Controller('projects')
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Get()
  @ApiOperation({ summary: 'List migration projects' })
  list(@Query('status') status?: string) {
    return this.projects.list(status);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a project' })
  findOne(@Param('id') id: string) {
    return this.projects.findOne(id);
  }

  @Post()
  @ApiOperation({ summary: 'Create project' })
  create(@Body() dto: CreateProjectDto, @Req() req: AuthedRequest) {
    return this.projects.create(dto, actorFrom(req));
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update project' })
  update(@Param('id') id: string, @Body() dto: UpdateProjectDto) {
    return this.projects.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a DRAFT project' })
  remove(@Param('id') id: string) {
    return this.projects.remove(id);
  }
}
