import * as THREE from 'three';

export interface PBRMaterialMaps {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  aoMap?: THREE.CanvasTexture;
}

export interface PBRTextureLibrary {
  wall: PBRMaterialMaps;
  floorWood: PBRMaterialMaps;
  ceiling: PBRMaterialMaps;
  sewerConcrete: PBRMaterialMaps;
  rustedMetal: PBRMaterialMaps;
  darkWood: PBRMaterialMaps;
  grannyCloth: PBRMaterialMaps;
  grannyFlesh: PBRMaterialMaps;
  bluedSteel: PBRMaterialMaps;
  walnutStock: PBRMaterialMaps;
  stoneAltar: PBRMaterialMaps;
  bloodDecal: THREE.CanvasTexture;
  puddleMask: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dustSprite: THREE.CanvasTexture;
  dispose: () => void;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2D(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function smoothNoise(x: number, y: number, period: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const x0 = ((xi % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y0 = ((yi % period) + period) % period;
  const y1 = (y0 + 1) % period;
  const a = hash2D(x0, y0, seed);
  const b = hash2D(x1, y0, seed);
  const c = hash2D(x0, y1, seed);
  const d = hash2D(x1, y1, seed);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

function fbmTileable(u: number, v: number, baseFreq: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let i = 0; i < octaves; i++) {
    sum += amp * smoothNoise(u * freq, v * freq, freq, seed + i * 31);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

function createCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function buildNormalMapFromHeight(
  heightData: Float32Array,
  size: number,
  strength: number,
): HTMLCanvasElement {
  const [canvas, ctx] = createCanvas(size);
  const img = ctx.createImageData(size, size);
  const d = img.data;

  const sample = (x: number, y: number): number => {
    const xx = ((x % size) + size) % size;
    const yy = ((y % size) + size) % size;
    return heightData[yy * size + xx];
  };

  // Sobel filter normal map derivation for realistic PBR micro-relief
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      const idx = (y * size + x) * 4;
      d[idx] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
  wrap = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  if (wrap) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralPBRLibrary(renderer?: THREE.WebGLRenderer | null): PBRTextureLibrary {
  const maxAniso = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1) : 1;
  const tracked: THREE.CanvasTexture[] = [];

  const track = (t: THREE.CanvasTexture): THREE.CanvasTexture => {
    tracked.push(t);
    return t;
  };

  const makeSet = (
    size: number,
    normalStrength: number,
    generator: (
      x: number,
      y: number,
      u: number,
      v: number,
    ) => { r: number; g: number; b: number; h: number; rough: number; ao?: number },
    repeatX = 1,
    repeatY = 1,
  ): PBRMaterialMaps => {
    const [albedoC, albedoCtx] = createCanvas(size);
    const [roughC, roughCtx] = createCanvas(size);
    const [aoC, aoCtx] = createCanvas(size);
    const albedoImg = albedoCtx.createImageData(size, size);
    const roughImg = roughCtx.createImageData(size, size);
    const aoImg = aoCtx.createImageData(size, size);
    const heightData = new Float32Array(size * size);

    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const p = generator(x, y, u, v);
        const i = (y * size + x) * 4;
        albedoImg.data[i] = Math.max(0, Math.min(255, Math.round(p.r)));
        albedoImg.data[i + 1] = Math.max(0, Math.min(255, Math.round(p.g)));
        albedoImg.data[i + 2] = Math.max(0, Math.min(255, Math.round(p.b)));
        albedoImg.data[i + 3] = 255;

        const rv = Math.max(0, Math.min(255, Math.round(p.rough * 255)));
        roughImg.data[i] = rv;
        roughImg.data[i + 1] = rv;
        roughImg.data[i + 2] = rv;
        roughImg.data[i + 3] = 255;

        const av = Math.max(0, Math.min(255, Math.round((p.ao ?? 1) * 255)));
        aoImg.data[i] = av;
        aoImg.data[i + 1] = av;
        aoImg.data[i + 2] = av;
        aoImg.data[i + 3] = 255;

        heightData[y * size + x] = p.h;
      }
    }
    albedoCtx.putImageData(albedoImg, 0, 0);
    roughCtx.putImageData(roughImg, 0, 0);
    aoCtx.putImageData(aoImg, 0, 0);

    const normalC = buildNormalMapFromHeight(heightData, size, normalStrength);

    return {
      map: track(configureTexture(albedoC, true, maxAniso, repeatX, repeatY)),
      normalMap: track(configureTexture(normalC, false, maxAniso, repeatX, repeatY)),
      roughnessMap: track(configureTexture(roughC, false, maxAniso, repeatX, repeatY)),
      aoMap: track(configureTexture(aoC, false, maxAniso, repeatX, repeatY)),
    };
  };

  // 1. Grimy Peeling Plaster Wall (Image 5 hallway mood)
  const wall = makeSet(
    256,
    2.6,
    (_x, _y, u, v) => {
      const n1 = fbmTileable(u, v, 4, 4, 11);
      const n2 = fbmTileable(u, v, 16, 3, 29);
      const streak = fbmTileable(u * 3.0, v * 0.5, 4, 3, 47);
      const dampBottom = Math.pow(Math.max(0, v - 0.52) / 0.48, 1.8);
      const dampTop = Math.pow(Math.max(0, 0.25 - v) / 0.25, 1.8) * 0.65;
      const crack = Math.abs(fbmTileable(u, v, 8, 3, 97) - 0.5) < 0.014 ? 0.35 : 0;
      const peel = n1 > 0.62 ? (n1 - 0.62) * 2.2 : 0;
      const grime = Math.min(1, dampBottom * 0.85 + dampTop + Math.max(0, streak - 0.48) * 0.9);
      // Warm sickly yellow-brown decayed plaster with dark mold
      const r = (92 - grime * 52 + (n2 - 0.5) * 26 - peel * 28) * (1 - crack);
      const g = (84 - grime * 48 + (n2 - 0.5) * 22 - peel * 32) * (1 - crack);
      const b = (66 - grime * 42 + (n2 - 0.5) * 18 - peel * 24) * (1 - crack);
      const h = n2 * 0.4 + n1 * 0.45 - peel * 0.65 - crack * 0.8;
      const rough = Math.max(0.32, 0.9 - grime * 0.34 + peel * 0.1);
      const ao = 1 - grime * 0.28 - crack * 0.55 - peel * 0.25;
      return { r, g, b, h, rough, ao };
    },
    2,
    1,
  );

  // 2. Rotted Dark Oak Floorboards
  const floorWood = makeSet(
    256,
    3.2,
    (_x, _y, u, v) => {
      const planks = 6;
      const plankIdx = Math.floor(v * planks);
      const pv = (v * planks) % 1;
      const gap = pv < 0.05 || pv > 0.95 ? 1 : 0;
      const seamX = ((u + (plankIdx % 2) * 0.47) % 1);
      const endGap = seamX < 0.015 ? 1 : 0;
      const grain = fbmTileable(u + plankIdx * 0.17, v * 2.5, 8, 4, 131 + plankIdx * 7);
      const plankVar = hash2D(plankIdx, 19, 77);
      const damp = fbmTileable(u, v, 3, 3, 211);
      const wetPatch = Math.max(0, damp - 0.62) * 2.4;
      const darkSeam = gap || endGap;
      const baseR = 64 + plankVar * 26 + (grain - 0.5) * 32 - wetPatch * 22;
      const baseG = 46 + plankVar * 18 + (grain - 0.5) * 24 - wetPatch * 18;
      const baseB = 34 + plankVar * 12 + (grain - 0.5) * 16 - wetPatch * 12;
      const nail = (Math.abs(seamX - 0.06) < 0.012 || Math.abs(seamX - 0.94) < 0.012) && (Math.abs(pv - 0.22) < 0.04 || Math.abs(pv - 0.78) < 0.04);
      const r = darkSeam ? 14 : nail ? 28 : baseR;
      const g = darkSeam ? 11 : nail ? 24 : baseG;
      const b = darkSeam ? 9 : nail ? 22 : baseB;
      const h = darkSeam ? 0.05 : grain * 0.55 + plankVar * 0.15 + (nail ? 0.2 : 0);
      const rough = darkSeam ? 0.96 : Math.max(0.22, 0.84 - wetPatch * 0.55);
      const ao = darkSeam ? 0.28 : 0.95 - (1 - Math.sin(pv * Math.PI)) * 0.18;
      return { r, g, b, h, rough, ao };
    },
    3,
    3,
  );

  // 3. Stained Ceiling Plaster
  const ceiling = makeSet(
    256,
    2.0,
    (_x, _y, u, v) => {
      const n = fbmTileable(u, v, 5, 4, 307);
      const fine = fbmTileable(u, v, 18, 2, 331);
      const stain = Math.max(0, n - 0.45) * 1.4;
      const r = 68 - stain * 30 + (fine - 0.5) * 18;
      const g = 65 - stain * 26 + (fine - 0.5) * 16;
      const b = 56 - stain * 24 + (fine - 0.5) * 14;
      return { r, g, b, h: n * 0.5 + fine * 0.5, rough: 0.92 - stain * 0.2, ao: 1 - stain * 0.25 };
    },
    3,
    3,
  );

  // 4. Wet Concrete Sewer Tunnel
  const sewerConcrete = makeSet(
    256,
    3.4,
    (_x, _y, u, v) => {
      const n = fbmTileable(u, v, 6, 4, 409);
      const grit = fbmTileable(u, v, 24, 3, 439);
      const moss = Math.max(0, fbmTileable(u * 1.5, v * 0.8, 4, 3, 457) - 0.55) * 2.2;
      const seam = Math.abs((v * 4) % 1 - 0.5) > 0.47 ? 1 : 0;
      const wet = Math.max(0, n - 0.5) * 1.9;
      const r = (seam ? 24 : 58 - moss * 14 - wet * 16 + (grit - 0.5) * 22);
      const g = (seam ? 25 : 62 + moss * 14 - wet * 14 + (grit - 0.5) * 22);
      const b = (seam ? 24 : 59 - moss * 10 - wet * 10 + (grit - 0.5) * 20);
      return {
        r,
        g,
        b,
        h: seam ? 0.1 : n * 0.5 + grit * 0.45,
        rough: Math.max(0.24, 0.88 - wet * 0.52),
        ao: seam ? 0.35 : 0.92 - moss * 0.2,
      };
    },
    3,
    2,
  );

  // 5. Rusted Corroded Metal (Doors, Car, Valve, Pipes)
  const rustedMetal = makeSet(
    256,
    2.8,
    (_x, _y, u, v) => {
      const rustMask = fbmTileable(u, v, 5, 4, 503);
      const pit = fbmTileable(u, v, 20, 3, 523);
      const rust = Math.max(0, Math.min(1, (rustMask - 0.35) * 2.3));
      const steelR = 64 + (pit - 0.5) * 18;
      const steelG = 69 + (pit - 0.5) * 18;
      const steelB = 73 + (pit - 0.5) * 20;
      const rustR = 98 + (pit - 0.5) * 30;
      const rustG = 46 + (pit - 0.5) * 18;
      const rustB = 26 + (pit - 0.5) * 12;
      const r = steelR * (1 - rust) + rustR * rust;
      const g = steelG * (1 - rust) + rustG * rust;
      const b = steelB * (1 - rust) + rustB * rust;
      return {
        r,
        g,
        b,
        h: 0.65 - rust * 0.35 + (pit - 0.5) * 0.25,
        rough: 0.38 + rust * 0.54,
        ao: 0.95 - rust * 0.25,
      };
    },
    2,
    2,
  );

  // 6. Dark Aged Furniture / Door Wood
  const darkWood = makeSet(
    256,
    2.2,
    (_x, _y, u, v) => {
      const streak = fbmTileable(u * 1.2, v * 5.0, 4, 4, 601);
      const grain = Math.sin(u * Math.PI * 16 + streak * 7.5) * 0.5 + 0.5;
      const r = 54 + grain * 24 + (streak - 0.5) * 18;
      const g = 36 + grain * 15 + (streak - 0.5) * 12;
      const b = 24 + grain * 9 + (streak - 0.5) * 8;
      return { r, g, b, h: grain * 0.4 + streak * 0.5, rough: 0.68 + (1 - grain) * 0.18, ao: 0.85 + grain * 0.15 };
    },
    1,
    1,
  );

  // 7. Granny Decayed Cloth (Blood-stained brown cloth, dry 0.82 / wet blood 0.24)
  const grannyCloth = makeSet(
    256,
    3.5,
    (_x, _y, u, v) => {
      const weaveX = Math.sin(u * Math.PI * 96) * 0.5 + 0.5;
      const weaveY = Math.sin(v * Math.PI * 96) * 0.5 + 0.5;
      const weave = (weaveX + weaveY) * 0.5;
      const mud = fbmTileable(u, v, 5, 4, 709);
      const bloodNoise = fbmTileable(u * 1.3, v * 1.1, 4, 4, 733);
      const bloodMask = Math.max(0, Math.min(1, (bloodNoise - 0.52) * 3.6 + Math.pow(Math.max(0, v - 0.58) / 0.42, 1.5) * 0.7));
      const wetBlood = Math.max(0, Math.min(1, (bloodMask - 0.45) * 2.2));
      const baseR = 82 - mud * 38 + weave * 14;
      const baseG = 72 - mud * 34 + weave * 12;
      const baseB = 58 - mud * 28 + weave * 10;
      const bR = 84 + wetBlood * 28;
      const bG = 14 - wetBlood * 4;
      const bB = 12 - wetBlood * 4;
      const r = baseR * (1 - bloodMask * 0.85) + bR * bloodMask * 0.85;
      const g = baseG * (1 - bloodMask * 0.88) + bG * bloodMask * 0.88;
      const b = baseB * (1 - bloodMask * 0.88) + bB * bloodMask * 0.88;
      return {
        r,
        g,
        b,
        h: weave * 0.35 + mud * 0.45 - bloodMask * 0.1,
        rough: 0.9 - wetBlood * 0.66 - (bloodMask - wetBlood) * 0.18,
        ao: 0.9 - mud * 0.25 - bloodMask * 0.15,
      };
    },
    1,
    1,
  );

  // 8. Granny Wounded Flesh / Skin (High-frequency pore normal + wet blood specular patches)
  const grannyFlesh = makeSet(
    256,
    3.6,
    (_x, _y, u, v) => {
      const mottle = fbmTileable(u, v, 6, 4, 809);
      const pores = fbmTileable(u, v, 28, 2, 829);
      const bruise = Math.max(0, fbmTileable(u, v, 4, 3, 853) - 0.56) * 2.5;
      const wound = Math.max(0, fbmTileable(u * 1.4, v * 1.4, 5, 3, 881) - 0.64) * 3.8;
      const skinR = 138 - mottle * 34 - bruise * 26 + (pores - 0.5) * 14;
      const skinG = 126 - mottle * 38 - bruise * 38 + (pores - 0.5) * 12;
      const skinB = 112 - mottle * 36 - bruise * 16 + (pores - 0.5) * 10;
      const wClamp = Math.min(1, wound);
      const r = skinR * (1 - wClamp) + 92 * wClamp;
      const g = skinG * (1 - wClamp) + 12 * wClamp;
      const b = skinB * (1 - wClamp) + 10 * wClamp;
      return {
        r,
        g,
        b,
        h: pores * 0.45 + mottle * 0.35 - wClamp * 0.55,
        rough: Math.max(0.22, 0.76 - mottle * 0.14 - wClamp * 0.5),
        ao: 0.94 - bruise * 0.2 - wClamp * 0.35,
      };
    },
    1,
    1,
  );

  // 9. Blued Brushed Gun Steel
  const bluedSteel = makeSet(
    256,
    1.2,
    (_x, _y, u, v) => {
      const brush = fbmTileable(u * 0.4, v * 8.0, 4, 3, 907);
      const micro = fbmTileable(u, v, 24, 2, 919);
      const r = 34 + brush * 18 + micro * 8;
      const g = 38 + brush * 20 + micro * 8;
      const b = 46 + brush * 24 + micro * 10;
      return { r, g, b, h: brush * 0.4 + micro * 0.2, rough: 0.28 + micro * 0.18, ao: 0.95 };
    },
    1,
    1,
  );

  // 10. Oiled Walnut Shotgun Stock
  const walnutStock = makeSet(
    256,
    1.6,
    (_x, _y, u, v) => {
      const flow = fbmTileable(u * 2, v * 0.5, 4, 4, 947);
      const ring = Math.sin(u * 26 + flow * 9) * 0.5 + 0.5;
      const r = 74 + ring * 34;
      const g = 38 + ring * 18;
      const b = 20 + ring * 10;
      return { r, g, b, h: ring * 0.35 + flow * 0.3, rough: 0.44 + (1 - ring) * 0.18, ao: 0.9 };
    },
    1,
    1,
  );

  // 11. Underground Stone Altar
  const stoneAltar = makeSet(
    256,
    3.8,
    (_x, _y, u, v) => {
      const rock = fbmTileable(u, v, 6, 4, 1009);
      const crack = Math.abs(fbmTileable(u, v, 10, 3, 1021) - 0.5) < 0.02 ? 1 : 0;
      const rune = Math.abs(v - 0.5) < 0.04 && Math.abs(Math.sin(u * Math.PI * 10)) > 0.72;
      const r = crack ? 18 : rune ? 72 : 48 + rock * 28;
      const g = crack ? 20 : rune ? 190 : 52 + rock * 28;
      const b = crack ? 22 : rune ? 180 : 56 + rock * 32;
      return { r, g, b, h: crack ? 0.05 : rock * 0.8, rough: rune ? 0.25 : 0.86 - rock * 0.2, ao: crack ? 0.25 : 0.9 };
    },
    1,
    1,
  );

  // Blood Drag Decal (transparent canvas)
  const [bloodC, bloodCtx] = createCanvas(256);
  const rand = mulberry32(4421);
  bloodCtx.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 42; i++) {
    const cx = 40 + rand() * 176;
    const cy = 20 + rand() * 216;
    const rx = 8 + rand() * 34;
    const ry = 18 + rand() * 64;
    const grad = bloodCtx.createRadialGradient(cx, cy, 2, cx, cy, Math.max(rx, ry));
    grad.addColorStop(0, `rgba(${68 + Math.floor(rand() * 34)}, 8, 8, ${0.55 + rand() * 0.3})`);
    grad.addColorStop(0.65, `rgba(48, 6, 6, ${0.3 + rand() * 0.2})`);
    grad.addColorStop(1, 'rgba(32, 4, 4, 0)');
    bloodCtx.fillStyle = grad;
    bloodCtx.beginPath();
    bloodCtx.ellipse(cx, cy, rx, ry, (rand() - 0.5) * 0.6, 0, Math.PI * 2);
    bloodCtx.fill();
  }
  const bloodDecal = track(configureTexture(bloodC, true, maxAniso, 1, 1, false));

  // Wet puddle alpha mask
  const [puddleC, puddleCtx] = createCanvas(256);
  const pGrad = puddleCtx.createRadialGradient(128, 128, 12, 128, 128, 118);
  pGrad.addColorStop(0, 'rgba(255,255,255,0.92)');
  pGrad.addColorStop(0.62, 'rgba(255,255,255,0.68)');
  pGrad.addColorStop(0.84, 'rgba(255,255,255,0.22)');
  pGrad.addColorStop(1, 'rgba(255,255,255,0)');
  puddleCtx.fillStyle = pGrad;
  puddleCtx.beginPath();
  puddleCtx.ellipse(128, 128, 118, 92, 0.35, 0, Math.PI * 2);
  puddleCtx.fill();
  const puddleMask = track(configureTexture(puddleC, false, 1, 1, 1, false));

  // Soft radial contact shadow
  const [shC, shCtx] = createCanvas(128);
  const sGrad = shCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
  sGrad.addColorStop(0, 'rgba(0,0,0,0.72)');
  sGrad.addColorStop(0.55, 'rgba(0,0,0,0.32)');
  sGrad.addColorStop(1, 'rgba(0,0,0,0)');
  shCtx.fillStyle = sGrad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadow = track(configureTexture(shC, false, 1, 1, 1, false));

  // Dust mote soft radial sprite
  const [dustC, dustCtx] = createCanvas(64);
  const dGrad = dustCtx.createRadialGradient(32, 32, 0, 32, 32, 30);
  dGrad.addColorStop(0, 'rgba(255,244,224,0.95)');
  dGrad.addColorStop(0.35, 'rgba(220,210,190,0.38)');
  dGrad.addColorStop(1, 'rgba(180,170,150,0)');
  dustCtx.fillStyle = dGrad;
  dustCtx.fillRect(0, 0, 64, 64);
  const dustSprite = track(configureTexture(dustC, true, 1, 1, 1, false));

  return {
    wall,
    floorWood,
    ceiling,
    sewerConcrete,
    rustedMetal,
    darkWood,
    grannyCloth,
    grannyFlesh,
    bluedSteel,
    walnutStock,
    stoneAltar,
    bloodDecal,
    puddleMask,
    contactShadow,
    dustSprite,
    dispose: () => {
      for (const tex of tracked) {
        tex.dispose();
      }
    },
  };
}
