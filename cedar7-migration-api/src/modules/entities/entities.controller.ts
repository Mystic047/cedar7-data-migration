import { Body, Controller, Delete, Get, Param, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { EntitiesService } from './entities.service';
import { CreateEntityDto } from './dto/create-entity.dto';
import { UpdateEntityDto } from './dto/update-entity.dto';
import { AutoDiscoverEntitiesDto } from './dto/auto-discover-entities.dto';

@ApiTags('Entities')
@ApiBearerAuth()
@Controller('entities')
export class EntitiesController {
  constructor(private readonly entities: EntitiesService) {}

  @Get(':projectId')
  @ApiOperation({ summary: 'List entities for a project' })
  list(@Param('projectId') projectId: string) {
    return this.entities.list(projectId);
  }

  @Post(':projectId')
  @ApiOperation({ summary: 'Add entity to project' })
  create(@Param('projectId') projectId: string, @Body() dto: CreateEntityDto) {
    return this.entities.create(projectId, dto);
  }

  @Put('id/:id')
  @ApiOperation({ summary: 'Update entity' })
  update(@Param('id') id: string, @Body() dto: UpdateEntityDto) {
    return this.entities.update(id, dto);
  }

  @Delete('id/:id')
  @ApiOperation({ summary: 'Remove entity from project' })
  remove(@Param('id') id: string) {
    return this.entities.remove(id);
  }

  @Post(':projectId/auto-order')
  @ApiOperation({ summary: 'Auto-compute dependency order from source FKs' })
  autoOrder(@Param('projectId') projectId: string) {
    return this.entities.autoOrder(projectId);
  }

  @Post(':projectId/auto-discover')
  @ApiOperation({ summary: 'Scan source + target catalogs and bulk-create entities by name similarity' })
  autoDiscover(
    @Param('projectId') projectId: string,
    @Body() dto: AutoDiscoverEntitiesDto,
  ) {
    return this.entities.autoDiscover(projectId, dto);
  }
}
