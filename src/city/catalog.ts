import type { FacilityKind, RoadType, ZoneType } from './types';

export const WORLD_SIZE = 144; // 3 x 3 tiles of 48m each
export const WORLD_HALF = WORLD_SIZE / 2; // 72
export const TILE_GRID = 3;
export const TILE_SIZE = 48;
export const CELL_SIZE = 4; // Zoning cell grid resolution (36 x 36 across world)
export const MIN_ROAD_LENGTH = 5;
export const MAX_ROAD_LENGTH = 84;
export const SNAP_RADIUS = 3.2;
export const ZONE_ROAD_RANGE = 6.8; // Distance from road centerline to lot center

export interface RoadSpec {
  type: RoadType;
  label: string;
  shortLabel: string;
  width: number;
  sidewalkWidth: number;
  costPerMeter: number;
  upkeepPerMeter: number;
  capacity: number;
  speedLimit: number;
  allowZoning: boolean;
  unlockStage: number;
  role: string;
}

export const ROAD_CATALOG: Record<RoadType, RoadSpec> = {
  local: {
    type: 'local',
    label: 'Local Road',
    shortLabel: 'Local',
    width: 3.4,
    sidewalkWidth: 0.75,
    costPerMeter: 18,
    upkeepPerMeter: 0.28,
    capacity: 120,
    speedLimit: 35,
    allowZoning: true,
    unlockStage: 0,
    role: 'Two-lane street for neighbourhoods',
  },
  avenue: {
    type: 'avenue',
    label: 'Avenue',
    shortLabel: 'Avenue',
    width: 5.4,
    sidewalkWidth: 0.95,
    costPerMeter: 36,
    upkeepPerMeter: 0.56,
    capacity: 280,
    speedLimit: 55,
    allowZoning: true,
    unlockStage: 0,
    role: 'Four-lane arterial for higher traffic',
  },
  highway: {
    type: 'highway',
    label: 'Highway Link',
    shortLabel: 'Highway',
    width: 6.2,
    sidewalkWidth: 0.4,
    costPerMeter: 60,
    upkeepPerMeter: 0.95,
    capacity: 520,
    speedLimit: 90,
    allowZoning: false,
    unlockStage: 1,
    role: 'Fast limited-access connector',
  },
};

export interface ZoneSpec {
  type: ZoneType;
  label: string;
  shortCode: string;
  color: string;
  hex: number;
  costPerCell: number;
  role: string;
}

export const ZONE_CATALOG: Record<ZoneType, ZoneSpec> = {
  residential: {
    type: 'residential',
    label: 'Residential',
    shortCode: 'R',
    color: '#4ea86d',
    hex: 0x4ea86d,
    costPerCell: 20,
    role: 'Homes & apartments for residents',
  },
  commercial: {
    type: 'commercial',
    label: 'Commercial',
    shortCode: 'C',
    color: '#4b86b4',
    hex: 0x4b86b4,
    costPerCell: 30,
    role: 'Shops, cafes & offices',
  },
  industrial: {
    type: 'industrial',
    label: 'Industrial',
    shortCode: 'I',
    color: '#d49a3a',
    hex: 0xd49a3a,
    costPerCell: 25,
    role: 'Workshops, warehouses & jobs',
  },
};

export interface FacilitySpec {
  kind: FacilityKind;
  category: 'utility' | 'service';
  label: string;
  shortLabel: string;
  cost: number;
  upkeep: number;
  radius: number;
  powerSupply: number;
  powerUse: number;
  waterSupply: number;
  waterUse: number;
  sewageSupply: number;
  wasteSupply: number;
  pollution: number; // positive pollutes, negative cleans/beautifies
  landValueBoost: number;
  serviceType?: 'health' | 'fire' | 'police' | 'education' | 'park';
  serviceCapacity: number;
  requiresRoad: boolean;
  unlockStage: number;
  accentHex: string;
  role: string;
}

export const FACILITY_CATALOG: Record<FacilityKind, FacilitySpec> = {
  wind_turbine: {
    kind: 'wind_turbine',
    category: 'utility',
    label: 'Wind Turbine',
    shortLabel: 'Wind',
    cost: 1800,
    upkeep: 45,
    radius: 34,
    powerSupply: 48,
    powerUse: 0,
    waterSupply: 0,
    waterUse: 0,
    sewageSupply: 0,
    wasteSupply: 0,
    pollution: 0,
    landValueBoost: 0,
    serviceCapacity: 0,
    requiresRoad: false,
    unlockStage: 0,
    accentHex: '#e8b949',
    role: 'Clean electricity (+48 MW)',
  },
  solar_plant: {
    kind: 'solar_plant',
    category: 'utility',
    label: 'Solar Array',
    shortLabel: 'Solar',
    cost: 4200,
    upkeep: 80,
    radius: 46,
    powerSupply: 120,
    powerUse: 0,
    waterSupply: 0,
    waterUse: 0,
    sewageSupply: 0,
    wasteSupply: 0,
    pollution: 0,
    landValueBoost: 2,
    serviceCapacity: 0,
    requiresRoad: true,
    unlockStage: 1,
    accentHex: '#e8b949',
    role: 'High-output solar power (+120 MW)',
  },
  water_tower: {
    kind: 'water_tower',
    category: 'utility',
    label: 'Water Tower',
    shortLabel: 'Water',
    cost: 1400,
    upkeep: 35,
    radius: 38,
    powerSupply: 0,
    powerUse: 4,
    waterSupply: 65,
    waterUse: 0,
    sewageSupply: 0,
    wasteSupply: 0,
    pollution: 0,
    landValueBoost: 0,
    serviceCapacity: 0,
    requiresRoad: false,
    unlockStage: 0,
    accentHex: '#4b9ac4',
    role: 'Fresh water supply (+65 kL)',
  },
  sewage_plant: {
    kind: 'sewage_plant',
    category: 'utility',
    label: 'Waste & Sewage',
    shortLabel: 'Sewage',
    cost: 2600,
    upkeep: 65,
    radius: 44,
    powerSupply: 0,
    powerUse: 8,
    waterSupply: 0,
    waterUse: 0,
    sewageSupply: 110,
    wasteSupply: 110,
    pollution: 14,
    landValueBoost: -8,
    serviceCapacity: 0,
    requiresRoad: true,
    unlockStage: 0,
    accentHex: '#7d8c66',
    role: 'Treats sewage & waste (+110)',
  },
  clinic: {
    kind: 'clinic',
    category: 'service',
    label: 'Health Clinic',
    shortLabel: 'Clinic',
    cost: 3200,
    upkeep: 95,
    radius: 30,
    powerSupply: 0,
    powerUse: 6,
    waterSupply: 0,
    waterUse: 4,
    sewageSupply: 0,
    wasteSupply: 0,
    pollution: 0,
    landValueBoost: 12,
    serviceType: 'health',
    serviceCapacity: 240,
    requiresRoad: true,
    unlockStage: 0,
    accentHex: '#d45d5d',
    role: 'Healthcare coverage & happiness',
  },
  fire_station: {
    kind: 'fire_station',
    category: 'service',
    label: 'Fire Station',
    shortLabel: 'Fire',
    cost: 2800,
    upkeep: 85,
    radius: 32,
    powerSupply: 0,
    powerUse: 5,
    waterSupply: 0,
    waterUse: 5,
    sewageSupply: 0,
    wasteSupply: 0,
    pollution: 0,
    landValueBoost: 8,
    serviceType: 'fire',
    serviceCapacity: 280,
    requiresRoad: true,
    unlockStage: 0,
    accentHex: '#d97236',
    role: 'Safety coverage & protection',
  },
  police_station: {
    kind: 'police_station',
    category: 'service',
    label: 'Police Station',
    shortLabel: 'Police',
    cost: 3000,
    upkeep: 90,
    radius: 32,
    powerSupply: 0,
    powerUse: 5,
    waterSupply: 0,
    waterUse: 3,
    sewageSupply: 0,
    wasteSupply: 0,
    pollution: 0,
    landValueBoost: 10,
    serviceType: 'police',
    serviceCapacity: 300,
    requiresRoad: true,
    unlockStage: 0,
    accentHex: '#4f7cac',
    role: 'Civic safety & land value',
  },
  school: {
    kind: 'school',
    category: 'service',
    label: 'Primary School',
    shortLabel: 'School',
    cost: 3600,
    upkeep: 110,
    radius: 34,
    powerSupply: 0,
    powerUse: 7,
    waterSupply: 0,
    waterUse: 5,
    sewageSupply: 0,
    wasteSupply: 0,
    pollution: 0,
    landValueBoost: 16,
    serviceType: 'education',
    serviceCapacity: 260,
    requiresRoad: true,
    unlockStage: 0,
    accentHex: '#8b6fad',
    role: 'Education & building upgrades',
  },
  park: {
    kind: 'park',
    category: 'service',
    label: 'City Park',
    shortLabel: 'Park',
    cost: 900,
    upkeep: 20,
    radius: 22,
    powerSupply: 0,
    powerUse: 0,
    waterSupply: 0,
    waterUse: 2,
    sewageSupply: 0,
    wasteSupply: 0,
    pollution: -14,
    landValueBoost: 22,
    serviceType: 'park',
    serviceCapacity: 200,
    requiresRoad: false,
    unlockStage: 0,
    accentHex: '#5ca96c',
    role: 'Raises land value & cuts pollution',
  },
};

export const UTILITY_KINDS: FacilityKind[] = [
  'wind_turbine',
  'solar_plant',
  'water_tower',
  'sewage_plant',
];

export const SERVICE_KINDS: FacilityKind[] = [
  'clinic',
  'fire_station',
  'police_station',
  'school',
  'park',
];

export interface MilestoneDef {
  stage: number;
  name: string;
  popRequired: number;
  grant: number;
  unlocks: string;
}

export const MILESTONES: MilestoneDef[] = [
  {
    stage: 0,
    name: 'New Settlement',
    popRequired: 0,
    grant: 0,
    unlocks: 'Local roads, avenues, R/C/I zones, basic utilities & services',
  },
  {
    stage: 1,
    name: 'Small Village',
    popRequired: 60,
    grant: 8000,
    unlocks: 'Highway Link & Solar Array',
  },
  {
    stage: 2,
    name: 'Growing Town',
    popRequired: 160,
    grant: 14000,
    unlocks: 'Level 2–3 skyline expansion grant',
  },
  {
    stage: 3,
    name: 'Established City',
    popRequired: 320,
    grant: 22000,
    unlocks: 'Expansion tile discounts & civic bonus',
  },
  {
    stage: 4,
    name: 'Major City',
    popRequired: 560,
    grant: 35000,
    unlocks: 'Metropolitan development grant',
  },
  {
    stage: 5,
    name: 'Metropolis',
    popRequired: 900,
    grant: 50000,
    unlocks: 'Full Urban Skylines status',
  },
];

export const LEVEL_STATS: Record<
  ZoneType,
  Record<
    1 | 2 | 3,
    {
      residents: number;
      jobs: number;
      powerUse: number;
      waterUse: number;
      sewageUse: number;
      wasteUse: number;
      taxBase: number;
      minLandValue: number;
    }
  >
> = {
  residential: {
    1: { residents: 8, jobs: 0, powerUse: 2, waterUse: 2, sewageUse: 2, wasteUse: 2, taxBase: 14, minLandValue: 0 },
    2: { residents: 20, jobs: 0, powerUse: 4, waterUse: 4, sewageUse: 4, wasteUse: 4, taxBase: 36, minLandValue: 38 },
    3: { residents: 42, jobs: 0, powerUse: 7, waterUse: 7, sewageUse: 7, wasteUse: 7, taxBase: 76, minLandValue: 62 },
  },
  commercial: {
    1: { residents: 0, jobs: 6, powerUse: 3, waterUse: 2, sewageUse: 2, wasteUse: 3, taxBase: 20, minLandValue: 0 },
    2: { residents: 0, jobs: 15, powerUse: 5, waterUse: 4, sewageUse: 4, wasteUse: 5, taxBase: 48, minLandValue: 40 },
    3: { residents: 0, jobs: 32, powerUse: 9, waterUse: 7, sewageUse: 7, wasteUse: 8, taxBase: 102, minLandValue: 64 },
  },
  industrial: {
    1: { residents: 0, jobs: 10, powerUse: 4, waterUse: 3, sewageUse: 4, wasteUse: 5, taxBase: 24, minLandValue: 0 },
    2: { residents: 0, jobs: 22, powerUse: 7, waterUse: 5, sewageUse: 7, wasteUse: 8, taxBase: 54, minLandValue: 25 },
    3: { residents: 0, jobs: 38, powerUse: 11, waterUse: 8, sewageUse: 10, wasteUse: 12, taxBase: 98, minLandValue: 45 },
  },
};

export const TILE_DEFS = [
  { tx: 0, tz: 0, name: 'West Ridge', price: 9000, defaultUnlocked: false, landmark: 'Old Quarry' },
  { tx: 1, tz: 0, name: 'North Meadow', price: 8000, defaultUnlocked: true },
  { tx: 2, tz: 0, name: 'Lighthouse Point', price: 12000, defaultUnlocked: false, landmark: 'Coastal Lighthouse' },
  { tx: 0, tz: 1, name: 'Riverbank West', price: 7500, defaultUnlocked: false },
  { tx: 1, tz: 1, name: 'Harbourview Core', price: 0, defaultUnlocked: true },
  { tx: 2, tz: 1, name: 'East Estuary', price: 10000, defaultUnlocked: true },
  { tx: 0, tz: 2, name: 'South Pines', price: 9500, defaultUnlocked: false },
  { tx: 1, tz: 2, name: 'Highway Gate', price: 0, defaultUnlocked: true },
  { tx: 2, tz: 2, name: 'Bay Flats', price: 11000, defaultUnlocked: false },
];
