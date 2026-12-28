import test from 'node:test';
import assert from 'node:assert/strict';
import { createBlankCity, createStarterCity } from './presets';
import {
  addRoadSegmentToGraph,
  computeHighwayConnectivity,
  findShortestRoadPath,
  buildAdjacency,
  snapWorldPoint,
  validateRoadPlacement,
} from './roadGraph';
import {
  compareAgainstBaseline,
  computeBprTravelTime,
  computeConflictPoints,
  computeNoiseDba,
  computeSegmentGeometry,
  computeStoppingSightDistance,
  createBaselineSnapshot,
  vcToLos,
} from './engineering';
import {
  applyBuildRoad,
  applyDeleteRoad,
  applyPaintZone,
  applyPlaceFacility,
  applySetDemandMultiplier,
  applySetIntersectionControl,
  applySetRoadOneWay,
  applySetRoadSpeedLimit,
  applySetTaxRates,
  applyUnlockTile,
  applyUpgradeRoad,
  cellToWorld,
  recomputeSimulation,
  validateLoadedCity,
  worldToCell,
} from './simulation';

test('worldToCell and cellToWorld round-trip accurately', () => {
  const cell = worldToCell(10, -14);
  const pos = cellToWorld(cell.cx, cell.cz);
  const cell2 = worldToCell(pos.x, pos.z);
  assert.equal(cell.cx, cell2.cx);
  assert.equal(cell.cz, cell2.cz);
});

test('starter city is connected, populated, and has valid metrics', () => {
  const city = createStarterCity();
  assert.ok(city.metrics.population >= 60, 'starter population should be >= 60');
  assert.ok(city.metrics.totalJobs > 0, 'starter city should have jobs');
  assert.ok(city.metrics.utilities.powerSupply > city.metrics.utilities.powerDemand, 'starter power should meet demand');
  assert.ok(city.metrics.utilities.waterSupply > city.metrics.utilities.waterDemand, 'starter water should meet demand');
  assert.ok(city.edges.every((e) => e.connectedToHighway), 'all starter roads should connect to highway');
});

test('road snapping reuses existing endpoints without duplicating nodes', () => {
  const city = createBlankCity();
  const entry = city.nodes.find((n) => n.id === 'n_entry')!;
  const snap = snapWorldPoint(city.nodes, city.edges, entry.x + 1.1, entry.z - 0.8);
  assert.equal(snap.isSnapped, true);
  assert.equal(snap.snappedNodeId, entry.id);

  const built = applyBuildRoad(city, { x: snap.x, z: snap.z }, { x: 12, z: 36 }, 'local');
  assert.equal(built.ok, true);
  assert.equal(built.state.nodes.length, city.nodes.length + 1);
  assert.equal(built.state.edges.length, city.edges.length + 1);
});

test('crossing roads automatically split edges to form a 4-way junction', () => {
  let city = createBlankCity();
  const r1 = applyBuildRoad(city, { x: -16, z: 20 }, { x: 16, z: 20 }, 'local');
  assert.equal(r1.ok, true);
  city = r1.state;
  const r2 = applyBuildRoad(city, { x: 0, z: 36 }, { x: 0, z: 4 }, 'local');
  assert.equal(r2.ok, true);
  city = r2.state;
  const junction = city.nodes.find((n) => Math.abs(n.x - 0) < 0.5 && Math.abs(n.z - 20) < 0.5);
  assert.ok(junction, 'intersection node should be created at (0, 20)');
  assert.equal(city.edges.filter((e) => e.from === junction!.id || e.to === junction!.id).length, 4);
});

test('invalid road placement fails without spending treasury', () => {
  const city = createBlankCity();
  const before = city.treasury;
  const check = validateRoadPlacement(city, { x: 0, z: 36 }, { x: 2, z: 36 }, 'local');
  assert.equal(check.valid, false);
  const res = applyBuildRoad(city, { x: 0, z: 36 }, { x: 2, z: 36 }, 'local');
  assert.equal(res.ok, false);
  assert.equal(res.state.treasury, before);
});

test('A* routing finds connected path and congestion responds to road graph changes', () => {
  const city = createStarterCity();
  const adj = buildAdjacency(city.edges);
  const path = findShortestRoadPath(city.nodes, adj, 'n_w0', 'n_bridge_e');
  assert.ok(path && path.length > 0, 'should find route from west neighbourhood across bridge');
  assert.ok(city.edges.some((e) => e.trafficVolume > 0), 'traffic simulation should assign volume');

  const edge = city.edges.find((e) => e.id === 'e_main_1')!;
  const upgraded = applyUpgradeRoad(city, edge.id, 'highway');
  assert.equal(upgraded.ok, true);
  const nextEdge = upgraded.state.edges.find((e) => e.id === edge.id)!;
  assert.ok(nextEdge.capacity > edge.capacity, 'upgraded highway should increase capacity');
});

test('zoning, utility requirements, and building growth loop', () => {
  let city = createBlankCity();
  const r = applyBuildRoad(city, { x: 0, z: 36 }, { x: 0, z: 12 }, 'local');
  assert.equal(r.ok, true);
  city = r.state;

  // Zone beside the road at world x=4, z=20
  const cell = worldToCell(4, 20);
  const zRes = applyPaintZone(city, cell.cx, cell.cz, 'residential');
  assert.equal(zRes.ok, true);
  city = zRes.state;

  const lot = city.lots[0];
  assert.equal(lot.hasPower, false);
  assert.ok(lot.missingReason?.includes('electricity'), 'lot without power should explain why');

  // Add power & water facilities
  const windCell = worldToCell(-8, 20);
  const waterCell = worldToCell(-8, 28);
  city = applyPlaceFacility(city, windCell.cx, windCell.cz, 'wind_turbine').state;
  city = applyPlaceFacility(city, waterCell.cx, waterCell.cz, 'water_tower').state;

  const readyLot = city.lots[0];
  assert.equal(readyLot.hasPower, true);
  assert.equal(readyLot.hasWater, true);

  // Run several simulation ticks until a building develops
  for (let i = 0; i < 20; i++) {
    city = recomputeSimulation(city, true);
  }
  assert.ok(city.buildings.length >= 1, 'zoned lot with road, power, and water should develop a building');
  assert.ok(city.metrics.population > 0, 'developed building should increase population');
});

test('taxes affect net income and save validation round-trips cleanly', () => {
  let city = createStarterCity();
  const lowTax = applySetTaxRates(city, { residential: 6, commercial: 6, industrial: 6 });
  const highTax = applySetTaxRates(city, { residential: 14, commercial: 14, industrial: 14 });
  assert.ok(highTax.metrics.economy.totalIncome > lowTax.metrics.economy.totalIncome);
  assert.ok(highTax.metrics.happiness < lowTax.metrics.happiness);

  const json = JSON.parse(JSON.stringify(city));
  const restored = validateLoadedCity(json);
  assert.ok(restored);
  assert.equal(restored!.cityName, city.cityName);
  assert.equal(restored!.nodes.length, city.nodes.length);
  assert.equal(restored!.buildings.length, city.buildings.length);

  assert.equal(validateLoadedCity({ bad: true }), null);
});

test('deleting a road prunes orphans and unlocking a tile enables building', () => {
  let city = createBlankCity();
  city = applyBuildRoad(city, { x: 0, z: 36 }, { x: -16, z: 36 }, 'local').state;
  const edge = city.edges.find((e) => e.id !== 'e_gw')!;
  const del = applyDeleteRoad(city, edge.id);
  assert.equal(del.ok, true);
  assert.equal(del.state.edges.length, 1);

  const lockedTile = city.tiles.find((t) => !t.unlocked && t.price <= city.treasury)!;
  const unlock = applyUnlockTile(city, lockedTile.id);
  assert.equal(unlock.ok, true);
  assert.equal(unlock.state.tiles.find((t) => t.id === lockedTile.id)!.unlocked, true);

  // Sanity check standalone connectivity helper
  const g = addRoadSegmentToGraph(createBlankCity(), { x: -30, z: -30 }, { x: -18, z: -30 }, 'local');
  computeHighwayConnectivity(g.nodes, g.edges);
  const isolated = g.edges.find((e) => e.id !== 'e_gw')!;
  assert.equal(isolated.connectedToHighway, false);
});

test('BPR travel time increases monotonically with volume-to-capacity and LOS matches thresholds', () => {
  const free = computeBprTravelTime(100, 50, 0, 200, 'avenue');
  const mod = computeBprTravelTime(100, 50, 150, 200, 'avenue');
  const sat = computeBprTravelTime(100, 50, 240, 200, 'avenue');

  assert.ok(mod.travelTimeSec > free.travelTimeSec);
  assert.ok(sat.travelTimeSec > mod.travelTimeSec);
  assert.ok(sat.congestedSpeedKmh < mod.congestedSpeedKmh);
  assert.equal(vcToLos(0.25), 'A');
  assert.equal(vcToLos(0.65), 'C');
  assert.equal(vcToLos(0.95), 'E');
  assert.equal(vcToLos(1.15), 'F');
});

test('AASHTO stopping sight distance and grade warnings respond to speed and terrain elevation', () => {
  const ssd50Flat = computeStoppingSightDistance(50, 0);
  const ssd50Steep = computeStoppingSightDistance(50, 8);
  const ssd90Flat = computeStoppingSightDistance(90, 0);

  assert.ok(ssd50Steep > ssd50Flat, 'downhill grade must increase SSD');
  assert.ok(ssd90Flat > ssd50Steep, 'higher speed must increase SSD');

  const flatGeom = computeSegmentGeometry(-10, 10, 10, 10, 'local', 50, false);
  assert.equal(flatGeom.gradeWarning, false);
  assert.equal(flatGeom.gradePct, 0);

  // Steep outer hill region beyond WORLD_HALF
  const hillGeom = computeSegmentGeometry(85, 85, 118, 118, 'highway', 90, false);
  assert.ok(hillGeom.cutFillM3 > 0, 'hillside alignment should estimate earthwork cut/fill');
});

test('roundabout retrofit cuts 4-way conflict points from 32 to 8 and updates intersection control', () => {
  assert.equal(computeConflictPoints(4, 'stop'), 32);
  assert.equal(computeConflictPoints(4, 'signal'), 18);
  assert.equal(computeConflictPoints(4, 'roundabout'), 8);

  let city = createBlankCity();
  city = applyBuildRoad(city, { x: -16, z: 20 }, { x: 16, z: 20 }, 'local').state;
  city = applyBuildRoad(city, { x: 0, z: 36 }, { x: 0, z: 4 }, 'local').state;
  const junction = city.nodes.find((n) => Math.abs(n.x) < 0.5 && Math.abs(n.z - 20) < 0.5)!;
  assert.ok(junction, '4-way junction should exist');

  const beforeConflicts = city.metrics.engineering!.conflictPointsTotal;
  const retrofit = applySetIntersectionControl(city, junction.id, 'roundabout');
  assert.equal(retrofit.ok, true);
  const afterNode = retrofit.state.nodes.find((n) => n.id === junction.id)!;
  assert.equal(afterNode.eng?.control, 'roundabout');
  assert.equal(afterNode.eng?.conflictPoints, 8);
  assert.ok(retrofit.state.metrics.engineering!.conflictPointsTotal < beforeConflicts);
});

test('one-way conversion and speed limits affect equilibrium flow, noise, and SSD', () => {
  const starter = createStarterCity();
  const target = starter.edges.find((e) => e.id === 'e_main_1')!;
  const origNoise = computeNoiseDba(target.trafficVolume, 15, 50);
  const fastNoise = computeNoiseDba(target.trafficVolume, 15, 90);
  assert.ok(fastNoise > origNoise, 'higher speed should raise roadway noise dBA');

  const oneWayRes = applySetRoadOneWay(starter, target.id, 'forward');
  assert.equal(oneWayRes.ok, true);
  assert.equal(oneWayRes.state.edges.find((e) => e.id === target.id)!.oneWay, 'forward');

  const spdRes = applySetRoadSpeedLimit(oneWayRes.state, target.id, 90);
  assert.equal(spdRes.ok, true);
  const updated = spdRes.state.edges.find((e) => e.id === target.id)!;
  assert.equal(updated.speedLimit, 90);
  assert.ok(updated.eng!.ssdMeters > target.eng!.ssdMeters, 'raising speed limit must raise SSD');
});

test('demand stress test scales VKT/delay and baseline comparison reports deltas', () => {
  const baseCity = createStarterCity();
  const snapshot = createBaselineSnapshot(baseCity);

  const stressed = applySetDemandMultiplier(baseCity, 1.6);
  assert.ok(
    stressed.metrics.engineering!.totalVkt > baseCity.metrics.engineering!.totalVkt,
    '1.6x demand should increase total VKT',
  );
  assert.ok(
    stressed.metrics.engineering!.totalVht > baseCity.metrics.engineering!.totalVht,
    '1.6x demand should increase total VHT',
  );

  const report = compareAgainstBaseline(snapshot, stressed);
  assert.ok(report.deltaVkt > 0);
  assert.ok(report.deltaVht > 0);
  assert.equal(report.braessWarning, false, 'no road added so Braess warning should be false');
});

