import { Module } from '@nestjs/common';
import { KafkaModule } from '../kafka/kafka.module';
import { WorkersModule } from '../workers/workers.module';
import { ExecutionController } from './execution.controller';
import { ExecutionService } from './execution.service';

@Module({
  imports: [KafkaModule, WorkersModule],
  controllers: [ExecutionController],
  providers: [ExecutionService],
  exports: [ExecutionService],
})
export class ExecutionModule {}
