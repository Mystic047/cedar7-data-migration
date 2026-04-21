import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { DiscoveryService } from './discovery.service';

type Side = 'source' | 'target';

@ApiTags('Discovery')
@ApiBearerAuth()
@Controller('discovery')
export class DiscoveryController {
  constructor(private readonly discovery: DiscoveryService) {}

  @Get(':projectId/tables')
  @ApiOperation({ summary: 'List tables on source (or target) with row counts and quality' })
  listTables(
    @Param('projectId') projectId: string,
    @Query('side') side: Side = 'source',
  ) {
    return this.discovery.listTables(projectId, side);
  }

  @Get(':projectId/tables/:schema/:table')
  @ApiOperation({ summary: 'Describe a single table: columns, sample, incremental candidates' })
  describe(
    @Param('projectId') projectId: string,
    @Param('schema') schema: string,
    @Param('table') table: string,
    @Query('side') side: Side = 'source',
    @Query('sampleSize') sampleSize = '10',
  ) {
    return this.discovery.describeTable(projectId, side, schema, table, Number(sampleSize) || 10);
  }
}
