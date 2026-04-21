import { Body, Controller, Delete, Get, Param, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { MappingEngineService } from './mapping-engine.service';
import { CreateMappingDto } from './dto/create-mapping.dto';
import { UpdateMappingDto } from './dto/update-mapping.dto';

@ApiTags('Mappings')
@ApiBearerAuth()
@Controller('mappings')
export class MappingsController {
  constructor(private readonly mappings: MappingEngineService) {}

  @Get('transforms')
  @ApiOperation({ summary: 'List the transform-rule catalog' })
  transforms() {
    return this.mappings.listTransforms();
  }

  @Get(':entityId')
  @ApiOperation({ summary: 'List field mappings for an entity' })
  list(@Param('entityId') entityId: string) {
    return this.mappings.listForEntity(entityId);
  }

  @Get(':entityId/fields')
  @ApiOperation({ summary: 'List source + target columns (for dropdown pickers)' })
  fields(@Param('entityId') entityId: string) {
    return this.mappings.fieldsForEntity(entityId);
  }

  @Post(':entityId')
  @ApiOperation({ summary: 'Create a field mapping' })
  create(@Param('entityId') entityId: string, @Body() dto: CreateMappingDto) {
    return this.mappings.create(entityId, dto);
  }

  @Put('id/:id')
  @ApiOperation({ summary: 'Update a field mapping' })
  update(@Param('id') id: string, @Body() dto: UpdateMappingDto) {
    return this.mappings.update(id, dto);
  }

  @Delete('id/:id')
  @ApiOperation({ summary: 'Delete a field mapping' })
  remove(@Param('id') id: string) {
    return this.mappings.remove(id);
  }

  @Post(':entityId/auto-suggest')
  @ApiOperation({ summary: 'Auto-suggest field mappings by name similarity' })
  autoSuggest(@Param('entityId') entityId: string) {
    return this.mappings.autoSuggest(entityId);
  }

  @Get(':entityId/completeness')
  @ApiOperation({ summary: 'Get mapping completeness for the entity' })
  completeness(@Param('entityId') entityId: string) {
    return this.mappings.completeness(entityId);
  }

  @Post(':entityId/validate')
  @ApiOperation({ summary: 'Validate mappings against source and target schemas' })
  validate(@Param('entityId') entityId: string) {
    return this.mappings.validate(entityId);
  }
}
