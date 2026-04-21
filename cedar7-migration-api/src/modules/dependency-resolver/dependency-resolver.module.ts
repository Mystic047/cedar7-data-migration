import { Module } from '@nestjs/common';
import { DependencyGraphService } from './dependency-graph.service';
import { TopologicalSortService } from './topological-sort.service';
import { OrphanDetectorService } from './orphan-detector.service';

@Module({
  providers: [DependencyGraphService, TopologicalSortService, OrphanDetectorService],
  exports: [DependencyGraphService, TopologicalSortService, OrphanDetectorService],
})
export class DependencyResolverModule {}
