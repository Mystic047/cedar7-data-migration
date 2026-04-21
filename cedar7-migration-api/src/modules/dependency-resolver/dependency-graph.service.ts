import { Injectable } from '@nestjs/common';

export interface GraphNode {
  key: string;           // entity key (e.g. sourceObject "schema.table")
  entityId: string;
  entityName: string;
  dependsOn: string[];   // keys of parents
}

export interface Graph {
  nodes: Map<string, GraphNode>;
}

@Injectable()
export class DependencyGraphService {
  /**
   * Build a graph from a list of entities and their FK edges.
   * Each edge = (child entity key -> parent entity key).
   */
  build(
    entities: Array<{ id: string; name: string; key: string }>,
    edges: Array<{ from: string; to: string }>,
  ): Graph {
    const nodes = new Map<string, GraphNode>();
    for (const e of entities) {
      nodes.set(e.key, { key: e.key, entityId: e.id, entityName: e.name, dependsOn: [] });
    }
    for (const { from, to } of edges) {
      const node = nodes.get(from);
      if (!node || !nodes.has(to) || from === to) continue;
      if (!node.dependsOn.includes(to)) node.dependsOn.push(to);
    }
    return { nodes };
  }
}
