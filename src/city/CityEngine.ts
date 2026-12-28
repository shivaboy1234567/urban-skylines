import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CELL_SIZE,
  FACILITY_CATALOG,
  ROAD_CATALOG,
  WORLD_HALF,
} from './catalog';
import { LOS_HEX, sampleElevation } from './engineering';
import {
  buildFacilityMesh,
  buildLighthouseLandmark,
  buildSailboatMesh,
  buildVehicleMesh,
  buildZoneBuildingMesh,
  createSharedMaterials,
  type SharedMaterials,
} from './models';
import {
  buildAdjacency,
  getNodeMap,
  projectPointToSegment,
  riverCenterX,
  riverHalfWidth,
  snapWorldPoint,
  validateRoadPlacement,
} from './roadGraph';
import {
  cellToWorld,
  validateFacilityPlacement,
  validateZoneCell,
  worldToCell,
} from './simulation';
import { createCityTextures, type CityTextureSet } from './textures';
import type {
  CityState,
  FacilityKind,
  GameMode,
  OverlayId,
  RoadEdge,
  RoadNode,
  RoadType,
  SelectionRef,
  ToolId,
  Vec2,
  ZoneType,
} from './types';

export interface HoverFeedback {
  active: boolean;
  label: string;
  valid: boolean;
  cost?: number;
  reason?: string;
  screenX: number;
  screenY: number;
  isRoadDraft?: boolean;
}

export interface CityEngineCallbacks {
  onBuildRoad: (start: Vec2, end: Vec2, type: RoadType) => void;
  onPaintZone: (cx: number, cz: number, zone: ZoneType) => void;
  onEraseZone: (cx: number, cz: number) => void;
  onPlaceFacility: (cx: number, cz: number, kind: FacilityKind) => void;
  onSelect: (sel: SelectionRef) => void;
  onBulldozeAt: (sel: SelectionRef) => void;
  onHoverFeedback: (fb: HoverFeedback | null) => void;
  onDraftChange: (drafting: boolean) => void;
}

interface VehicleAgent {
  mesh: THREE.Group;
  edgeId: string;
  t: number; // 0..1 along edge
  dir: 1 | -1;
  speed: number;
}

interface BoatAgent {
  mesh: THREE.Group;
  z: number;
  dir: 1 | -1;
  speed: number;
  laneOffset: number;
  phase: number;
  anchored: boolean;
  baseX: number;
}

interface CloudAgent {
  group: THREE.Group;
  speed: number;
  baseY: number;
  phase: number;
}

// Pre-allocated scratch helpers to keep the render loop allocation-free
const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _hitPoint = new THREE.Vector3();
const _camForward = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _dummy = new THREE.Object3D();
const _tint = new THREE.Color();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/** Shared terrain height helper delegated to pure civil engineering module */
function sampleTerrainHeight(x: number, z: number): number {
  return sampleElevation(x, z);
}

export class CityEngine {
  private container: HTMLElement;
  private callbacks: CityEngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private textures: CityTextureSet;
  private mats: SharedMaterials;

  // Lighting & atmosphere refs
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private skyMat!: THREE.ShaderMaterial;
  private cloudMat!: THREE.MeshStandardMaterial;
  private clouds: CloudAgent[] = [];
  private boats: BoatAgent[] = [];
  private nightFactor = 0; // 0 = day, 1 = night
  private targetNight = 0;

  // Groups for dynamic city geometry
  private worldGroup = new THREE.Group();
  private tileGroup = new THREE.Group();
  private roadGroup = new THREE.Group();
  private zoneGroup = new THREE.Group();
  private buildingGroup = new THREE.Group();
  private facilityGroup = new THREE.Group();
  private overlayGroup = new THREE.Group();
  private vehicleGroup = new THREE.Group();
  private previewGroup = new THREE.Group();
  private selectionRing: THREE.Mesh;

  // Dynamic caches
  private buildingMeshes = new Map<string, { mesh: THREE.Group; sig: string; age: number }>();
  private facilityMeshes = new Map<string, { mesh: THREE.Group; kind: FacilityKind; age: number }>();
  private turbines: THREE.Object3D[] = [];
  private signalHeads: { mat: THREE.MeshBasicMaterial; phase: number; axis: 'ns' | 'ew' }[] = [];
  private vehicles: VehicleAgent[] = [];
  private waterBumpOffset = 0;
  private elapsedTime = 0;

  // State mirrors
  private cityState: CityState;
  private mode: GameMode = 'title';
  private tool: ToolId = 'inspect';
  private overlay: OverlayId = 'none';
  private selection: SelectionRef = null;
  private simSpeed = 1;

  // Road drawing draft
  private roadStart: Vec2 | null = null;
  private hoverWorld: Vec2 | null = null;
  private hoverScreen = { x: 0, y: 0 };
  private isPaintingZone = false;
  private lastPaintedCellKey = '';

  // Camera rig (damped spherical orbit around focus point)
  private camTarget = new THREE.Vector3(4, 4.8, -6);
  private camTargetGoal = new THREE.Vector3(4, 4.8, -6);
  private camYaw = 0.56;
  private camYawGoal = 0.56;
  private camPitch = 0.14;
  private camPitchGoal = 0.14;
  private camDist = 56;
  private camDistGoal = 56;
  private titleTime = 0;

  // Input state
  private keys = new Set<string>();
  private activeButton: number | null = null;
  private lastPointer = { x: 0, y: 0 };
  private pointerDownPos = { x: 0, y: 0 };
  private movedSinceDown = false;
  private pinchDist: number | null = null;

  // Loop & lifecycle
  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private resizeObserver: ResizeObserver;
  private lastHoverEmit = 0;
  private ghostMesh: THREE.Group | null = null;
  private ghostKind: FacilityKind | null = null;
  private ghostRadiusRing: THREE.Mesh;

  constructor(
    container: HTMLElement,
    initialState: CityState,
    callbacks: CityEngineCallbacks,
  ) {
    this.container = container;
    this.cityState = initialState;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();

    // Renderer setup per Three.js studio PBR standards
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // Scene & crisp atmospheric horizon haze
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xcfe1ee);
    this.scene.fog = new THREE.Fog(0xd8e6f0, 128, 340);

    // Camera
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.5, 620);

    // Studio environment reflection (PMREM + RoomEnvironment) on all devices
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Crisp golden-hour coastal 3-point outdoor lighting rig
    this.hemiLight = new THREE.HemisphereLight(0x9ecbf2, 0x455838, 0.48);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffe2ae, 2.02);
    this.sunLight.position.set(62, 84, 54);
    this.sunLight.castShadow = !this.isSoftwareGl;
    if (!this.isSoftwareGl) {
      this.sunLight.shadow.mapSize.set(1024, 1024);
      this.sunLight.shadow.camera.near = 20;
      this.sunLight.shadow.camera.far = 230;
      const d = 82;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.bias = -0.0005;
      this.sunLight.shadow.normalBias = 0.03;
    }
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(0x7eb8e2, 0.58);
    this.rimLight.position.set(-68, 42, -62);
    this.scene.add(this.rimLight);

    // Procedural textures & shared materials
    this.textures = createCityTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.mats = createSharedMaterials(this.textures);

    // Build atmospheric sky dome, drifting clouds, continuous valley terrain, harbour pier, sailboats & forests
    this.buildSkyAndClouds();
    this.buildEnvironment();

    // Hierarchy
    this.scene.add(this.worldGroup);
    this.worldGroup.add(
      this.tileGroup,
      this.zoneGroup,
      this.roadGroup,
      this.buildingGroup,
      this.facilityGroup,
      this.overlayGroup,
      this.vehicleGroup,
      this.previewGroup,
    );

    // Selection indicator ring
    this.selectionRing = new THREE.Mesh(
      new THREE.RingGeometry(2.3, 2.8, 32),
      new THREE.MeshBasicMaterial({
        color: 0xe09f3e,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      }),
    );
    this.selectionRing.rotation.x = -Math.PI / 2;
    this.selectionRing.position.y = 0.16;
    this.selectionRing.visible = false;
    this.previewGroup.add(this.selectionRing);

    // Facility placement radius preview ring
    this.ghostRadiusRing = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.0, 48),
      new THREE.MeshBasicMaterial({
        color: 0xe09f3e,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
    );
    this.ghostRadiusRing.rotation.x = -Math.PI / 2;
    this.ghostRadiusRing.position.y = 0.14;
    this.ghostRadiusRing.visible = false;
    this.previewGroup.add(this.ghostRadiusRing);

    // Populate initial city visuals
    this.syncState(initialState);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind events & resize observer
    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    // Start render loop
    this.lastTime = performance.now();
    this.scheduleNext();
  }

  private buildSkyAndClouds() {
    // 1. Custom GLSL Sky Dome (Mediterranean azure zenith -> warm sunlit horizon / deep indigo twilight)
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTopDay: { value: new THREE.Color(0x2867a8) },
        uMidDay: { value: new THREE.Color(0x6da6d8) },
        uHorizonDay: { value: new THREE.Color(0xe6edf2) },
        uTopNight: { value: new THREE.Color(0x091326) },
        uMidNight: { value: new THREE.Color(0x162744) },
        uHorizonNight: { value: new THREE.Color(0x2a3d5c) },
        uSunDir: { value: new THREE.Vector3(0.55, 0.42, -0.72).normalize() },
        uNight: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTopDay;
        uniform vec3 uMidDay;
        uniform vec3 uHorizonDay;
        uniform vec3 uTopNight;
        uniform vec3 uMidNight;
        uniform vec3 uHorizonNight;
        uniform vec3 uSunDir;
        uniform float uNight;
        varying vec3 vWorldDir;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        void main() {
          float h = clamp(vWorldDir.y, 0.0, 1.0);
          vec3 dayCol = mix(uHorizonDay, uMidDay, smoothstep(0.0, 0.28, h));
          dayCol = mix(dayCol, uTopDay, smoothstep(0.24, 0.92, h));

          vec3 nightCol = mix(uHorizonNight, uMidNight, smoothstep(0.0, 0.30, h));
          nightCol = mix(nightCol, uTopNight, smoothstep(0.25, 0.90, h));

          // Subtle warm sun halo by day
          float sunAmt = max(dot(normalize(vWorldDir), uSunDir), 0.0);
          vec3 sunGlow = vec3(1.0, 0.92, 0.72) * (pow(sunAmt, 10.0) * 0.28 + pow(sunAmt, 180.0) * 0.9);
          dayCol += sunGlow * (1.0 - uNight);

          // Crisp subtle starfield by night
          float star = 0.0;
          if (uNight > 0.05 && h > 0.14) {
            vec2 sg = floor(vWorldDir.xz / max(h, 0.18) * 34.0);
            float sv = hash(sg);
            star = smoothstep(0.992, 0.999, sv) * smoothstep(0.14, 0.45, h) * uNight;
          }

          vec3 col = mix(dayCol, nightCol, uNight) + vec3(star * 0.9);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(390, 32, 20), this.skyMat);
    skyDome.renderOrder = -10;
    this.scene.add(skyDome);

    // 2. Soft stylized drifting clouds framing the horizon
    this.cloudMat = new THREE.MeshStandardMaterial({
      color: 0xfbf8f2,
      roughness: 0.96,
      metalness: 0.0,
      transparent: true,
      opacity: 0.92,
      fog: true,
    });
    const puffGeo = new THREE.SphereGeometry(1, 10, 8);
    const cloudDefs = [
      { x: -120, y: 42, z: -135, s: 1.35, sp: 1.4 },
      { x: -42, y: 48, z: -155, s: 1.65, sp: 1.1 },
      { x: 48, y: 40, z: -140, s: 1.2, sp: 1.6 },
      { x: 128, y: 46, z: -115, s: 1.45, sp: 1.25 },
      { x: -155, y: 44, z: -38, s: 1.3, sp: 1.35 },
      { x: 162, y: 50, z: -24, s: 1.5, sp: 1.15 },
      { x: -98, y: 45, z: 128, s: 1.4, sp: 1.5 },
      { x: 72, y: 43, z: 148, s: 1.25, sp: 1.3 },
      { x: -8, y: 52, z: -190, s: 1.9, sp: 0.9 },
    ];
    cloudDefs.forEach((cd, idx) => {
      const g = new THREE.Group();
      const puffs = [
        [0, 0, 0, 8.5, 4.2, 5.2],
        [-6.5, -0.8, 0.8, 6.2, 3.2, 4.4],
        [6.8, -0.7, -0.6, 6.6, 3.4, 4.6],
        [2.2, 2.2, 0.4, 5.6, 3.3, 4.2],
        [-2.8, 1.5, -0.9, 4.8, 2.8, 3.8],
      ];
      for (const [px, py, pz, sx, sy, sz] of puffs) {
        const m = new THREE.Mesh(puffGeo, this.cloudMat);
        m.position.set(px, py, pz);
        m.scale.set(sx, sy, sz);
        g.add(m);
      }
      g.scale.setScalar(cd.s);
      g.position.set(cd.x, cd.y, cd.z);
      this.scene.add(g);
      this.clouds.push({ group: g, speed: cd.sp, baseY: cd.y, phase: idx * 1.3 });
    });
  }

  private buildEnvironment() {
    // 1. High-resolution extended valley terrain (460x460) with subtle alpine slope vertex tinting
    const groundGeo = new THREE.PlaneGeometry(460, 460, 72, 72);
    groundGeo.rotateX(-Math.PI / 2);
    const pos = groundGeo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const cMeadow = new THREE.Color(0xffffff);
    const cHill = new THREE.Color(0xc8d4b2);
    const cRock = new THREE.Color(0x9aa4ad);
    const cSnow = new THREE.Color(0xdce6ed);
    const cTemp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = sampleTerrainHeight(x, z);
      pos.setY(i, h);

      // Blend meadows -> upland olive-tan -> alpine slate -> misty peak crest
      if (h < 4) {
        cTemp.copy(cMeadow);
      } else if (h < 16) {
        cTemp.lerpColors(cMeadow, cHill, (h - 4) / 12);
      } else if (h < 32) {
        cTemp.lerpColors(cHill, cRock, (h - 16) / 16);
      } else {
        cTemp.lerpColors(cRock, cSnow, Math.min(1, (h - 32) / 16));
      }
      colors[i * 3] = cTemp.r;
      colors[i * 3 + 1] = cTemp.g;
      colors[i * 3 + 2] = cTemp.b;
    }
    groundGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    groundGeo.computeVertexNormals();

    const groundMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: this.textures.grassMap,
      bumpMap: this.textures.grassBump,
      bumpScale: 0.14,
      roughness: 0.94,
      metalness: 0.0,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.receiveShadow = true;
    this.scene.add(ground);

    // 2. Winding river water ribbon running continuously past the mountain horizon (z: -225..+225)
    const segs = 90;
    const waterVerts: number[] = [];
    const waterUvs: number[] = [];
    const waterIdx: number[] = [];
    const bankVerts: number[] = [];
    const bankIdx: number[] = [];

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const z = -225 + t * 450;
      const cx = riverCenterX(z);
      const hw = riverHalfWidth(z);
      // Multi-tone water ribbon floats cleanly above submerged sandy riverbed
      waterVerts.push(cx - hw - 0.65, 0.03, z, cx + hw + 0.65, 0.03, z);
      waterUvs.push(0, t * 18, 1, t * 18);
      bankVerts.push(cx - hw - 2.6, -0.025, z, cx + hw + 2.6, -0.025, z);
      if (i < segs) {
        const base = i * 2;
        waterIdx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
        bankIdx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
      }
    }
    const bankGeo = new THREE.BufferGeometry();
    bankGeo.setAttribute('position', new THREE.Float32BufferAttribute(bankVerts, 3));
    bankGeo.setIndex(bankIdx);
    bankGeo.computeVertexNormals();
    const bankMat = this.mats.sand.clone();
    bankMat.side = THREE.DoubleSide;
    const bankMesh = new THREE.Mesh(bankGeo, bankMat);
    bankMesh.receiveShadow = true;
    this.scene.add(bankMesh);

    const waterGeo = new THREE.BufferGeometry();
    waterGeo.setAttribute('position', new THREE.Float32BufferAttribute(waterVerts, 3));
    waterGeo.setAttribute('uv', new THREE.Float32BufferAttribute(waterUvs, 2));
    waterGeo.setIndex(waterIdx);
    waterGeo.computeVertexNormals();
    const waterMesh = new THREE.Mesh(waterGeo, this.mats.waterSurface);
    this.mats.waterSurface.side = THREE.DoubleSide;
    waterMesh.receiveShadow = true;
    this.scene.add(waterMesh);

    // 3. Wooden waterfront boardwalk & harbour pier jutting cleanly into the river at z = 8
    this.buildHarbourPier();

    // 4. Three sailboats: 1 docked cleanly in profile at the pier, 2 gliding smoothly along the river channel
    const boatConfigs = [
      { color: 0xc94b42, z: 6.1, dir: 1 as const, speed: 0, laneOffset: -0.9, anchored: true, x: 31.2 },
      { color: 0x2c5d87, z: -26, dir: 1 as const, speed: 3.1, laneOffset: -1.4, anchored: false, x: 0 },
      { color: 0xd49a3a, z: 32, dir: -1 as const, speed: 2.7, laneOffset: 1.8, anchored: false, x: 0 },
    ];
    boatConfigs.forEach((bc, idx) => {
      const mesh = buildSailboatMesh(bc.color, this.mats);
      const startX = bc.anchored ? bc.x : riverCenterX(bc.z) + bc.laneOffset;
      mesh.position.set(startX, 0.08, bc.z);
      mesh.rotation.y = bc.anchored ? 1.48 : bc.dir > 0 ? 0 : Math.PI;
      this.scene.add(mesh);
      this.boats.push({
        mesh,
        z: bc.z,
        dir: bc.dir,
        speed: bc.speed,
        laneOffset: bc.laneOffset,
        phase: idx * 2.1,
        anchored: bc.anchored,
        baseX: bc.x,
      });
    });

    // 5. Distant Coastal Lighthouse landmark on the NE headland
    const lighthouse = buildLighthouseLandmark(this.mats);
    lighthouse.position.set(56, 0.3, -52);
    lighthouse.rotation.y = -0.5;
    this.scene.add(lighthouse);

    // 6. Instanced shoreline granite boulders along the winding riverbanks
    const boulderGeo = new THREE.DodecahedronGeometry(0.8, 0);
    const boulderPts: { x: number; z: number; sx: number; sy: number; sz: number; ry: number }[] = [];
    for (let i = 0; i < 64; i++) {
      const z = -125 + i * 4.0;
      if (Math.abs(z + 12) < 6) continue; // Keep bridge abutments clear
      if (Math.abs(z - 8) < 5) continue;  // Keep harbour pier clear
      const side = i % 2 === 0 ? -1 : 1;
      const x = riverCenterX(z) + side * (riverHalfWidth(z) + 0.9 + ((i * 13) % 10) * 0.16);
      const s = 0.55 + ((i * 7) % 10) * 0.11;
      boulderPts.push({ x, z, sx: s * 1.35, sy: s * 0.65, sz: s, ry: i * 1.7 });
    }
    const boulders = new THREE.InstancedMesh(boulderGeo, this.mats.concreteDark, boulderPts.length);
    boulderPts.forEach((bp, idx) => {
      _dummy.position.set(bp.x, Math.max(-0.08, sampleTerrainHeight(bp.x, bp.z)) + 0.08, bp.z);
      _dummy.rotation.set(0.15, bp.ry, 0.1);
      _dummy.scale.set(bp.sx, bp.sy, bp.sz);
      _dummy.updateMatrix();
      boulders.setMatrixAt(idx, _dummy.matrix);
    });
    boulders.instanceMatrix.needsUpdate = true;
    boulders.computeBoundingSphere();
    this.scene.add(boulders);

    // 7. Rich instanced 2-tier pine & multi-cluster broadleaf forest framing the valley & hills
    const treePositions: { x: number; z: number; y: number; scale: number; isPine: boolean; warm: boolean }[] = [];
    for (let i = 0; i < 640; i++) {
      const rx = ((i * 73.137) % 1) * 2 - 1;
      const rz = ((i * 41.917) % 1) * 2 - 1;
      const x = rx * 162;
      const z = rz * 162;
      // Keep town core, highway entrance, and East Estuary works clear
      if (Math.abs(x) < 31 && Math.abs(z) < 28) continue;
      if (Math.abs(x) < 11 && z > 15 && z < 80) continue;
      if (Math.abs(x - 44) < 15 && Math.abs(z) < 24) continue;
      if (Math.hypot(x - 56, z + 52) < 9) continue; // Keep lighthouse headland crisp
      const riverDist = Math.abs(x - riverCenterX(z)) - riverHalfWidth(z);
      if (riverDist < 4.0) continue;
      const y = sampleTerrainHeight(x, z);
      if (y > 22) continue;
      treePositions.push({
        x,
        z,
        y: Math.max(0, y),
        scale: 0.9 + ((i * 19) % 10) * 0.042,
        isPine: i % 2 === 0 || y > 7,
        warm: i % 7 === 0,
      });
    }

    const trunkGeo = new THREE.CylinderGeometry(0.14, 0.24, 1.5, 6);
    trunkGeo.translate(0, 0.75, 0);
    const pineLowGeo = new THREE.ConeGeometry(1.38, 2.3, 7);
    pineLowGeo.translate(0, 2.0, 0);
    const pineTopGeo = new THREE.ConeGeometry(0.95, 2.25, 7);
    pineTopGeo.translate(0, 3.25, 0);
    const broadMainGeo = new THREE.DodecahedronGeometry(1.18, 0);
    broadMainGeo.translate(0, 2.25, 0);
    const broadSubGeo = new THREE.DodecahedronGeometry(0.82, 0);
    broadSubGeo.translate(0.62, 1.95, 0.35);

    const trunks = new THREE.InstancedMesh(trunkGeo, this.mats.wood, treePositions.length);
    const pineCount = treePositions.filter((t) => t.isPine).length;
    const broadCount = treePositions.length - pineCount;
    const pineLow = new THREE.InstancedMesh(pineLowGeo, this.mats.foliageDark, pineCount);
    const pineTop = new THREE.InstancedMesh(pineTopGeo, this.mats.foliageDark, pineCount);
    const broadMain = new THREE.InstancedMesh(broadMainGeo, this.mats.foliageBright, broadCount);
    const broadSub = new THREE.InstancedMesh(broadSubGeo, this.mats.foliageBright, broadCount);
    pineLow.castShadow = !this.isSoftwareGl;
    pineTop.castShadow = !this.isSoftwareGl;
    broadMain.castShadow = !this.isSoftwareGl;
    pineLow.receiveShadow = true;
    broadMain.receiveShadow = true;

    let pi = 0;
    let bi = 0;
    treePositions.forEach((tp, idx) => {
      _dummy.position.set(tp.x, tp.y, tp.z);
      _dummy.rotation.set(0, idx * 1.37, 0);
      _dummy.scale.setScalar(tp.scale);
      _dummy.updateMatrix();
      trunks.setMatrixAt(idx, _dummy.matrix);
      if (tp.isPine) {
        _tint.setHSL(0.32 + ((idx * 5) % 8) * 0.008, 0.28, 0.28 + ((idx * 3) % 5) * 0.02);
        pineLow.setMatrixAt(pi, _dummy.matrix);
        pineLow.setColorAt(pi, _tint);
        pineTop.setMatrixAt(pi, _dummy.matrix);
        _tint.offsetHSL(0, 0, 0.05);
        pineTop.setColorAt(pi, _tint);
        pi++;
      } else {
        if (tp.warm) {
          _tint.setHSL(0.14 + ((idx * 3) % 4) * 0.015, 0.44, 0.44);
        } else {
          _tint.setHSL(0.26 + ((idx * 7) % 10) * 0.01, 0.34, 0.39 + ((idx * 5) % 5) * 0.02);
        }
        broadMain.setMatrixAt(bi, _dummy.matrix);
        broadMain.setColorAt(bi, _tint);
        broadSub.setMatrixAt(bi, _dummy.matrix);
        _tint.offsetHSL(0.01, 0, 0.04);
        broadSub.setColorAt(bi, _tint);
        bi++;
      }
    });
    for (const im of [trunks, pineLow, pineTop, broadMain, broadSub]) {
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
      this.scene.add(im);
    }

    // 8. Ultra-subtle outer play-area boundary line
    const framePts = [
      new THREE.Vector3(-WORLD_HALF, 0.06, -WORLD_HALF),
      new THREE.Vector3(WORLD_HALF, 0.06, -WORLD_HALF),
      new THREE.Vector3(WORLD_HALF, 0.06, WORLD_HALF),
      new THREE.Vector3(-WORLD_HALF, 0.06, WORLD_HALF),
      new THREE.Vector3(-WORLD_HALF, 0.06, -WORLD_HALF),
    ];
    const frame = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(framePts),
      new THREE.LineBasicMaterial({ color: 0xf4f1ea, transparent: true, opacity: 0.2 }),
    );
    this.scene.add(frame);
  }

  private buildHarbourPier() {
    const g = new THREE.Group();
    // Timber boardwalk running along west bank near z = -1..+11
    const bw = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.24, 12.5), this.mats.wood);
    bw.position.set(22.9, 0.22, 5.2);
    bw.receiveShadow = true;
    g.add(bw);
    // Pier deck projecting cleanly eastward into river channel at z = 8
    const pier = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.24, 2.2), this.mats.wood);
    pier.position.set(26.2, 0.34, 8.0);
    pier.castShadow = true;
    pier.receiveShadow = true;
    g.add(pier);
    // Support pilings standing firmly into riverbed
    const pilingGeo = new THREE.CylinderGeometry(0.16, 0.19, 1.8, 7);
    for (const px of [23.6, 25.8, 28.0, 29.4]) {
      for (const pz of [7.1, 8.9]) {
        const pile = new THREE.Mesh(pilingGeo, this.mats.concreteDark);
        pile.position.set(px, -0.35, pz);
        g.add(pile);
      }
    }
    // Warm pier end lantern bollard & tiny coastal harbour shack on the boardwalk
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 1.65, 6), this.mats.steelDark);
    post.position.set(29.3, 1.2, 8.0);
    g.add(post);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), this.mats.lampGlow);
    lamp.position.set(29.3, 2.1, 8.0);
    g.add(lamp);
    const shed = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.35, 2.2), this.mats.coastalBlue);
    shed.position.set(22.8, 1.0, 2.1);
    shed.castShadow = true;
    g.add(shed);
    const shedRoof = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.22, 2.45), this.mats.roofTerracotta);
    shedRoof.position.set(22.8, 1.76, 2.1);
    g.add(shedRoof);
    this.scene.add(g);
  }

  public setMode(mode: GameMode) {
    this.mode = mode;
    if (mode === 'playing') {
      // Smoothly pull camera into crisp balanced gameplay overview over Harbourview
      this.camTargetGoal.set(6, 0, 0);
      this.camYawGoal = -0.58;
      this.camDistGoal = 58;
      this.camPitchGoal = 0.60;
    }
    this.updatePreview();
  }

  public setTool(tool: ToolId) {
    this.tool = tool;
    this.roadStart = null;
    this.isPaintingZone = false;
    this.callbacks.onDraftChange(false);
    this.updateGhostForTool();
    this.updatePreview();
    this.callbacks.onHoverFeedback(null);
  }

  public setOverlay(overlay: OverlayId) {
    this.overlay = overlay;
    this.rebuildRoads();
    this.rebuildZones();
    this.rebuildOverlays();
  }

  public setSelection(sel: SelectionRef) {
    this.selection = sel;
    this.updateSelectionRing();
  }

  public setNightMode(night: boolean) {
    this.targetNight = night ? 1 : 0;
    this.mats.setNight(night);
  }

  public setSimSpeed(speed: number) {
    this.simSpeed = speed;
  }

  public focusWorld(x: number, z: number, dist = 42) {
    this.camTargetGoal.set(
      THREE.MathUtils.clamp(x, -WORLD_HALF + 10, WORLD_HALF - 10),
      0,
      THREE.MathUtils.clamp(z, -WORLD_HALF + 10, WORLD_HALF - 10),
    );
    this.camDistGoal = dist;
  }

  public resetCamera() {
    this.camTargetGoal.set(6, 0, 0);
    this.camYawGoal = -0.58;
    this.camPitchGoal = 0.60;
    this.camDistGoal = 58;
  }

  public syncState(state: CityState) {
    this.cityState = state;
    this.setNightMode(state.settings.nightMode);
    this.rebuildTiles();
    this.rebuildRoads();
    this.rebuildZones();
    this.rebuildBuildings();
    this.rebuildFacilities();
    this.rebuildOverlays();
    this.syncVehiclePool();
    this.updateSelectionRing();
  }

  private clearGroup(group: THREE.Group) {
    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      child.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          if (m.geometry && m.userData.ownGeo !== false) {
            m.geometry.dispose();
          }
          if (m.userData.ownMat && !Array.isArray(m.material)) {
            m.material.dispose();
          }
        }
        if ((obj as THREE.Line).isLine) {
          const l = obj as THREE.Line;
          l.geometry?.dispose();
          if (!Array.isArray(l.material)) l.material.dispose();
        }
      });
    }
  }

  private rebuildTiles() {
    this.clearGroup(this.tileGroup);
    for (const tile of this.cityState.tiles) {
      const pts = [
        new THREE.Vector3(tile.minX + 0.18, 0.055, tile.minZ + 0.18),
        new THREE.Vector3(tile.maxX - 0.18, 0.055, tile.minZ + 0.18),
        new THREE.Vector3(tile.maxX - 0.18, 0.055, tile.maxZ - 0.18),
        new THREE.Vector3(tile.minX + 0.18, 0.055, tile.maxZ - 0.18),
        new THREE.Vector3(tile.minX + 0.18, 0.055, tile.minZ + 0.18),
      ];
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      // Clean perimeter line ONLY — zero murky grey rectangles covering grass & river!
      const lineMat = tile.unlocked
        ? new THREE.LineBasicMaterial({ color: 0xf4f1ea, transparent: true, opacity: 0.14 })
        : new THREE.LineDashedMaterial({
            color: 0xe8b949,
            dashSize: 2.2,
            gapSize: 1.8,
            transparent: true,
            opacity: 0.44,
          });
      const line = new THREE.Line(geo, lineMat);
      if (!tile.unlocked) line.computeLineDistances();
      this.tileGroup.add(line);
    }
  }

  private getRoadOverlayColor(edge: RoadEdge): number | null {
    if (this.overlay === 'traffic') {
      if (edge.trafficVolume <= 0) return 0x6b7c8c;
      const los = edge.eng?.los ?? 'A';
      return LOS_HEX[los];
    }
    if (this.overlay === 'noise') {
      const db = edge.eng?.noiseDba ?? 38;
      if (db >= 68) return 0xdc2626;
      if (db >= 60) return 0xf97316;
      if (db >= 52) return 0xeab308;
      return 0x38bdf8;
    }
    if (this.overlay === 'safety') {
      const score = edge.eng?.safetyScore ?? 90;
      if (score < 60) return 0xdc2626;
      if (score < 78) return 0xf59e0b;
      return 0x22c55e;
    }
    if (this.overlay === 'drainage') {
      const risk = edge.eng?.floodRisk ?? 'low';
      if (risk === 'high') return 0xef4444;
      if (risk === 'moderate') return 0x0ea5e9;
      return 0x10b981;
    }
    if (this.overlay === 'graph') {
      return edge.connectedToHighway ? 0x3b8ec4 : 0xd9534f;
    }
    return null;
  }

  private rebuildRoads() {
    this.clearGroup(this.roadGroup);
    this.signalHeads = [];
    const nodeMap = getNodeMap(this.cityState.nodes);
    const adj = buildAdjacency(this.cityState.edges);

    for (const e of this.cityState.edges) {
      const a = nodeMap.get(e.from);
      const b = nodeMap.get(e.to);
      if (!a || !b) continue;
      const spec = ROAD_CATALOG[e.type];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      if (len < 0.2) continue;
      const angle = Math.atan2(dx, dz);
      const mx = (a.x + b.x) * 0.5;
      const mz = (a.z + b.z) * 0.5;
      const isBridge = Boolean(e.isBridge);
      const deckY = isBridge ? 0.52 : 0.1;

      const edgeGroup = new THREE.Group();
      edgeGroup.position.set(mx, 0, mz);
      edgeGroup.rotation.y = angle;
      edgeGroup.userData.edgeId = e.id;

      // Sidewalk base using warm stone paver texture
      const totalW = spec.width + spec.sidewalkWidth * 2;
      const swMat = this.mats.sidewalk.clone();
      const swTex = this.textures.sidewalkMap.clone();
      swTex.needsUpdate = true;
      swTex.repeat.set(Math.max(1, totalW / 3.2), Math.max(1, len / 3.2));
      swMat.map = swTex;

      const swGeo = new THREE.BoxGeometry(totalW, isBridge ? 0.42 : 0.1, len + 0.3);
      const swMesh = new THREE.Mesh(swGeo, swMat);
      swMesh.userData.ownMat = true;
      swMesh.position.y = isBridge ? deckY - 0.21 : 0.05;
      swMesh.receiveShadow = true;
      swMesh.castShadow = isBridge;
      edgeGroup.add(swMesh);

      // Asphalt carriageway with scaled repeating lane markings
      const texClone = this.textures.asphaltMap[e.type].clone();
      texClone.needsUpdate = true;
      texClone.repeat.set(1, Math.max(1, len / 6));
      const overlayColor = this.getRoadOverlayColor(e);
      const roadMat = new THREE.MeshStandardMaterial({
        color: overlayColor !== null ? overlayColor : 0xffffff,
        map: overlayColor !== null ? null : texClone,
        roughness: overlayColor !== null ? 0.55 : 0.86,
        metalness: 0.04,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(spec.width, len), roadMat);
      roadMesh.userData.ownMat = true;
      roadMesh.rotation.x = -Math.PI / 2;
      roadMesh.position.y = deckY + 0.015;
      roadMesh.receiveShadow = true;
      edgeGroup.add(roadMesh);

      // Crisp zebra crosswalks at multi-edge intersections
      if (!isBridge && this.overlay === 'none') {
        const fromDeg = (adj.get(e.from) || []).length;
        const toDeg = (adj.get(e.to) || []).length;
        const cwMat = new THREE.MeshBasicMaterial({
          map: this.textures.crosswalkMap,
          transparent: true,
          opacity: 0.96,
          depthWrite: false,
        });
        const cwOffset = len * 0.5 - 3.1;
        if (cwOffset > 1.8) {
          if (fromDeg >= 3) {
            const cw = new THREE.Mesh(new THREE.PlaneGeometry(spec.width * 0.94, 1.65), cwMat);
            cw.userData.ownMat = true;
            cw.rotation.x = -Math.PI / 2;
            cw.position.set(0, deckY + 0.028, -cwOffset);
            edgeGroup.add(cw);
          }
          if (toDeg >= 3) {
            const cw2 = new THREE.Mesh(new THREE.PlaneGeometry(spec.width * 0.94, 1.65), cwMat.clone());
            cw2.userData.ownMat = true;
            cw2.rotation.x = -Math.PI / 2;
            cw2.position.set(0, deckY + 0.028, cwOffset);
            edgeGroup.add(cw2);
          }
        }
      }

      // One-way directional arrow chevrons painted along one-way carriageways
      if (e.oneWay && e.oneWay !== 'both') {
        const arrowCount = Math.max(1, Math.floor(len / 10));
        const arrowMat = new THREE.MeshBasicMaterial({
          color: 0xf4f1ea,
          transparent: true,
          opacity: 0.9,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        for (let ai = 1; ai <= arrowCount; ai++) {
          const az = -len * 0.5 + (ai / (arrowCount + 1)) * len;
          const cone = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.35, 3), arrowMat);
          cone.userData.ownMat = ai === 1;
          cone.rotation.x = e.oneWay === 'forward' ? Math.PI / 2 : -Math.PI / 2;
          cone.scale.set(1, 1, 0.08);
          cone.position.set(0, deckY + 0.04, az);
          edgeGroup.add(cone);
        }
      }

      // Engineered tied-arch steel river bridge with abutments, cross-bracing & piers
      if (isBridge) {
        const railGeo = new THREE.BoxGeometry(0.24, 0.72, len);
        const span = Math.min(len * 0.36, 10.6);
        const archHeightScale = 0.58;

        for (const side of [-1, 1]) {
          const sx = side * (totalW * 0.5 - 0.16);
          const rail = new THREE.Mesh(railGeo, this.mats.steelDark);
          rail.position.set(sx, deckY + 0.36, 0);
          edgeGroup.add(rail);

          const arch = new THREE.Mesh(
            new THREE.TorusGeometry(span, 0.28, 8, 26, Math.PI),
            this.mats.metal,
          );
          arch.rotation.y = Math.PI / 2;
          arch.scale.set(1, archHeightScale, 1);
          arch.position.set(sx, deckY + 0.14, 0);
          arch.castShadow = true;
          edgeGroup.add(arch);

          // Vertical steel hanger cables connecting arch rib to bridge deck
          for (let hi = -3; hi <= 3; hi++) {
            const hz = (hi / 4) * span;
            const hy = Math.sqrt(Math.max(0, span * span - hz * hz)) * archHeightScale;
            const cable = new THREE.Mesh(
              new THREE.CylinderGeometry(0.055, 0.055, hy, 5),
              this.mats.steelDark,
            );
            cable.position.set(sx, deckY + 0.14 + hy * 0.5, hz);
            edgeGroup.add(cable);
          }

          // Warm deck bollards along bridge railings
          for (const bz of [-span * 0.72, 0, span * 0.72]) {
            const bLamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 6), this.mats.lampGlow);
            bLamp.position.set(sx, deckY + 0.88, bz);
            edgeGroup.add(bLamp);
          }
        }

        // Overhead cross-bracing struts linking left & right steel arches
        for (const bi of [-2, -1, 0, 1, 2]) {
          const bz = (bi / 3.4) * span;
          const by = Math.sqrt(Math.max(0, span * span - bz * bz)) * archHeightScale;
          const strut = new THREE.Mesh(
            new THREE.BoxGeometry(totalW - 0.3, 0.22, 0.26),
            this.mats.metal,
          );
          strut.position.set(0, deckY + 0.14 + by, bz);
          edgeGroup.add(strut);
        }

        // Concrete river piers with flared caps + bank abutments
        for (const pz of [-len * 0.24, len * 0.24]) {
          const pier = new THREE.Mesh(
            new THREE.CylinderGeometry(0.55, 0.72, 1.75, 10),
            this.mats.concreteDark,
          );
          pier.position.set(0, -0.45, pz);
          edgeGroup.add(pier);
          const cap = new THREE.Mesh(new THREE.BoxGeometry(totalW + 0.4, 0.32, 1.35), this.mats.concrete);
          cap.position.set(0, 0.18, pz);
          edgeGroup.add(cap);
        }
        for (const az of [-len * 0.5 + 0.9, len * 0.5 - 0.9]) {
          const abut = new THREE.Mesh(new THREE.BoxGeometry(totalW + 1.0, 1.2, 2.2), this.mats.concrete);
          abut.position.set(0, -0.04, az);
          edgeGroup.add(abut);
        }
      }

      // Street lamps spaced cleanly along avenues & local streets
      if (!isBridge && len >= 14 && (e.type === 'local' || e.type === 'avenue')) {
        const lampCount = Math.max(1, Math.floor(len / 14));
        for (let i = 1; i <= lampCount; i++) {
          const lz = -len * 0.5 + (i / (lampCount + 1)) * len;
          const sx = (i % 2 === 0 ? 1 : -1) * (spec.width * 0.5 + 0.42);
          const pole = new THREE.Mesh(
            new THREE.CylinderGeometry(0.055, 0.08, 2.35, 6),
            this.mats.steelDark,
          );
          pole.position.set(sx, 1.22, lz);
          edgeGroup.add(pole);
          const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.15, 6, 6), this.mats.lampGlow);
          bulb.position.set(sx, 2.42, lz);
          edgeGroup.add(bulb);
        }
      }

      this.roadGroup.add(edgeGroup);
    }

    // Crisp square/octagonal asphalt intersection aprons matching carriageway tone
    for (const n of this.cityState.nodes) {
      const incident = adj.get(n.id) || [];
      if (incident.length === 0) continue;
      let maxW = 3.4;
      let bridgeNode = false;
      for (const { edge } of incident) {
        maxW = Math.max(maxW, ROAD_CATALOG[edge.type].width);
        if (edge.isBridge) bridgeNode = true;
      }
      const padMat = new THREE.MeshStandardMaterial({
        color: 0x333942,
        roughness: 0.88,
        metalness: 0.04,
      });
      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(maxW + 0.25, bridgeNode ? 0.14 : 0.118, maxW + 0.25),
        padMat,
      );
      pad.userData.ownMat = true;
      pad.position.set(n.x, bridgeNode ? 0.475 : 0.059, n.z);
      pad.receiveShadow = true;
      this.roadGroup.add(pad);

      // Physical 3D Roundabout island when intersection control is set to roundabout
      const ctrl = n.eng?.control;
      if (!bridgeNode && ctrl === 'roundabout' && incident.length >= 3) {
        const apron = new THREE.Mesh(
          new THREE.CylinderGeometry(maxW * 0.85, maxW * 0.9, 0.13, 24),
          padMat,
        );
        apron.position.set(n.x, 0.068, n.z);
        this.roadGroup.add(apron);

        const curb = new THREE.Mesh(
          new THREE.CylinderGeometry(maxW * 0.42, maxW * 0.46, 0.24, 20),
          this.mats.sidewalk,
        );
        curb.position.set(n.x, 0.18, n.z);
        this.roadGroup.add(curb);

        const turf = new THREE.Mesh(
          new THREE.CylinderGeometry(maxW * 0.36, maxW * 0.36, 0.26, 20),
          this.mats.roofGreen,
        );
        turf.position.set(n.x, 0.2, n.z);
        this.roadGroup.add(turf);

        const bush = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.65, 0),
          this.mats.foliageBright,
        );
        bush.position.set(n.x, 0.72, n.z);
        this.roadGroup.add(bush);
      }

      // Compact animated traffic signal heads at signalized junctions
      if (!bridgeNode && ctrl === 'signal' && incident.length >= 3) {
        const phase = Math.abs(Math.sin(n.x * 0.17 + n.z * 0.23)) * 12;
        for (const [ox, oz, axis] of [
          [maxW * 0.58, maxW * 0.58, 'ns'],
          [-maxW * 0.58, -maxW * 0.58, 'ew'],
        ] as [number, number, 'ns' | 'ew'][]) {
          const pole = new THREE.Mesh(
            new THREE.CylinderGeometry(0.06, 0.08, 2.9, 6),
            this.mats.steelDark,
          );
          pole.position.set(n.x + ox, 1.5, n.z + oz);
          this.roadGroup.add(pole);

          const head = new THREE.Mesh(
            new THREE.BoxGeometry(0.32, 0.72, 0.32),
            this.mats.steelDark,
          );
          head.position.set(n.x + ox, 3.05, n.z + oz);
          this.roadGroup.add(head);

          const lensMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
          const lens = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), lensMat);
          lens.userData.ownMat = true;
          lens.position.set(n.x + ox, 3.05, n.z + oz);
          this.roadGroup.add(lens);
          this.signalHeads.push({ mat: lensMat, phase, axis });
        }
      }

      // Overlay node markers (graph connectivity / safety conflict & skew / LOS delay)
      if (this.overlay === 'graph') {
        const marker = new THREE.Mesh(
          new THREE.SphereGeometry(0.75, 10, 10),
          new THREE.MeshBasicMaterial({ color: n.isGateway ? 0xf59e0b : 0x22c55e }),
        );
        marker.userData.ownMat = true;
        marker.position.set(n.x, 1.2, n.z);
        this.roadGroup.add(marker);
      } else if (this.overlay === 'safety' && n.eng && n.eng.legCount >= 3) {
        const danger = n.eng.skewWarning || n.eng.conflictPoints >= 24;
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(maxW * 0.65, maxW * 0.92, 24),
          new THREE.MeshBasicMaterial({
            color: danger ? 0xef4444 : n.eng.control === 'roundabout' ? 0x22c55e : 0xeab308,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.85,
            depthWrite: false,
          }),
        );
        ring.userData.ownMat = true;
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(n.x, 0.24, n.z);
        this.roadGroup.add(ring);
      } else if (this.overlay === 'traffic' && n.eng && n.eng.legCount >= 3 && n.eng.enteringVolume > 0) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(maxW * 0.44, maxW * 0.66, 24),
          new THREE.MeshBasicMaterial({
            color: LOS_HEX[n.eng.los],
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.9,
            depthWrite: false,
          }),
        );
        ring.userData.ownMat = true;
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(n.x, 0.23, n.z);
        this.roadGroup.add(ring);
      }
    }
  }

  private rebuildZones() {
    this.clearGroup(this.zoneGroup);
    for (const lot of this.cityState.lots) {
      const overlayTint =
        this.overlay === 'power'
          ? lot.hasPower
            ? 0x4ca66d
            : 0xc94a42
          : this.overlay === 'water'
            ? lot.hasWater
              ? 0x4b9ac4
              : 0xc94a42
            : this.overlay === 'land_value'
              ? lot.landValue >= 60
                ? 0x3f9c64
                : lot.landValue >= 40
                  ? 0xdca03a
                  : 0xc95d47
              : this.overlay === 'services'
                ? lot.serviceScore >= 35
                  ? 0x4b86b4
                  : 0x9aa3ad
                : null;

      // Keep built lots clean (subtle footprint tint only under data overlays)
      if (overlayTint === null && lot.buildingId) continue;

      const mat = new THREE.MeshBasicMaterial({
        color: overlayTint !== null ? overlayTint : 0xffffff,
        map: overlayTint !== null ? null : this.textures.zoneMaps[lot.zone],
        transparent: true,
        opacity: overlayTint !== null ? 0.78 : 0.9,
        depthWrite: false,
      });
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(CELL_SIZE - 0.25, CELL_SIZE - 0.25), mat);
      plane.userData.ownMat = true;
      plane.rotation.x = -Math.PI / 2;
      plane.position.set(lot.x, 0.045, lot.z);
      this.zoneGroup.add(plane);
    }
  }

  private rebuildBuildings() {
    const aliveIds = new Set<string>();
    for (const b of this.cityState.buildings) {
      aliveIds.add(b.id);
      const sig = `${b.zone}_${b.level}_${b.variant}`;
      const existing = this.buildingMeshes.get(b.id);
      if (existing && existing.sig === sig) {
        existing.mesh.position.set(b.x, 0.02, b.z);
        existing.mesh.rotation.y = b.facing;
        continue;
      }
      if (existing) {
        this.buildingGroup.remove(existing.mesh);
        this.buildingMeshes.delete(b.id);
      }
      const mesh = buildZoneBuildingMesh(b, this.mats);
      mesh.position.set(b.x, 0.02, b.z);
      mesh.rotation.y = b.facing;
      const isNew = b.createdAtTick > 0;
      mesh.scale.setScalar(isNew ? 0.2 : 1.0);
      this.buildingGroup.add(mesh);
      this.buildingMeshes.set(b.id, { mesh, sig, age: isNew ? 0 : 1 });
    }

    for (const [id, entry] of this.buildingMeshes.entries()) {
      if (!aliveIds.has(id)) {
        this.buildingGroup.remove(entry.mesh);
        this.buildingMeshes.delete(id);
      }
    }
  }

  private rebuildFacilities() {
    const alive = new Set<string>();
    for (const f of this.cityState.facilities) {
      alive.add(f.id);
      const existing = this.facilityMeshes.get(f.id);
      if (existing && existing.kind === f.kind) {
        existing.mesh.position.set(f.x, 0.02, f.z);
        existing.mesh.rotation.y = f.facing;
        continue;
      }
      if (existing) {
        this.facilityGroup.remove(existing.mesh);
        this.facilityMeshes.delete(f.id);
      }
      const mesh = buildFacilityMesh(f.kind, this.mats);
      mesh.position.set(f.x, 0.02, f.z);
      mesh.rotation.y = f.facing;
      const isNew = f.createdAtTick > 0;
      mesh.scale.setScalar(isNew ? 0.25 : 1.0);
      this.facilityGroup.add(mesh);
      this.facilityMeshes.set(f.id, { mesh, kind: f.kind, age: isNew ? 0 : 1 });
    }

    for (const [id, entry] of this.facilityMeshes.entries()) {
      if (!alive.has(id)) {
        this.facilityGroup.remove(entry.mesh);
        this.facilityMeshes.delete(id);
      }
    }

    this.turbines = [];
    for (const entry of this.facilityMeshes.values()) {
      if (entry.kind === 'wind_turbine') {
        const rotor = entry.mesh.getObjectByName('turbine_rotor');
        if (rotor) this.turbines.push(rotor);
      }
    }
  }

  private rebuildOverlays() {
    this.clearGroup(this.overlayGroup);
    if (this.overlay === 'none' || this.overlay === 'traffic' || this.overlay === 'graph') return;

    for (const f of this.cityState.facilities) {
      const spec = FACILITY_CATALOG[f.kind];
      let color: number | null = null;
      if (this.overlay === 'power' && spec.powerSupply > 0) color = 0xe8b949;
      if (this.overlay === 'water' && spec.waterSupply > 0) color = 0x4b9ac4;
      if (this.overlay === 'services' && spec.serviceType) color = 0x5ca96c;
      if (this.overlay === 'land_value' && spec.landValueBoost > 0) color = 0x4ea86d;
      if (color === null) continue;

      const disc = new THREE.Mesh(
        new THREE.CircleGeometry(spec.radius, 40),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.14,
          depthWrite: false,
        }),
      );
      disc.userData.ownMat = true;
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(f.x, 0.06, f.z);
      this.overlayGroup.add(disc);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(spec.radius - 0.35, spec.radius, 48),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.55,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      ring.userData.ownMat = true;
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(f.x, 0.065, f.z);
      this.overlayGroup.add(ring);
    }
  }

  private syncVehiclePool() {
    const activeEdges = this.cityState.edges.filter((e) => e.length >= 6);
    const desired =
      activeEdges.length === 0
        ? 0
        : Math.min(28, Math.max(5, Math.floor(this.cityState.metrics.population / 8) + 2));

    const palette = [0xd45d5d, 0x4f7cac, 0xe8b949, 0xebe3d3, 0x5c9150, 0xd97236, 0x6f757e];
    while (this.vehicles.length < desired && activeEdges.length > 0) {
      const idx = this.vehicles.length;
      const edge = activeEdges[idx % activeEdges.length];
      const isTruck = idx % 5 === 0;
      const mesh = buildVehicleMesh(palette[idx % palette.length], isTruck, this.mats);
      this.vehicleGroup.add(mesh);
      this.vehicles.push({
        mesh,
        edgeId: edge.id,
        t: (idx * 0.27) % 1,
        dir: idx % 2 === 0 ? 1 : -1,
        speed: isTruck ? 4.2 : 5.8 + (idx % 3) * 0.85,
      });
    }
    while (this.vehicles.length > desired) {
      const v = this.vehicles.pop()!;
      this.vehicleGroup.remove(v.mesh);
    }
  }

  private updateSelectionRing() {
    if (!this.selection) {
      this.selectionRing.visible = false;
      return;
    }
    if (this.selection.kind === 'lot') {
      const lot = this.cityState.lots.find((l) => l.id === this.selection!.id);
      if (lot) {
        this.selectionRing.position.set(lot.x, 0.16, lot.z);
        this.selectionRing.scale.setScalar(1);
        this.selectionRing.visible = true;
        return;
      }
    } else if (this.selection.kind === 'facility') {
      const f = this.cityState.facilities.find((item) => item.id === this.selection!.id);
      if (f) {
        this.selectionRing.position.set(f.x, 0.16, f.z);
        this.selectionRing.scale.setScalar(1.08);
        this.selectionRing.visible = true;
        return;
      }
    } else if (this.selection.kind === 'edge') {
      const e = this.cityState.edges.find((item) => item.id === this.selection!.id);
      const nodeMap = getNodeMap(this.cityState.nodes);
      const a = e && nodeMap.get(e.from);
      const b = e && nodeMap.get(e.to);
      if (a && b) {
        this.selectionRing.position.set((a.x + b.x) * 0.5, e!.isBridge ? 0.65 : 0.18, (a.z + b.z) * 0.5);
        this.selectionRing.scale.setScalar(0.85);
        this.selectionRing.visible = true;
        return;
      }
    } else if (this.selection.kind === 'node') {
      const n = this.cityState.nodes.find((item) => item.id === this.selection!.id);
      if (n) {
        this.selectionRing.position.set(n.x, 0.26, n.z);
        this.selectionRing.scale.setScalar(1.25);
        this.selectionRing.visible = true;
        return;
      }
    }
    this.selectionRing.visible = false;
  }

  private updateGhostForTool() {
    if (this.ghostMesh) {
      this.previewGroup.remove(this.ghostMesh);
      this.ghostMesh = null;
      this.ghostKind = null;
    }
    this.ghostRadiusRing.visible = false;

    if (this.tool.startsWith('place_')) {
      const kind = this.tool.slice(6) as FacilityKind;
      const spec = FACILITY_CATALOG[kind];
      const mesh = buildFacilityMesh(kind, this.mats);
      mesh.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          if (m.material !== this.mats.shadowPlane) {
            const clone = (m.material as THREE.Material).clone();
            clone.transparent = true;
            clone.opacity = 0.62;
            m.material = clone;
            m.userData.ownMat = true;
          }
        }
      });
      mesh.visible = false;
      this.previewGroup.add(mesh);
      this.ghostMesh = mesh;
      this.ghostKind = kind;
      this.ghostRadiusRing.scale.setScalar(spec.radius);
    }
  }

  private updatePreview() {
    const keep = new Set<THREE.Object3D>([this.selectionRing, this.ghostRadiusRing]);
    if (this.ghostMesh) keep.add(this.ghostMesh);
    for (let i = this.previewGroup.children.length - 1; i >= 0; i--) {
      const child = this.previewGroup.children[i];
      if (!keep.has(child)) {
        this.previewGroup.remove(child);
        if ((child as THREE.Mesh).isMesh) {
          (child as THREE.Mesh).geometry.dispose();
          const m = (child as THREE.Mesh).material;
          if (!Array.isArray(m)) m.dispose();
        }
      }
    }
    if (this.ghostMesh) this.ghostMesh.visible = false;
    this.ghostRadiusRing.visible = false;

    if (this.mode !== 'playing' || !this.hoverWorld) return;

    const now = performance.now();
    const shouldEmit = now - this.lastHoverEmit > 45;

    if (this.tool.startsWith('road_')) {
      const type = this.tool.slice(5) as RoadType;
      const snap = snapWorldPoint(this.cityState.nodes, this.cityState.edges, this.hoverWorld.x, this.hoverWorld.z);

      const snapRing = new THREE.Mesh(
        new THREE.RingGeometry(1.1, 1.55, 24),
        new THREE.MeshBasicMaterial({
          color: snap.isSnapped ? 0x4ea86d : 0xf4f1ea,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
        }),
      );
      snapRing.rotation.x = -Math.PI / 2;
      snapRing.position.set(snap.x, 0.22, snap.z);
      this.previewGroup.add(snapRing);

      if (this.roadStart) {
        const check = validateRoadPlacement(this.cityState, this.roadStart, { x: snap.x, z: snap.z }, type);
        const dx = snap.x - this.roadStart.x;
        const dz = snap.z - this.roadStart.z;
        const len = Math.max(0.5, Math.hypot(dx, dz));
        const spec = ROAD_CATALOG[type];

        const bar = new THREE.Mesh(
          new THREE.BoxGeometry(spec.width + spec.sidewalkWidth * 1.6, 0.2, len),
          new THREE.MeshBasicMaterial({
            color: check.valid ? 0x4ea86d : 0xc94a42,
            transparent: true,
            opacity: 0.6,
            depthWrite: false,
          }),
        );
        bar.position.set((this.roadStart.x + snap.x) * 0.5, 0.25, (this.roadStart.z + snap.z) * 0.5);
        bar.rotation.y = Math.atan2(dx, dz);
        this.previewGroup.add(bar);

        if (shouldEmit) {
          this.lastHoverEmit = now;
          const engSuffix = ` · ${check.gradePct}% grade · SSD ${check.ssdMeters}m · ${check.cutFillM3}m³`;
          const gradeWarn = check.gradeWarning
            ? `Steep grade (max ${check.maxAllowedGradePct}%)`
            : undefined;
          this.callbacks.onHoverFeedback({
            active: true,
            label: `${check.isBridge ? 'Bridge' : spec.label} · ${Math.round(check.length)}m${engSuffix}`,
            valid: check.valid,
            cost: check.cost,
            reason: check.reason || gradeWarn,
            screenX: this.hoverScreen.x,
            screenY: this.hoverScreen.y,
            isRoadDraft: true,
          });
        }
      } else if (shouldEmit) {
        this.lastHoverEmit = now;
        this.callbacks.onHoverFeedback({
          active: true,
          label: snap.isSnapped ? 'Click to start from junction' : 'Click to place road start',
          valid: true,
          screenX: this.hoverScreen.x,
          screenY: this.hoverScreen.y,
        });
      }
      return;
    }

    if (this.tool.startsWith('zone_')) {
      const cell = worldToCell(this.hoverWorld.x, this.hoverWorld.z);
      const pos = cellToWorld(cell.cx, cell.cz);
      const isErase = this.tool === 'zone_erase';
      const check = isErase
        ? { valid: true, cost: 0, reason: undefined }
        : validateZoneCell(this.cityState, cell.cx, cell.cz, this.tool.slice(5) as ZoneType);

      const box = new THREE.Mesh(
        new THREE.PlaneGeometry(CELL_SIZE - 0.12, CELL_SIZE - 0.12),
        new THREE.MeshBasicMaterial({
          color: isErase ? 0xc94a42 : check.valid ? 0x4ea86d : 0xc94a42,
          transparent: true,
          opacity: 0.52,
          depthWrite: false,
        }),
      );
      box.rotation.x = -Math.PI / 2;
      box.position.set(pos.x, 0.19, pos.z);
      this.previewGroup.add(box);

      if (shouldEmit) {
        this.lastHoverEmit = now;
        this.callbacks.onHoverFeedback({
          active: true,
          label: isErase ? 'Erase Zone' : `Zone ${this.tool.slice(5)}`,
          valid: check.valid,
          cost: isErase ? undefined : check.cost,
          reason: check.reason,
          screenX: this.hoverScreen.x,
          screenY: this.hoverScreen.y,
        });
      }
      return;
    }

    if (this.tool.startsWith('place_') && this.ghostMesh && this.ghostKind) {
      const cell = worldToCell(this.hoverWorld.x, this.hoverWorld.z);
      const pos = cellToWorld(cell.cx, cell.cz);
      const check = validateFacilityPlacement(this.cityState, cell.cx, cell.cz, this.ghostKind);
      this.ghostMesh.visible = true;
      this.ghostMesh.position.set(pos.x, 0.05, pos.z);
      this.ghostMesh.rotation.y = check.facing;

      this.ghostRadiusRing.visible = true;
      this.ghostRadiusRing.position.set(pos.x, 0.14, pos.z);
      (this.ghostRadiusRing.material as THREE.MeshBasicMaterial).color.setHex(
        check.valid ? 0xe09f3e : 0xc94a42,
      );

      if (shouldEmit) {
        this.lastHoverEmit = now;
        this.callbacks.onHoverFeedback({
          active: true,
          label: FACILITY_CATALOG[this.ghostKind].label,
          valid: check.valid,
          cost: check.cost,
          reason: check.reason,
          screenX: this.hoverScreen.x,
          screenY: this.hoverScreen.y,
        });
      }
      return;
    }

    if (this.tool === 'bulldoze') {
      const cell = worldToCell(this.hoverWorld.x, this.hoverWorld.z);
      const pos = cellToWorld(cell.cx, cell.cz);
      const marker = new THREE.Mesh(
        new THREE.RingGeometry(1.7, 2.2, 24),
        new THREE.MeshBasicMaterial({
          color: 0xc94a42,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
        }),
      );
      marker.rotation.x = -Math.PI / 2;
      marker.position.set(pos.x, 0.2, pos.z);
      this.previewGroup.add(marker);
    } else if (shouldEmit) {
      this.lastHoverEmit = now;
      this.callbacks.onHoverFeedback(null);
    }
  }

  private screenToGround(clientX: number, clientY: number): Vec2 | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    _raycaster.setFromCamera(_ndc, this.camera);
    const hit = _raycaster.ray.intersectPlane(_groundPlane, _hitPoint);
    if (!hit) return null;
    return { x: hit.x, z: hit.z };
  }

  private pickTargetAt(world: Vec2): SelectionRef {
    // 1. Facilities
    for (const f of this.cityState.facilities) {
      if (Math.hypot(f.x - world.x, f.z - world.z) < 2.2) {
        return { kind: 'facility', id: f.id };
      }
    }
    // 2. Multi-leg intersections (clickable so engineers can inspect delay, skew & toggle roundabout/signal!)
    for (const n of this.cityState.nodes) {
      if ((n.eng?.legCount ?? 0) >= 3 && Math.hypot(n.x - world.x, n.z - world.z) < 3.4) {
        return { kind: 'node', id: n.id };
      }
    }
    // 3. Zoned lots / buildings
    const cell = worldToCell(world.x, world.z);
    const lot = this.cityState.lots.find((l) => l.cx === cell.cx && l.cz === cell.cz);
    if (lot) {
      return { kind: 'lot', id: lot.id };
    }
    const nodeMap = getNodeMap(this.cityState.nodes);
    let bestEdge: RoadEdge | null = null;
    let bestDist = 3.2;
    for (const e of this.cityState.edges) {
      const a = nodeMap.get(e.from);
      const b = nodeMap.get(e.to);
      if (!a || !b) continue;
      const p = projectPointToSegment(world.x, world.z, a.x, a.z, b.x, b.z);
      if (p.dist < bestDist) {
        bestDist = p.dist;
        bestEdge = e;
      }
    }
    if (bestEdge) {
      return { kind: 'edge', id: bestEdge.id };
    }
    for (const t of this.cityState.tiles) {
      if (!t.unlocked && world.x >= t.minX && world.x <= t.maxX && world.z >= t.minZ && world.z <= t.maxZ) {
        return { kind: 'tile', id: t.id };
      }
    }
    return null;
  }

  private handlePrimaryClick(world: Vec2) {
    if (this.tool.startsWith('road_')) {
      const type = this.tool.slice(5) as RoadType;
      const snap = snapWorldPoint(this.cityState.nodes, this.cityState.edges, world.x, world.z);
      if (!this.roadStart) {
        this.roadStart = { x: snap.x, z: snap.z };
        this.callbacks.onDraftChange(true);
      } else {
        this.callbacks.onBuildRoad(this.roadStart, { x: snap.x, z: snap.z }, type);
        this.roadStart = null;
        this.callbacks.onDraftChange(false);
      }
      this.updatePreview();
      return;
    }

    if (this.tool.startsWith('zone_')) {
      const cell = worldToCell(world.x, world.z);
      if (this.tool === 'zone_erase') {
        this.callbacks.onEraseZone(cell.cx, cell.cz);
      } else {
        this.callbacks.onPaintZone(cell.cx, cell.cz, this.tool.slice(5) as ZoneType);
      }
      return;
    }

    if (this.tool.startsWith('place_')) {
      const cell = worldToCell(world.x, world.z);
      this.callbacks.onPlaceFacility(cell.cx, cell.cz, this.tool.slice(6) as FacilityKind);
      return;
    }

    const picked = this.pickTargetAt(world);
    if (this.tool === 'bulldoze') {
      if (picked && picked.kind !== 'tile') {
        this.callbacks.onBulldozeAt(picked);
      }
      return;
    }

    this.selection = picked;
    this.updateSelectionRing();
    this.callbacks.onSelect(picked);
  }

  private bindEvents() {
    const dom = this.renderer.domElement;

    const onPointerDown = (e: PointerEvent) => {
      if (this.mode !== 'playing') return;
      this.activeButton = e.button;
      this.lastPointer = { x: e.clientX, y: e.clientY };
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
      this.movedSinceDown = false;
      if (e.button === 0 && this.tool.startsWith('zone_')) {
        this.isPaintingZone = true;
        this.lastPaintedCellKey = '';
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      this.hoverScreen = { x: e.clientX, y: e.clientY };
      if (this.mode !== 'playing') return;

      const dx = e.clientX - this.lastPointer.x;
      const dy = e.clientY - this.lastPointer.y;
      if (Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y) > 6) {
        this.movedSinceDown = true;
      }
      this.lastPointer = { x: e.clientX, y: e.clientY };

      if (this.activeButton === 2) {
        this.camYawGoal -= dx * 0.0065;
        this.camPitchGoal = THREE.MathUtils.clamp(this.camPitchGoal + dy * 0.0055, 0.3, 1.32);
        return;
      }
      if (this.activeButton === 1 || (this.activeButton === 0 && this.tool === 'inspect')) {
        const panScale = this.camDist * 0.0014;
        _camForward.set(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw));
        _camRight.crossVectors(_camForward, _up).normalize();
        this.camTargetGoal.addScaledVector(_camRight, -dx * panScale);
        this.camTargetGoal.addScaledVector(_camForward, dy * panScale);
        this.clampTarget();
        return;
      }

      const ground = this.screenToGround(e.clientX, e.clientY);
      this.hoverWorld = ground;
      if (ground && this.isPaintingZone && this.activeButton === 0 && this.tool.startsWith('zone_')) {
        const cell = worldToCell(ground.x, ground.z);
        const key = `${cell.cx},${cell.cz}`;
        if (key !== this.lastPaintedCellKey) {
          this.lastPaintedCellKey = key;
          if (this.tool === 'zone_erase') this.callbacks.onEraseZone(cell.cx, cell.cz);
          else this.callbacks.onPaintZone(cell.cx, cell.cz, this.tool.slice(5) as ZoneType);
        }
      }
      this.updatePreview();
    };

    const onPointerUp = (e: PointerEvent) => {
      if (this.mode === 'playing') {
        if (e.button === 2 && !this.movedSinceDown) {
          if (this.roadStart) {
            this.roadStart = null;
            this.callbacks.onDraftChange(false);
            this.updatePreview();
          }
        } else if (e.button === 0 && !this.movedSinceDown) {
          const ground = this.screenToGround(e.clientX, e.clientY);
          if (ground) this.handlePrimaryClick(ground);
        }
      }
      this.activeButton = null;
      this.isPaintingZone = false;
    };

    const onWheel = (e: WheelEvent) => {
      if (this.mode !== 'playing') return;
      e.preventDefault();
      this.camDistGoal = THREE.MathUtils.clamp(this.camDistGoal * (1 + e.deltaY * 0.001), 20, 128);
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        this.pinchDist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY,
        );
      }
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && this.pinchDist !== null && this.mode === 'playing') {
        const d = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY,
        );
        const ratio = this.pinchDist / Math.max(10, d);
        this.camDistGoal = THREE.MathUtils.clamp(this.camDistGoal * ratio, 20, 128);
        this.pinchDist = d;
      }
    };
    const onTouchEnd = () => {
      this.pinchDist = null;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      this.keys.add(e.code);
      if (e.code === 'Escape' && this.roadStart) {
        this.roadStart = null;
        this.callbacks.onDraftChange(false);
        this.updatePreview();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => this.keys.delete(e.code);
    const onBlur = () => {
      this.keys.clear();
      this.activeButton = null;
      this.isPaintingZone = false;
    };
    const onLost = (e: Event) => e.preventDefault();

    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: false });
    dom.addEventListener('contextmenu', onContextMenu);
    dom.addEventListener('touchstart', onTouchStart, { passive: true });
    dom.addEventListener('touchmove', onTouchMove, { passive: true });
    dom.addEventListener('touchend', onTouchEnd);
    dom.addEventListener('webglcontextlost', onLost);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    this.unbindListeners = () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
      dom.removeEventListener('contextmenu', onContextMenu);
      dom.removeEventListener('touchstart', onTouchStart);
      dom.removeEventListener('touchmove', onTouchMove);
      dom.removeEventListener('touchend', onTouchEnd);
      dom.removeEventListener('webglcontextlost', onLost);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }

  private unbindListeners: () => void = () => {};

  private clampTarget() {
    this.camTargetGoal.x = THREE.MathUtils.clamp(this.camTargetGoal.x, -WORLD_HALF + 8, WORLD_HALF - 8);
    this.camTargetGoal.z = THREE.MathUtils.clamp(this.camTargetGoal.z, -WORLD_HALF + 8, WORLD_HALF - 8);
  }

  private handleResize() {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private updateCamera(dt: number) {
    if (this.mode === 'title') {
      // Low cinematic postcard sweep framing sailboats, pier, bridge, skyline, lighthouse & open sky dome
      this.titleTime += dt;
      this.camTargetGoal.set(4, 4.8, -6);
      this.camYawGoal = 0.56 + Math.sin(this.titleTime * 0.12) * 0.16;
      this.camPitchGoal = 0.14;
      this.camDistGoal = 56;
    } else if (this.mode === 'playing') {
      const panSpeed = (28 + this.camDist * 0.45) * dt;
      _camForward.set(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw));
      _camRight.crossVectors(_camForward, _up).normalize();
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) this.camTargetGoal.addScaledVector(_camForward, panSpeed);
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) this.camTargetGoal.addScaledVector(_camForward, -panSpeed);
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) this.camTargetGoal.addScaledVector(_camRight, panSpeed);
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) this.camTargetGoal.addScaledVector(_camRight, -panSpeed);
      if (this.keys.has('KeyQ')) this.camYawGoal += 1.45 * dt;
      if (this.keys.has('KeyE')) this.camYawGoal -= 1.45 * dt;
      this.clampTarget();
    }

    const damp = this.isSoftwareGl ? 1 : 1 - Math.exp(-8.5 * dt);
    this.camTarget.lerp(this.camTargetGoal, damp);
    this.camYaw += (this.camYawGoal - this.camYaw) * damp;
    this.camPitch += (this.camPitchGoal - this.camPitch) * damp;
    this.camDist += (this.camDistGoal - this.camDist) * damp;

    const horiz = Math.cos(this.camPitch) * this.camDist;
    const vert = Math.sin(this.camPitch) * this.camDist;
    this.camera.position.set(
      this.camTarget.x + Math.sin(this.camYaw) * horiz,
      this.camTarget.y + vert,
      this.camTarget.z + Math.cos(this.camYaw) * horiz,
    );
    this.camera.lookAt(this.camTarget);
  }

  private updateAtmosphere(dt: number) {
    this.nightFactor = THREE.MathUtils.lerp(
      this.nightFactor,
      this.targetNight,
      this.isSoftwareGl ? 1 : 1 - Math.exp(-4.5 * dt),
    );
    const nf = this.nightFactor;
    this.skyMat.uniforms.uNight.value = nf;

    const bg = this.scene.background as THREE.Color;
    // Day #d8e6f0 -> Night #22324c matching horizon shader
    bg.setRGB(
      THREE.MathUtils.lerp(0.84, 0.13, nf),
      THREE.MathUtils.lerp(0.9, 0.19, nf),
      THREE.MathUtils.lerp(0.94, 0.3, nf),
    );
    (this.scene.fog as THREE.Fog).color.copy(bg);

    this.cloudMat.color.setRGB(
      THREE.MathUtils.lerp(0.985, 0.25, nf),
      THREE.MathUtils.lerp(0.972, 0.31, nf),
      THREE.MathUtils.lerp(0.948, 0.44, nf),
    );

    this.scene.environmentIntensity = THREE.MathUtils.lerp(0.85, 0.14, nf);
    this.sunLight.intensity = THREE.MathUtils.lerp(2.02, 0.28, nf);
    this.sunLight.color.setRGB(
      THREE.MathUtils.lerp(1.0, 0.5, nf),
      THREE.MathUtils.lerp(0.89, 0.62, nf),
      THREE.MathUtils.lerp(0.7, 0.96, nf),
    );
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.48, 0.2, nf);
    this.rimLight.intensity = THREE.MathUtils.lerp(0.52, 0.16, nf);

    // Gentle river ripple scroll
    this.waterBumpOffset = (this.waterBumpOffset + dt * 0.06) % 1;
    this.textures.waterBump.offset.y = this.waterBumpOffset;
  }

  private updateAnimations(dt: number) {
    this.elapsedTime += dt;
    const simMul = this.mode === 'paused' ? 0 : this.simSpeed === 0 ? 0.15 : Math.min(2.2, this.simSpeed * 0.85);

    // Drift clouds serenely across sky dome
    for (const c of this.clouds) {
      c.group.position.x += c.speed * dt;
      if (c.group.position.x > 210) c.group.position.x = -210;
      c.group.position.y = c.baseY + Math.sin(this.elapsedTime * 0.25 + c.phase) * 0.65;
    }

    // Sailboats gently bobbing & gliding along the river curve
    for (const b of this.boats) {
      const bobY = 0.08 + Math.sin(this.elapsedTime * 1.9 + b.phase) * 0.045;
      const roll = Math.sin(this.elapsedTime * 1.3 + b.phase) * 0.04;
      if (b.anchored) {
        b.mesh.position.set(b.baseX, bobY, b.z);
        b.mesh.rotation.z = roll;
      } else {
        b.z += b.speed * b.dir * Math.max(0.35, simMul) * dt;
        if (b.z > 82) b.z = -82;
        if (b.z < -82) b.z = 82;
        const cx = riverCenterX(b.z) + b.laneOffset;
        const nextCx = riverCenterX(b.z + b.dir * 2.0) + b.laneOffset;
        const heading = Math.atan2(nextCx - cx, b.dir * 2.0);
        b.mesh.position.set(cx, bobY, b.z);
        b.mesh.rotation.y = heading;
        b.mesh.rotation.z = roll;
      }
    }

    // Spin wind turbines
    for (const r of this.turbines) {
      r.rotation.z -= dt * (1.85 * Math.max(0.4, simMul));
    }

    // Pop-in animation for newly spawned buildings & facilities
    for (const entry of this.buildingMeshes.values()) {
      if (entry.age < 1) {
        entry.age = Math.min(1, entry.age + dt * 3.8);
        const s = 0.2 + 0.8 * (1 - Math.pow(1 - entry.age, 3));
        entry.mesh.scale.setScalar(s);
      }
    }
    for (const entry of this.facilityMeshes.values()) {
      if (entry.age < 1) {
        entry.age = Math.min(1, entry.age + dt * 3.4);
        const s = 0.25 + 0.75 * (1 - Math.pow(1 - entry.age, 3));
        entry.mesh.scale.setScalar(s);
      }
    }

    // Cycle animated traffic signal heads (Green / Amber / Red)
    for (const sh of this.signalHeads) {
      const cycle = (this.elapsedTime + sh.phase) % 12;
      const inNs = cycle < 5.0;
      const inNsAmber = cycle >= 5.0 && cycle < 6.0;
      const inEw = cycle >= 6.0 && cycle < 11.0;
      const inEwAmber = cycle >= 11.0;
      if (sh.axis === 'ns') {
        sh.mat.color.setHex(inNs ? 0x22c55e : inNsAmber ? 0xf59e0b : 0xef4444);
      } else {
        sh.mat.color.setHex(inEw ? 0x22c55e : inEwAmber ? 0xf59e0b : 0xef4444);
      }
    }

    // Advance vehicle agents along road graph obeying BPR speeds, one-way rules & signal queues
    if (this.vehicles.length === 0) return;
    const nodeMap = getNodeMap(this.cityState.nodes);
    const adj = buildAdjacency(this.cityState.edges);
    const edgeMap = new Map<string, RoadEdge>();
    for (const e of this.cityState.edges) edgeMap.set(e.id, e);

    for (const v of this.vehicles) {
      let edge = edgeMap.get(v.edgeId);
      if (!edge) {
        const first = this.cityState.edges[0];
        if (!first) continue;
        v.edgeId = first.id;
        edge = first;
      }
      const a = nodeMap.get(edge.from);
      const b = nodeMap.get(edge.to);
      if (!a || !b) continue;

      // Enforce red-light stop queue when approaching a signalized node
      const headingTo = v.dir === 1 ? b : a;
      const distToEnd = (v.dir === 1 ? 1 - v.t : v.t) * edge.length;
      let stoppedAtRed = false;
      if (headingTo.eng?.control === 'signal' && distToEnd > 2.2 && distToEnd < 5.2) {
        const phase = Math.abs(Math.sin(headingTo.x * 0.17 + headingTo.z * 0.23)) * 12;
        const cycle = (this.elapsedTime + phase) % 12;
        const isNsApproach = Math.abs(b.z - a.z) >= Math.abs(b.x - a.x);
        const green = isNsApproach ? cycle < 5.0 : cycle >= 6.0 && cycle < 11.0;
        if (!green) stoppedAtRed = true;
      }

      // Scale vehicle speed directly by real BPR congestedSpeed / posted speedLimit ratio
      const speedRatio = edge.eng
        ? Math.max(0.22, edge.eng.congestedSpeedKmh / Math.max(20, edge.speedLimit))
        : 1 - Math.min(0.65, edge.congestion * 0.55);
      const roundaboutSlow = headingTo.eng?.control === 'roundabout' && distToEnd < 6 ? 0.62 : 1;
      const step = stoppedAtRed
        ? 0
        : ((v.speed * speedRatio * roundaboutSlow * Math.max(0.25, simMul)) / Math.max(1, edge.length)) * dt;
      v.t += step * v.dir;

      if (v.t >= 1 || v.t <= 0) {
        const arrivalNodeId = v.t >= 1 ? edge.to : edge.from;
        const options = (adj.get(arrivalNodeId) || []).filter((opt) => {
          if (opt.edge.id === edge!.id) return false;
          // Obey one-way direction restrictions
          if (opt.edge.oneWay === 'forward' && opt.edge.from !== arrivalNodeId) return false;
          if (opt.edge.oneWay === 'reverse' && opt.edge.to !== arrivalNodeId) return false;
          return true;
        });
        if (options.length > 0) {
          const pick = options[Math.floor(Math.random() * options.length)];
          v.edgeId = pick.edge.id;
          if (pick.edge.from === arrivalNodeId) {
            v.dir = 1;
            v.t = 0.02;
          } else {
            v.dir = -1;
            v.t = 0.98;
          }
        } else {
          // Dead end: only U-turn if road allows both ways
          if (!edge.oneWay || edge.oneWay === 'both') {
            v.dir = v.dir === 1 ? -1 : 1;
          }
          v.t = THREE.MathUtils.clamp(v.t, 0.02, 0.98);
        }
        edge = edgeMap.get(v.edgeId)!;
      }

      const na = nodeMap.get(edge.from);
      const nb = nodeMap.get(edge.to);
      if (!na || !nb) continue;
      const dx = nb.x - na.x;
      const dz = nb.z - na.z;
      const len = Math.max(0.01, Math.hypot(dx, dz));
      const fwdX = (dx / len) * v.dir;
      const fwdZ = (dz / len) * v.dir;
      const rightX = -fwdZ;
      const rightZ = fwdX;
      const laneOff = ROAD_CATALOG[edge.type].width * 0.24;

      v.mesh.position.set(
        na.x + dx * v.t + rightX * laneOff,
        edge.isBridge ? 0.56 : 0.145,
        na.z + dz * v.t + rightZ * laneOff,
      );
      v.mesh.rotation.y = Math.atan2(fwdX, fwdZ);
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private scheduleNext() {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private tick() {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.updateCamera(dt);
    this.updateAtmosphere(dt);
    this.updateAnimations(dt);

    this.renderer.render(this.scene, this.camera);
    this.scheduleNext();
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.unbindListeners();
    this.clearGroup(this.tileGroup);
    this.clearGroup(this.roadGroup);
    this.clearGroup(this.zoneGroup);
    this.clearGroup(this.overlayGroup);
    this.skyMat.dispose();
    this.cloudMat.dispose();
    this.textures.dispose();
    this.mats.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

export type { RoadNode };
