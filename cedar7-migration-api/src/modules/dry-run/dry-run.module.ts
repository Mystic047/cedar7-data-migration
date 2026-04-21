import { Module } from '@nestjs/common';
import { DiscoveryModule } from '../discovery/discovery.module';
import { DryRunController } from './dry-run.controller';
import { DryRunService } from './dry-run.service';

@Module({
  imports: [DiscoveryModule],
  controllers: [DryRunController],
  providers: [DryRunService],
  exports: [DryRunService],
})
export class DryRunModule {}
