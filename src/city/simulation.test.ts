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
  applyBuildRoad,
  applyDeleteRoad,
  applyPaintZone,
  applyPlaceFacility,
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
