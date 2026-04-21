import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ConnectionsService } from './connections.service';
import { TestConnectionDto } from './dto/test-connection.dto';

@ApiTags('Connections')
@ApiBearerAuth()
@Controller('connections')
export class ConnectionsController {
  constructor(private readonly connections: ConnectionsService) {}

  @Post('test')
  @ApiOperation({ summary: 'Test an ad-hoc DB connection' })
  test(@Body() dto: TestConnectionDto) {
    return this.connections.test(dto);
  }

  @Get(':projectId/permissions')
  @ApiOperation({ summary: 'Probe a saved project connection and return permission matrix' })
  probeSaved(
    @Param('projectId') projectId: string,
    @Query('side') side: 'source' | 'target' = 'source',
  ) {
    return this.connections.testProjectSide(projectId, side);
  }
}
