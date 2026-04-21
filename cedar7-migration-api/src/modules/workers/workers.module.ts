import { Module } from '@nestjs/common';
import { ProjectsModule } from '../projects/projects.module';
import { WebsocketModule } from '../websocket/websocket.module';
import { JobOrchestratorService } from './job-orchestrator.service';
import { SourceReaderService } from './source-reader.service';
import { TargetWriterService } from './target-writer.service';

/**
 * Sprint 7 — Worker pipeline.
 *
 * A single-process orchestrator that drives extract → transform → validate
 * → load for each enabled entity of a MigrationJob. Kafka producer and
 * PrismaService are available globally; we import ProjectsModule for the
 * decrypted connection helper and WebsocketModule for progress fanout.
 */
@Module({
  imports: [ProjectsModule, WebsocketModule],
  providers: [JobOrchestratorService, SourceReaderService, TargetWriterService],
  exports: [JobOrchestratorService],
})
export class WorkersModule {}
