import { LEVEL_STATS } from './catalog';
import {
  cellId,
  cellToWorld,
  createEmptyMetrics,
  createInitialTiles,
  recomputeSimulation,
} from './simulation';
import type { BuildingRecord, CityState, FacilityKind, FacilityRecord, ZoneLot, ZoneType } from './types';

function makeStarterBase(cityName: string, treasury: number): CityState {
  return {
    schemaVersion: 1,
    cityId: `city_${Date.now()}`,
    cityName,
    tickCount: 0,
    simulationDay: 1,
    treasury,
    taxes: { residential: 9, commercial: 9, industrial: 9 },
    nodes: [
      { id: 'n_gw', x: 0, z: 68, isGateway: true },
      { id: 'n_entry', x: 0, z: 36 },
    ],
    edges: [
      {
        id: 'e_gw',
        from: 'n_gw',
        to: 'n_entry',
        type: 'highway',
        length: 32,
        capacity: 520,
        speedLimit: 90,
        upkeep: 30.4,
        isBridge: false,
        trafficVolume: 0,
        congestion: 0,
        connectedToHighway: true,
      },
    ],
    lots: [],
    buildings: [],
    facilities: [],
    tiles: createInitialTiles(),
    districts: [
      { id: 'd_1', name: 'Harbourview Core', kind: 'Downtown', tileId: 'tile_1_1' },
    ],
    metrics: createEmptyMetrics(),
    progression: {
      stage: 0,
      stageName: 'New Settlement',
      claimedStages: [0],
      nextThresholdPop: 60,
      nextThresholdName: 'Small Village',
    },
    settings: {
      nightMode: false,
      muted: false,
      autosave: true,
      tutorialDismissed: false,
    },
    lastSavedAt: null,
    nextIdCounter: 100,
  };
}

/** Blank valley starting with just the highway entrance and $50,000 */
export function createBlankCity(name = 'New Valley'): CityState {
  const base = makeStarterBase(name, 50000);
  return recomputeSimulation(base, false);
}

/** Living coastal town "Harbourview" with downtown skyline, central park square, bridge, pier & utilities */
export function createStarterCity(): CityState {
  const state = makeStarterBase('Harbourview', 46000);
  let counter = state.nextIdCounter;

  // Well-proportioned street grid (wide west/east blocks so lots sit cleanly inside sidewalks)
  state.nodes.push(
    { id: 'n_c0', x: 0, z: 12 },
    { id: 'n_c1', x: 0, z: -12 },
    { id: 'n_w0', x: -20, z: 12 },
    { id: 'n_w1', x: -20, z: -12 },
    { id: 'n_e0', x: 16, z: 12 },
    { id: 'n_e1', x: 16, z: -12 },
    { id: 'n_bridge_e', x: 42, z: -12 },
    { id: 'n_ind_s', x: 42, z: 12 },
  );

  const addE = (id: string, from: string, to: string, type: 'local' | 'avenue' | 'highway', isBridge = false) => {
    const a = state.nodes.find((n) => n.id === from)!;
    const b = state.nodes.find((n) => n.id === to)!;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const cap = type === 'highway' ? 520 : type === 'avenue' ? 280 : 120;
    const spd = type === 'highway' ? 90 : type === 'avenue' ? 55 : 35;
    const up = type === 'highway' ? 0.95 : type === 'avenue' ? 0.56 : 0.28;
    state.edges.push({
      id,
      from,
      to,
      type,
      length: Math.round(len * 100) / 100,
      capacity: cap,
      speedLimit: spd,
      upkeep: Math.round(len * up * 10) / 10,
      isBridge,
      trafficVolume: 0,
      congestion: 0,
      connectedToHighway: true,
    });
  };

  addE('e_main_1', 'n_entry', 'n_c0', 'avenue');
  addE('e_main_2', 'n_c0', 'n_c1', 'avenue');
  addE('e_s_w', 'n_c0', 'n_w0', 'local');
  addE('e_s_e', 'n_c0', 'n_e0', 'local');
  addE('e_n_w', 'n_c1', 'n_w1', 'local');
  addE('e_n_e', 'n_c1', 'n_e1', 'local');
  addE('e_w_conn', 'n_w0', 'n_w1', 'local');
  addE('e_e_conn', 'n_e0', 'n_e1', 'local');
  // Tied-arch steel bridge spanning the river to East Estuary industrial works
  addE('e_bridge', 'n_e1', 'n_bridge_e', 'avenue', true);
  addE('e_ind_loop', 'n_bridge_e', 'n_ind_s', 'local');

  const placeStarterLot = (cx: number, cz: number, zone: ZoneType, level: 0 | 1 | 2 | 3) => {
    const id = cellId(cx, cz);
    const pos = cellToWorld(cx, cz);
    const lot: ZoneLot = {
      id,
      cx,
      cz,
      x: pos.x,
      z: pos.z,
      zone,
      roadEdgeId: null,
      roadConnected: true,
      facing: 0,
      hasPower: true,
      hasWater: true,
      hasSewage: true,
      landValue: 55,
      pollution: 0,
      serviceScore: 0,
      buildingId: null,
      missingReason: null,
    };
    if (level > 0) {
      const lv = level as 1 | 2 | 3;
      const st = LEVEL_STATS[zone][lv];
      const bld: BuildingRecord = {
        id: `b_${counter++}`,
        lotId: id,
        zone,
        level: lv,
        variant: Math.abs(cx * 3 + cz * 7) % 3,
        x: pos.x,
        z: pos.z,
        facing: 0,
        residents: st.residents,
        jobs: st.jobs,
        powerUse: st.powerUse,
        waterUse: st.waterUse,
        sewageUse: st.sewageUse,
        wasteUse: st.wasteUse,
        taxValue: st.taxBase,
        growthProgress: 0,
        createdAtTick: 0,
      };
      state.buildings.push(bld);
      lot.buildingId = bld.id;
    }
    state.lots.push(lot);
  };

  // World coord formula: x = 4*cx - 70, z = 4*cz - 70
  // West residential neighbourhood — pitched-roof cottages, townhouses & L3 stepped apartment overlooking central square
  placeStarterLot(14, 16, 'residential', 1); // (-14, -6)
  placeStarterLot(15, 16, 'residential', 2); // (-10, -6)
  placeStarterLot(16, 16, 'residential', 2); // (-6, -6)
  placeStarterLot(14, 17, 'residential', 1); // (-14, -2)
  placeStarterLot(16, 17, 'residential', 3); // (-6, -2) stepped apartment beside avenue
  placeStarterLot(14, 18, 'residential', 2); // (-14, 2)
  placeStarterLot(16, 18, 'residential', 2); // (-6, 2)
  placeStarterLot(14, 19, 'residential', 1); // (-14, 6)
  placeStarterLot(15, 19, 'residential', 2); // (-10, 6)
  placeStarterLot(16, 19, 'residential', 1); // (-6, 6)

  // Outer west residential lane (x = -26, cleanly west of road x = -20)
  placeStarterLot(11, 16, 'residential', 1); // (-26, -6)
  placeStarterLot(11, 17, 'residential', 2); // (-26, -2)
  placeStarterLot(11, 18, 'residential', 1); // (-26, 2)
  placeStarterLot(11, 19, 'residential', 0); // zoned empty plot inviting growth

  // North residential cottages facing north street (z = -18)
  placeStarterLot(14, 13, 'residential', 1); // (-14, -18)

  // Downtown commercial skyline corridor (x = +6..+10, z = -6..+6)
  placeStarterLot(19, 16, 'commercial', 2); // (6, -6)
  placeStarterLot(19, 17, 'commercial', 3); // (6, -2) signature glass skyline tower
  placeStarterLot(19, 18, 'commercial', 2); // (6, 2)
  placeStarterLot(19, 19, 'commercial', 1); // (6, 6) boutique cafe
  placeStarterLot(20, 16, 'commercial', 1); // (10, -6)
  placeStarterLot(20, 17, 'commercial', 2); // (10, -2) riverfront mid-rise
  placeStarterLot(20, 18, 'commercial', 1); // (10, 2) harbourfront cafe
  placeStarterLot(20, 19, 'commercial', 0); // corner ready to develop
  placeStarterLot(20, 13, 'commercial', 1); // (10, -18) north harbour shop

  // East Estuary industrial estate across the bridge (x = 46, east of road x = 42)
  placeStarterLot(29, 17, 'industrial', 2); // (46, -2)
  placeStarterLot(29, 18, 'industrial', 1); // (46, 2)
  placeStarterLot(29, 19, 'industrial', 1); // (46, 6)
  placeStarterLot(29, 20, 'industrial', 1); // (46, 10)

  const addFac = (cx: number, cz: number, kind: FacilityKind) => {
    const pos = cellToWorld(cx, cz);
    const f: FacilityRecord = {
      id: `f_${counter++}`,
      kind,
      cx,
      cz,
      x: pos.x,
      z: pos.z,
      facing: 0,
      roadConnected: true,
      efficiency: 1,
      createdAtTick: 0,
    };
    state.facilities.push(f);
  };

  // Civic heart, parks & utility backbone
  addFac(15, 17, 'park');           // (-10, -2) cozy interior courtyard square
  addFac(15, 18, 'park');           // (-10, 2) green promenade linking the block
  addFac(16, 22, 'park');           // (-6, 18) welcoming entry park off the avenue
  addFac(15, 13, 'school');         // (-10, -18) Primary School clock tower
  addFac(19, 13, 'police_station'); // (6, -18) civic safety north of downtown
  addFac(19, 22, 'clinic');         // (6, 18) health clinic along main avenue
  addFac(11, 22, 'wind_turbine');   // (-26, 18) clean power ridge
  addFac(14, 22, 'wind_turbine');   // (-14, 18)
  addFac(15, 22, 'wind_turbine');   // (-10, 18)
  addFac(16, 13, 'water_tower');    // (-6, -18)
  addFac(11, 13, 'water_tower');    // (-26, -18) extra fresh water reserve
  addFac(29, 21, 'sewage_plant');   // (46, 14) industrial side away from homes

  state.districts.push({
    id: 'd_2',
    name: 'East Estuary Works',
    kind: 'Industrial',
    tileId: 'tile_2_1',
  });

  state.nextIdCounter = counter;
  return recomputeSimulation(state, false);
}
