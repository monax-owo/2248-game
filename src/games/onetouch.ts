// 一筆書き ロジック（UI 非依存の純粋モジュール）
// すべての辺をちょうど一度ずつ辿って全辺制覇でクリア。
// 生成は「格子点の上を辺を再利用せずランダムウォークし、その軌跡をグラフにする」
// 方式。生成した歩行そのものが全辺を使う一筆書きになるため、解可能性が保証される。
export interface OtNode {
  x: number; // 0..1 の相対座標
  y: number;
}

export interface OtGraph {
  nodes: OtNode[];
  edges: Array<readonly [number, number]>;
}

export interface OtDifficulty {
  id: string;
  label: string;
  cols: number;
  rows: number;
  steps: number; // 辺の本数の目安
}

export const OT_DIFFICULTIES: OtDifficulty[] = [
  { id: "easy", label: "かんたん（小）", cols: 3, rows: 3, steps: 6 },
  { id: "normal", label: "ふつう（中）", cols: 4, rows: 3, steps: 10 },
  { id: "hard", label: "むずかしい（大）", cols: 4, rows: 4, steps: 15 },
];

function edgeKey(a: number, b: number): string {
  return a < b ? a + "-" + b : b + "-" + a;
}

/* 格子点 (cols×rows) の上で辺を再利用しないランダムウォークを行い、
   軌跡に使われた頂点と辺からグラフを作る。 */
export function generateGraph(cols: number, rows: number, steps: number, rng: () => number = Math.random): OtGraph {
  const total = cols * rows;
  const pos = (i: number): OtNode => ({
    x: cols === 1 ? 0.5 : (i % cols) / (cols - 1),
    y: rows === 1 ? 0.5 : Math.floor(i / cols) / (rows - 1),
  });
  const neighbors = (i: number): number[] => {
    const x = i % cols, y = Math.floor(i / cols);
    const out: number[] = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && nx < cols && ny >= 0 && ny < rows) out.push(ny * cols + nx);
      }
    }
    return out;
  };

  for (let attempt = 0; attempt < 200; attempt++) {
    let cur = Math.floor(rng() * total);
    const usedEdges = new Set<string>();
    const walk: number[] = [cur];
    let stuckCount = 0;
    while (walk.length - 1 < steps) {
      const options = neighbors(cur).filter((n) => !usedEdges.has(edgeKey(cur, n)));
      if (options.length === 0) { stuckCount++; break; }
      const next = options[Math.floor(rng() * options.length)];
      usedEdges.add(edgeKey(cur, next));
      walk.push(next);
      cur = next;
    }
    if (stuckCount > 0 || walk.length - 1 < Math.floor(steps * 0.7)) continue; // 短すぎる場合は引き直す

    // 使われた頂点だけに絞り、番号を振り直す
    const usedNodes = [...new Set(walk)];
    const remap = new Map(usedNodes.map((old, i) => [old, i]));
    const nodes = usedNodes.map((old) => pos(old));
    const edges: Array<readonly [number, number]> = [];
    for (let i = 1; i < walk.length; i++) {
      edges.push([remap.get(walk[i - 1])!, remap.get(walk[i])!]);
    }
    return { nodes, edges };
  }
  // フォールバック（到達しない想定）: 単純な直線
  return {
    nodes: [{ x: 0, y: 0.5 }, { x: 0.5, y: 0.5 }, { x: 1, y: 0.5 }],
    edges: [[0, 1], [1, 2]],
  };
}

/* 辺の隣接表 */
export function adjacency(graph: OtGraph): Map<number, number[]> {
  const adj = new Map<number, number[]>();
  graph.nodes.forEach((_, i) => adj.set(i, []));
  for (const [a, b] of graph.edges) {
    adj.get(a)!.push(b);
    adj.get(b)!.push(a);
  }
  return adj;
}

/* 次数のパリティでオイラー路の存在を判定（奇数次数の頂点が 0 か 2 で、
   辺を持つ頂点が連結していること） */
export function hasEulerTrail(graph: OtGraph): boolean {
  const adj = adjacency(graph);
  let odd = 0;
  for (const [, ns] of adj) if (ns.length % 2 === 1) odd++;
  if (odd !== 0 && odd !== 2) return false;
  // 連結性: 辺のある頂点からたどって、辺のある頂点すべてに届くか
  const withEdges = [...adj.entries()].filter(([, ns]) => ns.length > 0).map(([i]) => i);
  if (withEdges.length === 0) return false;
  const seen = new Set<number>([withEdges[0]]);
  const stack = [withEdges[0]];
  while (stack.length) {
    const cur = stack.pop()!;
    for (const n of adj.get(cur)!) {
      if (!seen.has(n)) { seen.add(n); stack.push(n); }
    }
  }
  return withEdges.every((i) => seen.has(i));
}

/* Hierholzer 法で一筆書きの経路（頂点列）を1つ求める。無ければ null */
export function findTrail(graph: OtGraph): number[] | null {
  if (!hasEulerTrail(graph)) return null;
  const adj = new Map<number, number[]>();
  graph.nodes.forEach((_, i) => adj.set(i, []));
  const edgeIds = new Map<string, number>();
  graph.edges.forEach(([a, b], i) => {
    edgeIds.set(edgeKey(a, b) + "#" + i, i);
    adj.get(a)!.push(b);
    adj.get(b)!.push(a);
  });
  // 辺の消費をキー（小さい方, 大きい方）→ 残り本数で管理
  const remaining = new Map<string, number>();
  for (const [a, b] of graph.edges) {
    const k = edgeKey(a, b);
    remaining.set(k, (remaining.get(k) ?? 0) + 1);
  }
  const start = graph.edges[0][0];
  const circuit: number[] = [];
  const stack: number[] = [start];
  while (stack.length) {
    const v = stack[stack.length - 1];
    const ns = adj.get(v)!;
    let advanced = false;
    for (const n of ns) {
      const k = edgeKey(v, n);
      if ((remaining.get(k) ?? 0) > 0) {
        remaining.set(k, remaining.get(k)! - 1);
        stack.push(n);
        advanced = true;
        break;
      }
    }
    if (!advanced) circuit.push(stack.pop()!);
  }
  const trail = circuit.reverse();
  if (trail.length !== graph.edges.length + 1) return null;
  return trail;
}

/* 現在位置から次に進めるか（未使用の辺で結ばれているか） */
export function canTraverse(graph: OtGraph, usedEdgeKeys: ReadonlySet<string>, from: number, to: number): boolean {
  if (from === to) return false;
  const k = edgeKey(from, to);
  if (usedEdgeKeys.has(k)) return false;
  return graph.edges.some(([a, b]) => (a === from && b === to) || (a === to && b === from));
}

export function edgeKeyOf(a: number, b: number): string {
  return edgeKey(a, b);
}

/* 行き止まり判定: 現在位置から進める辺が無いのに、未使用の辺が残っている */
export function isStuck(graph: OtGraph, usedEdgeKeys: ReadonlySet<string>, current: number): boolean {
  if (usedEdgeKeys.size >= graph.edges.length) return false;
  const adj = adjacency(graph);
  for (const n of adj.get(current) ?? []) {
    if (!usedEdgeKeys.has(edgeKey(current, n))) return false;
  }
  return true;
}
