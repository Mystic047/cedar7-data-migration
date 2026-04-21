import { Injectable } from '@nestjs/common';
import type { Graph } from './dependency-graph.service';

export interface OrphanReport {
  /** entity keys referenced as parents but not present in the project entity list */
  missingParents: Array<{ child: string; missingParent: string }>;
}

@Injectable()
export class OrphanDetectorService {
  detect(graph: Graph): OrphanReport {
    const missingParents: OrphanReport['missingParents'] = [];
    for (const node of graph.nodes.values()) {
      for (const parent of node.dependsOn) {
        if (!graph.nodes.has(parent)) {
          missingParents.push({ child: node.key, missingParent: parent });
        }
      }
    }
    return { missingParents };
  }
}
