import * as THREE from 'three';

export interface CropSpec {
  /** Normalized [0..1] X, Y, width, height in source image (top-left origin) */
  x: number;
  y: number;
  w: number;
  h: number;
  flipX?: boolean;
  flipY?: boolean;
  /** Rotate clockwise in degrees (90, 180, 270) */
  rotateDeg?: 0 | 90 | 180 | 270;
  /** Convert luminance into alpha (for smoke puffs on black BG) */
  luminanceToAlpha?: boolean;
}

export interface RealTextureSet {
  map: THREE.Texture;
  normalMap?: THREE.CanvasTexture;
}

export interface RealAssetLibrary {
  houseFloorWood?: RealTextureSet;
  hallwayTile?: RealTextureSet;
  driftwood?: RealTextureSet;
  brickWall?: RealTextureSet;
  dirtyPlaster?: RealTextureSet;
  mossyConcrete?: RealTextureSet;
  concreteWall?: RealTextureSet;
  peelingGreenWall?: RealTextureSet;
  redGrungeWall?: RealTextureSet;
  corrodedBlueMetal?: RealTextureSet;
  heavyRustMetal?: RealTextureSet;
  darkRustMetal?: RealTextureSet;
  ribbedBronzeMetal?: RealTextureSet;
  fineRustSteel?: RealTextureSet;
  brassMetal?: RealTextureSet;
  mossGround?: RealTextureSet;
  toxicMoss?: RealTextureSet;
  rawFlesh?: RealTextureSet;
  grannyCloth?: RealTextureSet;
  plankWood?: RealTextureSet;
  shotgunWood?: RealTextureSet;
  shotgunBarrel?: RealTextureSet;
  shotgunSteel?: RealTextureSet;
  ventGrate?: THREE.CanvasTexture;
  highVoltageSign?: THREE.CanvasTexture;
  clockDial?: THREE.CanvasTexture;
  bookCover?: THREE.CanvasTexture;
  bookSpine?: THREE.CanvasTexture;
  grannyPortraits: THREE.CanvasTexture[];
  gasolineLabel?: THREE.CanvasTexture;
  pepperSprayLabel?: THREE.CanvasTexture;
  birdSeedBag?: THREE.CanvasTexture;
  bloodyLetterTex?: THREE.CanvasTexture;
  codeNoteTex?: THREE.CanvasTexture;
  smokePuffSprite?: THREE.CanvasTexture;
  flashlightCookie?: THREE.Texture;
  tireTread?: THREE.CanvasTexture;
  // Data URLs for crisp 2D HUD badges & readable clue note modals
  bloodyLetterUrl?: string;
  codeNoteUrl?: string;
  freezeIconUrl?: string;
  bloodSplatterUrl?: string;
  // Uploaded authentic Granny character & prop PBR maps
  grannyEyeTex?: THREE.CanvasTexture;
  grannyBatWood?: RealTextureSet;
  grannyBodyTex?: THREE.Texture;
  grannyBodyNormal?: THREE.Texture;
  grannyDressCloth?: RealTextureSet;
  grannyFaceSkin?: RealTextureSet;
  grannyArmSkin?: RealTextureSet;
  grannyLegSet?: RealTextureSet;
  upperTeethSet?: RealTextureSet;
  lowerTeethSet?: RealTextureSet;
  grannyHairTex?: THREE.CanvasTexture;
  grannyHairNormal?: THREE.Texture;
  bloodSplatterTex?: THREE.CanvasTexture;
  bloodSplatterNormal?: THREE.Texture;
  warmDoorWood?: RealTextureSet;
  scratchedBlackMetal?: RealTextureSet;
  dispose: () => void;
}

const BASE = '/assets/aistudio/';

function loadImage(filename: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => {
      console.warn('[AssetTextures] Could not load:', filename);
      resolve(null);
    };
    img.src = BASE + filename;
  });
}

function cropToCanvas(
  img: HTMLImageElement,
  spec: CropSpec,
  maxDim = 512,
): HTMLCanvasElement {
  const sx = Math.floor(spec.x * img.naturalWidth);
  const sy = Math.floor(spec.y * img.naturalHeight);
  const sw = Math.max(1, Math.floor(spec.w * img.naturalWidth));
  const sh = Math.max(1, Math.floor(spec.h * img.naturalHeight));

  const rot = spec.rotateDeg ?? 0;
  const swap = rot === 90 || rot === 270;
  const rawW = swap ? sh : sw;
  const rawH = swap ? sw : sh;
  const scale = Math.min(1, maxDim / Math.max(rawW, rawH));
  const dw = Math.max(1, Math.round(rawW * scale));
  const dh = Math.max(1, Math.round(rawH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = dw;
  canvas.height = dh;
  const ctx = canvas.getContext('2d')!;

  ctx.save();
  ctx.translate(dw / 2, dh / 2);
  if (rot !== 0) {
    ctx.rotate((rot * Math.PI) / 180);
  }
  ctx.scale(spec.flipX ? -1 : 1, spec.flipY ? -1 : 1);
  if (swap) {
    ctx.drawImage(img, sx, sy, sw, sh, -dh / 2, -dw / 2, dh, dw);
  } else {
    ctx.drawImage(img, sx, sy, sw, sh, -dw / 2, -dh / 2, dw, dh);
  }
  ctx.restore();

  if (spec.luminanceToAlpha) {
    const id = ctx.getImageData(0, 0, dw, dh);
    const d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      // Boost soft cloudy spray puff opacity while turning pure black transparent
      const alpha = lum < 10 ? 0 : Math.min(255, Math.round((lum - 10) * 1.45));
      d[i + 3] = alpha;
    }
    ctx.putImageData(id, 0, 0);
  }

  return canvas;
}

/**
 * Generates a tileable Sobel normal map directly from the luminance of an uploaded photo canvas.
 */
function deriveSobelNormal(sourceCanvas: HTMLCanvasElement, strength = 2.4): HTMLCanvasElement {
  const size = 256;
  const tmp = document.createElement('canvas');
  tmp.width = size;
  tmp.height = size;
  const tctx = tmp.getContext('2d')!;
  tctx.drawImage(sourceCanvas, 0, 0, size, size);
  const srcData = tctx.getImageData(0, 0, size, size).data;

  const gray = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) {
    const p = i * 4;
    gray[i] = (0.299 * srcData[p] + 0.587 * srcData[p + 1] + 0.114 * srcData[p + 2]) / 255;
  }

  const out = document.createElement('canvas');
  out.width = size;
  out.height = size;
  const octx = out.getContext('2d')!;
  const img = octx.createImageData(size, size);
  const d = img.data;

  const sample = (x: number, y: number): number => {
    const xx = ((x % size) + size) % size;
    const yy = ((y % size) + size) % size;
    return gray[yy * size + xx];
  };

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
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      const idx = (y * size + x) * 4;
      d[idx] = Math.round((dx * inv * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round((dz * inv * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  return out;
}

function makeCanvasTex(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  aniso: number,
  repeatX = 1,
  repeatY = 1,
  wrap = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = aniso;
  if (wrap) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

function fullImageToCanvas(img: HTMLImageElement, maxDim = 512): HTMLCanvasElement {
  return cropToCanvas(img, { x: 0, y: 0, w: 1, h: 1 }, maxDim);
}

/**
 * Loads all verified uploaded scanned textures & crops atlas sub-regions cleanly offscreen.
 * Eliminates UV borders, black padding, mirrored text, and upside-down portraits!
 */
export async function loadRealAssetLibrary(
  renderer?: THREE.WebGLRenderer | null,
): Promise<RealAssetLibrary> {
  const aniso = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1) : 2;
  const tracked: THREE.Texture[] = [];
  const track = <T extends THREE.Texture>(t: T): T => {
    tracked.push(t);
    return t;
  };

  const lib: RealAssetLibrary = {
    grannyPortraits: [],
    dispose: () => {
      for (const t of tracked) t.dispose();
    },
  };

  const buildPBRSet = (
    canvas: HTMLCanvasElement,
    repeatX: number,
    repeatY: number,
    normalStrength = 2.2,
  ): RealTextureSet => {
    const map = track(makeCanvasTex(canvas, true, aniso, repeatX, repeatY, true));
    const normC = deriveSobelNormal(canvas, normalStrength);
    const normalMap = track(makeCanvasTex(normC, false, aniso, repeatX, repeatY, true));
    return { map, normalMap };
  };

  // Load verified files in parallel
  const [
    oldWood,
    oldWood2,
    marbleTile,
    rostig2,
    blueRust,
    darkRust,
    barrelsRib,
    peelingGreen,
    redGrunge,
    brassTex,
    concreteTex,
    mossDark,
    toxicMossImg,
    meatImg,
    teddyImg,
    oldWood3,
    shotgunImg,
    sheet2,
    sheet5,
    bookImg,
    grannyP0,
    grannyP1,
    gasImg,
    pepperImg,
    birdSeedImg,
    freezeImg,
    retouchSnowImg,
    letterImg,
    codeImg,
    smokeImg,
    vignetteImg,
    tireImg,
  ] = await Promise.all([
    loadImage('OldWood.png_48_1b38032b.png'),
    loadImage('OldWood2.png_23_96d7c299.png'),
    loadImage('Tileable_marble_floor_tile_texture__8_.png_45_025b0bc3.png'),
    loadImage('RostigMetall2.png_19_70ab9294.png'),
    loadImage('Tileable_marble_floor_tile_texture__2_.png_46_2005ed21.png'),
    loadImage('63_rusty_dirty_metal_PBR_texture-seamless.png_47_6be8724e.png'),
    loadImage('TexturesCom_Barrels0036_2_seamless_S_NoLightmap.png_26_fac2afe0.png'),
    loadImage('MetalPainted0018_1_S.png_49_544ea5d4.png'),
    loadImage('MetalPainted0019_S.png_18_ce65dfc0.png'),
    loadImage('MetallPlatta.png_36_2c1493a2.png'),
    loadImage('iron2.png_43_b681a946.png'),
    loadImage('TexturesCom_Moss0009_1_seamless_SDarker_93a694c3.png'),
    loadImage('trent-robinson-trent-robinson-fruitf-flat.png_21_49ed369a.png'),
    loadImage('Meat.png_20_99ac45d4.png'),
    loadImage('Teddy.png_41_9ec39a27.png'),
    loadImage('OldWood3_a0a59786.png'),
    loadImage('Shotgun.png_30_35154142.png'),
    loadImage('gltf_embedded_2_fa4cac59.png'),
    loadImage('gltf_embedded_5_a8c94d77.png'),
    loadImage('Book6DiffuseMap.png_7_29fb88c6.png'),
    loadImage('GrannyPainting.png_37_1bef996f.png'),
    loadImage('GrannyPainting1.png_38_1bef996f.png'),
    loadImage('GasolineCan.png_5_3b18a10e.png'),
    loadImage('PepperSpray.png_22_933536f1.png'),
    loadImage('BirdSeedTextureAtlas.png_6_25b2a73c.png'),
    loadImage('FreezeTrapTextureAtlas.png_13_5ee42299.png'),
    loadImage('retouch_2025112221163284.png_14_acb35b20.png'),
    loadImage('TextMessage.png_42_ff85d974.png'),
    loadImage('Cplatta.png_12_5aa74f64.png'),
    loadImage('Remote.png_25_964a7a9d.png'),
    loadImage('Blackplastic2.png_1_04d86f9e.png'),
    loadImage('gltf_embedded_3_ed602045.png'),
  ]);

  if (oldWood) lib.houseFloorWood = buildPBRSet(fullImageToCanvas(oldWood, 512), 5, 4, 2.6);
  if (oldWood2) lib.driftwood = buildPBRSet(fullImageToCanvas(oldWood2, 512), 2, 2, 2.8);
  if (oldWood3) lib.plankWood = buildPBRSet(fullImageToCanvas(oldWood3, 512), 2, 1, 3.0);
  if (marbleTile) lib.hallwayTile = buildPBRSet(fullImageToCanvas(marbleTile, 512), 4, 10, 1.8);
  if (rostig2) lib.heavyRustMetal = buildPBRSet(fullImageToCanvas(rostig2, 512), 2, 2, 2.8);
  if (blueRust) lib.corrodedBlueMetal = buildPBRSet(fullImageToCanvas(blueRust, 512), 2, 2, 2.2);
  if (darkRust) lib.darkRustMetal = buildPBRSet(fullImageToCanvas(darkRust, 512), 2, 2, 2.6);
  if (barrelsRib) lib.ribbedBronzeMetal = buildPBRSet(fullImageToCanvas(barrelsRib, 512), 3, 2, 2.9);
  if (peelingGreen) lib.peelingGreenWall = buildPBRSet(fullImageToCanvas(peelingGreen, 512), 3, 1.5, 2.6);
  if (redGrunge) lib.redGrungeWall = buildPBRSet(fullImageToCanvas(redGrunge, 512), 2, 1.5, 2.6);
  if (brassTex) lib.brassMetal = buildPBRSet(fullImageToCanvas(brassTex, 512), 1, 1, 1.6);
  if (concreteTex) lib.concreteWall = buildPBRSet(fullImageToCanvas(concreteTex, 512), 3, 2, 2.2);
  if (mossDark) lib.mossGround = buildPBRSet(fullImageToCanvas(mossDark, 512), 10, 10, 2.4);
  if (toxicMossImg) lib.toxicMoss = buildPBRSet(fullImageToCanvas(toxicMossImg, 512), 2, 2, 2.0);
  if (meatImg) {
    // Crop strictly lower red flesh region so white background never appears!
    lib.rawFlesh = buildPBRSet(cropToCanvas(meatImg, { x: 0, y: 0.52, w: 1, h: 0.48 }, 256), 1, 1, 3.0);
  }
  if (teddyImg) {
    // Bottom stained linen cloth region for Granny's dirty white dress
    lib.grannyCloth = buildPBRSet(cropToCanvas(teddyImg, { x: 0.0, y: 0.66, w: 1.0, h: 0.34 }, 512), 2, 2, 2.4);
  }
  if (shotgunImg) {
    // Real scanned shotgun walnut stock, aged barrel steel, and receiver metal
    lib.shotgunWood = buildPBRSet(cropToCanvas(shotgunImg, { x: 0.0, y: 0.11, w: 0.8, h: 0.24 }, 256), 1, 1, 2.0);
    lib.shotgunBarrel = buildPBRSet(cropToCanvas(shotgunImg, { x: 0.0, y: 0.355, w: 0.99, h: 0.305 }, 256), 1, 1, 2.0);
    lib.shotgunSteel = buildPBRSet(cropToCanvas(shotgunImg, { x: 0.0, y: 0.67, w: 0.99, h: 0.32 }, 256), 1, 1, 2.2);
  }

  // Composite architectural atlas (gltf_embedded_2_fa4cac59.png)
  if (sheet2) {
    lib.brickWall = buildPBRSet(cropToCanvas(sheet2, { x: 0.0, y: 0.0, w: 0.50, h: 0.25 }, 512), 3, 1.4, 3.1);
    lib.dirtyPlaster = buildPBRSet(cropToCanvas(sheet2, { x: 0.50, y: 0.0, w: 0.39, h: 0.14 }, 512), 2, 1.4, 2.2);
    lib.mossyConcrete = buildPBRSet(cropToCanvas(sheet2, { x: 0.0, y: 0.25, w: 0.39, h: 0.13 }, 512), 3, 2, 2.6);
    lib.ventGrate = track(
      makeCanvasTex(cropToCanvas(sheet2, { x: 0.0, y: 0.38, w: 0.195, h: 0.075 }, 256), true, aniso, 1, 1, false),
    );
    lib.clockDial = track(
      makeCanvasTex(cropToCanvas(sheet2, { x: 0.892, y: 0.07, w: 0.07, h: 0.036 }, 256), true, aniso, 1, 1, false),
    );
  }

  // High-Voltage yellow warning sign (gltf_embedded_5_a8c94d77.png)
  if (sheet5) {
    lib.highVoltageSign = track(
      makeCanvasTex(cropToCanvas(sheet5, { x: 0.50, y: 0.0, w: 0.39, h: 0.295 }, 256), true, aniso, 1, 1, false),
    );
  }

  // Antique leather book cover & spine (Book6DiffuseMap.png_7_29fb88c6.png)
  if (bookImg) {
    lib.bookCover = track(
      makeCanvasTex(cropToCanvas(bookImg, { x: 0.01, y: 0.675, w: 0.44, h: 0.315 }, 256), true, aniso, 1, 1, false),
    );
    lib.bookSpine = track(
      makeCanvasTex(cropToCanvas(bookImg, { x: 0.668, y: 0.34, w: 0.055, h: 0.32 }, 256), true, aniso, 1, 1, false),
    );
  }

  // Haunted Granny portraits — flipped vertically so white-dress Granny + bloody bat is UPRIGHT!
  for (const gp of [grannyP0, grannyP1]) {
    if (gp) {
      lib.grannyPortraits.push(
        track(makeCanvasTex(cropToCanvas(gp, { x: 0, y: 0, w: 1, h: 1, flipY: true }, 512), true, aniso, 1, 1, false)),
      );
    }
  }

  // GASOLINE Can label (cropped & un-mirrored horizontally!)
  if (gasImg) {
    lib.gasolineLabel = track(
      makeCanvasTex(cropToCanvas(gasImg, { x: 0.02, y: 0.62, w: 0.96, h: 0.36, flipX: true }, 256), true, aniso, 1, 1, false),
    );
  }

  // PEPPER SPRAY yellow label (un-mirrored upright stacked "PEPPER" / "SPRAY" columns)
  if (pepperImg) {
    const lblW = 256;
    const lblH = 256;
    const lblC = document.createElement('canvas');
    lblC.width = lblW;
    lblC.height = lblH;
    const lctx = lblC.getContext('2d')!;
    lctx.fillStyle = '#d4c312';
    lctx.fillRect(0, 0, lblW, lblH);
    const colPepper = cropToCanvas(pepperImg, { x: 0.15, y: 0.03, w: 0.11, h: 0.34, flipX: true }, 220);
    const colSpray = cropToCanvas(pepperImg, { x: 0.25, y: 0.03, w: 0.11, h: 0.34, flipX: true }, 220);
    lctx.drawImage(colPepper, 42, 16, 78, 224);
    lctx.drawImage(colSpray, 136, 16, 78, 224);
    lib.pepperSprayLabel = track(makeCanvasTex(lblC, true, aniso, 1, 1, false));
  }

  // BIRD SEED bag front (cropped cleanly away from UV grid & flipped vertically to read upright!)
  if (birdSeedImg) {
    lib.birdSeedBag = track(
      makeCanvasTex(
        cropToCanvas(birdSeedImg, { x: 0.02, y: 0.335, w: 0.64, h: 0.65, flipY: true }, 512),
        true,
        aniso,
        1,
        1,
        false,
      ),
    );
  }

  // Blue Snowflake Freeze icon (prefer transparent chroma-keyed retouch snowflake!)
  if (retouchSnowImg) {
    const fc = cropToCanvas(retouchSnowImg, { x: 0.42, y: 0.04, w: 0.50, h: 0.56 }, 128);
    const fctx = fc.getContext('2d')!;
    const id = fctx.getImageData(0, 0, fc.width, fc.height);
    const d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      // Remove neon green chroma-key & pink edge fringe around snowflake
      if ((g > 125 && g > r * 1.25 && g > b * 1.25) || (r > 180 && r > g * 1.5 && r > b * 1.4)) {
        d[i + 3] = 0;
      }
    }
    fctx.putImageData(id, 0, 0);
    lib.freezeIconUrl = fc.toDataURL('image/png');
  } else if (freezeImg) {
    const freezeC = cropToCanvas(freezeImg, { x: 0.42, y: 0.04, w: 0.50, h: 0.56 }, 128);
    lib.freezeIconUrl = freezeC.toDataURL('image/png');
  }

  // Readable Handwritten Bloody Letter (bottom half of TextMessage, flipped Y ONLY!)
  if (letterImg) {
    const letterC = cropToCanvas(letterImg, { x: 0.0, y: 0.515, w: 1.0, h: 0.485, flipY: true }, 820);
    lib.bloodyLetterTex = track(makeCanvasTex(letterC, true, aniso, 1, 1, false));
    lib.bloodyLetterUrl = letterC.toDataURL('image/jpeg', 0.86);
  }

  // Readable Handwritten "code" Note (cropped away from black padding & flipped Y ONLY!)
  if (codeImg) {
    const codeC = cropToCanvas(codeImg, { x: 0.0, y: 0.255, w: 0.77, h: 0.245, flipY: true }, 512);
    lib.codeNoteTex = track(makeCanvasTex(codeC, true, aniso, 1, 1, false));
    lib.codeNoteUrl = codeC.toDataURL('image/jpeg', 0.88);
  }

  // Smoke / Pepper Spray Puff Sprite (luminance→alpha from Remote.png_25_964a7a9d.png)
  if (smokeImg) {
    const puffC = cropToCanvas(
      smokeImg,
      { x: 0.0, y: 0.0, w: 0.85, h: 0.74, luminanceToAlpha: true },
      256,
    );
    lib.smokePuffSprite = track(makeCanvasTex(puffC, true, 1, 1, 1, false));
  }

  // Tire tread texture for Garage escape car
  if (tireImg) {
    lib.tireTread = track(
      makeCanvasTex(cropToCanvas(tireImg, { x: 0.02, y: 0.62, w: 0.96, h: 0.34 }, 256), true, aniso, 2, 1, true),
    );
  }

  // Subtle dark flashlight cookie / radial vignette (normalized so center stays bright!)
  if (vignetteImg) {
    const vCanvas = fullImageToCanvas(vignetteImg, 256);
    const vctx = vCanvas.getContext('2d')!;
    const id = vctx.getImageData(0, 0, vCanvas.width, vCanvas.height);
    const d = id.data;
    let maxLum = 1;
    for (let i = 0; i < d.length; i += 4) {
      const lum = Math.max(d[i], d[i + 1], d[i + 2]);
      if (lum > maxLum) maxLum = lum;
    }
    const gain = 250 / maxLum;
    for (let i = 0; i < d.length; i += 4) {
      const lum = Math.min(255, Math.round(Math.max(d[i], d[i + 1], d[i + 2]) * gain));
      d[i] = lum;
      d[i + 1] = lum;
      d[i + 2] = lum;
    }
    vctx.putImageData(id, 0, 0);
    const vTex = track(makeCanvasTex(vCanvas, true, 1, 1, 1, false));
    lib.flashlightCookie = vTex;
  }

  // Also grab fine granular rust steel if needed
  const fineRustImg = await loadImage('gltf_embedded_0_72c53ebe.png');
  if (fineRustImg) {
    lib.fineRustSteel = buildPBRSet(fullImageToCanvas(fineRustImg, 256), 2, 2, 2.2);
  }

  // Load ALL newly uploaded authentic Granny character, blood, teeth, hair & wood textures in parallel
  const [
    eyeImg,
    ashsenImg,
    batNormImg,
    grannyPaintedImg,
    grannyPaintedNormImg,
    grannyLegImg,
    grannyLegNormImg,
    upperTeethImg,
    upperTeethNormImg,
    lowerTeethImg,
    lowerTeethNormImg,
    hairMapImg,
    hairNormImg,
    bloodSplatterImg,
    bloodSplatterNormImg,
    imgArmSkin,
    imgFaceSkin,
    imgDressCloth,
    imgDoorMetal,
  ] = await Promise.all([
    loadImage('Eye_720c17f3.png'),
    loadImage('ASHSEN_2_4b0aa32f.png'),
    loadImage('GrannyBatNormal_eb83b6f5.png'),
    loadImage('GrannyTexturePainted5_b81a91cd.png'),
    loadImage('GrannyTextureNormal_d17a0b0d.png'),
    loadImage('GrannyLeg_aedd8fd0.png'),
    loadImage('GrannyLegNormal2_52994b44.png'),
    loadImage('TandUppe_5c845237.png'),
    loadImage('UpperTeethNormal_04474acc.png'),
    loadImage('TandNere_f96866f5.png'),
    loadImage('LowerTeethNormal_179b8503.png'),
    loadImage('HairMap1_2cdc5c38.png'),
    loadImage('HairNormalMap_9ea636f4.png'),
    loadImage('Blood_c1ca46aa.png'),
    loadImage('BloodNormal_dfbddde7.png'),
    loadImage('Image_0_55cf5ead.png'),
    loadImage('Image_3_9e389b29.png'),
    loadImage('Image_7_a16be573.png'),
    loadImage('Image_0_0_602d90eb.png'),
  ]);

  const makeNormalTex = (img: HTMLImageElement | null, rx = 1, ry = 1): THREE.CanvasTexture | undefined => {
    if (!img) return undefined;
    return track(makeCanvasTex(fullImageToCanvas(img, 512), false, aniso, rx, ry, rx !== 1 || ry !== 1));
  };

  if (eyeImg) {
    // Authentic bloodshot veined eyeball centered with dark pupil painted gently inside iris center
    const ec = fullImageToCanvas(eyeImg, 256);
    const ectx = ec.getContext('2d')!;
    const cx = ec.width / 2;
    const cy = ec.height / 2;
    const irisGrad = ectx.createRadialGradient(cx, cy, 4, cx, cy, 38);
    irisGrad.addColorStop(0, '#070404');
    irisGrad.addColorStop(0.42, '#0e0706');
    irisGrad.addColorStop(0.62, '#c8b062');
    irisGrad.addColorStop(0.86, '#4d3a1a');
    irisGrad.addColorStop(1, 'rgba(60, 20, 16, 0)');
    ectx.fillStyle = irisGrad;
    ectx.beginPath();
    ectx.arc(cx, cy, 38, 0, Math.PI * 2);
    ectx.fill();
    lib.grannyEyeTex = track(makeCanvasTex(ec, true, aniso, 1, 1, false));
  }

  if (ashsenImg) {
    const map = track(makeCanvasTex(fullImageToCanvas(ashsenImg, 512), true, aniso, 1, 2, true));
    const normalMap =
      makeNormalTex(batNormImg, 1, 2) ??
      track(makeCanvasTex(deriveSobelNormal(fullImageToCanvas(ashsenImg, 256), 2.5), false, aniso, 1, 2, true));
    lib.grannyBatWood = { map, normalMap };
  }

  if (grannyPaintedImg) {
    lib.grannyBodyTex = track(makeCanvasTex(fullImageToCanvas(grannyPaintedImg, 512), true, aniso, 1, 1, false));
    lib.grannyBodyNormal = makeNormalTex(grannyPaintedNormImg, 1, 1);
  }

  if (imgDressCloth) {
    // Weathered dirty brown-grey linen fabric UV (Image_7)
    const c = cropToCanvas(imgDressCloth, { x: 0.05, y: 0.08, w: 0.42, h: 0.48 }, 512);
    const map = track(makeCanvasTex(c, true, aniso, 2, 2, true));
    const normalMap = track(makeCanvasTex(deriveSobelNormal(c, 2.6), false, aniso, 2, 2, true));
    lib.grannyDressCloth = { map, normalMap };
  }

  if (imgFaceSkin) {
    // Scarred bloody Granny skin UV (Image_3 center region)
    const c = cropToCanvas(imgFaceSkin, { x: 0.36, y: 0.08, w: 0.34, h: 0.56 }, 512);
    const map = track(makeCanvasTex(c, true, aniso, 1, 1, true));
    const normalMap = track(makeCanvasTex(deriveSobelNormal(c, 2.4), false, aniso, 1, 1, true));
    lib.grannyFaceSkin = { map, normalMap };
  }

  if (imgArmSkin) {
    // Wounded pale limbs/arms UV (Image_0 strip)
    const c = cropToCanvas(imgArmSkin, { x: 0.04, y: 0.16, w: 0.24, h: 0.56 }, 512);
    const map = track(makeCanvasTex(c, true, aniso, 1, 1, true));
    const normalMap = track(makeCanvasTex(deriveSobelNormal(c, 2.4), false, aniso, 1, 1, true));
    lib.grannyArmSkin = { map, normalMap };
  }

  if (grannyLegImg) {
    // Crop strictly left wounded flesh region away from dark square vignette
    const c = cropToCanvas(grannyLegImg, { x: 0.0, y: 0.0, w: 0.56, h: 0.5 }, 512);
    const map = track(makeCanvasTex(c, true, aniso, 1, 1, true));
    const normalMap = grannyLegNormImg
      ? track(makeCanvasTex(cropToCanvas(grannyLegNormImg, { x: 0.0, y: 0.0, w: 0.56, h: 0.5 }, 512), false, aniso, 1, 1, true))
      : track(makeCanvasTex(deriveSobelNormal(c, 2.2), false, aniso, 1, 1, true));
    lib.grannyLegSet = { map, normalMap };
  }

  if (upperTeethImg) {
    const map = track(makeCanvasTex(fullImageToCanvas(upperTeethImg, 512), true, aniso, 1, 1, false));
    const normalMap = makeNormalTex(upperTeethNormImg, 1, 1);
    lib.upperTeethSet = { map, normalMap };
  }

  if (lowerTeethImg) {
    const map = track(makeCanvasTex(fullImageToCanvas(lowerTeethImg, 512), true, aniso, 1, 1, false));
    const normalMap = makeNormalTex(lowerTeethNormImg, 1, 1);
    lib.lowerTeethSet = { map, normalMap };
  }

  if (hairMapImg) {
    // White-background wispy hair strands -> alpha cutout
    const hc = fullImageToCanvas(hairMapImg, 512);
    const hctx = hc.getContext('2d')!;
    const id = hctx.getImageData(0, 0, hc.width, hc.height);
    const d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      const lum = (d[i] + d[i + 1] + d[i + 2]) / 3;
      d[i + 3] = lum > 236 ? 0 : Math.min(255, Math.round((245 - lum) * 2.2));
    }
    hctx.putImageData(id, 0, 0);
    lib.grannyHairTex = track(makeCanvasTex(hc, true, aniso, 1, 1, false));
    lib.grannyHairNormal = makeNormalTex(hairNormImg, 1, 1);
  }

  if (bloodSplatterImg) {
    // Remove pure white background cleanly so blood splatter stamps onto floors, walls, bat & jumpscare HUD!
    const bc = fullImageToCanvas(bloodSplatterImg, 512);
    const bctx = bc.getContext('2d')!;
    const id = bctx.getImageData(0, 0, bc.width, bc.height);
    const d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const whiteness = Math.min(r, g, b);
      if (whiteness > 218 && Math.abs(r - g) < 28 && Math.abs(g - b) < 28) {
        d[i + 3] = 0;
      } else if (whiteness > 175 && r - g < 40) {
        d[i + 3] = Math.round(((220 - whiteness) / 45) * 255);
      }
    }
    bctx.putImageData(id, 0, 0);
    lib.bloodSplatterTex = track(makeCanvasTex(bc, true, aniso, 1, 1, false));
    lib.bloodSplatterUrl = bc.toDataURL('image/png');
    lib.bloodSplatterNormal = makeNormalTex(bloodSplatterNormImg, 1, 1);
  }

  if (imgDoorMetal) {
    // Upper-right warm reddish wood grain (doors, stairs, shelves, kitchen cabinets)
    const wc = cropToCanvas(imgDoorMetal, { x: 0.39, y: 0.0, w: 0.61, h: 0.62 }, 512);
    lib.warmDoorWood = buildPBRSet(wc, 1, 2, 2.3);
    // Lower dark scratched metal (stove, fridge, kitchen sink, iron trim)
    const mc = cropToCanvas(imgDoorMetal, { x: 0.0, y: 0.63, w: 1.0, h: 0.37 }, 512);
    lib.scratchedBlackMetal = buildPBRSet(mc, 2, 2, 2.0);
  }

  return lib;
}
