import { Injectable } from '@nestjs/common';
import type { Graph, GraphNode } from './dependency-graph.service';

export interface TopoResult {
  order: GraphNode[];
  cycles: string[][];
}

@Injectable()
export class TopologicalSortService {
  /**
   * Kahn's algorithm. Any node that cannot be ordered (because it is part of a cycle)
   * is collected in `cycles` and still appended to the order array so callers can
   * observe the full set.
   */
  sort(graph: Graph): TopoResult {
    const inDegree = new Map<string, number>();
    const children = new Map<string, string[]>();

    for (const node of graph.nodes.values()) {
      inDegree.set(node.key, node.dependsOn.length);
      for (const parent of node.dependsOn) {
        const list = children.get(parent) ?? [];
        list.push(node.key);
        children.set(parent, list);
      }
    }

    const ready: string[] = [];
    for (const [k, d] of inDegree) if (d === 0) ready.push(k);
    ready.sort();

    const order: GraphNode[] = [];
    const visited = new Set<string>();
    while (ready.length > 0) {
      const key = ready.shift()!;
      const node = graph.nodes.get(key);
      if (!node) continue;
      order.push(node);
      visited.add(key);
      const kids = children.get(key) ?? [];
      kids.sort();
      for (const child of kids) {
        const d = (inDegree.get(child) ?? 0) - 1;
        inDegree.set(child, d);
        if (d === 0) ready.push(child);
      }
    }

    const remaining = [...graph.nodes.values()].filter((n) => !visited.has(n.key));
    const cycles = this.detectCycles(remaining);
    // Append remaining (cyclic) nodes in a stable order so callers always get a full list.
    for (const node of remaining.sort((a, b) => a.key.localeCompare(b.key))) {
      order.push(node);
    }
    return { order, cycles };
  }

  private detectCycles(nodes: GraphNode[]): string[][] {
    const index = new Map<string, GraphNode>();
    for (const n of nodes) index.set(n.key, n);
    const visited = new Set<string>();
    const result: string[][] = [];

    const walk = (start: string, path: string[]): void => {
      if (path.includes(start)) {
        const cycle = path.slice(path.indexOf(start));
        cycle.push(start);
        result.push(cycle);
        return;
      }
      if (visited.has(start)) return;
      visited.add(start);
      const node = index.get(start);
      if (!node) return;
      for (const parent of node.dependsOn) {
        if (index.has(parent)) walk(parent, [...path, start]);
      }
    };

    for (const n of nodes) walk(n.key, []);
    return result;
  }
}
