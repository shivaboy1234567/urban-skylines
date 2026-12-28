import * as THREE from 'three';
import type { BuildingRecord, FacilityKind } from './types';
import type { CityTextureSet } from './textures';

/** Shared PBR material library tuned for rich architectural diorama contrast */
export interface SharedMaterials {
  concrete: THREE.MeshStandardMaterial;
  concreteDark: THREE.MeshStandardMaterial;
  sidewalk: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  steelDark: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  windowFacade: THREE.MeshStandardMaterial;
  roofTerracotta: THREE.MeshStandardMaterial;
  roofSlate: THREE.MeshStandardMaterial;
  roofGreen: THREE.MeshStandardMaterial;
  roofTeal: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  cream: THREE.MeshStandardMaterial;
  sand: THREE.MeshStandardMaterial;
  brick: THREE.MeshStandardMaterial;
  ochre: THREE.MeshStandardMaterial;
  coral: THREE.MeshStandardMaterial;
  coastalBlue: THREE.MeshStandardMaterial;
  industrialGray: THREE.MeshStandardMaterial;
  hazardAmber: THREE.MeshStandardMaterial;
  whiteTrim: THREE.MeshStandardMaterial;
  foliageDark: THREE.MeshStandardMaterial;
  foliageBright: THREE.MeshStandardMaterial;
  foliageWarm: THREE.MeshStandardMaterial;
  redAccent: THREE.MeshStandardMaterial;
  waterSurface: THREE.MeshStandardMaterial;
  shadowPlane: THREE.MeshBasicMaterial;
  lampGlow: THREE.MeshStandardMaterial;
  sailWhite: THREE.MeshStandardMaterial;
  setNight: (night: boolean) => void;
  dispose: () => void;
}

export function createSharedMaterials(tex: CityTextureSet): SharedMaterials {
  const windowFacade = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.windowMapLight,
    roughness: 0.14,
    metalness: 0.45,
    emissive: 0x000000,
    emissiveMap: tex.windowMapNight,
    emissiveIntensity: 0,
  });

  const lampGlow = new THREE.MeshStandardMaterial({
    color: 0xfff3cf,
    roughness: 0.25,
    metalness: 0.08,
    emissive: 0xffcf70,
    emissiveIntensity: 0.25,
  });

  const mats = {
    concrete: new THREE.MeshStandardMaterial({ color: 0xbcb5a8, roughness: 0.88, metalness: 0.04 }),
    concreteDark: new THREE.MeshStandardMaterial({ color: 0x5c636e, roughness: 0.9, metalness: 0.08 }),
    sidewalk: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.sidewalkMap,
      roughness: 0.9,
      metalness: 0.02,
    }),
    metal: new THREE.MeshStandardMaterial({ color: 0xc8d0d8, roughness: 0.26, metalness: 0.82 }),
    steelDark: new THREE.MeshStandardMaterial({ color: 0x2f3742, roughness: 0.36, metalness: 0.72 }),
    glass: new THREE.MeshStandardMaterial({
      color: 0x5f9bc4,
      roughness: 0.1,
      metalness: 0.42,
      emissive: 0xffcf77,
      emissiveIntensity: 0.0,
    }),
    windowFacade,
    roofTerracotta: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.roofTileMap,
      roughness: 0.8,
      metalness: 0.02,
    }),
    roofSlate: new THREE.MeshStandardMaterial({ color: 0x3b4757, roughness: 0.72, metalness: 0.12 }),
    roofGreen: new THREE.MeshStandardMaterial({ color: 0x4b7d4e, roughness: 0.88, metalness: 0.0 }),
    roofTeal: new THREE.MeshStandardMaterial({ color: 0x3b7687, roughness: 0.68, metalness: 0.1 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x6f4a31, roughness: 0.88, metalness: 0.02 }),
    cream: new THREE.MeshStandardMaterial({ color: 0xe6dcc8, roughness: 0.82, metalness: 0.02 }),
    sand: new THREE.MeshStandardMaterial({ color: 0xcbb692, roughness: 0.86, metalness: 0.02 }),
    brick: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.brickMap,
      roughness: 0.86,
      metalness: 0.02,
    }),
    ochre: new THREE.MeshStandardMaterial({ color: 0xc99242, roughness: 0.78, metalness: 0.04 }),
    coral: new THREE.MeshStandardMaterial({ color: 0xbf6852, roughness: 0.8, metalness: 0.02 }),
    coastalBlue: new THREE.MeshStandardMaterial({ color: 0x4b6e8a, roughness: 0.72, metalness: 0.08 }),
    industrialGray: new THREE.MeshStandardMaterial({ color: 0x67707c, roughness: 0.74, metalness: 0.25 }),
    hazardAmber: new THREE.MeshStandardMaterial({ color: 0xd99632, roughness: 0.52, metalness: 0.2 }),
    whiteTrim: new THREE.MeshStandardMaterial({ color: 0xf0ece3, roughness: 0.68, metalness: 0.04 }),
    foliageDark: new THREE.MeshStandardMaterial({ color: 0x2f5e36, roughness: 0.9, metalness: 0.0 }),
    foliageBright: new THREE.MeshStandardMaterial({ color: 0x4c8442, roughness: 0.88, metalness: 0.0 }),
    foliageWarm: new THREE.MeshStandardMaterial({ color: 0x7b9644, roughness: 0.88, metalness: 0.0 }),
    redAccent: new THREE.MeshStandardMaterial({ color: 0xb8463e, roughness: 0.6, metalness: 0.08 }),
    waterSurface: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.waterMap,
      roughness: 0.24,
      metalness: 0.22,
      bumpMap: tex.waterBump,
      bumpScale: 0.055,
      side: THREE.DoubleSide,
    }),
    shadowPlane: new THREE.MeshBasicMaterial({
      map: tex.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.58,
    }),
    lampGlow,
    sailWhite: new THREE.MeshStandardMaterial({
      color: 0xf6f2e8,
      roughness: 0.7,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
  };

  const setNight = (night: boolean) => {
    windowFacade.map = night ? tex.windowMapNight : tex.windowMapLight;
    windowFacade.emissiveIntensity = night ? 1.35 : 0.0;
    windowFacade.needsUpdate = true;
    mats.glass.emissiveIntensity = night ? 0.55 : 0.0;
    lampGlow.emissiveIntensity = night ? 2.1 : 0.2;
  };

  const dispose = () => {
    Object.values(mats).forEach((m) => m.dispose());
  };

  return { ...mats, setNight, dispose };
}

function addBox(
  group: THREE.Group,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  castShadow = true,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function addShadowDisc(group: THREE.Group, radius: number, mats: SharedMaterials) {
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), mats.shadowPlane);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.025;
  group.add(disc);
}

/** Add a tiny architectural yard tree (trunk + clustered crown) */
function addYardTree(group: THREE.Group, x: number, z: number, mats: SharedMaterials, scale = 1) {
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.06 * scale, 0.09 * scale, 0.65 * scale, 6), mats.wood);
  trunk.position.set(x, 0.35 * scale, z);
  group.add(trunk);
  const c1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36 * scale, 0), mats.foliageBright);
  c1.position.set(x, 0.85 * scale, z);
  c1.castShadow = true;
  group.add(c1);
  const c2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24 * scale, 0), mats.foliageWarm);
  c2.position.set(x + 0.16 * scale, 1.02 * scale, z - 0.1 * scale);
  group.add(c2);
}

/** Build a real pitched gable roof using an extruded triangle */
function addGableRoof(
  group: THREE.Group,
  width: number,
  depth: number,
  height: number,
  yBase: number,
  zCenter: number,
  mat: THREE.Material,
) {
  const shape = new THREE.Shape();
  const hw = width * 0.5;
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(0, height);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geo.translate(0, 0, -depth * 0.5);
  const roof = new THREE.Mesh(geo, mat);
  roof.position.set(0, yBase, zCenter);
  roof.castShadow = true;
  roof.receiveShadow = true;
  group.add(roof);
}

/** Composite 6-14 part architectural building models pivoted at bottom-center (y = 0) */
export function buildZoneBuildingMesh(
  b: BuildingRecord,
  mats: SharedMaterials,
): THREE.Group {
  const g = new THREE.Group();
  g.userData.buildingId = b.id;
  g.userData.lotId = b.lotId;
  addShadowDisc(g, 2.55, mats);

  if (b.zone === 'residential') {
    const wallMat = b.variant === 0 ? mats.cream : b.variant === 1 ? mats.sand : mats.brick;
    const roofMat = b.variant === 2 ? mats.roofSlate : mats.roofTerracotta;

    // Lush lawn & paved driveway plot pad
    addBox(g, 3.65, 0.12, 3.65, 0, 0.06, 0, mats.roofGreen, false);
    addBox(g, 1.05, 0.14, 1.65, 0.65, 0.07, 1.0, mats.sidewalk, false);
    // Low perimeter hedges framing the yard
    addBox(g, 3.6, 0.34, 0.2, 0, 0.26, -1.68, mats.foliageDark, false);
    addBox(g, 0.2, 0.32, 3.4, -1.68, 0.25, 0, mats.foliageDark, false);

    if (b.level === 1) {
      // Charming pitched-gable cottage with porch, dormer chimney, shutters & yard tree
      addBox(g, 2.35, 1.38, 1.95, -0.1, 0.81, -0.22, wallMat);
      addGableRoof(g, 2.68, 2.24, 1.05, 1.5, -0.22, roofMat);
      // Chimney with brick cap
      addBox(g, 0.34, 0.95, 0.34, 0.62, 2.02, -0.55, mats.brick);
      addBox(g, 0.42, 0.1, 0.42, 0.62, 2.52, -0.55, mats.concreteDark);
      // Porch overhang & wood posts
      addBox(g, 1.35, 0.12, 0.65, -0.1, 0.88, 1.05, roofMat);
      addBox(g, 0.08, 0.72, 0.08, -0.68, 0.48, 1.3, mats.whiteTrim);
      addBox(g, 0.08, 0.72, 0.08, 0.48, 0.48, 1.3, mats.whiteTrim);
      // Door + warm lit windows + dark frame
      addBox(g, 0.44, 0.72, 0.08, -0.1, 0.48, 0.76, mats.wood);
      addBox(g, 0.5, 0.42, 0.09, -0.78, 0.95, 0.76, mats.glass);
      addBox(g, 0.5, 0.42, 0.09, 0.58, 0.95, 0.76, mats.glass);
      addYardTree(g, -1.18, 1.02, mats, 0.95);
    } else if (b.level === 2) {
      // Classic brick townhouse rowhouse with bay windows, cornices, mansard roof & balcony
      addBox(g, 2.95, 3.0, 2.35, 0, 1.62, -0.18, wallMat);
      addBox(g, 2.98, 0.42, 2.42, 0, 0.32, -0.18, mats.concreteDark); // Stone plinth
      // Front & rear recessed window facades
      addBox(g, 2.75, 2.05, 0.1, 0, 1.9, 1.01, mats.windowFacade);
      addBox(g, 2.75, 2.05, 0.1, 0, 1.9, -1.36, mats.windowFacade);
      // Ornate trim cornice + pitched roof cap
      addBox(g, 3.16, 0.2, 2.56, 0, 3.18, -0.18, mats.whiteTrim);
      addGableRoof(g, 3.05, 2.42, 0.9, 3.26, -0.18, roofMat);
      // Juliete balconies
      addBox(g, 0.95, 0.12, 0.4, -0.72, 1.72, 1.18, mats.whiteTrim);
      addBox(g, 0.95, 0.12, 0.4, 0.72, 1.72, 1.18, mats.whiteTrim);
      addBox(g, 0.95, 0.26, 0.06, -0.72, 1.9, 1.36, mats.steelDark);
      addBox(g, 0.95, 0.26, 0.06, 0.72, 1.9, 1.36, mats.steelDark);
      addYardTree(g, -1.28, 1.25, mats, 0.78);
    } else {
      // Varied mid-rise residential apartment towers (terrace garden / terracotta loft / slate mansard)
      const hTower = b.variant === 0 ? 5.6 : b.variant === 1 ? 4.8 : 5.2;
      addBox(g, 3.45, 0.18, 3.45, 0, 0.09, 0, mats.sidewalk, false);
      addBox(g, 3.1, 1.25, 3.1, 0, 0.8, 0, b.variant === 2 ? mats.concreteDark : mats.brick);
      addBox(g, 2.75, hTower, 2.6, 0, 1.4 + hTower * 0.5, 0, wallMat);
      addBox(g, 2.82, hTower - 0.6, 2.46, 0, 1.38 + hTower * 0.5, 0, mats.windowFacade);
      addBox(g, 2.52, hTower - 0.6, 2.68, 0, 1.38 + hTower * 0.5, 0, mats.windowFacade);
      addBox(g, 2.94, 0.22, 2.8, 0, 1.45 + hTower, 0, mats.whiteTrim);
      if (b.variant === 0) {
        addBox(g, 1.95, 1.3, 1.85, 0, 7.98, -0.1, wallMat);
        addBox(g, 2.08, 0.18, 1.98, 0, 8.68, -0.1, mats.roofGreen);
        addYardTree(g, -0.55, 0.0, mats, 0.65); // Rooftop terrace tree
        addBox(g, 0.55, 0.58, 0.55, 0.5, 9.0, -0.3, mats.metal);
      } else if (b.variant === 1) {
        addGableRoof(g, 2.75, 2.55, 1.0, 1.56 + hTower, 0, mats.roofTerracotta);
      } else {
        addBox(g, 2.4, 0.68, 2.25, 0, 1.86 + hTower, 0, mats.roofSlate);
        addBox(g, 1.3, 0.4, 1.2, 0.25, 2.38 + hTower, -0.2, mats.coastalBlue);
      }
    }
  } else if (b.zone === 'commercial') {
    const facadeMat = b.variant === 0 ? mats.coastalBlue : b.variant === 1 ? mats.brick : mats.ochre;
    addBox(g, 3.65, 0.16, 3.65, 0, 0.08, 0, mats.sidewalk, false);

    if (b.level === 1) {
      // Corner boutique cafe with warm awning, shopfront glazing, patio table & parapet
      addBox(g, 2.85, 2.25, 2.55, 0, 1.28, -0.1, facadeMat);
      addBox(g, 2.45, 0.98, 0.12, 0, 0.72, 1.18, mats.glass);
      addBox(g, 2.68, 0.24, 0.66, 0, 1.36, 1.48, b.variant === 2 ? mats.roofTeal : mats.coral);
      addBox(g, 3.04, 0.26, 2.74, 0, 2.52, -0.1, mats.whiteTrim);
      addBox(g, 2.35, 0.7, 0.12, 0, 1.95, 1.18, mats.windowFacade);
      addBox(g, 0.72, 0.36, 0.64, -0.55, 2.8, -0.35, mats.metal);
      // Patio umbrella
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.8, 5), mats.steelDark);
      pole.position.set(1.15, 0.55, 1.35);
      g.add(pole);
      const umb = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.25, 7), mats.hazardAmber);
      umb.position.set(1.15, 1.0, 1.35);
      g.add(umb);
    } else if (b.level === 2) {
      // Grand brick/stone commercial block with recessed mullions, cornice, awning & rooftop terrace
      addBox(g, 3.1, 4.45, 2.85, 0, 2.38, 0, facadeMat);
      addBox(g, 2.9, 3.35, 2.92, 0, 2.75, 0, mats.windowFacade);
      addBox(g, 3.18, 3.35, 2.55, 0, 2.75, 0, mats.windowFacade);
      addBox(g, 3.28, 0.26, 3.02, 0, 4.68, 0, mats.whiteTrim);
      addBox(g, 3.12, 0.18, 0.65, 0, 1.25, 1.62, mats.roofTeal);
      addBox(g, 1.2, 0.65, 1.0, 0.5, 5.1, -0.4, mats.steelDark);
      addBox(g, 0.14, 1.4, 0.14, -0.85, 5.45, 0.65, mats.metal);
    } else {
      // Signature glass skyline tower: stepped stone podium + crystalline shaft + aluminum fins + spire
      addBox(g, 3.25, 1.55, 3.25, 0, 0.92, 0, mats.concreteDark);
      addBox(g, 2.58, 7.8, 2.58, 0, 5.58, 0, mats.windowFacade);
      // Sleek vertical metallic fins on all four corners
      for (const sx of [-1.29, 1.29]) {
        for (const sz of [-1.29, 1.29]) {
          addBox(g, 0.22, 8.2, 0.22, sx, 5.65, sz, mats.metal);
        }
      }
      // Mid-tower skyband
      addBox(g, 2.7, 0.24, 2.7, 0, 6.2, 0, mats.whiteTrim);
      // Stepped glass crown
      addBox(g, 1.9, 2.2, 1.9, 0, 10.55, 0, mats.coastalBlue);
      addBox(g, 1.96, 1.85, 1.96, 0, 10.55, 0, mats.windowFacade);
      addBox(g, 2.08, 0.22, 2.08, 0, 11.72, 0, mats.metal);
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.16, 3.2, 8), mats.metal);
      spire.position.set(0, 13.38, 0);
      spire.castShadow = true;
      g.add(spire);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), mats.redAccent);
      beacon.position.set(0, 15.0, 0);
      g.add(beacon);
    }
  } else {
    // Industrial zone on crisp concrete apron
    addBox(g, 3.65, 0.14, 3.65, 0, 0.07, 0, mats.concrete, false);

    if (b.level === 1) {
      addBox(g, 2.9, 1.75, 2.45, 0, 1.0, -0.1, mats.industrialGray);
      // Sawtooth roof ridge
      addGableRoof(g, 1.45, 2.48, 0.65, 1.86, -0.1, mats.steelDark);
      addBox(g, 1.15, 1.05, 0.12, -0.5, 0.68, 1.15, mats.hazardAmber);
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 2.1, 10), mats.concreteDark);
      stack.position.set(0.88, 2.8, -0.55);
      stack.castShadow = true;
      g.add(stack);
      const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.26, 10), mats.redAccent);
      stripe.position.set(0.88, 3.55, -0.55);
      g.add(stripe);
    } else if (b.level === 2) {
      addBox(g, 3.1, 2.45, 2.75, 0, 1.36, 0, mats.industrialGray);
      addBox(g, 1.35, 0.16, 0.8, -0.55, 1.65, 1.65, mats.hazardAmber);
      const silo = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 3.85, 14), mats.metal);
      silo.position.set(1.02, 2.05, -0.55);
      silo.castShadow = true;
      g.add(silo);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.52, 14), mats.steelDark);
      cap.position.set(1.02, 4.24, -0.55);
      g.add(cap);
      addBox(g, 1.6, 0.24, 0.45, -0.6, 2.68, -0.35, mats.glass);
    } else {
      addBox(g, 3.15, 3.4, 2.85, 0, 1.84, 0, mats.industrialGray);
      addBox(g, 2.9, 0.22, 2.6, 0, 3.62, 0, mats.steelDark);
      for (const sx of [-0.95, -0.2]) {
        const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 3.6, 10), mats.concreteDark);
        stack.position.set(sx, 5.4, -0.55);
        stack.castShadow = true;
        g.add(stack);
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.23, 0.32, 10), mats.redAccent);
        ring.position.set(sx, 6.7, -0.55);
        g.add(ring);
      }
      const silo = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 4.3, 14), mats.metal);
      silo.position.set(0.96, 2.3, 0.15);
      silo.castShadow = true;
      g.add(silo);
      addBox(g, 1.4, 0.22, 0.9, -0.5, 1.9, 1.5, mats.hazardAmber);
    }
  }

  return g;
}

/** Composite utility & city service facility models */
export function buildFacilityMesh(kind: FacilityKind, mats: SharedMaterials): THREE.Group {
  const g = new THREE.Group();
  addShadowDisc(g, 2.4, mats);

  if (kind === 'wind_turbine') {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.32, 0.28, 12), mats.concrete);
    pad.position.y = 0.14;
    g.add(pad);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.38, 8.2, 12), mats.whiteTrim);
    mast.position.y = 4.25;
    mast.castShadow = true;
    g.add(mast);
    addBox(g, 0.65, 0.58, 1.45, 0, 8.42, -0.1, mats.whiteTrim);

    const rotor = new THREE.Group();
    rotor.position.set(0, 8.42, 0.68);
    rotor.name = 'turbine_rotor';
    const hub = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.58, 10), mats.metal);
    hub.rotation.x = Math.PI / 2;
    hub.position.z = 0.24;
    rotor.add(hub);
    for (let i = 0; i < 3; i++) {
      const bladeWrap = new THREE.Group();
      bladeWrap.rotation.z = (i * Math.PI * 2) / 3;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.25, 0.06), mats.whiteTrim);
      blade.position.y = 1.72;
      blade.rotation.y = 0.2;
      blade.castShadow = true;
      bladeWrap.add(blade);
      rotor.add(bladeWrap);
    }
    g.add(rotor);
    return g;
  }

  if (kind === 'solar_plant') {
    addBox(g, 3.55, 0.18, 3.55, 0, 0.09, 0, mats.concrete, false);
    const panelMat = new THREE.MeshStandardMaterial({ color: 0x1b3b64, roughness: 0.14, metalness: 0.72 });
    for (const row of [-0.95, 0.0, 0.95]) {
      addBox(g, 2.55, 0.45, 0.12, 0, 0.4, row, mats.steelDark);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.08, 0.8), panelMat);
      panel.position.set(0, 0.74, row);
      panel.rotation.x = 0.48;
      panel.castShadow = true;
      g.add(panel);
    }
    addBox(g, 0.75, 0.7, 0.7, 1.15, 0.53, -1.15, mats.whiteTrim);
    addBox(g, 0.42, 0.2, 0.42, 1.15, 0.96, -1.15, mats.hazardAmber);
    return g;
  }

  if (kind === 'water_tower') {
    addBox(g, 2.9, 0.22, 2.9, 0, 0.11, 0, mats.concrete, false);
    for (const lx of [-0.78, 0.78]) {
      for (const lz of [-0.78, 0.78]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 4.0, 8), mats.steelDark);
        leg.position.set(lx, 2.1, lz);
        leg.castShadow = true;
        g.add(leg);
      }
    }
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 4.0, 10), mats.metal);
    pipe.position.y = 2.1;
    g.add(pipe);
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.24, 2.05, 16), mats.coastalBlue);
    tank.position.y = 4.9;
    tank.castShadow = true;
    g.add(tank);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.35, 0.22, 16), mats.whiteTrim);
    band.position.y = 4.9;
    g.add(band);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.44, 1.0, 16), mats.metal);
    roof.position.y = 6.42;
    roof.castShadow = true;
    g.add(roof);
    return g;
  }

  if (kind === 'sewage_plant') {
    addBox(g, 3.55, 0.22, 3.55, 0, 0.11, 0, mats.concreteDark, false);
    const basinWall = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.08, 0.85, 18), mats.concrete);
    basinWall.position.set(-0.62, 0.62, 0.25);
    basinWall.castShadow = true;
    g.add(basinWall);
    const basinWater = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.12, 18), mats.roofTeal);
    basinWater.position.set(-0.62, 1.02, 0.25);
    g.add(basinWater);
    addBox(g, 1.3, 1.45, 2.15, 0.85, 0.94, -0.35, mats.industrialGray);
    addBox(g, 1.44, 0.16, 2.28, 0.85, 1.72, -0.35, mats.roofSlate);
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 2.7, 10), mats.concrete);
    stack.position.set(1.05, 2.85, -0.95);
    stack.castShadow = true;
    g.add(stack);
    return g;
  }

  if (kind === 'clinic') {
    addBox(g, 3.65, 0.18, 3.65, 0, 0.09, 0, mats.sidewalk, false);
    addBox(g, 2.95, 2.55, 2.45, 0, 1.44, -0.1, mats.whiteTrim);
    addBox(g, 2.75, 0.78, 2.54, 0, 1.95, -0.1, mats.windowFacade);
    addBox(g, 3.1, 0.18, 2.6, 0, 2.78, -0.1, mats.roofSlate);
    addBox(g, 1.35, 0.18, 0.85, 0, 1.2, 1.35, mats.redAccent);
    addBox(g, 0.98, 0.22, 0.3, 0, 2.96, -0.1, mats.redAccent);
    addBox(g, 0.3, 0.22, 0.98, 0, 2.96, -0.1, mats.redAccent);
    addYardTree(g, -1.35, 1.2, mats, 0.72);
    return g;
  }

  if (kind === 'fire_station') {
    addBox(g, 3.65, 0.18, 3.65, 0, 0.09, 0, mats.sidewalk, false);
    addBox(g, 2.9, 2.15, 2.4, 0, 1.24, -0.15, mats.redAccent);
    addBox(g, 3.04, 0.22, 2.54, 0, 2.4, -0.15, mats.whiteTrim);
    addBox(g, 0.94, 1.25, 0.1, -0.62, 0.8, 1.08, mats.steelDark);
    addBox(g, 0.94, 1.25, 0.1, 0.62, 0.8, 1.08, mats.steelDark);
    addBox(g, 0.95, 4.2, 0.95, -0.95, 2.28, -0.75, mats.redAccent);
    addBox(g, 1.1, 0.22, 1.1, -0.95, 4.46, -0.75, mats.whiteTrim);
    return g;
  }

  if (kind === 'police_station') {
    addBox(g, 3.65, 0.18, 3.65, 0, 0.09, 0, mats.sidewalk, false);
    addBox(g, 2.95, 2.75, 2.55, 0, 1.54, -0.1, mats.coastalBlue);
    addBox(g, 3.12, 0.22, 2.7, 0, 3.0, -0.1, mats.whiteTrim);
    addBox(g, 2.45, 1.08, 2.64, 0, 1.9, -0.1, mats.windowFacade);
    for (const px of [-0.75, 0.75]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.48, 8), mats.whiteTrim);
      col.position.set(px, 0.9, 1.3);
      g.add(col);
    }
    addBox(g, 2.05, 0.22, 0.68, 0, 1.72, 1.3, mats.whiteTrim);
    addBox(g, 0.45, 0.36, 0.45, 0, 3.28, 0.2, mats.hazardAmber);
    return g;
  }

  if (kind === 'school') {
    addBox(g, 3.65, 0.18, 3.65, 0, 0.09, 0, mats.sidewalk, false);
    addBox(g, 3.12, 2.3, 1.95, 0, 1.32, -0.4, mats.brick);
    addGableRoof(g, 3.3, 2.15, 0.85, 2.46, -0.4, mats.roofSlate);
    addBox(g, 2.8, 1.15, 2.02, 0, 1.5, -0.4, mats.windowFacade);
    addBox(g, 1.0, 1.95, 1.0, 0, 3.5, -0.4, mats.cream);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.82, 1.3, 4), mats.roofSlate);
    spire.rotation.y = Math.PI / 4;
    spire.position.set(0, 5.1, -0.4);
    spire.castShadow = true;
    g.add(spire);
    addBox(g, 2.9, 0.08, 1.05, 0, 0.2, 1.12, mats.roofGreen, false);
    addYardTree(g, -1.2, 1.25, mats, 0.72);
    return g;
  }

  // Lush City Park with stone paths, sparkling fountain & clustered trees
  addBox(g, 3.75, 0.14, 3.75, 0, 0.07, 0, mats.roofGreen, false);
  addBox(g, 3.4, 0.16, 0.62, 0, 0.09, 0, mats.sidewalk, false);
  addBox(g, 0.62, 0.16, 3.4, 0, 0.09, 0, mats.sidewalk, false);
  const fRim = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.84, 0.36, 16), mats.whiteTrim);
  fRim.position.y = 0.26;
  g.add(fRim);
  const fWater = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.64, 0.14, 16), mats.glass);
  fWater.position.y = 0.4;
  g.add(fWater);
  const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.18, 0.75, 8), mats.whiteTrim);
  jet.position.y = 0.75;
  g.add(jet);
  addYardTree(g, -1.25, -1.25, mats, 1.18);
  addYardTree(g, 1.25, -1.25, mats, 1.0);
  addYardTree(g, -1.25, 1.25, mats, 1.02);
  addYardTree(g, 1.25, 1.25, mats, 1.15);
  return g;
}

/** Composite vehicle mesh with tinted glass, wheels, and glowing lights */
export function buildVehicleMesh(colorHex: number, isTruck: boolean, mats: SharedMaterials): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.32, metalness: 0.28 });

  if (isTruck) {
    addBox(g, 0.86, 0.4, 2.0, 0, 0.36, 0, mats.steelDark);
    addBox(g, 0.84, 0.84, 1.28, 0, 0.86, -0.32, mats.whiteTrim);
    addBox(g, 0.82, 0.62, 0.64, 0, 0.74, 0.62, bodyMat);
    addBox(g, 0.74, 0.32, 0.12, 0, 0.82, 0.92, mats.glass);
  } else {
    addBox(g, 0.78, 0.36, 1.54, 0, 0.3, 0, bodyMat);
    addBox(g, 0.68, 0.34, 0.8, 0, 0.6, -0.06, bodyMat);
    addBox(g, 0.64, 0.24, 0.82, 0, 0.58, -0.06, mats.glass);
  }
  addBox(g, 0.16, 0.1, 0.08, -0.24, 0.34, isTruck ? 1.0 : 0.77, mats.lampGlow, false);
  addBox(g, 0.16, 0.1, 0.08, 0.24, 0.34, isTruck ? 1.0 : 0.77, mats.lampGlow, false);
  const wheelZ = isTruck ? [-0.64, 0.58] : [-0.48, 0.48];
  for (const wz of wheelZ) {
    for (const wx of [-0.42, 0.42]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 8), mats.steelDark);
      w.rotation.z = Math.PI / 2;
      w.position.set(wx, 0.16, wz);
      g.add(w);
    }
  }
  return g;
}

/** Graceful sailboat gliding or moored along the river */
export function buildSailboatMesh(hullColor: number, mats: SharedMaterials): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: hullColor, roughness: 0.45, metalness: 0.12 });
  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.45, 3.0), hullMat);
  hull.position.y = 0.22;
  hull.castShadow = true;
  g.add(hull);
  const bow = new THREE.Mesh(new THREE.ConeGeometry(0.76, 1.2, 4), hullMat);
  bow.rotation.x = Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.scale.set(1, 1, 0.42);
  bow.position.set(0, 0.22, 1.92);
  g.add(bow);
  const cabin = addBox(g, 0.76, 0.34, 1.0, 0, 0.58, -0.25, mats.whiteTrim);
  void cabin;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 3.8, 6), mats.metal);
  mast.position.set(0, 2.2, 0.2);
  g.add(mast);
  // Crisp triangular main sail
  const sailShape = new THREE.Shape();
  sailShape.moveTo(0, 0);
  sailShape.lineTo(0, 3.2);
  sailShape.lineTo(1.75, 0.15);
  sailShape.closePath();
  const sail = new THREE.Mesh(new THREE.ShapeGeometry(sailShape), mats.sailWhite);
  sail.rotation.y = Math.PI / 2;
  sail.position.set(0, 0.75, 0.15);
  g.add(sail);
  return g;
}

/** Iconic coastal lighthouse landmark on a rocky headland */
export function buildLighthouseLandmark(mats: SharedMaterials): THREE.Group {
  const g = new THREE.Group();
  const rock1 = new THREE.Mesh(new THREE.DodecahedronGeometry(4.8, 1), mats.concreteDark);
  rock1.scale.set(1.3, 0.65, 1.2);
  rock1.position.y = 1.0;
  g.add(rock1);
  const rock2 = new THREE.Mesh(new THREE.DodecahedronGeometry(3.2, 1), mats.concrete);
  rock2.scale.set(1.1, 0.6, 1.0);
  rock2.position.set(-2.4, 0.6, 2.0);
  g.add(rock2);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 2.3, 2.2, 12), mats.concrete);
  base.position.y = 3.5;
  g.add(base);
  const lower = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.75, 5.4, 14), mats.whiteTrim);
  lower.position.y = 7.1;
  lower.castShadow = true;
  g.add(lower);
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.38, 3.1, 14), mats.redAccent);
  stripe.position.y = 11.1;
  stripe.castShadow = true;
  g.add(stripe);
  const gallery = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.36, 0.48, 14), mats.steelDark);
  gallery.position.y = 12.8;
  g.add(gallery);
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 1.55, 12), mats.lampGlow);
  lantern.position.y = 13.75;
  g.add(lantern);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(1.2, 1.4, 12), mats.redAccent);
  cap.position.y = 15.15;
  g.add(cap);
  return g;
}
