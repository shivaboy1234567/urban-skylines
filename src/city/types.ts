export type ZoneType = 'residential' | 'commercial' | 'industrial';
export type RoadType = 'local' | 'avenue' | 'highway';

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
  | 'graph';

export type GameMode = 'title' | 'playing' | 'paused';
export type SimSpeed = 0 | 1 | 2 | 3;

export interface Vec2 {
  x: number;
  z: number;
}

export interface RoadNode {
  id: string;
  x: number;
  z: number;
  isGateway?: boolean;
}

export interface RoadEdge {
  id: string;
  from: string;
  to: string;
  type: RoadType;
  length: number;
  capacity: number;
  speedLimit: number;
  upkeep: number;
  isBridge?: boolean;
  /** Simulated traffic volume per cycle */
  trafficVolume: number;
  /** 0..1+ congestion ratio (volume / capacity) */
  congestion: number;
  /** True when reachable from the highway entrance */
  connectedToHighway: boolean;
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
