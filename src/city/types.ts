export type ZoneType = 'residential' | 'commercial' | 'industrial';
export type RoadType = 'local' | 'avenue' | 'highway';
export type LosGrade = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
export type IntersectionControl = 'none' | 'stop' | 'signal' | 'roundabout';
export type OneWayMode = 'both' | 'forward' | 'reverse';
export type DemandScenario = 1.0 | 1.3 | 1.6;

export type FacilityKind =
  | 'wind_turbine'
  | 'solar_plant'
  | 'water_tower'
  | 'sewage_plant'
  | 'clinic'
  | 'fire_station'
  | 'police_station'
  | 'school'
  | 'park';

export type ToolId =
  | 'inspect'
  | 'bulldoze'
  | 'road_local'
  | 'road_avenue'
  | 'road_highway'
  | 'zone_residential'
  | 'zone_commercial'
  | 'zone_industrial'
  | 'zone_erase'
  | `place_${FacilityKind}`;

export type OverlayId =
  | 'none'
  | 'power'
  | 'water'
  | 'traffic'
  | 'land_value'
  | 'services'
  | 'graph'
  | 'noise'
  | 'safety'
  | 'drainage';

export type GameMode = 'title' | 'playing' | 'paused';
export type SimSpeed = 0 | 1 | 2 | 3;

export interface Vec2 {
  x: number;
  z: number;
}

export interface NodeEngineering {
  control: IntersectionControl;
  los: LosGrade;
  delaySec: number;
  conflictPoints: number;
  minAngleDeg: number;
  skewWarning: boolean;
  enteringVolume: number; // pcu/h
  legCount: number;
}

export interface RoadNode {
  id: string;
  x: number;
  z: number;
  isGateway?: boolean;
  /** Player override for intersection control (optional) */
  controlOverride?: IntersectionControl;
  /** Computed real-time civil engineering metrics */
  eng?: NodeEngineering;
}

export interface EdgeEngineering {
  los: LosGrade;
  freeFlowSec: number;
  travelTimeSec: number;
  congestedSpeedKmh: number;
  gradePct: number;
  maxAllowedGradePct: number;
  gradeWarning: boolean;
  cutFillM3: number;
  ssdMeters: number; // AASHTO stopping sight distance
  noiseDba: number; // Leq dBA at 15m
  runoffLs: number; // Rational method peak stormwater runoff (L/s)
  floodRisk: 'low' | 'moderate' | 'high';
  truckPct: number; // % heavy vehicles (2.0 PCE each)
  pavementLifeYrs: number; // ESAL fatigue estimate
  safetyScore: number; // 0..100
}

export interface RoadEdge {
  id: string;
  from: string;
  to: string;
  type: RoadType;
  length: number;
  capacity: number; // pcu/h
  speedLimit: number; // km/h
  upkeep: number;
  isBridge?: boolean;
  /** Optional one-way traffic direction */
  oneWay?: OneWayMode;
  /** Simulated traffic volume in PCE (Passenger Car Units / hr) */
  trafficVolume: number;
  /** 0..1+ volume-to-capacity (v/c) ratio */
  congestion: number;
  /** True when reachable from the highway entrance */
  connectedToHighway: boolean;
  /** Computed real-time civil engineering metrics */
  eng?: EdgeEngineering;
}

export interface ZoneLot {
  /** Stable id formatted `${cx},${cz}` */
  id: string;
  cx: number;
  cz: number;
  x: number;
  z: number;
  zone: ZoneType;
  roadEdgeId: string | null;
  roadConnected: boolean;
  /** Orientation angle (radians) facing its nearest road */
  facing: number;
  hasPower: boolean;
  hasWater: boolean;
  hasSewage: boolean;
  landValue: number; // 0..100
  pollution: number; // 0..100
  serviceScore: number; // 0..100
  buildingId: string | null;
  /** Plain-English reason why the lot cannot develop/upgrade */
  missingReason: string | null;
}

export interface BuildingRecord {
  id: string;
  lotId: string;
  zone: ZoneType;
  level: 1 | 2 | 3;
  variant: number;
  x: number;
  z: number;
  facing: number;
  residents: number;
  jobs: number;
  powerUse: number;
  waterUse: number;
  sewageUse: number;
  wasteUse: number;
  taxValue: number;
  growthProgress: number; // 0..100 toward next level
  createdAtTick: number;
}

export interface FacilityRecord {
  id: string;
  kind: FacilityKind;
  cx: number;
  cz: number;
  x: number;
  z: number;
  facing: number;
  roadConnected: boolean;
  efficiency: number; // 0..1
  createdAtTick: number;
}

export interface MapTile {
  id: string;
  tx: number; // 0..2
  tz: number; // 0..2
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  unlocked: boolean;
  price: number;
  name: string;
  hasRiver: boolean;
  landmark?: string;
}

export interface District {
  id: string;
  name: string;
  kind:
    | 'Downtown'
    | 'Residential'
    | 'Commercial'
    | 'Industrial'
    | 'Harbour'
    | 'Education'
    | 'Park';
  tileId: string;
}

export interface TaxRates {
  residential: number; // 5..18 (%)
  commercial: number;
  industrial: number;
}

export interface DemandBreakdown {
  residential: number; // -100..100
  commercial: number;
  industrial: number;
  reasons: {
    residential: string;
    commercial: string;
    industrial: string;
  };
}

export interface EconomySummary {
  incomeResidential: number;
  incomeCommercial: number;
  incomeIndustrial: number;
  totalIncome: number;
  expenseRoads: number;
  expenseUtilities: number;
  expenseServices: number;
  totalExpenses: number;
  netBalance: number;
  budgetStatus: 'healthy' | 'tight' | 'warning' | 'deficit';
  suggestion: string | null;
}

export interface UtilitySummary {
  powerSupply: number;
  powerDemand: number;
  waterSupply: number;
  waterDemand: number;
  sewageSupply: number;
  sewageDemand: number;
  wasteSupply: number;
  wasteDemand: number;
}

export interface NetworkEngineering {
  networkLos: LosGrade;
  avgDelaySec: number;
  totalVkt: number; // vehicle-km / hr
  totalVht: number; // vehicle-hours / hr
  co2KgPerDay: number;
  avgNoiseDba: number;
  peakRunoffLs: number;
  totalCutFillM3: number;
  conflictPointsTotal: number;
  bottlenecksCount: number; // edges with LOS E/F or nodes with LOS E/F
  skewIntersections: number;
  demandMultiplier: DemandScenario;
  equilibriumIterations: number;
}

export interface BaselineSnapshot {
  capturedAtLabel: string;
  roadCount: number;
  edgeIds: string[];
  networkLos: LosGrade;
  avgDelaySec: number;
  totalVkt: number;
  totalVht: number;
  co2KgPerDay: number;
  avgTrafficFlow: number;
  conflictPointsTotal: number;
  bottlenecksCount: number;
  treasury: number;
  stateCopy: CityState;
}

export interface CityMetrics {
  population: number;
  households: number;
  availableWorkers: number;
  employedWorkers: number;
  unemployedWorkers: number;
  totalJobs: number;
  happiness: number; // 0..100
  avgLandValue: number; // 0..100
  avgTrafficFlow: number; // 0..100 (100 = free flowing)
  healthCoverage: number; // 0..100
  fireCoverage: number; // 0..100
  policeCoverage: number; // 0..100
  educationCoverage: number; // 0..100
  parkCoverage: number; // 0..100
  demand: DemandBreakdown;
  economy: EconomySummary;
  utilities: UtilitySummary;
  engineering?: NetworkEngineering;
}

export interface ProgressionState {
  stage: number; // 0..5
  stageName: string;
  claimedStages: number[];
  nextThresholdPop: number | null;
  nextThresholdName: string | null;
}

export interface CitySettings {
  nightMode: boolean;
  muted: boolean;
  autosave: boolean;
  tutorialDismissed: boolean;
  demandMultiplier?: DemandScenario;
}

export interface CityState {
  schemaVersion: 1;
  cityId: string;
  cityName: string;
  tickCount: number;
  simulationDay: number;
  treasury: number;
  taxes: TaxRates;
  nodes: RoadNode[];
  edges: RoadEdge[];
  lots: ZoneLot[];
  buildings: BuildingRecord[];
  facilities: FacilityRecord[];
  tiles: MapTile[];
  districts: District[];
  metrics: CityMetrics;
  progression: ProgressionState;
  settings: CitySettings;
  lastSavedAt: string | null;
  nextIdCounter: number;
}

export type SelectionRef =
  | { kind: 'edge'; id: string }
  | { kind: 'node'; id: string }
  | { kind: 'lot'; id: string }
  | { kind: 'facility'; id: string }
  | { kind: 'tile'; id: string }
  | null;

export interface ValidationResult {
  valid: boolean;
  reason?: string;
  cost: number;
}

export interface ActionResult {
  ok: boolean;
  message: string;
  state: CityState;
  warning?: string;
  createdId?: string;
}

export interface SnapResult {
  x: number;
  z: number;
  snappedNodeId: string | null;
  snappedEdgeId: string | null;
  isSnapped: boolean;
}
