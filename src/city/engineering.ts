import { ROAD_CATALOG, WORLD_HALF } from './catalog';
import type {
  BaselineSnapshot,
  BuildingRecord,
  CityState,
  DemandScenario,
  EdgeEngineering,
  IntersectionControl,
  LosGrade,
  NetworkEngineering,
  NodeEngineering,
  RoadEdge,
  RoadNode,
  RoadType,
  ZoneLot,
} from './types';

/** Shared winding river centerline & width (mirrored from roadGraph to prevent circular deps) */
function engRiverCenterX(z: number): number {
  return 26 + Math.sin(z * 0.042 + 0.4) * 5.2 + Math.cos(z * 0.022) * 2.1;
}

function engRiverHalfWidth(z: number): number {
  return 6.2 + Math.sin(z * 0.055) * 0.7;
}

/**
 * Shared terrain height function (meters) used by both the 3D scene mesh AND
 * civil engineering grade / cut-fill / drainage calculations.
 */
export function sampleElevation(x: number, z: number): number {
  const riverDist = Math.abs(x - engRiverCenterX(z)) - engRiverHalfWidth(z);
  const edgeDist = Math.max(Math.abs(x) - WORLD_HALF, Math.abs(z) - WORLD_HALF, 0);

  let h = 0;
  if (edgeDist > 0) {
    const rolling =
      Math.pow(Math.min(edgeDist / 115, 1.25), 1.55) * 10.5 +
      Math.sin(x * 0.042 + 0.3) * Math.cos(z * 0.038 - 0.2) * Math.min(edgeDist * 0.11, 4.2);
    const peaks =
      edgeDist > 58
        ? Math.pow(Math.min((edgeDist - 58) / 96, 1.3), 1.35) *
          (14 + 12 * Math.abs(Math.sin(Math.atan2(z, x) * 5.0 + 0.8)))
        : 0;
    h = Math.max(0, rolling + peaks);
  }

  // Smoothly carve the river valley gorge continuously toward the distant horizon
  if (riverDist < 10.5) {
    const t = Math.max(0, Math.min(1, (riverDist + 1.2) / 11.7));
    const smooth = t * t * (3 - 2 * t);
    const gorgeTarget = riverDist < 0 ? -0.95 : -0.1;
    h = Math.min(h, h * smooth + gorgeTarget * (1 - smooth));
    if (riverDist < 0.2) h = -0.95;
  }
  return h;
}

/** AASHTO maximum longitudinal grade limits by roadway functional class (%) */
export const AASHTO_MAX_GRADE: Record<RoadType, number> = {
  local: 10.0,
  avenue: 7.0,
  highway: 5.0,
};

/** FHWA Bureau of Public Roads (BPR) link performance coefficients */
export const BPR_PARAMS: Record<RoadType, { alpha: number; beta: number }> = {
  local: { alpha: 0.25, beta: 3.0 },
  avenue: { alpha: 0.2, beta: 3.5 },
  highway: { alpha: 0.15, beta: 4.0 },
};

/** HCM roadway link LOS based on volume-to-capacity (v/c) ratio */
export function vcToLos(vc: number): LosGrade {
  if (vc <= 0.35) return 'A';
  if (vc <= 0.55) return 'B';
  if (vc <= 0.75) return 'C';
  if (vc <= 0.9) return 'D';
  if (vc <= 1.0) return 'E';
  return 'F';
}

/** HCM intersection LOS based on average control delay (seconds/vehicle) */
export function delayToLos(delaySec: number): LosGrade {
  if (delaySec <= 10) return 'A';
  if (delaySec <= 20) return 'B';
  if (delaySec <= 35) return 'C';
  if (delaySec <= 55) return 'D';
  if (delaySec <= 80) return 'E';
  return 'F';
}

export const LOS_COLORS: Record<LosGrade, string> = {
  A: '#22c55e',
  B: '#84cc16',
  C: '#eab308',
  D: '#f97316',
  E: '#ef4444',
  F: '#991b1b',
};

export const LOS_HEX: Record<LosGrade, number> = {
  A: 0x22c55e,
  B: 0x84cc16,
  C: 0xeab308,
  D: 0xf97316,
  E: 0xef4444,
  F: 0x991b1b,
};

/**
 * AASHTO Stopping Sight Distance (meters):
 *   SSD = 0.278 * V * t_r + V^2 / (254 * (a/g + G))
 * t_r = 2.5s perception-reaction, a = 3.4 m/s^2 deceleration, g = 9.81 m/s^2
 */
export function computeStoppingSightDistance(speedKmh: number, gradePct: number): number {
  const tr = 2.5;
  const friction = 3.4 / 9.81; // ~0.3466
  // Use conservative downhill grade (-|G|) for bidirectional sight safety
  const effDenom = Math.max(0.18, friction - Math.abs(gradePct) / 100);
  const ssd = 0.278 * speedKmh * tr + (speedKmh * speedKmh) / (254 * effDenom);
  return Math.round(ssd * 10) / 10;
}

/** Sample grade %, cut/fill earthwork volume (m³), and AASHTO grade check along a draft or existing segment */
export function computeSegmentGeometry(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  type: RoadType,
  speedLimit?: number,
  isBridge = false,
): {
  length: number;
  gradePct: number;
  maxAllowedGradePct: number;
  gradeWarning: boolean;
  cutFillM3: number;
  ssdMeters: number;
  elevationStart: number;
  elevationEnd: number;
} {
  const length = Math.max(0.1, Math.hypot(bx - ax, bz - az));
  const eStart = Math.max(0, sampleElevation(ax, az));
  const eEnd = Math.max(0, sampleElevation(bx, bz));
  // Longitudinal grade computed over horizontal run (bridge decks stay nearly level)
  const deltaY = isBridge ? 0.45 : Math.abs(eEnd - eStart);
  const gradePct = Math.round((deltaY / length) * 1000) / 10;
  const maxAllowed = AASHTO_MAX_GRADE[type];
  const spec = ROAD_CATALOG[type];
  const totalW = spec.width + spec.sidewalkWidth * 2;

  // Estimate earthwork cut/fill by comparing terrain profile against linear design grade line
  const samples = Math.max(4, Math.min(16, Math.ceil(length / 4)));
  const segStep = length / samples;
  let cutFillM3 = 0;
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const x = ax + (bx - ax) * t;
    const z = az + (bz - az) * t;
    const groundY = sampleElevation(x, z);
    const designY = isBridge ? 0.52 : eStart + (eEnd - eStart) * t + 0.08;
    const diff = Math.abs(groundY - designY);
    // Approximate trapezoidal cross-section with 1.5:1 side slopes
    const area = diff * (totalW + diff * 1.5);
    const weight = i === 0 || i === samples ? 0.5 : 1;
    cutFillM3 += area * segStep * weight;
  }

  const spd = speedLimit ?? spec.speedLimit;
  const ssdMeters = computeStoppingSightDistance(spd, gradePct);

  return {
    length: Math.round(length * 100) / 100,
    gradePct,
    maxAllowedGradePct: maxAllowed,
    gradeWarning: !isBridge && gradePct > maxAllowed,
    cutFillM3: Math.round(cutFillM3),
    ssdMeters,
    elevationStart: Math.round(eStart * 10) / 10,
    elevationEnd: Math.round(eEnd * 10) / 10,
  };
}

/**
 * FHWA BPR (Bureau of Public Roads) link travel time & congested speed:
 *   t(V) = t0 * (1 + alpha * (V / C)^beta)
 */
export function computeBprTravelTime(
  lengthM: number,
  speedKmh: number,
  volumePcu: number,
  capacityPcu: number,
  type: RoadType,
): { freeFlowSec: number; travelTimeSec: number; congestedSpeedKmh: number } {
  const safeSpeedMs = Math.max(2.0, speedKmh / 3.6);
  const freeFlowSec = lengthM / safeSpeedMs;
  const vc = Math.max(0, volumePcu / Math.max(1, capacityPcu));
  const { alpha, beta } = BPR_PARAMS[type];
  // Cap extreme exponent blowup at v/c = 2.2 so network remains numerically stable
  const vcClamped = Math.min(2.2, vc);
  const factor = 1 + alpha * Math.pow(vcClamped, beta);
  const travelTimeSec = freeFlowSec * factor;
  const congestedSpeedKmh = Math.max(5, Math.min(speedKmh, (lengthM / Math.max(0.05, travelTimeSec)) * 3.6));
  return {
    freeFlowSec: Math.round(freeFlowSec * 10) / 10,
    travelTimeSec: Math.round(travelTimeSec * 10) / 10,
    congestedSpeedKmh: Math.round(congestedSpeedKmh * 10) / 10,
  };
}

/**
 * FHWA-inspired roadway noise emission (Leq dBA at 15m setback)
 * Sensitive to traffic volume, operating speed, and heavy truck share.
 */
export function computeNoiseDba(volumePcu: number, truckPct: number, speedKmh: number): number {
  if (volumePcu <= 1) return 38;
  const base = 36 + 10 * Math.log10(Math.max(1, volumePcu));
  const speedAdj = 14 * Math.log10(Math.max(20, speedKmh) / 35);
  const truckAdj = truckPct * 0.22;
  return Math.round(Math.max(38, Math.min(86, base + speedAdj + truckAdj)) * 10) / 10;
}

/**
 * Rational Method stormwater peak runoff: Q = C * I * A
 * C = 0.90 asphalt/concrete, I = 75 mm/hr design storm (0.0208 L/s per m²)
 */
export function computeRationalRunoff(
  lengthM: number,
  totalWidthM: number,
  midX: number,
  midZ: number,
  isBridge: boolean,
): { runoffLs: number; floodRisk: 'low' | 'moderate' | 'high' } {
  const areaM2 = lengthM * totalWidthM;
  const C = 0.9; // impervious pavement runoff coefficient
  const intensityCoeff = 75 / 3600; // mm/hr -> L/s/m²
  const runoffLs = Math.round(C * intensityCoeff * areaM2 * 10) / 10;
  const riverDist = Math.abs(midX - engRiverCenterX(midZ)) - engRiverHalfWidth(midZ);
  const elev = sampleElevation(midX, midZ);

  let floodRisk: 'low' | 'moderate' | 'high' = 'low';
  if (!isBridge && riverDist < 6.5 && elev < 0.8) {
    floodRisk = 'high';
  } else if (!isBridge && riverDist < 13 && runoffLs > 1.8) {
    floodRisk = 'moderate';
  }
  return { runoffLs, floodRisk };
}

/** Pavement design life estimate (years) from heavy-vehicle ESAL fatigue */
export function computePavementLifeYears(truckVolumePcu: number, type: RoadType): number {
  // Structural number capacity proxy by functional class
  const designEsalBase = type === 'highway' ? 280 : type === 'avenue' ? 160 : 85;
  const fatigueLoad = Math.max(4, truckVolumePcu * 0.65 + (type === 'local' ? 3 : 6));
  const yrs = (designEsalBase / fatigueLoad) * 2.2;
  return Math.round(Math.max(3, Math.min(30, yrs)) * 10) / 10;
}

/** Conflict points count per FHWA intersection safety handbook */
export function computeConflictPoints(legCount: number, control: IntersectionControl): number {
  if (legCount <= 2) return 0;
  if (control === 'roundabout') return Math.max(4, legCount * 2); // 4 legs => 8 conflict pts vs 32!
  if (legCount === 3) return control === 'signal' ? 6 : 9;
  if (legCount === 4) return control === 'signal' ? 18 : 32;
  return control === 'signal' ? 26 : 48;
}

/** Smallest acute angle between any two road legs meeting at a node (flags skew warnings < 55°) */
export function computeMinLegAngleDeg(
  node: RoadNode,
  neighbors: { toNode: RoadNode }[],
): number {
  if (neighbors.length < 2) return 180;
  const angles = neighbors
    .map((n) => Math.atan2(n.toNode.z - node.z, n.toNode.x - node.x))
    .sort((a, b) => a - b);
  let minDeg = 180;
  for (let i = 0; i < angles.length; i++) {
    const a1 = angles[i];
    const a2 = i === angles.length - 1 ? angles[0] + Math.PI * 2 : angles[i + 1];
    const diffDeg = ((a2 - a1) * 180) / Math.PI;
    if (diffDeg < minDeg) minDeg = diffDeg;
  }
  return Math.round(minDeg);
}

/**
 * Simplified HCM / Webster's Intersection Control Delay (seconds/vehicle)
 */
export function computeIntersectionDelaySec(
  enteringVolume: number,
  legCount: number,
  control: IntersectionControl,
  avgCapPerLeg: number,
): number {
  if (legCount <= 2 || enteringVolume <= 0) return 0;
  const totalSatFlow = Math.max(120, avgCapPerLeg * legCount * 0.85);
  const satRatio = Math.min(1.15, enteringVolume / totalSatFlow);

  if (control === 'none') {
    return Math.round((2 + Math.pow(satRatio, 2) * 18) * 10) / 10;
  }
  if (control === 'stop') {
    // All-way stop saturation rises quickly above 0.7
    return Math.round((6.5 + Math.pow(satRatio, 2.6) * 44) * 10) / 10;
  }
  if (control === 'roundabout') {
    // Gap-acceptance curve: far lower delay at light/moderate flow than signals
    return Math.round((4.2 + Math.pow(Math.min(1.05, satRatio * 0.9), 2.2) * 28) * 10) / 10;
  }
  // Signalized intersection: Webster's 2-term formula (C = 70s, green split g/C = 0.44)
  const C = 70;
  const gOverC = 0.44;
  const x = Math.min(0.95, satRatio / (gOverC * 1.9));
  const uniformDelay = (0.5 * C * Math.pow(1 - gOverC, 2)) / Math.max(0.15, 1 - x * gOverC);
  const overflowDelay = satRatio > 0.72 ? Math.pow(satRatio - 0.72, 2) * 185 : 0;
  return Math.round((uniformDelay * 0.75 + overflowDelay) * 10) / 10;
}

/** Auto-select sensible default intersection control if player has not overridden it */
export function resolveIntersectionControl(
  node: RoadNode,
  legCount: number,
  enteringVolume: number,
): IntersectionControl {
  if (node.controlOverride) return node.controlOverride;
  if (legCount <= 2) return 'none';
  if (legCount >= 4 && enteringVolume >= 190) return 'signal';
  if (legCount >= 3 && enteringVolume >= 280) return 'signal';
  return 'stop';
}

interface DirectedAdjEntry {
  to: string;
  edge: RoadEdge;
}

/** Build directed adjacency respecting optional edge.oneWay flags */
function buildDirectedAdjacency(edges: RoadEdge[]): Map<string, DirectedAdjEntry[]> {
  const adj = new Map<string, DirectedAdjEntry[]>();
  for (const e of edges) {
    if (!adj.has(e.from)) adj.set(e.from, []);
    if (!adj.has(e.to)) adj.set(e.to, []);
    const mode = e.oneWay ?? 'both';
    if (mode === 'both' || mode === 'forward') {
      adj.get(e.from)!.push({ to: e.to, edge: e });
    }
    if (mode === 'both' || mode === 'reverse') {
      adj.get(e.to)!.push({ to: e.from, edge: e });
    }
  }
  return adj;
}

/** Directed A* shortest travel-time path using current BPR travel times + node delay penalties */
function findMinTimePath(
  nodeMap: Map<string, RoadNode>,
  adj: Map<string, DirectedAdjEntry[]>,
  startId: string,
  goalId: string,
  edgeTime: Map<string, number>,
  nodeDelay: Map<string, number>,
): string[] | null {
  if (startId === goalId) return [];
  const goal = nodeMap.get(goalId);
  if (!goal || !nodeMap.has(startId)) return null;

  const open = new Set<string>([startId]);
  const cameFrom = new Map<string, { prev: string; edgeId: string }>();
  const gScore = new Map<string, number>([[startId, 0]]);
  const fScore = new Map<string, number>();
  const start = nodeMap.get(startId)!;
  fScore.set(startId, Math.hypot(goal.x - start.x, goal.z - start.z) / 25);

  while (open.size > 0) {
    let curr: string | null = null;
    let bestF = Infinity;
    for (const id of open) {
      const f = fScore.get(id) ?? Infinity;
      if (f < bestF) {
        bestF = f;
        curr = id;
      }
    }
    if (!curr) break;
    if (curr === goalId) {
      const path: string[] = [];
      let cursor = curr;
      while (cameFrom.has(cursor)) {
        const step = cameFrom.get(cursor)!;
        path.push(step.edgeId);
        cursor = step.prev;
      }
      path.reverse();
      return path;
    }
    open.delete(curr);
    const currG = gScore.get(curr) ?? Infinity;
    const neighbors = adj.get(curr) || [];
    for (const { to, edge } of neighbors) {
      const w = (edgeTime.get(edge.id) ?? 1) + (to !== goalId ? (nodeDelay.get(to) ?? 0) * 0.25 : 0);
      const tent = currG + w;
      if (tent < (gScore.get(to) ?? Infinity)) {
        cameFrom.set(to, { prev: curr, edgeId: edge.id });
        gScore.set(to, tent);
        const tn = nodeMap.get(to);
        const h = tn ? Math.hypot(goal.x - tn.x, goal.z - tn.z) / 25 : 0;
        fScore.set(to, tent + h);
        open.add(to);
      }
    }
  }
  return null;
}

interface TripOd {
  fromNode: string;
  toNode: string;
  pcu: number;
  truckPcu: number;
}

/**
 * Multi-iteration Wardrop User Equilibrium traffic assignment via
 * Method of Successive Averages (MSA) with Gravity-Model trip distribution,
 * BPR link travel times, PCE heavy-vehicle weighting, and Webster node delays.
 */
export function runCivilTrafficAssignment(
  nodes: RoadNode[],
  edges: RoadEdge[],
  lots: ZoneLot[],
  buildings: BuildingRecord[],
  demandMultiplier: DemandScenario = 1.0,
): NetworkEngineering {
  const nodeMap = new Map<string, RoadNode>();
  for (const n of nodes) nodeMap.set(n.id, n);
  const edgeMap = new Map<string, RoadEdge>();
  for (const e of edges) edgeMap.set(e.id, e);
  const bldMap = new Map<string, BuildingRecord>();
  for (const b of buildings) bldMap.set(b.id, b);

  // Directed graph respecting one-way streets
  const dirAdj = buildDirectedAdjacency(edges);
  // Undirected adjacency for physical intersection geometry (skew angle, leg count)
  const physAdj = new Map<string, { toNode: RoadNode; edge: RoadEdge }[]>();
  for (const n of nodes) physAdj.set(n.id, []);
  for (const e of edges) {
    const a = nodeMap.get(e.from);
    const b = nodeMap.get(e.to);
    if (!a || !b) continue;
    physAdj.get(e.from)?.push({ toNode: b, edge: e });
    physAdj.get(e.to)?.push({ toNode: a, edge: e });
  }

  // Helper: choose nearest road node attached to a lot's road edge
  const getLotNode = (lot: ZoneLot): string | null => {
    if (!lot.roadEdgeId) return null;
    const e = edgeMap.get(lot.roadEdgeId);
    if (!e) return null;
    const a = nodeMap.get(e.from);
    const b = nodeMap.get(e.to);
    if (!a || !b) return null;
    const da = Math.hypot(lot.x - a.x, lot.z - a.z);
    const db = Math.hypot(lot.x - b.x, lot.z - b.z);
    return da <= db ? a.id : b.id;
  };

  // Build OD demand matrix using a Gravity Model over active residential/commercial/industrial zones
  const gateway = nodes.find((n) => n.isGateway) ?? null;
  const resLots = lots.filter((l) => l.zone === 'residential' && l.buildingId && l.roadEdgeId);
  const jobLots = lots.filter(
    (l) => (l.zone === 'commercial' || l.zone === 'industrial') && l.buildingId && l.roadEdgeId,
  );
  const trips: TripOd[] = [];

  for (const rLot of resLots) {
    const rb = bldMap.get(rLot.buildingId!);
    const origin = getLotNode(rLot);
    if (!rb || !origin) continue;
    const baseTrips = rb.residents * 1.48 * demandMultiplier;

    if (jobLots.length > 0) {
      // Gravity weights W_j = jobs_j / (dist + 10)^1.2
      const weights = jobLots.map((jl) => {
        const jb = bldMap.get(jl.buildingId!);
        const d = Math.hypot(jl.x - rLot.x, jl.z - rLot.z);
        return jb ? jb.jobs / Math.pow(d + 10, 1.15) : 0;
      });
      const wSum = weights.reduce((s, w) => s + w, 0);
      if (wSum > 0) {
        jobLots.forEach((jl, idx) => {
          const share = weights[idx] / wSum;
          if (share < 0.04) return;
          const dest = getLotNode(jl);
          if (!dest || dest === origin) return;
          const pcu = baseTrips * 0.72 * share;
          trips.push({ fromNode: origin, toNode: dest, pcu, truckPcu: pcu * 0.05 });
        });
      }
    }

    if (gateway && gateway.id !== origin) {
      const pcu = baseTrips * 0.34;
      trips.push({ fromNode: origin, toNode: gateway.id, pcu, truckPcu: pcu * 0.04 });
    }
  }

  // Commercial & industrial heavy freight (1 truck = 2.0 PCE per HCM)
  for (const jl of jobLots) {
    const jb = bldMap.get(jl.buildingId!);
    const origin = getLotNode(jl);
    if (!jb || !origin) continue;
    const isInd = jl.zone === 'industrial';
    const rawVehicles = jb.jobs * (isInd ? 1.25 : 0.95) * demandMultiplier;
    const truckShare = isInd ? 0.38 : 0.14;
    const truckPcu = rawVehicles * truckShare * 2.0; // PCE = 2.0
    const pcu = rawVehicles * (1 - truckShare) + truckPcu;
    if (gateway && gateway.id !== origin) {
      trips.push({ fromNode: origin, toNode: gateway.id, pcu: pcu * 0.65, truckPcu: truckPcu * 0.65 });
      trips.push({ fromNode: gateway.id, toNode: origin, pcu: pcu * 0.35, truckPcu: truckPcu * 0.35 });
    }
  }

  // MSA Equilibrium Iterations (6 passes balances competing bridge/avenue routes smoothly)
  const ITERATIONS = 6;
  const volMap = new Map<string, number>();
  const truckMap = new Map<string, number>();
  const edgeTime = new Map<string, number>();
  const nodeDelay = new Map<string, number>();

  for (const e of edges) {
    volMap.set(e.id, 0);
    truckMap.set(e.id, 0);
    edgeTime.set(e.id, computeBprTravelTime(e.length, e.speedLimit, 0, e.capacity, e.type).freeFlowSec);
  }
  for (const n of nodes) nodeDelay.set(n.id, 0);

  for (let iter = 1; iter <= ITERATIONS; iter++) {
    const stepAlpha = 1 / iter;
    const auxVol = new Map<string, number>();
    const auxTruck = new Map<string, number>();
    for (const e of edges) {
      auxVol.set(e.id, 0);
      auxTruck.set(e.id, 0);
    }

    for (const od of trips) {
      const path = findMinTimePath(nodeMap, dirAdj, od.fromNode, od.toNode, edgeTime, nodeDelay);
      if (!path) continue;
      for (const eid of path) {
        auxVol.set(eid, (auxVol.get(eid) ?? 0) + od.pcu);
        auxTruck.set(eid, (auxTruck.get(eid) ?? 0) + od.truckPcu);
      }
    }

    for (const e of edges) {
      const prevV = volMap.get(e.id) ?? 0;
      const prevT = truckMap.get(e.id) ?? 0;
      const nextV = prevV + stepAlpha * ((auxVol.get(e.id) ?? 0) - prevV);
      const nextT = prevT + stepAlpha * ((auxTruck.get(e.id) ?? 0) - prevT);
      volMap.set(e.id, nextV);
      truckMap.set(e.id, nextT);

      const bpr = computeBprTravelTime(e.length, e.speedLimit, nextV, e.capacity, e.type);
      edgeTime.set(e.id, bpr.travelTimeSec);
    }

    // Recompute Webster intersection delays for next equilibrium pass
    for (const n of nodes) {
      const inc = physAdj.get(n.id) || [];
      let enterVol = 0;
      let capSum = 0;
      for (const { edge } of inc) {
        enterVol += (volMap.get(edge.id) ?? 0) * 0.55;
        capSum += edge.capacity;
      }
      const ctrl = resolveIntersectionControl(n, inc.length, enterVol);
      const avgCap = inc.length > 0 ? capSum / inc.length : 120;
      nodeDelay.set(n.id, computeIntersectionDelaySec(enterVol, inc.length, ctrl, avgCap));
    }
  }

  // Finalize per-node engineering metrics
  let conflictPointsTotal = 0;
  let skewIntersections = 0;
  let nodeDelayWeightedSum = 0;
  let nodeVolTotal = 0;
  let bottlenecksCount = 0;

  for (const n of nodes) {
    const inc = physAdj.get(n.id) || [];
    let enteringVolume = 0;
    let capSum = 0;
    for (const { edge } of inc) {
      enteringVolume += (volMap.get(edge.id) ?? 0) * 0.55;
      capSum += edge.capacity;
    }
    enteringVolume = Math.round(enteringVolume);
    const control = resolveIntersectionControl(n, inc.length, enteringVolume);
    const avgCap = inc.length > 0 ? capSum / inc.length : 120;
    const delaySec = computeIntersectionDelaySec(enteringVolume, inc.length, control, avgCap);
    const los = delayToLos(delaySec);
    const conflictPoints = computeConflictPoints(inc.length, control);
    const minAngleDeg = computeMinLegAngleDeg(n, inc);
    const skewWarning = inc.length >= 3 && minAngleDeg < 55;

    const eng: NodeEngineering = {
      control,
      los,
      delaySec,
      conflictPoints,
      minAngleDeg,
      skewWarning,
      enteringVolume,
      legCount: inc.length,
    };
    n.eng = eng;
    conflictPointsTotal += conflictPoints;
    if (skewWarning) skewIntersections++;
    if (inc.length >= 3 && enteringVolume > 0) {
      nodeDelayWeightedSum += delaySec * enteringVolume;
      nodeVolTotal += enteringVolume;
      if (los === 'E' || los === 'F') bottlenecksCount++;
    }
  }

  // Finalize per-edge engineering metrics & network KPIs
  let totalVkt = 0;
  let totalVht = 0;
  let noiseSum = 0;
  let noiseCount = 0;
  let peakRunoffLs = 0;
  let totalCutFillM3 = 0;

  for (const e of edges) {
    const a = nodeMap.get(e.from);
    const b = nodeMap.get(e.to);
    const rawVol = volMap.get(e.id) ?? 0;
    const rawTruck = truckMap.get(e.id) ?? 0;
    const vol = Math.round(rawVol);
    const vc = Math.round((rawVol / Math.max(1, e.capacity)) * 100) / 100;

    e.trafficVolume = vol;
    e.congestion = vc;

    const spec = ROAD_CATALOG[e.type];
    const totalW = spec.width + spec.sidewalkWidth * 2;
    const bpr = computeBprTravelTime(e.length, e.speedLimit, rawVol, e.capacity, e.type);
    const geom = a && b
      ? computeSegmentGeometry(a.x, a.z, b.x, b.z, e.type, e.speedLimit, Boolean(e.isBridge))
      : {
          length: e.length,
          gradePct: 0,
          maxAllowedGradePct: AASHTO_MAX_GRADE[e.type],
          gradeWarning: false,
          cutFillM3: 0,
          ssdMeters: computeStoppingSightDistance(e.speedLimit, 0),
        };
    const truckPct = rawVol > 1 ? Math.round((rawTruck / rawVol) * 100) : 0;
    const noiseDba = computeNoiseDba(rawVol, truckPct, bpr.congestedSpeedKmh);
    const midX = a && b ? (a.x + b.x) * 0.5 : 0;
    const midZ = a && b ? (a.z + b.z) * 0.5 : 0;
    const runoff = computeRationalRunoff(e.length, totalW, midX, midZ, Boolean(e.isBridge));
    const pavementLifeYrs = computePavementLifeYears(rawTruck, e.type);
    const los = vcToLos(vc);

    // Composite safety score (0..100) penalized by steep grade, congestion, skew & noise
    let safetyScore = 96;
    if (geom.gradeWarning) safetyScore -= 18;
    if (vc > 0.85) safetyScore -= Math.min(28, (vc - 0.85) * 45);
    if (a?.eng?.skewWarning || b?.eng?.skewWarning) safetyScore -= 12;
    if (e.oneWay && e.oneWay !== 'both') safetyScore += 5; // reduced head-on/left-turn conflicts
    safetyScore = Math.round(Math.max(18, Math.min(100, safetyScore)));

    const eng: EdgeEngineering = {
      los,
      freeFlowSec: bpr.freeFlowSec,
      travelTimeSec: bpr.travelTimeSec,
      congestedSpeedKmh: bpr.congestedSpeedKmh,
      gradePct: geom.gradePct,
      maxAllowedGradePct: geom.maxAllowedGradePct,
      gradeWarning: geom.gradeWarning,
      cutFillM3: geom.cutFillM3,
      ssdMeters: geom.ssdMeters,
      noiseDba,
      runoffLs: runoff.runoffLs,
      floodRisk: runoff.floodRisk,
      truckPct,
      pavementLifeYrs,
      safetyScore,
    };
    e.eng = eng;

    if (los === 'E' || los === 'F') bottlenecksCount++;
    totalVkt += (rawVol * e.length) / 1000;
    totalVht += (rawVol * bpr.travelTimeSec) / 3600;
    if (rawVol > 0) {
      noiseSum += noiseDba;
      noiseCount++;
    }
    peakRunoffLs += runoff.runoffLs;
    totalCutFillM3 += geom.cutFillM3;
  }

  const avgDelaySec = nodeVolTotal > 0 ? Math.round((nodeDelayWeightedSum / nodeVolTotal) * 10) / 10 : 0;
  // Daily CO2 estimate (kg): rises sharply during low-speed congested stop-and-go conditions
  const avgSpeed = totalVht > 0.01 ? totalVkt / totalVht : 45;
  const co2FactorKgPerVkt = avgSpeed < 20 ? 0.34 : avgSpeed < 35 ? 0.24 : 0.17;
  const co2KgPerDay = Math.round(totalVkt * co2FactorKgPerVkt * 10);

  return {
    networkLos: delayToLos(avgDelaySec),
    avgDelaySec,
    totalVkt: Math.round(totalVkt * 10) / 10,
    totalVht: Math.round(totalVht * 100) / 100,
    co2KgPerDay,
    avgNoiseDba: noiseCount > 0 ? Math.round((noiseSum / noiseCount) * 10) / 10 : 38,
    peakRunoffLs: Math.round(peakRunoffLs * 10) / 10,
    totalCutFillM3: Math.round(totalCutFillM3),
    conflictPointsTotal,
    bottlenecksCount,
    skewIntersections,
    demandMultiplier,
    equilibriumIterations: ITERATIONS,
  };
}

/** Freeze a before-road engineering snapshot for side-by-side Impact Study comparison */
export function createBaselineSnapshot(state: CityState): BaselineSnapshot {
  const eng = state.metrics.engineering;
  return {
    capturedAtLabel: `Day ${state.simulationDay} · ${state.edges.length} segs`,
    roadCount: state.edges.length,
    edgeIds: state.edges.map((e) => e.id),
    networkLos: eng?.networkLos ?? 'A',
    avgDelaySec: eng?.avgDelaySec ?? 0,
    totalVkt: eng?.totalVkt ?? 0,
    totalVht: eng?.totalVht ?? 0,
    co2KgPerDay: eng?.co2KgPerDay ?? 0,
    avgTrafficFlow: state.metrics.avgTrafficFlow,
    conflictPointsTotal: eng?.conflictPointsTotal ?? 0,
    bottlenecksCount: eng?.bottlenecksCount ?? 0,
    treasury: state.treasury,
    stateCopy: JSON.parse(JSON.stringify(state)) as CityState,
  };
}

export interface ImpactReport {
  deltaDelaySec: number;
  deltaVht: number;
  deltaVkt: number;
  deltaCo2Kg: number;
  deltaBottlenecks: number;
  deltaConflicts: number;
  deltaFlow: number;
  braessWarning: boolean;
  verdict: 'improved' | 'neutral' | 'degraded';
  summary: string;
}

/** Compare current network against saved baseline snapshot (detects Braess's Paradox!) */
export function compareAgainstBaseline(baseline: BaselineSnapshot, current: CityState): ImpactReport {
  const eng = current.metrics.engineering;
  const curDelay = eng?.avgDelaySec ?? 0;
  const curVht = eng?.totalVht ?? 0;
  const curVkt = eng?.totalVkt ?? 0;
  const curCo2 = eng?.co2KgPerDay ?? 0;
  const curBottlenecks = eng?.bottlenecksCount ?? 0;
  const curConflicts = eng?.conflictPointsTotal ?? 0;

  const deltaDelaySec = Math.round((curDelay - baseline.avgDelaySec) * 10) / 10;
  const deltaVht = Math.round((curVht - baseline.totalVht) * 100) / 100;
  const deltaVkt = Math.round((curVkt - baseline.totalVkt) * 10) / 10;
  const deltaCo2Kg = Math.round(curCo2 - baseline.co2KgPerDay);
  const deltaBottlenecks = curBottlenecks - baseline.bottlenecksCount;
  const deltaConflicts = curConflicts - baseline.conflictPointsTotal;
  const deltaFlow = current.metrics.avgTrafficFlow - baseline.avgTrafficFlow;

  const addedRoads = current.edges.length > baseline.roadCount;
  // Braess's Paradox: adding a new road segment unexpectedly increased total VHT / delay!
  const braessWarning = addedRoads && (deltaVht > 0.15 || deltaDelaySec > 1.5);

  let verdict: ImpactReport['verdict'] = 'neutral';
  let summary = 'Minimal measurable network shift from baseline.';
  if (braessWarning) {
    verdict = 'degraded';
    summary = 'Braess warning: new capacity shifted traffic onto a tighter bottleneck, raising total delay.';
  } else if (deltaDelaySec < -0.5 || deltaBottlenecks < 0 || deltaVht < -0.1) {
    verdict = 'improved';
    summary = 'Net positive: reduced congestion delay and improved corridor flow.';
  } else if (deltaDelaySec > 0.8 || deltaBottlenecks > 0 || deltaVht > 0.2) {
    verdict = 'degraded';
    summary = 'Congestion worsened: inspect bottleneck intersections or add signal/roundabout control.';
  }

  return {
    deltaDelaySec,
    deltaVht,
    deltaVkt,
    deltaCo2Kg,
    deltaBottlenecks,
    deltaConflicts,
    deltaFlow,
    braessWarning,
    verdict,
    summary,
  };
}
