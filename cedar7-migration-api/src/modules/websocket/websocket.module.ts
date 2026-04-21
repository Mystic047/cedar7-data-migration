import { Module } from '@nestjs/common';
import { MigrationGateway } from './migration.gateway';

@Module({
  providers: [MigrationGateway],
  exports: [MigrationGateway],
})
export class WebsocketModule {}
