import {
  CELL_SIZE,
  FACILITY_CATALOG,
  LEVEL_STATS,
  MILESTONES,
  ROAD_CATALOG,
  TILE_DEFS,
  TILE_SIZE,
  WORLD_HALF,
  ZONE_CATALOG,
  ZONE_ROAD_RANGE,
} from './catalog';
import { runCivilTrafficAssignment } from './engineering';
import {
  addRoadSegmentToGraph,
  computeHighwayConnectivity,
  dist2D,
  findNearestRoadEdge,
  getNodeMap,
  isPointUnlocked,
  isRiverAt,
  projectPointToSegment,
  pruneOrphanNodes,
  validateRoadPlacement,
} from './roadGraph';
import type {
  ActionResult,
  BuildingRecord,
  CityMetrics,
  CityState,
  DemandScenario,
  District,
  FacilityKind,
  FacilityRecord,
  IntersectionControl,
  MapTile,
  OneWayMode,
  RoadEdge,
  RoadType,
  TaxRates,
  Vec2,
  ZoneLot,
  ZoneType,
} from './types';

export const SAVE_STORAGE_KEY = 'urban_skylines_save_v1';

export function worldToCell(x: number, z: number): { cx: number; cz: number } {
  return {
    cx: Math.floor((x + WORLD_HALF) / CELL_SIZE),
    cz: Math.floor((z + WORLD_HALF) / CELL_SIZE),
  };
}

export function cellToWorld(cx: number, cz: number): Vec2 {
  return {
    x: -WORLD_HALF + cx * CELL_SIZE + CELL_SIZE * 0.5,
    z: -WORLD_HALF + cz * CELL_SIZE + CELL_SIZE * 0.5,
  };
}

export function cellId(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

export function createInitialTiles(): MapTile[] {
  return TILE_DEFS.map((d) => {
    const minX = -WORLD_HALF + d.tx * TILE_SIZE;
    const minZ = -WORLD_HALF + d.tz * TILE_SIZE;
    const maxX = minX + TILE_SIZE;
    const maxZ = minZ + TILE_SIZE;
    return {
      id: `tile_${d.tx}_${d.tz}`,
      tx: d.tx,
      tz: d.tz,
      minX,
      maxX,
      minZ,
      maxZ,
      unlocked: d.defaultUnlocked,
      price: d.price,
      name: d.name,
      hasRiver: d.tx === 2 || d.tx === 1,
      landmark: d.landmark,
    };
  });
}

export function createEmptyMetrics(): CityMetrics {
  return {
    population: 0,
    households: 0,
    availableWorkers: 0,
    employedWorkers: 0,
    unemployedWorkers: 0,
    totalJobs: 0,
    happiness: 72,
    avgLandValue: 40,
    avgTrafficFlow: 100,
    healthCoverage: 0,
    fireCoverage: 0,
    policeCoverage: 0,
    educationCoverage: 0,
    parkCoverage: 0,
    demand: {
      residential: 55,
      commercial: 25,
      industrial: 35,
      reasons: {
        residential: 'New settlement ready for residents',
        commercial: 'Add homes to grow local shops',
        industrial: 'Workshops provide starter jobs',
      },
    },
    economy: {
      incomeResidential: 0,
      incomeCommercial: 0,
      incomeIndustrial: 0,
      totalIncome: 0,
      expenseRoads: 0,
      expenseUtilities: 0,
      expenseServices: 0,
      totalExpenses: 0,
      netBalance: 0,
      budgetStatus: 'healthy',
      suggestion: null,
    },
    utilities: {
      powerSupply: 0,
      powerDemand: 0,
      waterSupply: 0,
      waterDemand: 0,
      sewageSupply: 0,
      sewageDemand: 0,
      wasteSupply: 0,
      wasteDemand: 0,
    },
  };
}

/** Determine whether a cell overlaps any road surface */
export function isCellOnRoad(state: CityState, x: number, z: number): boolean {
  const nodeMap = getNodeMap(state.nodes);
  for (const e of state.edges) {
    const a = nodeMap.get(e.from);
    const b = nodeMap.get(e.to);
    if (!a || !b) continue;
    const spec = ROAD_CATALOG[e.type];
    const p = projectPointToSegment(x, z, a.x, a.z, b.x, b.z);
    if (p.dist < spec.width * 0.5 + spec.sidewalkWidth + 1.15) {
      return true;
    }
  }
  return false;
}

export function isCellOccupiedByFacility(state: CityState, cx: number, cz: number): FacilityRecord | undefined {
  return state.facilities.find((f) => f.cx === cx && f.cz === cz);
}

/** Check if a zoning cell is eligible beside a road */
export function validateZoneCell(
  state: CityState,
  cx: number,
  cz: number,
  zone: ZoneType,
): { valid: boolean; reason?: string; cost: number; facing: number; roadEdgeId: string | null } {
  const maxCells = Math.floor((WORLD_HALF * 2) / CELL_SIZE);
  const cost = ZONE_CATALOG[zone].costPerCell;
  if (cx < 0 || cz < 0 || cx >= maxCells || cz >= maxCells) {
    return { valid: false, reason: 'Outside map boundary', cost, facing: 0, roadEdgeId: null };
  }
  const pos = cellToWorld(cx, cz);
  if (!isPointUnlocked(state, pos.x, pos.z)) {
    return { valid: false, reason: 'Unlock this map tile first', cost, facing: 0, roadEdgeId: null };
  }
  if (isRiverAt(pos.x, pos.z) || isRiverAt(pos.x - 1.5, pos.z) || isRiverAt(pos.x + 1.5, pos.z)) {
    return { valid: false, reason: 'Cannot zone on water', cost, facing: 0, roadEdgeId: null };
  }
  if (isCellOnRoad(state, pos.x, pos.z)) {
    return { valid: false, reason: 'Occupied by road', cost, facing: 0, roadEdgeId: null };
  }
  if (isCellOccupiedByFacility(state, cx, cz)) {
    return { valid: false, reason: 'Occupied by facility', cost, facing: 0, roadEdgeId: null };
  }

  const near = findNearestRoadEdge(state.nodes, state.edges, pos.x, pos.z, ZONE_ROAD_RANGE, true);
  if (!near) {
    return {
      valid: false,
      reason: 'Zone must be beside a local road or avenue',
      cost,
      facing: 0,
      roadEdgeId: null,
    };
  }
  const facing = Math.atan2(near.point.x - pos.x, near.point.z - pos.z);
  const existing = state.lots.find((l) => l.id === cellId(cx, cz));
  if (existing && existing.zone === zone) {
    return { valid: false, reason: 'Already zoned', cost: 0, facing, roadEdgeId: near.edge.id };
  }
  if (state.treasury < cost) {
    return { valid: false, reason: `Insufficient funds ($${cost})`, cost, facing, roadEdgeId: near.edge.id };
  }

  return { valid: true, cost, facing, roadEdgeId: near.edge.id };
}

export function validateFacilityPlacement(
  state: CityState,
  cx: number,
  cz: number,
  kind: FacilityKind,
): { valid: boolean; reason?: string; cost: number; facing: number; roadConnected: boolean } {
  const spec = FACILITY_CATALOG[kind];
  const maxCells = Math.floor((WORLD_HALF * 2) / CELL_SIZE);
  if (cx < 0 || cz < 0 || cx >= maxCells || cz >= maxCells) {
    return { valid: false, reason: 'Outside map boundary', cost: spec.cost, facing: 0, roadConnected: false };
  }
  if (state.progression.stage < spec.unlockStage) {
    return {
      valid: false,
      reason: `Unlocks at Stage ${spec.unlockStage}`,
      cost: spec.cost,
      facing: 0,
      roadConnected: false,
    };
  }
  const pos = cellToWorld(cx, cz);
  if (!isPointUnlocked(state, pos.x, pos.z)) {
    return { valid: false, reason: 'Unlock this map tile first', cost: spec.cost, facing: 0, roadConnected: false };
  }
  if (isRiverAt(pos.x, pos.z) || isRiverAt(pos.x - 1.7, pos.z) || isRiverAt(pos.x + 1.7, pos.z)) {
    return { valid: false, reason: 'Cannot build on river', cost: spec.cost, facing: 0, roadConnected: false };
  }
  if (isCellOnRoad(state, pos.x, pos.z)) {
    return { valid: false, reason: 'Blocked by road', cost: spec.cost, facing: 0, roadConnected: false };
  }
  if (isCellOccupiedByFacility(state, cx, cz)) {
    return { valid: false, reason: 'Space already occupied', cost: spec.cost, facing: 0, roadConnected: false };
  }

  const near = findNearestRoadEdge(state.nodes, state.edges, pos.x, pos.z, ZONE_ROAD_RANGE + 1.5, false);
  const roadConnected = Boolean(near && near.edge.connectedToHighway);
  const facing = near ? Math.atan2(near.point.x - pos.x, near.point.z - pos.z) : 0;

  if (spec.requiresRoad && !near) {
    return { valid: false, reason: 'Must be placed beside a road', cost: spec.cost, facing, roadConnected: false };
  }
  if (state.treasury < spec.cost) {
    return {
      valid: false,
      reason: `Insufficient funds (need $${spec.cost.toLocaleString()})`,
      cost: spec.cost,
      facing,
      roadConnected,
    };
  }

  return { valid: true, cost: spec.cost, facing, roadConnected };
}

/** Recalculate lot road access, utility coverage, land value, pollution, services, traffic, economy, and demand */
export function recomputeSimulation(state: CityState, advanceGrowth = false): CityState {
  const nodes = state.nodes.map((n) => ({ ...n }));
  const edges = state.edges.map((e) => ({ ...e }));
  const lots = state.lots.map((l) => ({ ...l }));
  const buildings = state.buildings.map((b) => ({ ...b }));
  const facilities = state.facilities.map((f) => ({ ...f }));
  let treasury = state.treasury;
  let nextIdCounter = state.nextIdCounter;
  let tickCount = state.tickCount;
  let simulationDay = state.simulationDay;

  if (advanceGrowth) {
    tickCount += 1;
    simulationDay += 1;
  }

  // 1. Road connectivity from highway entrance
  computeHighwayConnectivity(nodes, edges);

  const nodeMap = getNodeMap(nodes);

  // 2. Refresh facility road access
  for (const f of facilities) {
    const near = findNearestRoadEdge(nodes, edges, f.x, f.z, ZONE_ROAD_RANGE + 1.8, false);
    f.roadConnected = near ? near.edge.connectedToHighway : !FACILITY_CATALOG[f.kind].requiresRoad;
    f.efficiency = f.roadConnected || !FACILITY_CATALOG[f.kind].requiresRoad ? 1 : 0.4;
  }

  // 3. Utility totals
  let powerSupply = 0;
  let waterSupply = 0;
  let sewageSupply = 0;
  let wasteSupply = 0;
  let powerDemand = 0;
  let waterDemand = 0;
  let sewageDemand = 0;
  let wasteDemand = 0;

  for (const f of facilities) {
    const spec = FACILITY_CATALOG[f.kind];
    powerSupply += spec.powerSupply * f.efficiency;
    waterSupply += spec.waterSupply * f.efficiency;
    sewageSupply += spec.sewageSupply * f.efficiency;
    wasteSupply += spec.wasteSupply * f.efficiency;
    powerDemand += spec.powerUse;
    waterDemand += spec.waterUse;
  }
  for (const b of buildings) {
    powerDemand += b.powerUse;
    waterDemand += b.waterUse;
    sewageDemand += b.sewageUse;
    wasteDemand += b.wasteUse;
  }

  // 4. Refresh every lot's road connection, utility coverage, land value, pollution & services
  const powerFacilities = facilities.filter((f) => FACILITY_CATALOG[f.kind].powerSupply > 0);
  const waterFacilities = facilities.filter((f) => FACILITY_CATALOG[f.kind].waterSupply > 0);
  const sewageFacilities = facilities.filter((f) => FACILITY_CATALOG[f.kind].sewageSupply > 0);
  const industrialLots = lots.filter((l) => l.zone === 'industrial' && l.buildingId !== null);

  let coveredPowerRatio = powerDemand === 0 ? 1 : Math.min(1, powerSupply / Math.max(1, powerDemand));
  let coveredWaterRatio = waterDemand === 0 ? 1 : Math.min(1, waterSupply / Math.max(1, waterDemand));
  let coveredSewageRatio = sewageDemand === 0 ? 1 : Math.min(1, sewageSupply / Math.max(1, sewageDemand));

  const buildingById = new Map<string, BuildingRecord>();
  for (const b of buildings) buildingById.set(b.id, b);

  for (const lot of lots) {
    const near = findNearestRoadEdge(nodes, edges, lot.x, lot.z, ZONE_ROAD_RANGE, true);
    lot.roadEdgeId = near ? near.edge.id : null;
    lot.roadConnected = Boolean(near && near.edge.connectedToHighway);
    if (near) {
      lot.facing = Math.atan2(near.point.x - lot.x, near.point.z - lot.z);
    }

    // Coverage check: either within facility radius (generous network) + global supply check
    const inPowerRange = powerFacilities.some(
      (f) => dist2D(lot.x, lot.z, f.x, f.z) <= FACILITY_CATALOG[f.kind].radius,
    );
    const inWaterRange = waterFacilities.some(
      (f) => dist2D(lot.x, lot.z, f.x, f.z) <= FACILITY_CATALOG[f.kind].radius,
    );
    const inSewageRange =
      sewageFacilities.length > 0 &&
      sewageFacilities.some((f) => dist2D(lot.x, lot.z, f.x, f.z) <= FACILITY_CATALOG[f.kind].radius + 12);

    lot.hasPower = powerSupply > 0 && (inPowerRange || powerSupply >= powerDemand) && coveredPowerRatio >= 0.72;
    lot.hasWater = waterSupply > 0 && (inWaterRange || waterSupply >= waterDemand) && coveredWaterRatio >= 0.72;
    lot.hasSewage =
      sewageDemand < 18 || (sewageSupply > 0 && (inSewageRange || sewageSupply >= sewageDemand) && coveredSewageRatio >= 0.65);

    // Pollution from nearby industry and sewage plants, mitigated by parks
    let pollution = 0;
    for (const il of industrialLots) {
      const d = dist2D(lot.x, lot.z, il.x, il.z);
      if (d < 20) pollution += (1 - d / 20) * 24;
    }
    for (const f of facilities) {
      const spec = FACILITY_CATALOG[f.kind];
      const d = dist2D(lot.x, lot.z, f.x, f.z);
      if (d < spec.radius) {
        pollution += (1 - d / spec.radius) * spec.pollution;
      }
    }
    lot.pollution = Math.max(0, Math.min(100, Math.round(pollution)));

    // Riverfront bonus + service & park land value
    const riverDist = Math.abs(lot.x - (26 + Math.sin(lot.z * 0.042 + 0.4) * 5.2));
    let landValue = 36 + (riverDist < 16 ? 12 : 0) - lot.pollution * 0.48;
    let serviceScore = 0;
    for (const f of facilities) {
      const spec = FACILITY_CATALOG[f.kind];
      const d = dist2D(lot.x, lot.z, f.x, f.z);
      if (d <= spec.radius) {
        const falloff = 1 - (d / spec.radius) * 0.55;
        landValue += spec.landValueBoost * falloff;
        if (spec.serviceType) {
          serviceScore += 22 * falloff;
        }
      }
    }
    lot.landValue = Math.max(8, Math.min(100, Math.round(landValue)));
    lot.serviceScore = Math.max(0, Math.min(100, Math.round(serviceScore)));
  }

  // 5. Real Civil Engineering Traffic Assignment:
  //    Multi-iteration MSA Wardrop User Equilibrium, Gravity trip distribution,
  //    BPR travel time, PCE heavy trucks, Webster intersection delay, AASHTO SSD & runoff.
  const demandMultiplier: DemandScenario = state.settings.demandMultiplier ?? 1.0;
  const engineeringSummary = runCivilTrafficAssignment(nodes, edges, lots, buildings, demandMultiplier);
  const edgeById = new Map<string, RoadEdge>();
  for (const e of edges) edgeById.set(e.id, e);

  // Subtle roadway noise (Leq dBA > 60) reduces residential tranquility & land value
  for (const lot of lots) {
    if (lot.zone === 'residential' && lot.roadEdgeId) {
      const adjEdge = edgeById.get(lot.roadEdgeId);
      const noise = adjEdge?.eng?.noiseDba ?? 38;
      if (noise > 60) {
        const penalty = Math.round((noise - 60) * 0.65);
        lot.pollution = Math.min(100, lot.pollution + Math.round(penalty * 0.5));
        lot.landValue = Math.max(8, lot.landValue - penalty);
      }
    }
  }

  let congestionSum = 0;
  let activeEdges = 0;
  for (const e of edges) {
    if (e.trafficVolume > 0) {
      congestionSum += Math.min(1, e.congestion);
      activeEdges += 1;
    }
  }
  const avgTrafficFlow =
    activeEdges === 0 ? 100 : Math.max(10, Math.round((1 - congestionSum / activeEdges) * 100));
  const resLots = lots.filter((l) => l.zone === 'residential' && l.buildingId && l.roadEdgeId);

  // 6. Population, jobs & service coverage percentages
  let population = 0;
  let totalJobs = 0;
  for (const b of buildings) {
    population += b.residents;
    totalJobs += b.jobs;
  }
  const households = Math.ceil(population / 3.2);
  const availableWorkers = Math.round(population * 0.62);
  const employedWorkers = Math.min(availableWorkers, totalJobs);
  const unemployedWorkers = Math.max(0, availableWorkers - employedWorkers);

  const calcCoveragePct = (serviceType: 'health' | 'fire' | 'police' | 'education' | 'park'): number => {
    const active = lots.filter((l) => l.buildingId !== null);
    if (active.length === 0) return 0;
    const svcFacilities = facilities.filter((f) => FACILITY_CATALOG[f.kind].serviceType === serviceType);
    if (svcFacilities.length === 0) return 0;
    let covered = 0;
    for (const l of active) {
      if (svcFacilities.some((f) => dist2D(l.x, l.z, f.x, f.z) <= FACILITY_CATALOG[f.kind].radius)) {
        covered += 1;
      }
    }
    return Math.round((covered / active.length) * 100);
  };

  const healthCoverage = calcCoveragePct('health');
  const fireCoverage = calcCoveragePct('fire');
  const policeCoverage = calcCoveragePct('police');
  const educationCoverage = calcCoveragePct('education');
  const parkCoverage = calcCoveragePct('park');

  const avgLandValue =
    lots.length === 0 ? 40 : Math.round(lots.reduce((sum, l) => sum + l.landValue, 0) / lots.length);

  // 7. Happiness formula (simple, transparent inputs)
  const avgTax = (state.taxes.residential + state.taxes.commercial + state.taxes.industrial) / 3;
  const taxPenalty = (avgTax - 9) * 3.2;
  const utilPenalty =
    (coveredPowerRatio < 1 ? 16 : 0) +
    (coveredWaterRatio < 1 ? 16 : 0) +
    (sewageDemand > sewageSupply && sewageDemand >= 18 ? 10 : 0);
  const serviceBonus = (healthCoverage + fireCoverage + policeCoverage + educationCoverage + parkCoverage) / 20;
  const trafficPenalty = (100 - avgTrafficFlow) * 0.25;
  const avgPollution =
    resLots.length === 0 ? 0 : resLots.reduce((s, l) => s + l.pollution, 0) / resLots.length;
  const happiness = Math.max(
    12,
    Math.min(100, Math.round(68 + serviceBonus - taxPenalty - utilPenalty - trafficPenalty - avgPollution * 0.35)),
  );

  // 8. Demand calculation with plain-English explanations
  const jobRatio = totalJobs / Math.max(12, availableWorkers);
  const rDemandRaw =
    38 +
    (jobRatio - 0.8) * 55 +
    (happiness - 55) * 0.6 -
    (state.taxes.residential - 9) * 7 -
    (powerSupply < powerDemand + 4 ? 22 : 0) -
    (waterSupply < waterDemand + 4 ? 22 : 0);
  const cDemandRaw =
    26 +
    (population / 45 - buildings.filter((b) => b.zone === 'commercial').length) * 14 -
    (state.taxes.commercial - 9) * 7 +
    (happiness - 55) * 0.35;
  const iDemandRaw =
    30 +
    (unemployedWorkers > 4 ? unemployedWorkers * 2.5 : (availableWorkers - totalJobs) * 1.8) -
    (state.taxes.industrial - 9) * 6.5;

  const demandRes = Math.max(-100, Math.min(100, Math.round(rDemandRaw)));
  const demandCom = Math.max(-100, Math.min(100, Math.round(cDemandRaw)));
  const demandInd = Math.max(-100, Math.min(100, Math.round(iDemandRaw)));

  const rReason =
    powerSupply < powerDemand + 4
      ? 'Needs more power capacity'
      : waterSupply < waterDemand + 4
        ? 'Needs more water supply'
        : state.taxes.residential >= 13
          ? 'High residential taxes slowing growth'
          : jobRatio > 1.0
            ? 'Strong job openings attracting residents'
            : happiness >= 70
              ? 'Happy city boosting housing demand'
              : 'Add jobs or services to boost demand';

  const cReason =
    state.taxes.commercial >= 13
      ? 'High commercial taxes slowing shops'
      : population < 24
        ? 'Grow residential homes to drive shoppers'
        : demandCom > 25
          ? 'Growing population needs more shops'
          : 'Commercial supply matches current shoppers';

  const iReason =
    state.taxes.industrial >= 13
      ? 'High industrial taxes reducing demand'
      : unemployedWorkers > 6
        ? 'Unemployed workers seeking jobs'
        : demandInd > 20
          ? 'Steady demand for local workshops'
          : 'Balanced job market';

  // 9. Missing reasons & optional building development / upgrade step
  for (const lot of lots) {
    const existingBld = lot.buildingId ? buildingById.get(lot.buildingId) : null;
    if (!lot.roadConnected) {
      lot.missingReason = 'Connect this road to the highway entrance';
      continue;
    }
    if (!lot.hasPower) {
      lot.missingReason = 'Needs electricity (place a Wind Turbine or Solar Array)';
      continue;
    }
    if (!lot.hasWater) {
      lot.missingReason = 'Needs water supply (place a Water Tower)';
      continue;
    }
    if (!lot.hasSewage) {
      lot.missingReason = 'Needs sewage & waste treatment capacity';
      continue;
    }

    const zDemand =
      lot.zone === 'residential' ? demandRes : lot.zone === 'commercial' ? demandCom : demandInd;

    if (!existingBld) {
      if (zDemand < -5) {
        lot.missingReason = `Low ${lot.zone} demand`;
      } else {
        lot.missingReason = null;
        if (advanceGrowth) {
          // Spawn new Level 1 building deterministically
          const chance = 0.28 + Math.max(0, zDemand) * 0.008;
          const seed = Math.abs(Math.sin((lot.cx * 17 + lot.cz * 31 + tickCount * 7) * 1.37));
          if (seed < chance) {
            const st = LEVEL_STATS[lot.zone][1];
            const bld: BuildingRecord = {
              id: `b_${nextIdCounter++}`,
              lotId: lot.id,
              zone: lot.zone,
              level: 1,
              variant: (Math.abs(lot.cx * 3 + lot.cz * 5) % 3),
              x: lot.x,
              z: lot.z,
              facing: lot.facing,
              residents: st.residents,
              jobs: st.jobs,
              powerUse: st.powerUse,
              waterUse: st.waterUse,
              sewageUse: st.sewageUse,
              wasteUse: st.wasteUse,
              taxValue: st.taxBase,
              growthProgress: 0,
              createdAtTick: tickCount,
            };
            buildings.push(bld);
            buildingById.set(bld.id, bld);
            lot.buildingId = bld.id;
          }
        }
      }
    } else if (existingBld.level < 3) {
      const nextLv = (existingBld.level + 1) as 2 | 3;
      const reqLV = LEVEL_STATS[lot.zone][nextLv].minLandValue;
      if (lot.landValue < reqLV) {
        lot.missingReason = `Needs land value ${reqLV}+ (add parks or services)`;
      } else if (zDemand < 5) {
        lot.missingReason = `Needs higher ${lot.zone} demand to upgrade`;
      } else {
        lot.missingReason = null;
        if (advanceGrowth) {
          existingBld.growthProgress += 4 + Math.max(0, zDemand * 0.1) + Math.min(8, (lot.landValue - reqLV) * 0.12);
          if (existingBld.growthProgress >= 100) {
            const st = LEVEL_STATS[lot.zone][nextLv];
            existingBld.level = nextLv;
            existingBld.residents = st.residents;
            existingBld.jobs = st.jobs;
            existingBld.powerUse = st.powerUse;
            existingBld.waterUse = st.waterUse;
            existingBld.sewageUse = st.sewageUse;
            existingBld.wasteUse = st.wasteUse;
            existingBld.taxValue = st.taxBase;
            existingBld.growthProgress = 0;
          }
        }
      }
    } else {
      lot.missingReason = null;
    }
  }

  // 10. Economy calculation
  let incomeResidential = 0;
  let incomeCommercial = 0;
  let incomeIndustrial = 0;
  for (const b of buildings) {
    if (b.zone === 'residential') {
      incomeResidential += b.taxValue * (state.taxes.residential / 9);
    } else if (b.zone === 'commercial') {
      incomeCommercial += b.taxValue * (state.taxes.commercial / 9);
    } else {
      incomeIndustrial += b.taxValue * (state.taxes.industrial / 9);
    }
  }
  incomeResidential = Math.round(incomeResidential);
  incomeCommercial = Math.round(incomeCommercial);
  incomeIndustrial = Math.round(incomeIndustrial);
  const totalIncome = incomeResidential + incomeCommercial + incomeIndustrial;

  const expenseRoads = Math.round(
    edges.reduce((sum, e) => {
      if (!nodeMap.has(e.from) || !nodeMap.has(e.to)) return sum;
      const life = e.eng?.pavementLifeYrs ?? 20;
      const wearMul = life < 10 ? 1.35 : life < 16 ? 1.15 : 1.0;
      return sum + e.upkeep * wearMul;
    }, 0),
  );
  let expenseUtilities = 0;
  let expenseServices = 0;
  for (const f of facilities) {
    const spec = FACILITY_CATALOG[f.kind];
    if (spec.category === 'utility') expenseUtilities += spec.upkeep;
    else expenseServices += spec.upkeep;
  }
  const totalExpenses = expenseRoads + expenseUtilities + expenseServices;
  const netBalance = totalIncome - totalExpenses;

  if (advanceGrowth) {
    treasury = Math.round(treasury + netBalance);
  }

  const budgetStatus: CityMetrics['economy']['budgetStatus'] =
    treasury < 0
      ? 'deficit'
      : netBalance < -100 && treasury < 5000
        ? 'warning'
        : netBalance < 0
          ? 'tight'
          : 'healthy';

  const suggestion =
    budgetStatus === 'deficit'
      ? 'Pause costly upgrades, raise taxes modestly (10–12%), or zone more homes & shops.'
      : budgetStatus === 'warning'
        ? 'Expenses exceed income — expand zoned neighbourhoods or trim unused facilities.'
        : budgetStatus === 'tight'
          ? 'Small deficit — growing your population will bring tax revenue positive.'
          : null;

  // 11. Milestone progression
  const claimedStages = [...state.progression.claimedStages];
  let currentStage = state.progression.stage;
  for (const m of MILESTONES) {
    if (population >= m.popRequired && m.stage > currentStage) {
      currentStage = m.stage;
      if (!claimedStages.includes(m.stage)) {
        claimedStages.push(m.stage);
        treasury += m.grant;
      }
    }
  }
  const stageDef = MILESTONES[currentStage] || MILESTONES[0];
  const nextMilestone = MILESTONES.find((m) => m.stage === currentStage + 1) || null;

  return {
    ...state,
    tickCount,
    simulationDay,
    treasury,
    nodes,
    edges,
    lots,
    buildings,
    facilities,
    nextIdCounter,
    metrics: {
      population,
      households,
      availableWorkers,
      employedWorkers,
      unemployedWorkers,
      totalJobs,
      happiness,
      avgLandValue,
      avgTrafficFlow,
      healthCoverage,
      fireCoverage,
      policeCoverage,
      educationCoverage,
      parkCoverage,
      demand: {
        residential: demandRes,
        commercial: demandCom,
        industrial: demandInd,
        reasons: {
          residential: rReason,
          commercial: cReason,
          industrial: iReason,
        },
      },
      economy: {
        incomeResidential,
        incomeCommercial,
        incomeIndustrial,
        totalIncome,
        expenseRoads,
        expenseUtilities,
        expenseServices,
        totalExpenses,
        netBalance,
        budgetStatus,
        suggestion,
      },
      utilities: {
        powerSupply: Math.round(powerSupply),
        powerDemand: Math.round(powerDemand),
        waterSupply: Math.round(waterSupply),
        waterDemand: Math.round(waterDemand),
        sewageSupply: Math.round(sewageSupply),
        sewageDemand: Math.round(sewageDemand),
        wasteSupply: Math.round(wasteSupply),
        wasteDemand: Math.round(wasteDemand),
      },
      engineering: engineeringSummary,
    },
    progression: {
      stage: currentStage,
      stageName: stageDef.name,
      claimedStages,
      nextThresholdPop: nextMilestone ? nextMilestone.popRequired : null,
      nextThresholdName: nextMilestone ? nextMilestone.name : null,
    },
  };
}

export function applyBuildRoad(
  state: CityState,
  start: Vec2,
  end: Vec2,
  type: RoadType,
): ActionResult {
  const check = validateRoadPlacement(state, start, end, type);
  if (!check.valid) {
    return { ok: false, message: check.reason || 'Invalid road placement', state };
  }
  const { nodes, edges, nextIdCounter, createdEdgeIds } = addRoadSegmentToGraph(state, start, end, type);
  if (createdEdgeIds.length === 0) {
    return { ok: false, message: 'Road already connects these points', state };
  }
  const next = recomputeSimulation(
    {
      ...state,
      treasury: state.treasury - check.cost,
      nodes,
      edges,
      nextIdCounter,
    },
    false,
  );
  return {
    ok: true,
    message: `Built ${check.isBridge ? 'bridge' : ROAD_CATALOG[type].label.toLowerCase()} ($${check.cost.toLocaleString()})`,
    warning: check.gradeWarning
      ? `Steep grade (${check.gradePct}% > AASHTO max ${check.maxAllowedGradePct}%)`
      : undefined,
    state: next,
    createdId: createdEdgeIds[0],
  };
}

export function applyUpgradeRoad(state: CityState, edgeId: string, newType: RoadType): ActionResult {
  const edge = state.edges.find((e) => e.id === edgeId);
  if (!edge) return { ok: false, message: 'Road not found', state };
  if (edge.type === newType) return { ok: false, message: 'Already this road type', state };
  const newSpec = ROAD_CATALOG[newType];
  if (state.progression.stage < newSpec.unlockStage) {
    return { ok: false, message: `Unlocks at Stage ${newSpec.unlockStage}`, state };
  }
  const cost = Math.max(
    60,
    Math.round(edge.length * Math.max(8, newSpec.costPerMeter - ROAD_CATALOG[edge.type].costPerMeter * 0.5)),
  );
  if (state.treasury < cost) {
    return { ok: false, message: `Need $${cost.toLocaleString()} to upgrade`, state };
  }
  const edges = state.edges.map((e) =>
    e.id === edgeId
      ? {
          ...e,
          type: newType,
          capacity: newSpec.capacity,
          speedLimit: newSpec.speedLimit,
          upkeep: Math.round(e.length * newSpec.upkeepPerMeter * 10) / 10,
        }
      : e,
  );
  const next = recomputeSimulation({ ...state, treasury: state.treasury - cost, edges }, false);
  return { ok: true, message: `Upgraded to ${newSpec.label} ($${cost})`, state: next };
}

export function applyDeleteRoad(state: CityState, edgeId: string): ActionResult {
  const edge = state.edges.find((e) => e.id === edgeId);
  if (!edge) return { ok: false, message: 'Road not found', state };
  const nodeMap = getNodeMap(state.nodes);
  const a = nodeMap.get(edge.from);
  const b = nodeMap.get(edge.to);
  if ((a?.isGateway || b?.isGateway) && edge.type === 'highway') {
    return { ok: false, message: 'Cannot remove the main highway entrance', state };
  }
  const refund = Math.round(edge.length * ROAD_CATALOG[edge.type].costPerMeter * 0.35);
  const remainingEdges = state.edges.filter((e) => e.id !== edgeId);
  const remainingNodes = pruneOrphanNodes(state.nodes, remainingEdges);
  const next = recomputeSimulation(
    {
      ...state,
      treasury: state.treasury + refund,
      nodes: remainingNodes,
      edges: remainingEdges,
    },
    false,
  );
  const disconnectedCount = next.lots.filter((l) => !l.roadConnected).length;
  return {
    ok: true,
    message: `Removed road (+$${refund} salvage)`,
    warning:
      disconnectedCount > 0 ? `${disconnectedCount} zoned lot(s) lost road access` : undefined,
    state: next,
  };
}

export function applyPaintZone(state: CityState, cx: number, cz: number, zone: ZoneType): ActionResult {
  const check = validateZoneCell(state, cx, cz, zone);
  if (!check.valid) {
    return { ok: false, message: check.reason || 'Invalid zone cell', state };
  }
  const id = cellId(cx, cz);
  const pos = cellToWorld(cx, cz);
  const lots = state.lots.map((l) => ({ ...l }));
  let buildings = state.buildings.map((b) => ({ ...b }));
  const existingIdx = lots.findIndex((l) => l.id === id);

  if (existingIdx !== -1) {
    const oldLot = lots[existingIdx];
    if (oldLot.buildingId) {
      buildings = buildings.filter((b) => b.id !== oldLot.buildingId);
    }
    lots[existingIdx] = {
      ...oldLot,
      zone,
      buildingId: null,
      facing: check.facing,
      roadEdgeId: check.roadEdgeId,
    };
  } else {
    lots.push({
      id,
      cx,
      cz,
      x: pos.x,
      z: pos.z,
      zone,
      roadEdgeId: check.roadEdgeId,
      roadConnected: true,
      facing: check.facing,
      hasPower: false,
      hasWater: false,
      hasSewage: false,
      landValue: 40,
      pollution: 0,
      serviceScore: 0,
      buildingId: null,
      missingReason: null,
    });
  }

  const next = recomputeSimulation(
    {
      ...state,
      treasury: state.treasury - check.cost,
      lots,
      buildings,
    },
    false,
  );
  return {
    ok: true,
    message: `Zoned ${ZONE_CATALOG[zone].label} ($${check.cost})`,
    state: next,
    createdId: id,
  };
}

export function applyEraseZone(state: CityState, cx: number, cz: number): ActionResult {
  const id = cellId(cx, cz);
  const lot = state.lots.find((l) => l.id === id);
  if (!lot) return { ok: false, message: 'No zone here', state };
  const lots = state.lots.filter((l) => l.id !== id);
  const buildings = lot.buildingId
    ? state.buildings.filter((b) => b.id !== lot.buildingId)
    : state.buildings;
  const next = recomputeSimulation({ ...state, lots, buildings }, false);
  return { ok: true, message: lot.buildingId ? 'Demolished building & cleared zone' : 'Cleared zone', state: next };
}

export function applyPlaceFacility(state: CityState, cx: number, cz: number, kind: FacilityKind): ActionResult {
  const check = validateFacilityPlacement(state, cx, cz, kind);
  if (!check.valid) {
    return { ok: false, message: check.reason || 'Invalid placement', state };
  }
  const pos = cellToWorld(cx, cz);
  const id = `f_${state.nextIdCounter}`;
  // Clear any zone lot underneath the new facility
  const lotId = cellId(cx, cz);
  const oldLot = state.lots.find((l) => l.id === lotId);
  const lots = state.lots.filter((l) => l.id !== lotId);
  const buildings = oldLot?.buildingId
    ? state.buildings.filter((b) => b.id !== oldLot.buildingId)
    : state.buildings;

  const facilities: FacilityRecord[] = [
    ...state.facilities,
    {
      id,
      kind,
      cx,
      cz,
      x: pos.x,
      z: pos.z,
      facing: check.facing,
      roadConnected: check.roadConnected,
      efficiency: 1,
      createdAtTick: state.tickCount,
    },
  ];
  const next = recomputeSimulation(
    {
      ...state,
      treasury: state.treasury - check.cost,
      lots,
      buildings,
      facilities,
      nextIdCounter: state.nextIdCounter + 1,
    },
    false,
  );
  return {
    ok: true,
    message: `Built ${FACILITY_CATALOG[kind].label} ($${check.cost.toLocaleString()})`,
    state: next,
    createdId: id,
  };
}

export function applyDeleteFacility(state: CityState, facilityId: string): ActionResult {
  const f = state.facilities.find((item) => item.id === facilityId);
  if (!f) return { ok: false, message: 'Facility not found', state };
  const refund = Math.round(FACILITY_CATALOG[f.kind].cost * 0.4);
  const facilities = state.facilities.filter((item) => item.id !== facilityId);
  const next = recomputeSimulation(
    { ...state, treasury: state.treasury + refund, facilities },
    false,
  );
  return {
    ok: true,
    message: `Removed ${FACILITY_CATALOG[f.kind].label} (+$${refund})`,
    state: next,
  };
}

export function applySetTaxRates(state: CityState, taxes: Partial<TaxRates>): CityState {
  const clamp = (v: number) => Math.max(5, Math.min(18, Math.round(v)));
  const merged: TaxRates = {
    residential: taxes.residential !== undefined ? clamp(taxes.residential) : state.taxes.residential,
    commercial: taxes.commercial !== undefined ? clamp(taxes.commercial) : state.taxes.commercial,
    industrial: taxes.industrial !== undefined ? clamp(taxes.industrial) : state.taxes.industrial,
  };
  return recomputeSimulation({ ...state, taxes: merged }, false);
}

export function applyUnlockTile(state: CityState, tileId: string): ActionResult {
  const tile = state.tiles.find((t) => t.id === tileId);
  if (!tile) return { ok: false, message: 'Tile not found', state };
  if (tile.unlocked) return { ok: false, message: 'Tile already owned', state };
  const discount = state.progression.stage >= 3 ? 0.85 : 1;
  const price = Math.round(tile.price * discount);
  if (state.treasury < price) {
    return { ok: false, message: `Need $${price.toLocaleString()} to unlock ${tile.name}`, state };
  }
  const tiles = state.tiles.map((t) => (t.id === tileId ? { ...t, unlocked: true } : t));
  return {
    ok: true,
    message: `Unlocked ${tile.name} ($${price.toLocaleString()})`,
    state: { ...state, treasury: state.treasury - price, tiles },
  };
}

export function applyAddDistrict(
  state: CityState,
  name: string,
  kind: District['kind'],
  tileId: string,
): ActionResult {
  const trimmed = name.trim().slice(0, 28);
  if (!trimmed) return { ok: false, message: 'Enter a district name', state };
  const district: District = {
    id: `d_${state.nextIdCounter}`,
    name: trimmed,
    kind,
    tileId,
  };
  return {
    ok: true,
    message: `Created district "${trimmed}"`,
    state: {
      ...state,
      districts: [...state.districts, district],
      nextIdCounter: state.nextIdCounter + 1,
    },
  };
}

export function applyRenameDistrict(state: CityState, districtId: string, name: string): CityState {
  const trimmed = name.trim().slice(0, 28);
  if (!trimmed) return state;
  return {
    ...state,
    districts: state.districts.map((d) => (d.id === districtId ? { ...d, name: trimmed } : d)),
  };
}

/** Toggle road edge one-way flow (two-way / forward / reverse) and re-run equilibrium assignment */
export function applySetRoadOneWay(
  state: CityState,
  edgeId: string,
  oneWay: OneWayMode,
): ActionResult {
  const edge = state.edges.find((e) => e.id === edgeId);
  if (!edge) return { ok: false, message: 'Road not found', state };
  const edges = state.edges.map((e) => (e.id === edgeId ? { ...e, oneWay } : e));
  const next = recomputeSimulation({ ...state, edges }, false);
  const label = oneWay === 'both' ? 'Two-way' : oneWay === 'forward' ? 'One-way (A→B)' : 'One-way (B→A)';
  return { ok: true, message: `Set road to ${label}`, state: next };
}

/** Tune road posted speed limit (affects free-flow time, AASHTO SSD, BPR curve & noise dBA) */
export function applySetRoadSpeedLimit(
  state: CityState,
  edgeId: string,
  speedLimit: number,
): ActionResult {
  const edge = state.edges.find((e) => e.id === edgeId);
  if (!edge) return { ok: false, message: 'Road not found', state };
  const clamped = Math.max(25, Math.min(110, Math.round(speedLimit)));
  const edges = state.edges.map((e) => (e.id === edgeId ? { ...e, speedLimit: clamped } : e));
  const next = recomputeSimulation({ ...state, edges }, false);
  return { ok: true, message: `Speed limit set to ${clamped} km/h`, state: next };
}

/** Change intersection control (stop / signal / roundabout) with realistic retrofit cost */
export function applySetIntersectionControl(
  state: CityState,
  nodeId: string,
  control: IntersectionControl,
): ActionResult {
  const node = state.nodes.find((n) => n.id === nodeId);
  if (!node) return { ok: false, message: 'Intersection not found', state };
  const current = node.eng?.control ?? 'stop';
  if (current === control) return { ok: false, message: `Already set to ${control}`, state };
  const cost = control === 'roundabout' ? 1400 : control === 'signal' ? 800 : 120;
  if (state.treasury < cost) {
    return { ok: false, message: `Need $${cost.toLocaleString()} for ${control} retrofit`, state };
  }
  const nodes = state.nodes.map((n) =>
    n.id === nodeId ? { ...n, controlOverride: control } : n,
  );
  const next = recomputeSimulation({ ...state, treasury: state.treasury - cost, nodes }, false);
  const label =
    control === 'roundabout'
      ? 'Roundabout'
      : control === 'signal'
        ? 'Traffic Signal'
        : 'All-Way Stop';
  return { ok: true, message: `Converted junction to ${label} ($${cost.toLocaleString()})`, state: next };
}

/** Run peak-hour / future-growth demand stress test across the road network */
export function applySetDemandMultiplier(state: CityState, mult: DemandScenario): CityState {
  return recomputeSimulation(
    {
      ...state,
      settings: { ...state.settings, demandMultiplier: mult },
    },
    false,
  );
}

/** Validate and migrate persisted CityState JSON */
export function validateLoadedCity(raw: unknown): CityState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (obj.schemaVersion !== 1) return null;
  if (typeof obj.cityName !== 'string' || typeof obj.treasury !== 'number') return null;
  if (!Array.isArray(obj.nodes) || !Array.isArray(obj.edges) || !Array.isArray(obj.lots)) return null;
  if (!Array.isArray(obj.buildings) || !Array.isArray(obj.facilities) || !Array.isArray(obj.tiles)) {
    return null;
  }
  try {
    const candidate = obj as unknown as CityState;
    return recomputeSimulation(
      {
        ...candidate,
        districts: Array.isArray(candidate.districts) ? candidate.districts : [],
        taxes: candidate.taxes || { residential: 9, commercial: 9, industrial: 9 },
        settings: candidate.settings || {
          nightMode: false,
          muted: false,
          autosave: true,
          tutorialDismissed: false,
        },
        progression: candidate.progression || {
          stage: 0,
          stageName: 'New Settlement',
          claimedStages: [0],
          nextThresholdPop: 60,
          nextThresholdName: 'Small Village',
        },
      },
      false,
    );
  } catch {
    return null;
  }
}

export function saveCityToStorage(state: CityState): { ok: boolean; savedAt: string | null; error?: string } {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ok: false, savedAt: null, error: 'Storage unavailable' };
    }
    const savedAt = new Date().toISOString();
    const payload: CityState = { ...state, lastSavedAt: savedAt };
    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
    return { ok: true, savedAt };
  } catch (err) {
    return {
      ok: false,
      savedAt: null,
      error: err instanceof Error ? err.message : 'Save failed',
    };
  }
}

export function loadCityFromStorage(): CityState | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return null;
    return validateLoadedCity(JSON.parse(raw));
  } catch {
    return null;
  }
}
