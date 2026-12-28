import * as THREE from 'three';
import type { RoadType, ZoneType } from './types';

export interface CityTextureSet {
  grassMap: THREE.CanvasTexture;
  grassBump: THREE.CanvasTexture;
  asphaltMap: Record<RoadType, THREE.CanvasTexture>;
  crosswalkMap: THREE.CanvasTexture;
  sidewalkMap: THREE.CanvasTexture;
  waterMap: THREE.CanvasTexture;
  waterBump: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  zoneMaps: Record<ZoneType, THREE.CanvasTexture>;
  windowMapLight: THREE.CanvasTexture;
  windowMapNight: THREE.CanvasTexture;
  brickMap: THREE.CanvasTexture;
  roofTileMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Deterministic pseudo-random helper */
function hash(i: number): number {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

export function createCityTextures(maxAniso: number): CityTextureSet {
  const aniso = Math.max(1, Math.min(8, maxAniso));

  // 1. Lush organic meadow grass — rich sunlit olive-emerald, zero grid dashes
  const [grassC, gCtx] = makeCanvas(512, 512);
  gCtx.fillStyle = '#4f7a3e';
  gCtx.fillRect(0, 0, 512, 512);
  // Broad soft meadow color drifts
  for (let i = 0; i < 420; i++) {
    const x = hash(i * 3 + 1) * 512;
    const y = hash(i * 3 + 2) * 512;
    const r = 14 + hash(i * 3 + 3) * 38;
    const grad = gCtx.createRadialGradient(x, y, 0, x, y, r);
    const pick = i % 4;
    if (pick === 0) {
      grad.addColorStop(0, 'rgba(102, 146, 68, 0.22)');
      grad.addColorStop(1, 'rgba(102, 146, 68, 0)');
    } else if (pick === 1) {
      grad.addColorStop(0, 'rgba(62, 98, 48, 0.22)');
      grad.addColorStop(1, 'rgba(62, 98, 48, 0)');
    } else if (pick === 2) {
      grad.addColorStop(0, 'rgba(122, 152, 74, 0.14)');
      grad.addColorStop(1, 'rgba(122, 152, 74, 0)');
    } else {
      grad.addColorStop(0, 'rgba(54, 86, 46, 0.18)');
      grad.addColorStop(1, 'rgba(54, 86, 46, 0)');
    }
    gCtx.fillStyle = grad;
    gCtx.beginPath();
    gCtx.arc(x, y, r, 0, Math.PI * 2);
    gCtx.fill();
  }
  // Fine organic turf blades
  for (let i = 0; i < 3600; i++) {
    const x = hash(i * 7 + 11) * 512;
    const y = hash(i * 7 + 13) * 512;
    gCtx.fillStyle = i % 2 === 0 ? 'rgba(130,165,85,0.16)' : 'rgba(42,68,34,0.18)';
    gCtx.fillRect(x, y, 2, 2);
  }
  const grassMap = configureTexture(grassC, aniso, true, 12, 12);

  const [grassBC, gbCtx] = makeCanvas(256, 256);
  gbCtx.fillStyle = '#808080';
  gbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const v = Math.floor(104 + hash(i * 5) * 48);
    gbCtx.fillStyle = `rgb(${v},${v},${v})`;
    gbCtx.fillRect(hash(i * 5 + 1) * 256, hash(i * 5 + 2) * 256, 3, 3);
  }
  const grassBump = configureTexture(grassBC, aniso, false, 16, 16);

  // 2. Crisp warm-charcoal road asphalt maps
  const makeRoadTex = (type: RoadType): THREE.CanvasTexture => {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = type === 'highway' ? '#2c323b' : type === 'avenue' ? '#333a44' : '#3a414c';
    ctx.fillRect(0, 0, 256, 256);
    // Subtle asphalt aggregate noise
    for (let i = 0; i < 2200; i++) {
      const s = 44 + Math.floor(hash(i * 11 + (type.length * 7)) * 28);
      ctx.fillStyle = `rgb(${s},${s + 4},${s + 8})`;
      ctx.fillRect(hash(i * 13) * 256, hash(i * 17) * 256, 2, 2);
    }
    // Tire-wear shading lanes
    ctx.fillStyle = 'rgba(20,24,30,0.22)';
    if (type === 'local') {
      ctx.fillRect(52, 0, 32, 256);
      ctx.fillRect(172, 0, 32, 256);
    } else {
      ctx.fillRect(36, 0, 28, 256);
      ctx.fillRect(80, 0, 28, 256);
      ctx.fillRect(148, 0, 28, 256);
      ctx.fillRect(192, 0, 28, 256);
    }

    // Crisp outer shoulder lines
    ctx.fillStyle = '#e8e2d5';
    ctx.fillRect(10, 0, 5, 256);
    ctx.fillRect(241, 0, 5, 256);

    if (type === 'local') {
      ctx.fillStyle = '#ece6d8';
      for (let y = 14; y < 256; y += 64) {
        ctx.fillRect(124, y, 7, 30);
      }
    } else if (type === 'avenue') {
      ctx.fillStyle = '#e3ae42';
      ctx.fillRect(119, 0, 5, 256);
      ctx.fillRect(132, 0, 5, 256);
      ctx.fillStyle = 'rgba(240, 236, 226, 0.78)';
      for (let y = 12; y < 256; y += 64) {
        ctx.fillRect(66, y, 5, 30);
        ctx.fillRect(185, y, 5, 30);
      }
    } else {
      ctx.fillStyle = '#8b929b';
      ctx.fillRect(116, 0, 24, 256);
      ctx.fillStyle = '#eab64a';
      ctx.fillRect(108, 0, 5, 256);
      ctx.fillRect(143, 0, 5, 256);
      ctx.fillStyle = '#f0ece1';
      for (let y = 10; y < 256; y += 56) {
        ctx.fillRect(60, y, 5, 26);
        ctx.fillRect(191, y, 5, 26);
      }
    }
    return configureTexture(c, aniso, true, 1, 1);
  };

  const asphaltMap: Record<RoadType, THREE.CanvasTexture> = {
    local: makeRoadTex('local'),
    avenue: makeRoadTex('avenue'),
    highway: makeRoadTex('highway'),
  };

  // Zebra crosswalk texture for road intersections
  const [xwC, xwCtx] = makeCanvas(128, 64);
  xwCtx.clearRect(0, 0, 128, 64);
  xwCtx.fillStyle = 'rgba(244, 240, 232, 0.9)';
  for (let x = 10; x < 118; x += 20) {
    xwCtx.fillRect(x, 8, 11, 48);
  }
  const crosswalkMap = new THREE.CanvasTexture(xwC);
  crosswalkMap.colorSpace = THREE.SRGBColorSpace;
  crosswalkMap.anisotropy = aniso;

  // Warm concrete sidewalk paver texture
  const [swC, swCtx] = makeCanvas(128, 128);
  swCtx.fillStyle = '#c8c1b4';
  swCtx.fillRect(0, 0, 128, 128);
  swCtx.strokeStyle = 'rgba(92, 86, 76, 0.28)';
  swCtx.lineWidth = 2;
  for (let p = 0; p <= 128; p += 32) {
    swCtx.beginPath();
    swCtx.moveTo(p, 0);
    swCtx.lineTo(p, 128);
    swCtx.stroke();
    swCtx.beginPath();
    swCtx.moveTo(0, p);
    swCtx.lineTo(128, p);
    swCtx.stroke();
  }
  for (let i = 0; i < 600; i++) {
    const shade = 185 + Math.floor(hash(i * 19) * 28);
    swCtx.fillStyle = `rgba(${shade},${shade - 6},${shade - 15},0.35)`;
    swCtx.fillRect(hash(i * 19 + 1) * 128, hash(i * 19 + 2) * 128, 3, 3);
  }
  const sidewalkMap = configureTexture(swC, aniso, true, 1, 1);

  // 3. Multi-tone river water map (shallow turquoise banks -> deep marine channel -> silky currents)
  const [wmC, wmCtx] = makeCanvas(256, 256);
  const wGrad = wmCtx.createLinearGradient(0, 0, 256, 0);
  wGrad.addColorStop(0.0, '#6db7b8');
  wGrad.addColorStop(0.11, '#3b8da6');
  wGrad.addColorStop(0.32, '#1d688c');
  wGrad.addColorStop(0.5, '#155272');
  wGrad.addColorStop(0.68, '#1d688c');
  wGrad.addColorStop(0.89, '#3b8da6');
  wGrad.addColorStop(1.0, '#6db7b8');
  wmCtx.fillStyle = wGrad;
  wmCtx.fillRect(0, 0, 256, 256);
  // Subtle shoreline white foam edges
  wmCtx.fillStyle = 'rgba(235, 248, 252, 0.28)';
  for (let y = 0; y < 256; y += 16) {
    const r = 3 + hash(y) * 4;
    wmCtx.beginPath();
    wmCtx.ellipse(8 + hash(y + 1) * 5, y + 6, r, 10, 0, 0, Math.PI * 2);
    wmCtx.fill();
    wmCtx.beginPath();
    wmCtx.ellipse(248 - hash(y + 2) * 5, y + 10, r, 10, 0, 0, Math.PI * 2);
    wmCtx.fill();
  }
  // Smooth vertical current ribbons
  for (let i = 0; i < 24; i++) {
    const sx = 34 + hash(i * 9) * 188;
    const sy = hash(i * 9 + 1) * 256;
    const grad = wmCtx.createLinearGradient(sx, sy, sx, sy + 56);
    grad.addColorStop(0, 'rgba(185, 228, 242, 0)');
    grad.addColorStop(0.5, 'rgba(185, 228, 242, 0.14)');
    grad.addColorStop(1, 'rgba(185, 228, 242, 0)');
    wmCtx.fillStyle = grad;
    wmCtx.fillRect(sx - 4, sy, 8, 56);
  }
  const waterMap = configureTexture(wmC, aniso, true, 1, 10);

  const [wc, wCtx] = makeCanvas(128, 128);
  wCtx.fillStyle = '#808080';
  wCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 2) {
    for (let x = 0; x < 128; x += 2) {
      const wave =
        Math.sin((x / 128) * Math.PI * 4 + (y / 128) * Math.PI * 2) * 0.5 +
        Math.cos((y / 128) * Math.PI * 4 - (x / 128) * Math.PI * 2) * 0.5;
      const v = Math.round(128 + wave * 24);
      wCtx.fillStyle = `rgb(${v},${v},${v})`;
      wCtx.fillRect(x, y, 2, 2);
    }
  }
  const waterBump = configureTexture(wc, aniso, false, 2, 12);

  // 4. Deep rich radial contact shadow (anchors buildings & cars even without GPU shadow maps)
  const [sc, sCtx] = makeCanvas(128, 128);
  const grad = sCtx.createRadialGradient(64, 64, 14, 64, 64, 60);
  grad.addColorStop(0, 'rgba(10, 16, 22, 0.72)');
  grad.addColorStop(0.55, 'rgba(12, 18, 24, 0.34)');
  grad.addColorStop(1, 'rgba(12, 18, 24, 0.0)');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(sc);
  contactShadow.colorSpace = THREE.SRGBColorSpace;

  // 5. Architectural zoning badge textures (color + crisp icon border + R/C/I letter)
  const makeZoneTex = (zone: ZoneType): THREE.CanvasTexture => {
    const [c, ctx] = makeCanvas(128, 128);
    const meta =
      zone === 'residential'
        ? { fill: 'rgba(66, 152, 92, 0.52)', edge: '#24663a', letter: 'R' }
        : zone === 'commercial'
          ? { fill: 'rgba(60, 124, 174, 0.54)', edge: '#1f4e73', letter: 'C' }
          : { fill: 'rgba(208, 146, 48, 0.54)', edge: '#7a4e0c', letter: 'I' };
    ctx.clearRect(0, 0, 128, 128);
    ctx.fillStyle = meta.fill;
    ctx.fillRect(6, 6, 116, 116);
    ctx.strokeStyle = meta.edge;
    ctx.lineWidth = 7;
    ctx.strokeRect(8, 8, 112, 112);
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.font = 'bold 54px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(meta.letter, 64, 68);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = aniso;
    return tex;
  };

  const zoneMaps: Record<ZoneType, THREE.CanvasTexture> = {
    residential: makeZoneTex('residential'),
    commercial: makeZoneTex('commercial'),
    industrial: makeZoneTex('industrial'),
  };

  // 6. Architectural curtain-wall window facades (day sky reflection + night amber glow)
  const makeWindowTex = (night: boolean): THREE.CanvasTexture => {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = night ? '#18202c' : '#283647';
    ctx.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 4; row++) {
      // Floor slab spandrel band
      ctx.fillStyle = night ? '#11161f' : '#3a4a5e';
      ctx.fillRect(0, row * 64, 256, 14);
      for (let col = 0; col < 4; col++) {
        const x = col * 64 + 8;
        const y = row * 64 + 18;
        if (night) {
          const lit = ((row * 7 + col * 13) % 5) !== 0;
          ctx.fillStyle = lit ? (col % 2 === 0 ? '#ffd580' : '#ffeab8') : '#1e2836';
          ctx.fillRect(x, y, 48, 38);
        } else {
          const g = ctx.createLinearGradient(x, y, x, y + 38);
          g.addColorStop(0, (row + col) % 3 === 0 ? '#8bc2e6' : '#6599bf');
          g.addColorStop(0.55, '#46749a');
          g.addColorStop(1, '#2b4d6b');
          ctx.fillStyle = g;
          ctx.fillRect(x, y, 48, 38);
          // Subtle diagonal sky specular highlight
          ctx.fillStyle = 'rgba(255,255,255,0.22)';
          ctx.beginPath();
          ctx.moveTo(x + 4, y + 38);
          ctx.lineTo(x + 22, y);
          ctx.lineTo(x + 32, y);
          ctx.lineTo(x + 14, y + 38);
          ctx.closePath();
          ctx.fill();
        }
        // Thin inner window mullion
        ctx.fillStyle = 'rgba(20,28,38,0.55)';
        ctx.fillRect(x + 23, y, 2, 38);
      }
    }
    return configureTexture(c, aniso, true, 1, 1);
  };
  const windowMapLight = makeWindowTex(false);
  const windowMapNight = makeWindowTex(true);

  // 7. Subtle warm brick masonry map for townhomes & commercial blocks
  const [brC, brCtx] = makeCanvas(128, 128);
  brCtx.fillStyle = '#d4c3aa';
  brCtx.fillRect(0, 0, 128, 128);
  for (let row = 0; row < 16; row++) {
    const off = (row % 2) * 12;
    for (let col = -1; col < 6; col++) {
      const shade = hash(row * 17 + col * 31);
      const r = Math.floor(172 + shade * 30);
      const g = Math.floor(96 + shade * 24);
      const b = Math.floor(72 + shade * 18);
      brCtx.fillStyle = `rgb(${r},${g},${b})`;
      brCtx.fillRect(col * 24 + off + 1, row * 8 + 1, 22, 6);
    }
  }
  const brickMap = configureTexture(brC, aniso, true, 1, 1);

  // 8. Terracotta roof shingle texture
  const [rtC, rtCtx] = makeCanvas(128, 128);
  rtCtx.fillStyle = '#9c4b36';
  rtCtx.fillRect(0, 0, 128, 128);
  for (let row = 0; row < 12; row++) {
    for (let col = 0; col < 8; col++) {
      const s = hash(row * 13 + col * 29);
      const r = Math.floor(168 + s * 34);
      const g = Math.floor(82 + s * 24);
      const b = Math.floor(56 + s * 18);
      rtCtx.fillStyle = `rgb(${r},${g},${b})`;
      rtCtx.fillRect(col * 16 + 1, row * 11 + 1, 14, 9);
    }
  }
  const roofTileMap = configureTexture(rtC, aniso, true, 2, 2);

  return {
    grassMap,
    grassBump,
    asphaltMap,
    crosswalkMap,
    sidewalkMap,
    waterMap,
    waterBump,
    contactShadow,
    zoneMaps,
    windowMapLight,
    windowMapNight,
    brickMap,
    roofTileMap,
    dispose: () => {
      grassMap.dispose();
      grassBump.dispose();
      Object.values(asphaltMap).forEach((t) => t.dispose());
      crosswalkMap.dispose();
      sidewalkMap.dispose();
      waterMap.dispose();
      waterBump.dispose();
      contactShadow.dispose();
      Object.values(zoneMaps).forEach((t) => t.dispose());
      windowMapLight.dispose();
      windowMapNight.dispose();
      brickMap.dispose();
      roofTileMap.dispose();
    },
  };
}
