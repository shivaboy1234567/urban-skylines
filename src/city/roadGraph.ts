import {
  MAX_ROAD_LENGTH,
  MIN_ROAD_LENGTH,
  ROAD_CATALOG,
  SNAP_RADIUS,
  WORLD_HALF,
} from './catalog';
import { computeSegmentGeometry } from './engineering';
import type { CityState, RoadEdge, RoadNode, RoadType, SnapResult, Vec2 } from './types';

/** River meanders along the eastern edge of the central valley (x around +22..+30) */
export function riverCenterX(z: number): number {
  return 26 + Math.sin(z * 0.042 + 0.4) * 5.2 + Math.cos(z * 0.022) * 2.1;
}

export function riverHalfWidth(z: number): number {
  return 6.2 + Math.sin(z * 0.055) * 0.7;
}

export function isRiverAt(x: number, z: number): boolean {
  return Math.abs(x - riverCenterX(z)) < riverHalfWidth(z);
}

export function dist2D(ax: number, az: number, bx: number, bz: number): number {
  return Math.hypot(bx - ax, bz - az);
}

/** Closest point on segment AB to point P */
export function projectPointToSegment(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): { x: number; z: number; t: number; dist: number } {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) {
    return { x: ax, z: az, t: 0, dist: Math.hypot(px - ax, pz - az) };
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  const x = ax + dx * t;
  const z = az + dz * t;
  return { x, z, t, dist: Math.hypot(px - x, pz - z) };
}

/** Checks if segments AB and CD properly intersect strictly inside both segments */
export function segmentIntersection(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number,
  dx: number,
  dz: number,
): { x: number; z: number; t: number; u: number } | null {
  const rX = bx - ax;
  const rZ = bz - az;
  const sX = dx - cx;
  const sZ = dz - cz;
  const denom = rX * sZ - rZ * sX;
  if (Math.abs(denom) < 1e-5) return null;
  const qpX = cx - ax;
  const qpZ = cz - az;
  const t = (qpX * sZ - qpZ * sX) / denom;
  const u = (qpX * rZ - qpZ * rX) / denom;
  if (t > 0.02 && t < 0.98 && u > 0.02 && u < 0.98) {
    return { x: ax + t * rX, z: az + t * rZ, t, u };
  }
  return null;
}

export function getNodeMap(nodes: RoadNode[]): Map<string, RoadNode> {
  const m = new Map<string, RoadNode>();
  for (const n of nodes) m.set(n.id, n);
  return m;
}

/** Snap pointer position to existing node, existing edge interior, or 2m grid */
export function snapWorldPoint(
  nodes: RoadNode[],
  edges: RoadEdge[],
  rawX: number,
  rawZ: number,
  gridSnap = 2,
): SnapResult {
  // 1. Check nodes first (highest priority)
  let bestNode: RoadNode | null = null;
  let bestNodeDist = SNAP_RADIUS;
  for (const n of nodes) {
    const d = dist2D(rawX, rawZ, n.x, n.z);
    if (d < bestNodeDist) {
      bestNodeDist = d;
      bestNode = n;
    }
  }
  if (bestNode) {
    return {
      x: bestNode.x,
      z: bestNode.z,
      snappedNodeId: bestNode.id,
      snappedEdgeId: null,
      isSnapped: true,
    };
  }

  // 2. Check existing road edges for T-junction snapping
  const nodeMap = getNodeMap(nodes);
  let bestEdge: RoadEdge | null = null;
  let bestProj: { x: number; z: number; t: number; dist: number } | null = null;
  let bestEdgeDist = SNAP_RADIUS * 0.9;
  for (const e of edges) {
    const a = nodeMap.get(e.from);
    const b = nodeMap.get(e.to);
    if (!a || !b) continue;
    const p = projectPointToSegment(rawX, rawZ, a.x, a.z, b.x, b.z);
    if (p.t > 0.08 && p.t < 0.92 && p.dist < bestEdgeDist) {
      bestEdgeDist = p.dist;
      bestEdge = e;
      bestProj = p;
    }
  }
  if (bestEdge && bestProj) {
    return {
      x: Math.round(bestProj.x * 2) / 2,
      z: Math.round(bestProj.z * 2) / 2,
      snappedNodeId: null,
      snappedEdgeId: bestEdge.id,
      isSnapped: true,
    };
  }

  // 3. Snap to clean build grid
  const sx = Math.round(rawX / gridSnap) * gridSnap;
  const sz = Math.round(rawZ / gridSnap) * gridSnap;
  return {
    x: sx,
    z: sz,
    snappedNodeId: null,
    snappedEdgeId: null,
    isSnapped: false,
  };
}

export function edgeCrossesRiver(ax: number, az: number, bx: number, bz: number): boolean {
  const steps = Math.max(4, Math.ceil(dist2D(ax, az, bx, bz) / 2));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = ax + (bx - ax) * t;
    const z = az + (bz - az) * t;
    if (isRiverAt(x, z)) return true;
  }
  return false;
}

export function computeRoadCost(length: number, type: RoadType, isBridge: boolean, cutFillM3 = 0): number {
  const spec = ROAD_CATALOG[type];
  const base = length * spec.costPerMeter;
  const gradingCost = isBridge ? 0 : cutFillM3 * 0.2;
  return Math.round((isBridge ? base * 1.9 : base) + gradingCost);
}

/** Check if a point lies inside an unlocked map tile */
export function isPointUnlocked(state: CityState, x: number, z: number): boolean {
  for (const t of state.tiles) {
    if (x >= t.minX && x <= t.maxX && z >= t.minZ && z <= t.maxZ) {
      return t.unlocked;
    }
  }
  return false;
}

export function validateRoadPlacement(
  state: CityState,
  start: Vec2,
  end: Vec2,
  type: RoadType,
): {
  valid: boolean;
  reason?: string;
  cost: number;
  length: number;
  isBridge: boolean;
  gradePct: number;
  maxAllowedGradePct: number;
  gradeWarning: boolean;
  cutFillM3: number;
  ssdMeters: number;
} {
  const length = dist2D(start.x, start.z, end.x, end.z);
  const isBridge = edgeCrossesRiver(start.x, start.z, end.x, end.z);
  const geom = computeSegmentGeometry(start.x, start.z, end.x, end.z, type, undefined, isBridge);
  const cost = computeRoadCost(length, type, isBridge, geom.cutFillM3);
  const baseMeta = {
    cost,
    length,
    isBridge,
    gradePct: geom.gradePct,
    maxAllowedGradePct: geom.maxAllowedGradePct,
    gradeWarning: geom.gradeWarning,
    cutFillM3: geom.cutFillM3,
    ssdMeters: geom.ssdMeters,
  };

  if (length < MIN_ROAD_LENGTH) {
    return { valid: false, reason: `Road too short (min ${MIN_ROAD_LENGTH}m)`, ...baseMeta };
  }
  if (length > MAX_ROAD_LENGTH) {
    return { valid: false, reason: `Road too long (max ${MAX_ROAD_LENGTH}m)`, ...baseMeta };
  }
  if (
    Math.abs(start.x) > WORLD_HALF - 2 ||
    Math.abs(start.z) > WORLD_HALF - 2 ||
    Math.abs(end.x) > WORLD_HALF - 2 ||
    Math.abs(end.z) > WORLD_HALF - 2
  ) {
    return { valid: false, reason: 'Outside map boundary', ...baseMeta };
  }

  // Require both ends & midpoint inside unlocked tiles
  const midX = (start.x + end.x) / 2;
  const midZ = (start.z + end.z) / 2;
  if (
    !isPointUnlocked(state, start.x, start.z) ||
    !isPointUnlocked(state, end.x, end.z) ||
    !isPointUnlocked(state, midX, midZ)
  ) {
    return { valid: false, reason: 'Unlock this map tile first', ...baseMeta };
  }

  // Check unlocked stage
  const spec = ROAD_CATALOG[type];
  if (state.progression.stage < spec.unlockStage) {
    return {
      valid: false,
      reason: `Unlocks at Stage ${spec.unlockStage}`,
      ...baseMeta,
    };
  }

  // Reject endpoints sitting directly in deep river (bridges must span bank-to-bank)
  if (isRiverAt(start.x, start.z) || isRiverAt(end.x, end.z)) {
    return { valid: false, reason: 'Road endpoints must be on dry land', ...baseMeta };
  }

  // Check duplicate edge between identical snapped endpoints
  const nodeMap = getNodeMap(state.nodes);
  for (const e of state.edges) {
    const a = nodeMap.get(e.from);
    const b = nodeMap.get(e.to);
    if (!a || !b) continue;
    const sameForward = dist2D(a.x, a.z, start.x, start.z) < 1.2 && dist2D(b.x, b.z, end.x, end.z) < 1.2;
    const sameBack = dist2D(a.x, a.z, end.x, end.z) < 1.2 && dist2D(b.x, b.z, start.x, start.z) < 1.2;
    if (sameForward || sameBack) {
      return { valid: false, reason: 'Road already exists here', ...baseMeta };
    }
  }

  if (state.treasury < cost) {
    return {
      valid: false,
      reason: `Insufficient funds (need $${cost.toLocaleString()})`,
      ...baseMeta,
    };
  }

  return { valid: true, ...baseMeta };
}

function makeEdge(
  id: string,
  from: string,
  to: string,
  type: RoadType,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): RoadEdge {
  const spec = ROAD_CATALOG[type];
  const length = dist2D(ax, az, bx, bz);
  const isBridge = edgeCrossesRiver(ax, az, bx, bz);
  return {
    id,
    from,
    to,
    type,
    length: Math.round(length * 100) / 100,
    capacity: spec.capacity,
    speedLimit: spec.speedLimit,
    upkeep: Math.round(length * spec.upkeepPerMeter * 10) / 10,
    isBridge,
    trafficVolume: 0,
    congestion: 0,
    connectedToHighway: false,
  };
}

/** Find or create a node at (x,z), splitting an edge if the point lies inside an existing segment */
function getOrCreateNode(
  nodes: RoadNode[],
  edges: RoadEdge[],
  x: number,
  z: number,
  nextId: () => string,
): RoadNode {
  for (const n of nodes) {
    if (dist2D(n.x, n.z, x, z) < 1.6) {
      return n;
    }
  }
  const node: RoadNode = { id: nextId(), x, z };
  nodes.push(node);

  // Split any edge passing right through this node (T-junction)
  const nodeMap = getNodeMap(nodes);
  const toSplit: RoadEdge[] = [];
  for (const e of edges) {
    const a = nodeMap.get(e.from);
    const b = nodeMap.get(e.to);
    if (!a || !b) continue;
    const p = projectPointToSegment(x, z, a.x, a.z, b.x, b.z);
    if (p.t > 0.05 && p.t < 0.95 && p.dist < 1.4) {
      toSplit.push(e);
    }
  }
  for (const e of toSplit) {
    const a = nodeMap.get(e.from)!;
    const b = nodeMap.get(e.to)!;
    const idx = edges.findIndex((item) => item.id === e.id);
    if (idx !== -1) edges.splice(idx, 1);
    edges.push(makeEdge(nextId(), a.id, node.id, e.type, a.x, a.z, node.x, node.z));
    edges.push(makeEdge(nextId(), node.id, b.id, e.type, node.x, node.z, b.x, b.z));
  }

  return node;
}

/** Add a straight road segment, automatically splitting intersections and preventing duplicate nodes */
export function addRoadSegmentToGraph(
  state: CityState,
  start: Vec2,
  end: Vec2,
  type: RoadType,
): { nodes: RoadNode[]; edges: RoadEdge[]; nextIdCounter: number; createdEdgeIds: string[] } {
  let counter = state.nextIdCounter;
  const nextId = (prefix: string) => `${prefix}_${counter++}`;

  const nodes: RoadNode[] = state.nodes.map((n) => ({ ...n }));
  const edges: RoadEdge[] = state.edges.map((e) => ({ ...e }));

  const nStart = getOrCreateNode(nodes, edges, start.x, start.z, () => nextId('n'));
  const nEnd = getOrCreateNode(nodes, edges, end.x, end.z, () => nextId('n'));

  if (nStart.id === nEnd.id) {
    return { nodes, edges, nextIdCounter: counter, createdEdgeIds: [] };
  }

  // Find interior intersections with existing edges (X-intersections)
  const nodeMap = getNodeMap(nodes);
  const splitPoints: { t: number; x: number; z: number; crossEdgeId: string }[] = [];

  for (const e of edges) {
    if (e.from === nStart.id || e.to === nStart.id || e.from === nEnd.id || e.to === nEnd.id) {
      continue;
    }
    const a = nodeMap.get(e.from);
    const b = nodeMap.get(e.to);
    if (!a || !b) continue;
    const hit = segmentIntersection(nStart.x, nStart.z, nEnd.x, nEnd.z, a.x, a.z, b.x, b.z);
    if (hit) {
      splitPoints.push({ t: hit.t, x: hit.x, z: hit.z, crossEdgeId: e.id });
    }
  }

  splitPoints.sort((p, q) => p.t - q.t);

  const chain: RoadNode[] = [nStart];
  for (const sp of splitPoints) {
    const crossIdx = edges.findIndex((e) => e.id === sp.crossEdgeId);
    const crossNode = getOrCreateNode(nodes, edges, sp.x, sp.z, () => nextId('n'));
    if (crossIdx !== -1 && edges.some((e) => e.id === sp.crossEdgeId)) {
      // Ensure crossed edge was split if distance wasn't covered by tolerance
      const ce = edges.find((e) => e.id === sp.crossEdgeId);
      if (ce) {
        const ca = getNodeMap(nodes).get(ce.from);
        const cb = getNodeMap(nodes).get(ce.to);
        if (ca && cb && ce.from !== crossNode.id && ce.to !== crossNode.id) {
          edges.splice(edges.indexOf(ce), 1);
          edges.push(makeEdge(nextId('e'), ca.id, crossNode.id, ce.type, ca.x, ca.z, crossNode.x, crossNode.z));
          edges.push(makeEdge(nextId('e'), crossNode.id, cb.id, ce.type, crossNode.x, crossNode.z, cb.x, cb.z));
        }
      }
    }
    if (chain[chain.length - 1].id !== crossNode.id) {
      chain.push(crossNode);
    }
  }
  if (chain[chain.length - 1].id !== nEnd.id) {
    chain.push(nEnd);
  }

  const createdEdgeIds: string[] = [];
  for (let i = 0; i < chain.length - 1; i++) {
    const a = chain[i];
    const b = chain[i + 1];
    const exists = edges.some(
      (e) => (e.from === a.id && e.to === b.id) || (e.from === b.id && e.to === a.id),
    );
    if (!exists && dist2D(a.x, a.z, b.x, b.z) >= 1.2) {
      const id = nextId('e');
      edges.push(makeEdge(id, a.id, b.id, type, a.x, a.z, b.x, b.z));
      createdEdgeIds.push(id);
    }
  }

  return { nodes, edges, nextIdCounter: counter, createdEdgeIds };
}

/** Build adjacency map for pathfinding and connectivity queries */
export function buildAdjacency(edges: RoadEdge[]): Map<string, { to: string; edge: RoadEdge }[]> {
  const adj = new Map<string, { to: string; edge: RoadEdge }[]>();
  for (const e of edges) {
    if (!adj.has(e.from)) adj.set(e.from, []);
    if (!adj.has(e.to)) adj.set(e.to, []);
    adj.get(e.from)!.push({ to: e.to, edge: e });
    adj.get(e.to)!.push({ to: e.from, edge: e });
  }
  return adj;
}

/** Mark every edge reachable from any gateway node */
export function computeHighwayConnectivity(nodes: RoadNode[], edges: RoadEdge[]): void {
  for (const e of edges) e.connectedToHighway = false;
  const gateways = nodes.filter((n) => n.isGateway);
  if (gateways.length === 0) return;

  const adj = buildAdjacency(edges);
  const visitedNodes = new Set<string>();
  const queue: string[] = [];
  for (const g of gateways) {
    visitedNodes.add(g.id);
    queue.push(g.id);
  }
  while (queue.length > 0) {
    const curr = queue.shift()!;
    const neighbors = adj.get(curr) || [];
    for (const { to, edge } of neighbors) {
      edge.connectedToHighway = true;
      if (!visitedNodes.has(to)) {
        visitedNodes.add(to);
        queue.push(to);
      }
    }
  }
}

/** A* shortest path on the road graph weighted by length / speedLimit and congestion penalty */
export function findShortestRoadPath(
  nodes: RoadNode[],
  adj: Map<string, { to: string; edge: RoadEdge }[]>,
  startNodeId: string,
  goalNodeId: string,
): string[] | null {
  if (startNodeId === goalNodeId) return [];
  const nodeMap = getNodeMap(nodes);
  const goal = nodeMap.get(goalNodeId);
  if (!goal || !nodeMap.has(startNodeId)) return null;

  const open = new Set<string>([startNodeId]);
  const cameFrom = new Map<string, { prev: string; edgeId: string }>();
  const gScore = new Map<string, number>([[startNodeId, 0]]);
  const fScore = new Map<string, number>();
  const start = nodeMap.get(startNodeId)!;
  fScore.set(startNodeId, dist2D(start.x, start.z, goal.x, goal.z) / 90);

  while (open.size > 0) {
    let current: string | null = null;
    let bestF = Infinity;
    for (const id of open) {
      const f = fScore.get(id) ?? Infinity;
      if (f < bestF) {
        bestF = f;
        current = id;
      }
    }
    if (!current) break;
    if (current === goalNodeId) {
      const path: string[] = [];
      let cursor = current;
      while (cameFrom.has(cursor)) {
        const step = cameFrom.get(cursor)!;
        path.push(step.edgeId);
        cursor = step.prev;
      }
      path.reverse();
      return path;
    }

    open.delete(current);
    const neighbors = adj.get(current) || [];
    const currentG = gScore.get(current) ?? Infinity;
    for (const { to, edge } of neighbors) {
      // Congestion penalty discourages routing down jammed streets
      const congestionFactor = 1 + Math.min(2.4, edge.congestion * edge.congestion * 2.2);
      const weight = (edge.length / edge.speedLimit) * congestionFactor;
      const tentative = currentG + weight;
      if (tentative < (gScore.get(to) ?? Infinity)) {
        cameFrom.set(to, { prev: current, edgeId: edge.id });
        gScore.set(to, tentative);
        const tn = nodeMap.get(to);
        const h = tn ? dist2D(tn.x, tn.z, goal.x, goal.z) / 90 : 0;
        fScore.set(to, tentative + h);
        open.add(to);
      }
    }
  }
  return null;
}

/** Remove orphaned non-gateway nodes after deleting edges */
export function pruneOrphanNodes(nodes: RoadNode[], edges: RoadEdge[]): RoadNode[] {
  const used = new Set<string>();
  for (const e of edges) {
    used.add(e.from);
    used.add(e.to);
  }
  return nodes.filter((n) => n.isGateway || used.has(n.id));
}

export function findNearestRoadEdge(
  nodes: RoadNode[],
  edges: RoadEdge[],
  x: number,
  z: number,
  maxDist: number,
  requireZoningAllowed = false,
): { edge: RoadEdge; dist: number; point: { x: number; z: number } } | null {
  const nodeMap = getNodeMap(nodes);
  let best: { edge: RoadEdge; dist: number; point: { x: number; z: number } } | null = null;
  for (const e of edges) {
    if (requireZoningAllowed && !ROAD_CATALOG[e.type].allowZoning) continue;
    if (e.isBridge) continue;
    const a = nodeMap.get(e.from);
    const b = nodeMap.get(e.to);
    if (!a || !b) continue;
    const p = projectPointToSegment(x, z, a.x, a.z, b.x, b.z);
    if (p.dist <= maxDist && (!best || p.dist < best.dist)) {
      best = { edge: e, dist: p.dist, point: { x: p.x, z: p.z } };
    }
  }
  return best;
}
