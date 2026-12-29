import * as THREE from 'three';
import {
  DOORWAY_HEIGHT,
  FLOOR_2_Y,
  HOUSE_HEIGHT,
  HOUSE_MAX_X,
  HOUSE_MAX_Z,
  HOUSE_MIN_X,
  HOUSE_MIN_Z,
  ITEM_METADATA,
  LAIR_HEIGHT,
  LAIR_MAX_X,
  LAIR_MAX_Z,
  LAIR_MIN_X,
  LAIR_MIN_Z,
} from '../constants';
import { RealAssetLibrary } from '../graphics/AssetTextures';
import { PBRTextureLibrary } from '../graphics/ProceduralPBR';
import { AABBCollider, EscapeProgress, ItemId } from '../types';

export interface WorldPickup {
  id: string;
  itemId: ItemId;
  mesh: THREE.Group;
  colliderTarget: THREE.Object3D;
  baseY: number;
  collected: boolean;
}

export interface WorldInteractable {
  id: string;
  kind:
    | 'main_door'
    | 'car'
    | 'sewer_gate'
    | 'boat'
    | 'spirit_urn'
    | 'pickup'
    | 'decor_door'
    | 'code_clue';
  mesh: THREE.Object3D;
  pickup?: WorldPickup;
  hinge?: THREE.Group;
  open?: boolean;
  openYaw?: number;
  closedYaw?: number;
  floorY?: number;
  colliderRef?: AABBCollider;
  baseLabel: string;
}

export interface BuiltWorld {
  group: THREE.Group;
  colliders: AABBCollider[];
  interactables: WorldInteractable[];
  pickups: WorldPickup[];
  shotgunPickup: WorldPickup | null;
  raycastTargets: THREE.Object3D[];
  flickerLights: Array<{
    light: THREE.PointLight;
    bulbMat: THREE.MeshBasicMaterial;
    base: number;
    seed: number;
  }>;
  spiritUrnGroup: THREE.Group;
  spiritBarrier: THREE.Mesh;
  carHeadlights: THREE.SpotLight[];
  waterMesh: THREE.Mesh;
  doorVisuals: {
    planks: THREE.Mesh[];
    brassLock: THREE.Mesh;
    cogwheelSlot: THREE.Mesh;
    keypadMat: THREE.MeshBasicMaterial;
    doorHinge: THREE.Group;
  };
  sewerGateHinge: THREE.Group;
  sewerGateCollider: AABBCollider;
  sewerStatusLight: THREE.MeshBasicMaterial;
  carVisuals: {
    batteryGlow: THREE.MeshBasicMaterial;
    gasGlow: THREE.MeshBasicMaterial;
    readyLight: THREE.PointLight;
  };
  altarLight: THREE.PointLight;
  getFloorHeightAt: (x: number, z: number, currentY: number) => number;
  randomizeItemPositions: (excludeShotgun?: boolean) => void;
  applyRealAssets: (assets: RealAssetLibrary) => void;
  update: (elapsed: number, dt: number, progress: EscapeProgress) => void;
  dispose: () => void;
}

export function buildHorrorWorld(pbr: PBRTextureLibrary): BuiltWorld {
  const group = new THREE.Group();
  group.name = 'GrannyHorrorWorld';

  const colliders: AABBCollider[] = [];
  const interactables: WorldInteractable[] = [];
  const pickups: WorldPickup[] = [];
  const raycastTargets: THREE.Object3D[] = [];
  const flickerLights: BuiltWorld['flickerLights'] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Shared PBR Materials
  const wallMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: pbr.wall.map,
      normalMap: pbr.wall.normalMap,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughnessMap: pbr.wall.roughnessMap,
      aoMap: pbr.wall.aoMap,
      roughness: 0.94,
      metalness: 0.04,
    }),
  );

  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: pbr.floorWood.map,
      normalMap: pbr.floorWood.normalMap,
      normalScale: new THREE.Vector2(1.3, 1.3),
      roughnessMap: pbr.floorWood.roughnessMap,
      aoMap: pbr.floorWood.aoMap,
      roughness: 0.88,
      metalness: 0.06,
    }),
  );

  const ceilingMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: pbr.ceiling.map,
      normalMap: pbr.ceiling.normalMap,
      roughnessMap: pbr.ceiling.roughnessMap,
      roughness: 0.96,
      metalness: 0.02,
    }),
  );

  const concreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: pbr.sewerConcrete.map,
      normalMap: pbr.sewerConcrete.normalMap,
      normalScale: new THREE.Vector2(1.4, 1.4),
      roughnessMap: pbr.sewerConcrete.roughnessMap,
      aoMap: pbr.sewerConcrete.aoMap,
      roughness: 0.88,
      metalness: 0.08,
    }),
  );

  const rustMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: pbr.rustedMetal.map,
      normalMap: pbr.rustedMetal.normalMap,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughnessMap: pbr.rustedMetal.roughnessMap,
      roughness: 0.72,
      metalness: 0.72,
    }),
  );

  const darkWoodMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: pbr.darkWood.map,
      normalMap: pbr.darkWood.normalMap,
      roughnessMap: pbr.darkWood.roughnessMap,
      roughness: 0.76,
      metalness: 0.05,
    }),
  );

  const stoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: pbr.stoneAltar.map,
      normalMap: pbr.stoneAltar.normalMap,
      roughnessMap: pbr.stoneAltar.roughnessMap,
      roughness: 0.88,
      metalness: 0.14,
    }),
  );

  const runnerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b1817,
      roughness: 0.96,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );

  // Additional real-texture-backed materials (start with subtle neutral base, upgraded seamlessly in applyRealAssets)
  const brickWallMat = trackMat(wallMat.clone());
  const peelingGreenMat = trackMat(wallMat.clone());
  const lairWallMat = trackMat(concreteMat.clone());
  const bronzeMetalMat = trackMat(rustMat.clone());
  const boatHullMat = trackMat(darkWoodMat.clone());
  const pipeMetalMat = trackMat(rustMat.clone());
  const brassRealMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc9a236, metalness: 0.9, roughness: 0.28 }),
  );
  const mossBankMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x262e1e, roughness: 0.95, metalness: 0.02 }),
  );
  const toxicBarrelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3b5e2e, roughness: 0.58, metalness: 0.45 }),
  );
  const bookMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x47281a, roughness: 0.78, metalness: 0.08 }),
  );
  const bookSpineMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x5c3622, roughness: 0.76, metalness: 0.12 }),
  );
  const plankWoodMat = trackMat(darkWoodMat.clone());
  const shotgunSteelRealMat = trackMat(
    new THREE.MeshStandardMaterial({ map: pbr.bluedSteel.map, roughness: 0.34, metalness: 0.88 }),
  );
  const shotgunWoodRealMat = trackMat(
    new THREE.MeshStandardMaterial({ map: pbr.walnutStock.map, roughness: 0.56, metalness: 0.08 }),
  );
  const clockDialMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc9bfa8, roughness: 0.6, metalness: 0.1 }),
  );
  const ventGrateMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3d4245, roughness: 0.62, metalness: 0.72 }),
  );
  const hvSignMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd9c238, roughness: 0.55, metalness: 0.12 }),
  );
  const gasLabelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb8584c, roughness: 0.45, metalness: 0.2 }),
  );
  const pepperLabelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd4be2a, roughness: 0.35, metalness: 0.25 }),
  );
  const birdSeedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xa69b84, roughness: 0.85, metalness: 0.02 }),
  );
  const letterNoteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc9b38b, roughness: 0.86, metalness: 0.02 }),
  );
  const codeNoteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc2aa7a, roughness: 0.86, metalness: 0.02 }),
  );
  const artMat0 = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e1815, roughness: 0.84 }));
  const artMat1 = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e1815, roughness: 0.84 }));
  const portraitMats = [artMat0, artMat1, artMat0];
  const carTireMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: 0.92 }));
  const carPaintMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x4b524d,
      roughness: 0.52,
      metalness: 0.62,
      clearcoat: 0.42,
      clearcoatRoughness: 0.48,
    }),
  );
  const warmWoodMat = trackMat(darkWoodMat.clone());
  const blackMetalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x262628, roughness: 0.52, metalness: 0.72 }),
  );
  const kitchenTileMat = trackMat(runnerMat.clone());
  const bloodDecalMatList: THREE.MeshStandardMaterial[] = [];
  const greenPadlockMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2fa852,
      emissive: 0x164a22,
      emissiveIntensity: 0.55,
      metalness: 0.78,
      roughness: 0.34,
    }),
  );
  const jarMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x8ea39a,
      roughness: 0.16,
      metalness: 0.1,
      transparent: true,
      opacity: 0.66,
    }),
  );

  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    collide = true,
    castShadow = false,
    receiveShadow = true,
    id?: string,
  ): { mesh: THREE.Mesh; collider?: AABBCollider } => {
    const geo = trackGeo(new THREE.BoxGeometry(w, h, d));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    group.add(mesh);
    let collider: AABBCollider | undefined;
    // Dynamic vertical filtering happens in HorrorGame.resolveCollisions(nx, nz, floorY)
    // so both ground floor & 2nd floor colliders stay accurate!
    const minY = y - h / 2;
    const maxY = y + h / 2;
    if (collide) {
      collider = {
        id,
        minX: x - w / 2,
        maxX: x + w / 2,
        minY,
        maxY,
        minZ: z - d / 2,
        maxZ: z + d / 2,
        active: true,
      };
      colliders.push(collider);
    }
    return { mesh, collider };
  };

  const addCeilingLamp = (
    x: number,
    ceilY: number,
    z: number,
    color: number,
    intensity: number,
    dist: number,
    seed: number,
    volTint = 0xffe4b3,
  ) => {
    const lampY = ceilY - 0.85;
    const cordLen = ceilY - lampY;
    const cordGeo = trackGeo(new THREE.CylinderGeometry(0.016, 0.016, cordLen, 6));
    const cord = new THREE.Mesh(cordGeo, rustMat);
    cord.position.set(x, lampY + cordLen / 2, z);
    group.add(cord);

    const shadeGeo = trackGeo(new THREE.ConeGeometry(0.32, 0.22, 12, 1, true));
    const shade = new THREE.Mesh(shadeGeo, rustMat);
    shade.position.set(x, lampY + 0.06, z);
    group.add(shade);

    const bulbGeo = trackGeo(new THREE.SphereGeometry(0.085, 10, 10));
    const bulbMat = trackMat(new THREE.MeshBasicMaterial({ color }));
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.set(x, lampY - 0.04, z);
    group.add(bulb);

    // Tall volumetric light cone reaching down into the grand hallway
    const coneH = Math.max(2.6, lampY - 0.15);
    const coneGeo = trackGeo(new THREE.ConeGeometry(2.15, coneH, 16, 1, true));
    const coneMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: volTint,
        transparent: true,
        opacity: 0.036,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    );
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.set(x, lampY - coneH / 2 - 0.06, z);
    group.add(cone);

    const light = new THREE.PointLight(color, intensity, dist, 1.65);
    light.position.set(x, lampY - 0.2, z);
    group.add(light);

    flickerLights.push({ light, bulbMat, base: intensity, seed });
  };

  const addBloodDecal = (
    x: number,
    z: number,
    scaleX: number,
    scaleZ: number,
    rot = 0,
    y = 0.018,
  ) => {
    const geo = trackGeo(new THREE.PlaneGeometry(scaleX, scaleZ));
    const mat = trackMat(
      new THREE.MeshStandardMaterial({
        map: pbr.bloodDecal,
        transparent: true,
        roughness: 0.22,
        metalness: 0.14,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    bloodDecalMatList.push(mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = rot;
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  const addWetPuddle = (x: number, z: number, rx: number, rz: number, rot = 0) => {
    const geo = trackGeo(new THREE.PlaneGeometry(rx, rz));
    const mat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x13191d,
        alphaMap: pbr.puddleMask,
        transparent: true,
        opacity: 0.72,
        roughness: 0.04,
        metalness: 0.35,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    const puddle = new THREE.Mesh(geo, mat);
    puddle.rotation.x = -Math.PI / 2;
    puddle.rotation.z = rot;
    puddle.position.set(x, 0.025, z);
    puddle.receiveShadow = true;
    group.add(puddle);
  };

  // --- DIMENSIONS ---
  const H = HOUSE_HEIGHT; // 4.8m tall ceilings!
  const DH = DOORWAY_HEIGHT; // 2.95m tall doorways!
  const LH = H - DH; // 1.85m upper lintel height
  const WT = 0.36;
  const W = HOUSE_MAX_X - HOUSE_MIN_X; // 34m
  const L = HOUSE_MAX_Z - HOUSE_MIN_Z; // 25m
  const CX = (HOUSE_MIN_X + HOUSE_MAX_X) / 2; // 0
  const CZ = (HOUSE_MIN_Z + HOUSE_MAX_Z) / 2; // 0.5

  // --- FLOORS & CEILINGS ---
  const houseFloor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(W + 0.6, L + 0.6)), floorMat);
  houseFloor.rotation.x = -Math.PI / 2;
  houseFloor.position.set(CX, 0, CZ);
  houseFloor.receiveShadow = true;
  group.add(houseFloor);

  const houseCeil = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(W + 0.6, L + 0.6)), ceilingMat);
  houseCeil.rotation.x = Math.PI / 2;
  houseCeil.position.set(CX, H, CZ);
  group.add(houseCeil);

  // Grand crimson faded carpet runner down the central hallway
  const runner = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(3.2, 23.0)), runnerMat);
  runner.rotation.x = -Math.PI / 2;
  runner.position.set(0, 0.012, 0.5);
  runner.receiveShadow = true;
  group.add(runner);

  // Exposed dark timber ceiling rafters spanning the tall ceiling
  for (let rz = -9; rz <= 10; rz += 4.75) {
    addBox(W, 0.32, 0.36, 0, H - 0.16, rz, darkWoodMat, false);
  }

  // Sewer Tunnel Floor & Arched Ceiling (X: -3..3, Z: -24..-12)
  const sewerFloor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(6.2, 12.6)), concreteMat);
  sewerFloor.rotation.x = -Math.PI / 2;
  sewerFloor.position.set(0, 0, -18.0);
  sewerFloor.receiveShadow = true;
  group.add(sewerFloor);

  const archGeo = trackGeo(new THREE.CylinderGeometry(3.15, 3.15, 12.4, 20, 1, true, 0, Math.PI));
  archGeo.rotateZ(Math.PI / 2);
  archGeo.rotateY(Math.PI / 2);
  const archMat = concreteMat.clone();
  archMat.side = THREE.BackSide;
  trackMat(archMat);
  const sewerArch = new THREE.Mesh(archGeo, archMat);
  sewerArch.position.set(0, 2.0, -18.0);
  group.add(sewerArch);

  // Grand Underground Boss Lair (X: -11..11, Z: -38..-24, Height 6.0m)
  const lairW = LAIR_MAX_X - LAIR_MIN_X;
  const lairL = LAIR_MAX_Z - LAIR_MIN_Z;
  const lairCZ = (LAIR_MIN_Z + LAIR_MAX_Z) / 2;

  const lairFloor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(lairW + 0.6, lairL + 0.6)), concreteMat);
  lairFloor.rotation.x = -Math.PI / 2;
  lairFloor.position.set(0, 0, lairCZ);
  lairFloor.receiveShadow = true;
  group.add(lairFloor);

  const lairCeil = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(lairW + 0.6, lairL + 0.6)), concreteMat);
  lairCeil.rotation.x = Math.PI / 2;
  lairCeil.position.set(0, LAIR_HEIGHT, lairCZ);
  group.add(lairCeil);

  // --- OUTER HOUSE WALLS (Fully enclosed so Granny can NEVER leave!) ---
  // South wall (Z = 13.0) with Main Exit Door gap X ∈ [-1.2, 1.2]
  addBox(15.9, H, WT, -9.15, H / 2, HOUSE_MAX_Z, wallMat);
  addBox(15.9, H, WT, 9.15, H / 2, HOUSE_MAX_Z, brickWallMat);
  addBox(2.5, LH, WT, 0, DH + LH / 2, HOUSE_MAX_Z, brickWallMat, false); // Lintel: collide=false!

  // North wall (Z = -12.0) with Sewer Tunnel gap X ∈ [-2.8, 2.8]
  addBox(14.3, H, WT, -9.95, H / 2, HOUSE_MIN_Z, brickWallMat);
  addBox(14.3, H, WT, 9.95, H / 2, HOUSE_MIN_Z, peelingGreenMat);
  addBox(5.7, LH, WT, 0, DH + LH / 2, HOUSE_MIN_Z, brickWallMat, false); // Lintel: collide=false!

  // West exterior wall (X = -17.0)
  addBox(WT, H, L + 0.4, HOUSE_MIN_X, H / 2, CZ, wallMat);
  // East exterior wall (X = 17.0)
  addBox(WT, H, L + 0.4, HOUSE_MAX_X, H / 2, CZ, bronzeMetalMat);

  // --- INTERIOR PARTITION WALLS (Wide doorways + 2nd floor Upper Loft + Kitchen!) ---
  // West hallway wall (X = -6.0):
  //   Ground Floor:
  //     Bedroom Doorway: Z ∈ [5.1, 7.9] (2.8m wide!)
  //     Study Doorway:   Z ∈ [-5.9, -3.1] (2.8m wide!)
  addBox(WT, FLOOR_2_Y, 5.1, -6.0, FLOOR_2_Y / 2, 10.45, brickWallMat); // Z: 7.9 .. 13.0
  addBox(WT, FLOOR_2_Y, 8.2, -6.0, FLOOR_2_Y / 2, 1.0, brickWallMat);   // Z: -3.1 .. 5.1
  addBox(WT, FLOOR_2_Y, 6.1, -6.0, FLOOR_2_Y / 2, -8.95, brickWallMat); // Z: -12.0 .. -5.9
  addBox(WT, 0.25, 2.9, -6.0, DH + 0.02, 6.5, brickWallMat, false);     // Bedroom lintel (collide=false)
  addBox(WT, 0.25, 2.9, -6.0, DH + 0.02, -4.5, brickWallMat, false);    // Study lintel (collide=false)

  // Upper West wall (Y: 3.0 .. 6.4) enclosing Upper Loft Room (Z: 3.0 .. 13.0) with Loft Doorway Z ∈ [5.2, 7.8]
  const H2 = H - FLOOR_2_Y; // 3.4m
  addBox(WT, H2, 5.2, -6.0, FLOOR_2_Y + H2 / 2, 10.4, peelingGreenMat); // Z: 7.8 .. 13.0
  addBox(WT, H2, 2.2, -6.0, FLOOR_2_Y + H2 / 2, 4.1, peelingGreenMat);  // Z: 3.0 .. 5.2
  addBox(WT, H2, 15.0, -6.0, FLOOR_2_Y + H2 / 2, -4.5, brickWallMat);   // Z: -12.0 .. 3.0 (above Study)
  addBox(WT, H2 - 2.6, 2.7, -6.0, FLOOR_2_Y + 2.6 + (H2 - 2.6) / 2, 6.5, peelingGreenMat, false); // Loft lintel

  // Divider between Spawn Bedroom & Study (Z = 3.0, X ∈ [-17.0, -6.0]) full height 6.4m
  addBox(11.1, H, WT, -11.5, H / 2, 3.0, peelingGreenMat);

  // East hallway wall separating Kitchen & Garage (X = 6.0):
  //   Kitchen <-> Hallway Doorway: Z ∈ [-9.0, -6.4] (2.6m wide!)
  //   Garage  <-> Hallway Doorway: Z ∈ [-1.6, 1.2]  (2.8m wide!)
  addBox(WT, H, 11.8, 6.0, H / 2, 7.1, brickWallMat);       // Z: 1.2 .. 13.0
  addBox(WT, H, 4.8, 6.0, H / 2, -4.0, brickWallMat);       // Z: -6.4 .. -1.6
  addBox(WT, H, 3.0, 6.0, H / 2, -10.5, brickWallMat);      // Z: -12.0 .. -9.0
  addBox(WT, H - DH, 2.7, 6.0, DH + (H - DH) / 2, -7.7, brickWallMat, false); // Kitchen lintel
  addBox(WT, H - DH, 2.9, 6.0, DH + (H - DH) / 2, -0.2, brickWallMat, false); // Garage lintel

  // Kitchen <-> Garage Partition Wall (Z = -3.5, X ∈ [6.0, 17.0])
  //   Kitchen <-> Garage Doorway: X ∈ [10.0, 12.6] (2.6m wide!)
  addBox(4.0, H, WT, 8.0, H / 2, -3.5, peelingGreenMat);
  addBox(4.4, H, WT, 14.8, H / 2, -3.5, peelingGreenMat);
  addBox(2.7, H - DH, WT, 11.3, DH + (H - DH) / 2, -3.5, peelingGreenMat, false);

  // Decorative wooden baseboards along grand hallway
  addBox(0.18, 0.3, 25.0, -5.82, 0.15, CZ, darkWoodMat, false);
  addBox(0.18, 0.3, 25.0, 5.82, 0.15, CZ, darkWoodMat, false);

  // --- 2ND FLOOR BALCONY, MEZZANINE, UPPER LOFT & WOODEN STAIRCASE (Y = 3.0m) ---
  // East Upper Landing (X: 2.8..5.8, Z: -11.8..2.2) — passes cleanly OVER Garage & Kitchen doors!
  addBox(3.0, 0.22, 14.0, 4.3, FLOOR_2_Y - 0.11, -4.8, warmWoodMat, false);
  // North Upper Bridge (X: -5.8..5.8, Z: -11.8..-8.2)
  addBox(11.6, 0.22, 3.6, 0.0, FLOOR_2_Y - 0.11, -10.0, warmWoodMat, false);
  // West Upper Gallery (X: -5.8..-2.8, Z: -8.2..10.0)
  addBox(3.0, 0.22, 18.2, -4.3, FLOOR_2_Y - 0.11, 0.9, warmWoodMat, false);
  // Upper Loft Floor slab (X: -17.0..-6.0, Z: 3.0..13.0)
  addBox(11.0, 0.18, 10.0, -11.5, FLOOR_2_Y - 0.09, 8.0, floorMat, false);

  // Wooden Balcony Railings & Balusters (minY = 3.0 so ground floor players walk freely underneath!)
  const addRailingX = (x1: number, x2: number, z: number) => {
    const len = Math.abs(x2 - x1);
    const cx = (x1 + x2) / 2;
    addBox(len, 0.09, 0.12, cx, FLOOR_2_Y + 0.98, z, warmWoodMat, true, false, true);
    addBox(len, 0.07, 0.1, cx, FLOOR_2_Y + 0.18, z, warmWoodMat, false);
    const steps = Math.max(2, Math.floor(len / 0.55));
    for (let i = 0; i <= steps; i++) {
      const px = Math.min(x1, x2) + (i / steps) * len;
      addBox(0.06, 0.85, 0.06, px, FLOOR_2_Y + 0.55, z, warmWoodMat, false);
    }
  };
  const addRailingZ = (x: number, z1: number, z2: number) => {
    const len = Math.abs(z2 - z1);
    const cz = (z1 + z2) / 2;
    addBox(0.12, 0.09, len, x, FLOOR_2_Y + 0.98, cz, warmWoodMat, true, false, true);
    addBox(0.1, 0.07, len, x, FLOOR_2_Y + 0.18, cz, warmWoodMat, false);
    const steps = Math.max(2, Math.floor(len / 0.55));
    for (let i = 0; i <= steps; i++) {
      const pz = Math.min(z1, z2) + (i / steps) * len;
      addBox(0.06, 0.85, 0.06, x, FLOOR_2_Y + 0.55, pz, warmWoodMat, false);
    }
  };
  addRailingZ(2.86, -8.2, 2.2);
  addRailingX(-2.85, 2.85, -8.24);
  addRailingZ(-2.86, -8.2, 9.95);
  addRailingX(-5.8, -2.86, 9.95);

  // Grand Wooden Staircase on RIGHT side of hallway (X: 3.1..5.7, Z: 10.2 (y=0) -> Z: 2.2 (y=3.0))
  const stairSteps = 14;
  const stairWidth = 2.6;
  const stairX = 4.4;
  const stairStartZ = 10.2;
  const stairEndZ = 2.2;
  const stepDepth = (stairStartZ - stairEndZ) / stairSteps;
  const stepRise = FLOOR_2_Y / stairSteps;
  for (let i = 0; i < stairSteps; i++) {
    const sy = (i + 1) * stepRise;
    const sz = stairStartZ - (i + 0.5) * stepDepth;
    // Tread plank
    addBox(stairWidth, 0.1, stepDepth + 0.06, stairX, sy - 0.05, sz, warmWoodMat, false, true, true);
    // Riser panel
    addBox(stairWidth, stepRise, 0.06, stairX, sy - stepRise / 2, sz + stepDepth / 2, darkWoodMat, false);
    // Handrail baluster on West side of staircase
    if (i % 2 === 0 || i === stairSteps - 1) {
      addBox(0.06, 0.96, 0.06, stairX - stairWidth / 2 + 0.08, sy + 0.46, sz, warmWoodMat, false);
    }
  }
  // Sloped wooden stringer & handrail
  const stairLen = Math.hypot(stairStartZ - stairEndZ, FLOOR_2_Y);
  const stairAngle = Math.atan2(FLOOR_2_Y, stairStartZ - stairEndZ);
  const railMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.11, stairLen + 0.25)), warmWoodMat);
  railMesh.position.set(stairX - stairWidth / 2 + 0.08, FLOOR_2_Y / 2 + 0.96, (stairStartZ + stairEndZ) / 2);
  railMesh.rotation.x = stairAngle;
  group.add(railMesh);
  const stringerMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.28, stairLen + 0.3)), darkWoodMat);
  stringerMesh.position.set(stairX - stairWidth / 2 + 0.05, FLOOR_2_Y / 2 - 0.06, (stairStartZ + stairEndZ) / 2);
  stringerMesh.rotation.x = stairAngle;
  group.add(stringerMesh);
  // Thin West-side guard along the staircase edge so players climb freely while staying on the treads
  colliders.push({ minX: 2.94, maxX: 3.14, minY: 0, maxY: 4.0, minZ: 2.2, maxZ: 9.9, active: true });

  // Left Wall Wooden Shelves with glass apothecary jars (matches user screenshot!)
  [0.95, 1.58, 2.22].forEach((shY, rIdx) => {
    addBox(0.54, 0.07, 3.6, -5.52, shY, 2.4, warmWoodMat, false);
    [-1.4, 0, 1.4].forEach((bz) => {
      addBox(0.46, 0.18, 0.07, -5.56, shY - 0.1, 2.4 + bz, blackMetalMat, false);
    });
    // Apothecary jars / rusty cans sitting on the shelves
    for (let j = 0; j < 4; j++) {
      const jx = -5.48 + ((j + rIdx) % 2) * 0.08;
      const jz = 1.15 + j * 0.8 + (rIdx % 2) * 0.14;
      const jr = 0.09 + ((j + rIdx) % 3) * 0.025;
      const jh = 0.22 + ((j * 2 + rIdx) % 3) * 0.06;
      const jar = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(jr, jr, jh, 10)),
        j % 2 === 0 ? jarMat : rustMat,
      );
      jar.position.set(jx, shY + 0.035 + jh / 2, jz);
      group.add(jar);
    }
  });

  // --- SEWER TUNNEL WALLS & PIPES ---
  addBox(0.45, H, 12.2, -3.0, H / 2, -18.0, concreteMat);
  addBox(0.45, H, 12.2, 3.0, H / 2, -18.0, concreteMat);
  const pipeGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.22, 12.2, 10));
  pipeGeo.rotateX(Math.PI / 2);
  const pipeL = new THREE.Mesh(pipeGeo, pipeMetalMat);
  pipeL.position.set(-2.4, 3.2, -18.0);
  group.add(pipeL);
  const pipeR = new THREE.Mesh(pipeGeo, pipeMetalMat);
  pipeR.position.set(2.4, 3.4, -18.0);
  group.add(pipeR);

  // Toxic chemical barrel inside Sewer Tunnel (MetallPlatta / Toxic Moss)
  const toxBarrel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.42, 0.42, 1.15, 12)), toxicBarrelMat);
  toxBarrel.position.set(-2.1, 0.58, -16.5);
  group.add(toxBarrel);
  colliders.push({ minX: -2.55, maxX: -1.65, minY: 0, maxY: 1.2, minZ: -16.95, maxZ: -16.05, active: true });
  const toxLight = new THREE.PointLight(0x6bd448, 3.8, 6.5, 2);
  toxLight.position.set(-1.9, 1.45, -16.5);
  group.add(toxLight);

  // --- UNDERGROUND BOSS LAIR WALLS (Red grunge ritual atmosphere!) ---
  addBox(lairW + 0.6, LAIR_HEIGHT, 0.5, 0, LAIR_HEIGHT / 2, LAIR_MIN_Z, lairWallMat);
  addBox(8.2, LAIR_HEIGHT, 0.5, -7.0, LAIR_HEIGHT / 2, LAIR_MAX_Z, lairWallMat);
  addBox(8.2, LAIR_HEIGHT, 0.5, 7.0, LAIR_HEIGHT / 2, LAIR_MAX_Z, lairWallMat);
  addBox(0.5, LAIR_HEIGHT, lairL + 0.6, LAIR_MAX_X, LAIR_HEIGHT / 2, lairCZ, lairWallMat);
  // West exit to River Dock (gap Z ∈ [-32.8, -28.8], 4m wide!)
  addBox(0.5, LAIR_HEIGHT, 5.0, LAIR_MIN_X, LAIR_HEIGHT / 2, -26.4, lairWallMat);
  addBox(0.5, LAIR_HEIGHT, 5.4, LAIR_MIN_X, LAIR_HEIGHT / 2, -35.4, lairWallMat);
  addBox(0.5, 2.2, 4.2, LAIR_MIN_X, 4.9, -30.8, lairWallMat, false);

  // Six grand stone pillars inside Boss Lair
  const pillarGeo = trackGeo(new THREE.CylinderGeometry(0.52, 0.62, LAIR_HEIGHT, 10));
  [
    [-6.2, -27.5],
    [6.2, -27.5],
    [-6.2, -34.2],
    [6.2, -34.2],
  ].forEach(([px, pz]) => {
    const p = new THREE.Mesh(pillarGeo, stoneMat);
    p.position.set(px, LAIR_HEIGHT / 2, pz);
    p.castShadow = true;
    p.receiveShadow = true;
    group.add(p);
    colliders.push({
      minX: px - 0.62,
      maxX: px + 0.62,
      minY: 0,
      maxY: LAIR_HEIGHT,
      minZ: pz - 0.62,
      maxZ: pz + 0.62,
      active: true,
    });
  });

  // --- OUTDOOR FOGGY RIVER DOCK & BOAT ESCAPE ---
  const waterGeo = trackGeo(new THREE.PlaneGeometry(88, 88, 24, 24));
  const waterMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0b1820,
      roughness: 0.14,
      metalness: 0.55,
      clearcoat: 0.9,
      clearcoatRoughness: 0.18,
    }),
  );
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.set(-28, -0.35, -30.8);
  group.add(waterMesh);

  // Wooden pier deck leading from Lair west exit (X: -22 .. -11)
  addBox(11.4, 0.3, 4.0, -16.6, -0.08, -30.8, darkWoodMat, false);
  const postGeo = trackGeo(new THREE.CylinderGeometry(0.12, 0.13, 1.5, 8));
  [-11.8, -16.4, -21.2].forEach((px) => {
    [-32.65, -28.95].forEach((pz) => {
      const post = new THREE.Mesh(postGeo, darkWoodMat);
      post.position.set(px, 0.6, pz);
      group.add(post);
    });
  });
  colliders.push(
    { minX: -23.0, maxX: -11.0, minY: 0, maxY: 3, minZ: -33.4, maxZ: -32.7, active: true },
    { minX: -23.0, maxX: -11.0, minY: 0, maxY: 3, minZ: -28.9, maxZ: -28.2, active: true },
    { minX: -23.0, maxX: -22.2, minY: 0, maxY: 3, minZ: -33.4, maxZ: -28.2, active: true },
  );

  // Warm dock lantern
  const lanternLight = new THREE.PointLight(0xffb563, 12.0, 22, 1.5);
  lanternLight.position.set(-21.2, 1.6, -28.95);
  group.add(lanternLight);
  const lanternMesh = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.24, 0.38, 0.24)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0xffc77a })),
  );
  lanternMesh.position.set(-21.2, 1.48, -28.95);
  group.add(lanternMesh);

  // Exterior mossy riverbank ground bordering the dock
  const bankMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(52, 42)), mossBankMat);
  bankMesh.rotation.x = -Math.PI / 2;
  bankMesh.position.set(-34, -0.25, -48);
  group.add(bankMesh);

  // Escape Rowboat
  const boatGroup = new THREE.Group();
  boatGroup.name = 'EscapeBoat';
  boatGroup.position.set(-23.8, -0.18, -30.8);
  const hull = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.2, 0.64, 1.75)), boatHullMat);
  hull.position.y = 0.28;
  boatGroup.add(hull);
  const bowGeo = trackGeo(new THREE.ConeGeometry(1.22, 1.4, 4));
  bowGeo.rotateZ(Math.PI / 2);
  bowGeo.rotateX(Math.PI / 4);
  const bow = new THREE.Mesh(bowGeo, boatHullMat);
  bow.position.set(-2.6, 0.34, 0);
  boatGroup.add(bow);
  const boatBeacon = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.16, 10, 10)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0x62f2df })),
  );
  boatBeacon.position.set(-1.9, 0.95, 0);
  boatGroup.add(boatBeacon);
  group.add(boatGroup);

  const boatHit = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.8, 2.4, 3.0)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false })),
  );
  boatHit.position.set(-22.8, 1.0, -30.8);
  boatHit.userData = { interactableId: 'boat' };
  group.add(boatHit);
  raycastTargets.push(boatHit);
  interactables.push({
    id: 'boat',
    kind: 'boat',
    mesh: boatGroup,
    baseLabel: 'Escape Boat',
  });

  // Distant pine silhouettes along foggy riverbank
  const treeCount = 28;
  const trunkGeo = trackGeo(new THREE.ConeGeometry(1.6, 9.0, 7));
  const treeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x101815, roughness: 0.95 }));
  const trees = new THREE.InstancedMesh(trunkGeo, treeMat, treeCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < treeCount; i++) {
    const ang = (i / treeCount) * Math.PI * 1.4 + Math.PI * 0.3;
    const rad = 22 + (i % 4) * 5.8;
    const sc = 0.9 + (i % 5) * 0.14;
    dummy.position.set(-24 + Math.cos(ang) * rad, 3.8 * sc, -30.8 + Math.sin(ang) * rad);
    dummy.scale.set(sc, sc * 1.15, sc);
    dummy.rotation.y = i * 1.1;
    dummy.updateMatrix();
    trees.setMatrixAt(i, dummy.matrix);
  }
  trees.computeBoundingSphere();
  group.add(trees);

  // --- GRAND MANSION LIGHTING (2-Story Hallway, Balcony, Upper Loft & Kitchen!) ---
  addCeilingLamp(0, H, 8.2, 0xffd194, 21.0, 26, 1.3);
  addCeilingLamp(0, H, 0.5, 0xffcf90, 20.0, 26, 3.7);
  addCeilingLamp(0, H, -7.2, 0xffc680, 18.0, 24, 4.9);
  addCeilingLamp(-11.5, FLOOR_2_Y - 0.18, 8.0, 0xffd9a3, 14.0, 18, 5.1); // Bedroom ceiling lamp
  addCeilingLamp(-11.5, H, 8.0, 0xffcf92, 16.0, 20, 6.2);                // Upper Loft lamp
  addCeilingLamp(-11.5, H, -4.5, 0xc9e0e8, 15.5, 20, 2.4, 0xcce8f2);     // Study lamp
  addCeilingLamp(11.5, H, 6.2, 0xffe0ad, 19.0, 24, 4.2);                 // Garage lamp
  addCeilingLamp(11.4, H, -7.8, 0xffd5a2, 20.0, 22, 2.9);                // Kitchen lamp (Granny spawn!)
  addCeilingLamp(0, 4.5, -18.0, 0xff5a42, 12.5, 16, 6.8, 0xff5c45);      // Sewer Tunnel

  // Blood trails & wet puddles reflecting hanging lamps
  addBloodDecal(0.2, 4.0, 2.4, 4.4, 0.1);
  addBloodDecal(-0.7, -5.8, 2.0, 3.4, -0.32);
  addBloodDecal(11.4, -7.8, 2.8, 2.8, 0.48); // Blood splatter in Granny's Kitchen!
  addBloodDecal(-11.2, 8.2, 1.9, 2.2, -0.4, FLOOR_2_Y + 0.02); // Loft blood
  addBloodDecal(0.0, -28.0, 3.4, 3.6, 0.38);
  addWetPuddle(-0.3, 0.2, 3.4, 4.6, 0.2);
  addWetPuddle(0.1, -18.0, 3.2, 5.2, 0.08);
  addWetPuddle(9.0, 2.5, 3.0, 2.8, -0.25);

  // --- FURNITURE & TALL PROPS ---
  // Spawn Bedroom (X: -17..-6, Z: 3..13) — generous space to walk out immediately!
  addBox(2.1, 0.48, 2.7, -14.8, 0.24, 10.6, rustMat, true);
  addBox(1.96, 0.28, 2.52, -14.8, 0.6, 10.6, wallMat, false);
  addBox(1.7, 0.18, 0.6, -14.8, 0.82, 11.6, ceilingMat, false);
  addBox(2.15, 1.3, 0.14, -14.8, 0.65, 11.98, rustMat, true);
  addBox(0.85, 0.9, 0.85, -12.8, 0.45, 11.8, darkWoodMat, true); // Nightstand
  addBox(0.85, 1.05, 2.4, -15.9, 0.525, 6.5, darkWoodMat, true); // Dresser

  // Tall gothic bedroom window with moonlight glow
  const winGlow = trackMat(new THREE.MeshBasicMaterial({ color: 0x5c7f99 }));
  const windowPane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(2.1, 2.5)), winGlow);
  windowPane.position.set(HOUSE_MIN_X + 0.22, 2.5, 8.2);
  windowPane.rotation.y = Math.PI / 2;
  group.add(windowPane);
  const moonLight = new THREE.PointLight(0x6e9bc2, 8.5, 16, 1.5);
  moonLight.position.set(-15.2, 2.6, 8.2);
  group.add(moonLight);

  // Study / Library Room (X: -17..-6, Z: -12..3)
  addBox(2.6, 0.9, 1.0, -13.0, 0.45, -4.5, darkWoodMat, true); // Desk
  addBox(1.0, 0.72, 1.8, -14.2, 0.36, -9.8, darkWoodMat, true); // Crate
  addBox(3.0, 0.9, 0.85, -9.5, 0.45, 1.6, darkWoodMat, true);   // Side table
  // Tall antique bookshelf populated with leather-bound books (real Book6 cover + spine!)
  addBox(0.8, 3.6, 3.4, -16.3, 1.8, -1.5, darkWoodMat, true);
  const bookFaces = [bookSpineMat, bookMat, bookMat, bookMat, bookMat, bookMat];
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 7; col++) {
      const bh = 0.34 + ((row * 3 + col) % 3) * 0.05;
      const bMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, bh, 0.36)), bookFaces);
      bMesh.position.set(-15.9, 0.65 + row * 0.78, -2.85 + col * 0.44);
      group.add(bMesh);
    }
  }

  // Grand Hallway Grandfather Clock moved to South-West corner clear of the staircase!
  addBox(0.85, 3.1, 0.65, -4.9, 1.55, 11.4, warmWoodMat, true);
  const dialMesh = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.24, 18)), clockDialMat);
  dialMesh.position.set(-4.46, 2.42, 11.4);
  dialMesh.rotation.y = Math.PI / 2;
  group.add(dialMesh);
  addBox(1.1, 0.7, 1.1, -4.5, 0.35, -10.2, darkWoodMat, true);

  // --- KITCHEN ROOM (X: 6..17, Z: -12..-3.5) — GRANNY SPAWNS HERE! ---
  const kitchenFloor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(10.8, 8.3)), kitchenTileMat);
  kitchenFloor.rotation.x = -Math.PI / 2;
  kitchenFloor.position.set(11.4, 0.015, -7.75);
  kitchenFloor.receiveShadow = true;
  group.add(kitchenFloor);
  // Kitchen Counter L-shape along North & East walls
  addBox(8.6, 0.96, 0.95, 12.1, 0.48, -11.3, warmWoodMat, true); // North counter
  addBox(0.95, 0.96, 6.2, 16.3, 0.48, -7.8, warmWoodMat, true);  // East counter
  // Kitchen Overhead Cabinets
  addBox(5.2, 0.95, 0.56, 12.2, 2.45, -11.55, warmWoodMat, false);
  // Vintage Black Metal Stove / Oven + Burners
  addBox(1.15, 1.0, 0.98, 9.6, 0.5, -11.2, blackMetalMat, true);
  [
    [9.35, -11.0],
    [9.85, -11.0],
    [9.35, -11.4],
    [9.85, -11.4],
  ].forEach(([bx, bz]) => {
    const burner = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.04, 12)), rustMat);
    burner.position.set(bx, 1.02, bz);
    group.add(burner);
  });
  // Rusty Refrigerator
  addBox(1.1, 2.35, 0.96, 16.15, 1.18, -10.8, blackMetalMat, true);
  // Wooden Kitchen Dining Table (center-east so Granny spawns cleanly right beside it!)
  addBox(2.2, 0.08, 1.25, 12.8, 0.88, -6.9, warmWoodMat, true);
  [
    [11.85, -6.4],
    [13.75, -6.4],
    [11.85, -7.4],
    [13.75, -7.4],
  ].forEach(([lx, lz]) => {
    addBox(0.1, 0.84, 0.1, lx, 0.42, lz, darkWoodMat, false);
  });

  // --- UPPER LOFT ROOM PROPS (Y = FLOOR_2_Y = 3.0m) ---
  addBox(2.0, 0.42, 2.5, -14.8, FLOOR_2_Y + 0.21, 10.6, rustMat, true);
  addBox(1.85, 0.24, 2.35, -14.8, FLOOR_2_Y + 0.54, 10.6, wallMat, false);
  addBox(1.2, 0.88, 1.2, -12.6, FLOOR_2_Y + 0.44, 11.4, warmWoodMat, true); // Loft crate
  addBox(0.9, 1.0, 2.6, -15.8, FLOOR_2_Y + 0.5, 6.4, warmWoodMat, true);   // Loft table

  // Metal vent grates mounted on lower wall near floor (Spider crawl mood!)
  [
    [-5.8, 0.65, 3.8, Math.PI / 2],
    [5.8, 0.65, -3.6, -Math.PI / 2],
    [-2.74, 0.85, -14.2, Math.PI / 2],
  ].forEach(([vx, vy, vz, ry]) => {
    const vent = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.95, 0.56)), ventGrateMat);
    vent.position.set(vx, vy, vz);
    vent.rotation.y = ry;
    group.add(vent);
  });

  // High-Voltage yellow warning signs beside Sewer Security Gate & Garage Battery Bench
  [
    [3.55, 2.05, HOUSE_MIN_Z + 0.22, 0],
    [16.78, 2.05, -7.8, -Math.PI / 2],
  ].forEach(([sx, sy, sz, ry]) => {
    const sign = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.75, 0.75)), hvSignMat);
    sign.position.set(sx, sy, sz);
    sign.rotation.y = ry;
    group.add(sign);
  });

  // Large crooked UPRIGHT Granny portraits on the towering hallway walls
  [
    [-5.76, 2.55, 1.6, Math.PI / 2, 0.06, 0],
    [5.76, 2.55, 5.2, -Math.PI / 2, -0.05, 1],
    [5.76, 2.55, -6.5, -Math.PI / 2, 0.07, 0],
  ].forEach(([fx, fy, fz, ry, rz, mIdx]) => {
    const f = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.35, 1.8, 0.1)), darkWoodMat);
    f.position.set(fx, fy, fz);
    f.rotation.y = ry;
    f.rotation.z = rz;
    group.add(f);
    const canvasMesh = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(1.12, 1.54)),
      portraitMats[mIdx],
    );
    canvasMesh.position.set(0, 0, 0.058);
    f.add(canvasMesh);
  });

  // --- REAL HINGED WOODEN DOORS IN EVERY ROOM (with frames & double-sided brass knobs!) ---
  const makeInteriorDoor = (opts: {
    id: string;
    hingeX: number;
    hingeY: number;
    hingeZ: number;
    closedYaw: number;
    openYaw: number;
    width: number;
    height?: number;
    startOpen: boolean;
    label: string;
  }) => {
    const h = opts.height ?? DH - 0.08;
    const hinge = new THREE.Group();
    hinge.position.set(opts.hingeX, opts.hingeY, opts.hingeZ);
    hinge.rotation.y = opts.startOpen ? opts.openYaw : opts.closedYaw;
    group.add(hinge);

    // Door frame trim posts flanking the doorway
    const postMat = darkWoodMat;
    const frameH = h + 0.08;
    if (Math.abs(Math.sin(opts.closedYaw)) > 0.5) {
      // Wall along Z
      addBox(0.42, frameH, 0.1, opts.hingeX, opts.hingeY + frameH / 2, opts.hingeZ - 0.02, postMat, false);
      addBox(0.42, frameH, 0.1, opts.hingeX, opts.hingeY + frameH / 2, opts.hingeZ + opts.width + 0.02, postMat, false);
    } else {
      // Wall along X
      addBox(0.1, frameH, 0.42, opts.hingeX - 0.02, opts.hingeY + frameH / 2, opts.hingeZ, postMat, false);
      addBox(0.1, frameH, 0.42, opts.hingeX + opts.width + 0.02, opts.hingeY + frameH / 2, opts.hingeZ, postMat, false);
    }

    const panel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(opts.width, h, 0.11)), warmWoodMat);
    panel.position.set(opts.width / 2, h / 2, 0);
    panel.castShadow = true;
    panel.receiveShadow = true;
    hinge.add(panel);

    // Recessed decorative trim frame on both faces of door
    const trimGeo = trackGeo(new THREE.BoxGeometry(opts.width - 0.45, h - 0.65, 0.13));
    const trim = new THREE.Mesh(trimGeo, darkWoodMat);
    trim.position.set(opts.width / 2, h / 2, 0);
    hinge.add(trim);

    // Double-sided brass knobs (visible from both inside & outside the room!)
    const knobGeo = trackGeo(new THREE.SphereGeometry(0.068, 10, 10));
    const knobMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xc9a246, metalness: 0.88, roughness: 0.28 }),
    );
    const knobFront = new THREE.Mesh(knobGeo, knobMat);
    knobFront.position.set(opts.width - 0.24, 1.08, 0.095);
    const knobBack = new THREE.Mesh(knobGeo, knobMat);
    knobBack.position.set(opts.width - 0.24, 1.08, -0.095);
    hinge.add(knobFront, knobBack);

    [panel, trim, knobFront, knobBack].forEach((m) => {
      m.userData = { interactableId: opts.id };
      raycastTargets.push(m);
    });
    interactables.push({
      id: opts.id,
      kind: 'decor_door',
      mesh: panel,
      hinge,
      open: opts.startOpen,
      openYaw: opts.openYaw,
      closedYaw: opts.closedYaw,
      floorY: opts.hingeY,
      baseLabel: opts.label,
    });
  };

  // Every single room has its own real hinged wooden door!
  makeInteriorDoor({
    id: 'bedroom_door',
    hingeX: -6.0,
    hingeY: 0,
    hingeZ: 5.15,
    closedYaw: -Math.PI / 2,
    openYaw: -Math.PI + 0.22,
    width: 2.7,
    startOpen: true, // Start Bedroom open so player walks straight out unobstructed!
    label: 'Bedroom Door',
  });
  makeInteriorDoor({
    id: 'study_door',
    hingeX: -6.0,
    hingeY: 0,
    hingeZ: -5.85,
    closedYaw: -Math.PI / 2,
    openYaw: -Math.PI + 0.22,
    width: 2.7,
    startOpen: false,
    label: 'Study Door',
  });
  makeInteriorDoor({
    id: 'garage_door',
    hingeX: 6.0,
    hingeY: 0,
    hingeZ: -1.58,
    closedYaw: -Math.PI / 2,
    openYaw: -0.22,
    width: 2.75,
    startOpen: false,
    label: 'Garage Door',
  });
  makeInteriorDoor({
    id: 'kitchen_hall_door',
    hingeX: 6.0,
    hingeY: 0,
    hingeZ: -8.98,
    closedYaw: -Math.PI / 2,
    openYaw: -0.22,
    width: 2.55,
    startOpen: false,
    label: 'Kitchen Door',
  });
  makeInteriorDoor({
    id: 'kitchen_garage_door',
    hingeX: 10.02,
    hingeY: 0,
    hingeZ: -3.5,
    closedYaw: 0,
    openYaw: Math.PI * 0.54,
    width: 2.55,
    startOpen: false,
    label: 'Kitchen-Garage Door',
  });
  makeInteriorDoor({
    id: 'loft_door',
    hingeX: -6.0,
    hingeY: FLOOR_2_Y,
    hingeZ: 5.22,
    closedYaw: -Math.PI / 2,
    openYaw: -Math.PI + 0.22,
    width: 2.55,
    height: 2.52,
    startOpen: false,
    label: 'Upper Loft Door',
  });

  // --- MAIN EXIT DOOR (South Wall Z = 13.0) ---
  const doorHinge = new THREE.Group();
  doorHinge.position.set(-1.2, 0, HOUSE_MAX_Z - 0.08);
  group.add(doorHinge);

  const mainDoorMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.4, DH - 0.05, 0.2)), warmWoodMat);
  mainDoorMesh.position.set(1.2, (DH - 0.05) / 2, 0);
  doorHinge.add(mainDoorMesh);

  const planks: THREE.Mesh[] = [];
  [1.1, 1.85].forEach((py, idx) => {
    const plank = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.65, 0.22, 0.1)), plankWoodMat);
    plank.position.set(1.2, py, -0.16);
    plank.rotation.z = idx === 0 ? 0.07 : -0.06;
    doorHinge.add(plank);
    planks.push(plank);
  });

  // Green glowing padlock accent matching uploaded hallway screenshot
  const brassLock = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.34, 0.42, 0.15)),
    greenPadlockMat,
  );
  brassLock.position.set(2.05, 1.32, -0.15);
  doorHinge.add(brassLock);

  const cogwheelSlot = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.12, 12)),
    rustMat,
  );
  cogwheelSlot.rotation.x = Math.PI / 2;
  cogwheelSlot.position.set(0.38, 1.48, -0.14);
  doorHinge.add(cogwheelSlot);

  const keypadMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
  const keypad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.36, 0.1)), keypadMat);
  keypad.position.set(2.05, 1.92, -0.14);
  doorHinge.add(keypad);

  [mainDoorMesh, ...planks, brassLock, cogwheelSlot, keypad].forEach((m) => {
    m.userData = { interactableId: 'main_door' };
    raycastTargets.push(m);
  });

  interactables.push({
    id: 'main_door',
    kind: 'main_door',
    mesh: mainDoorMesh,
    hinge: doorHinge,
    open: false,
    baseLabel: 'Main Exit Door',
  });

  // --- GRAND GARAGE WING & COMPOSITE VINTAGE CAR (X: 6..17, Z: -3.5..13) ---
  addBox(1.1, 0.92, 4.2, 16.0, 0.46, 8.2, rustMat, true);  // South workbench
  addBox(1.1, 0.92, 3.8, 16.0, 0.46, 2.2, rustMat, true);  // Middle workbench
  addBox(1.1, 0.92, 3.6, 16.0, 0.46, -1.6, rustMat, true); // North Garage shelf (outside Kitchen!)

  const carGroup = new THREE.Group();
  carGroup.name = 'VintageEscapeCar';
  carGroup.position.set(11.6, 0, 4.2);
  group.add(carGroup);

  const glassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x708088,
      roughness: 0.14,
      metalness: 0.1,
      transparent: true,
      opacity: 0.45,
    }),
  );

  const chassis = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.2, 0.78, 4.7)), carPaintMat);
  chassis.position.set(0, 0.7, 0);
  chassis.castShadow = true;
  carGroup.add(chassis);

  const cabin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.94, 0.74, 2.25)), carPaintMat);
  cabin.position.set(0, 1.42, -0.2);
  carGroup.add(cabin);

  const windshield = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.82, 0.58, 0.08)), glassMat);
  windshield.position.set(0, 1.42, 0.94);
  windshield.rotation.x = -0.35;
  carGroup.add(windshield);

  const wheelGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 16));
  wheelGeo.rotateZ(Math.PI / 2);
  [
    [-1.08, 0.42, 1.45],
    [1.08, 0.42, 1.45],
    [-1.08, 0.42, -1.45],
    [1.08, 0.42, -1.45],
  ].forEach(([wx, wy, wz]) => {
    const w = new THREE.Mesh(wheelGeo, carTireMat);
    w.position.set(wx, wy, wz);
    carGroup.add(w);
  });

  const batteryGlow = trackMat(new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
  const gasGlow = trackMat(new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
  const bLed = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.09, 8, 8)), batteryGlow);
  bLed.position.set(-0.5, 1.15, 1.85);
  const gLed = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.09, 8, 8)), gasGlow);
  gLed.position.set(0.5, 1.15, 1.85);
  carGroup.add(bLed, gLed);

  const carHeadlights: THREE.SpotLight[] = [];
  [-0.75, 0.75].forEach((hx) => {
    const hlMesh = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.15, 10, 10)),
      trackMat(new THREE.MeshBasicMaterial({ color: 0xffe4ad })),
    );
    hlMesh.position.set(hx, 0.78, 2.36);
    carGroup.add(hlMesh);

    const hl = new THREE.SpotLight(0xffe8b8, 0, 18, 0.55, 0.5, 1.4);
    hl.position.set(hx, 0.78, 2.4);
    const hlTgt = new THREE.Object3D();
    hlTgt.position.set(hx, 0.1, 10.5);
    carGroup.add(hlTgt);
    hl.target = hlTgt;
    carGroup.add(hl);
    carHeadlights.push(hl);
  });

  const readyLight = new THREE.PointLight(0x63f2de, 0, 8);
  readyLight.position.set(0, 2.0, 0);
  carGroup.add(readyLight);

  colliders.push({ minX: 10.35, maxX: 12.85, minY: 0, maxY: 2.2, minZ: 1.7, maxZ: 6.7, active: true });
  chassis.userData = { interactableId: 'car' };
  cabin.userData = { interactableId: 'car' };
  raycastTargets.push(chassis, cabin);
  interactables.push({
    id: 'car',
    kind: 'car',
    mesh: carGroup,
    baseLabel: 'Vintage Car Escape',
  });

  // --- SEWER SECURITY GATE (Z = -12.0, gap X ∈ [-2.8, 2.8]) ---
  const sewerGateHinge = new THREE.Group();
  sewerGateHinge.position.set(-2.7, 0, HOUSE_MIN_Z - 0.06);
  group.add(sewerGateHinge);

  const gateBarGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.055, DH, 8));
  for (let i = 0; i < 10; i++) {
    const bar = new THREE.Mesh(gateBarGeo, rustMat);
    bar.position.set(0.32 + i * 0.52, DH / 2, 0);
    bar.userData = { interactableId: 'sewer_gate' };
    sewerGateHinge.add(bar);
    raycastTargets.push(bar);
  }
  const crossBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.4, 0.14, 0.14)), rustMat);
  crossBar.position.set(2.7, 1.35, 0);
  crossBar.userData = { interactableId: 'sewer_gate' };
  sewerGateHinge.add(crossBar);
  raycastTargets.push(crossBar);

  const sewerStatusLight = trackMat(new THREE.MeshBasicMaterial({ color: 0xff3326 }));
  const sewerLamp = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.3, 0.42, 0.18)), sewerStatusLight);
  sewerLamp.position.set(3.05, 1.75, HOUSE_MIN_Z + 0.25);
  sewerLamp.userData = { interactableId: 'sewer_gate' };
  group.add(sewerLamp);
  raycastTargets.push(sewerLamp);

  const sewerGateCollider: AABBCollider = {
    id: 'sewer_gate',
    minX: -2.85,
    maxX: 2.85,
    minY: 0,
    maxY: DH,
    minZ: HOUSE_MIN_Z - 0.35,
    maxZ: HOUSE_MIN_Z + 0.35,
    active: true,
  };
  colliders.push(sewerGateCollider);
  interactables.push({
    id: 'sewer_gate',
    kind: 'sewer_gate',
    mesh: sewerGateHinge,
    hinge: sewerGateHinge,
    open: false,
    colliderRef: sewerGateCollider,
    baseLabel: 'Sewer Tunnel Gate',
  });

  // --- UNDERGROUND RITUAL ALTAR & CURSED SPIRIT URN ---
  const altarPedestal = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.15, 1.45, 1.0, 8)), stoneMat);
  altarPedestal.position.set(0, 0.5, -31.2);
  altarPedestal.receiveShadow = true;
  group.add(altarPedestal);
  colliders.push({ minX: -1.35, maxX: 1.35, minY: 0, maxY: 1.6, minZ: -32.55, maxZ: -29.85, active: true });

  const altarLight = new THREE.PointLight(0x52f2dc, 18.0, 26, 1.5);
  altarLight.position.set(0, 2.5, -31.2);
  group.add(altarLight);

  const spiritUrnGroup = new THREE.Group();
  spiritUrnGroup.position.set(0, 1.52, -31.2);
  const urnBody = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.22, 0.16, 0.54, 14)),
    trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x5ff0dc,
        emissive: 0x25a896,
        emissiveIntensity: 1.25,
        roughness: 0.22,
        metalness: 0.45,
        clearcoat: 1.0,
      }),
    ),
  );
  const urnLid = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.23, 0.25, 12)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xd9b355, metalness: 0.9, roughness: 0.25 })),
  );
  urnLid.position.y = 0.4;
  spiritUrnGroup.add(urnBody, urnLid);
  group.add(spiritUrnGroup);

  const spiritBarrier = new THREE.Mesh(
    trackGeo(new THREE.IcosahedronGeometry(1.05, 1)),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xff3b30,
        wireframe: true,
        transparent: true,
        opacity: 0.52,
      }),
    ),
  );
  spiritBarrier.position.set(0, 1.58, -31.2);
  group.add(spiritBarrier);

  const urnHit = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(1.15, 10, 10)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false })),
  );
  urnHit.position.set(0, 1.55, -31.2);
  urnHit.userData = { interactableId: 'spirit_urn' };
  group.add(urnHit);
  raycastTargets.push(urnHit);
  interactables.push({
    id: 'spirit_urn',
    kind: 'spirit_urn',
    mesh: spiritUrnGroup,
    baseLabel: "Granny's Spirit Urn",
  });

  // --- COLLECTIBLE 3D PICKUPS (including physical Shotgun weapon!) ---
  const createPickupMesh = (itemId: ItemId): THREE.Group => {
    const g = new THREE.Group();
    const meta = ITEM_METADATA[itemId];
    const mat = trackMat(
      new THREE.MeshStandardMaterial({
        color: meta.color,
        emissive: meta.color,
        emissiveIntensity: 0.34,
        roughness: 0.35,
        metalness: 0.62,
      }),
    );

    if (itemId === 'shotgun_weapon') {
      const barrel = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.032, 0.034, 0.72, 10)),
        shotgunSteelRealMat,
      );
      barrel.rotation.z = Math.PI / 2;
      barrel.position.set(0.18, 0.03, 0);
      const stock = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.1, 0.07)), shotgunWoodRealMat);
      stock.position.set(-0.28, -0.02, 0);
      stock.rotation.z = 0.15;
      g.add(barrel, stock);
    } else if (itemId === 'master_key' || itemId === 'car_key') {
      const ring = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.13, 0.032, 8, 16)), mat);
      ring.position.x = -0.12;
      const shaft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.045, 0.04)), mat);
      shaft.position.x = 0.1;
      const tooth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.07, 0.09, 0.04)), mat);
      tooth.position.set(0.21, -0.06, 0);
      g.add(ring, shaft, tooth);
    } else if (itemId === 'cogwheel') {
      const wheel = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.21, 0.055, 8, 12)), mat);
      const hub = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.09, 0.09, 0.09, 8)), mat);
      hub.rotation.x = Math.PI / 2;
      g.add(wheel, hub);
    } else if (itemId === 'gas_can') {
      const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 0.46, 0.22)), mat);
      const label = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.34, 0.22)), gasLabelMat);
      label.position.set(0, 0, 0.114);
      const labelBack = label.clone();
      labelBack.position.z = -0.114;
      labelBack.rotation.y = Math.PI;
      const handle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.09, 0.07)), rustMat);
      handle.position.y = 0.28;
      g.add(body, label, labelBack, handle);
    } else if (itemId === 'pepper_spray') {
      const can = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.085, 0.085, 0.34, 12)), pepperLabelMat);
      const cap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.08, 10)), rustMat);
      cap.position.y = 0.21;
      const nozzle = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.04, 0.04, 0.06)),
        trackMat(new THREE.MeshBasicMaterial({ color: 0xcc2222 })),
      );
      nozzle.position.set(0, 0.24, 0.04);
      g.add(can, cap, nozzle);
    } else if (itemId === 'bird_seed') {
      const bag = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38, 0.48, 0.16)), birdSeedMat);
      g.add(bag);
    } else if (itemId === 'bloody_letter') {
      const page = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 0.025, 0.44)), letterNoteMat);
      page.rotation.x = 0.25;
      g.add(page);
    } else if (itemId === 'padlock_code') {
      const note = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.34, 0.025, 0.26)), codeNoteMat);
      note.rotation.x = 0.25;
      g.add(note);
    } else if (itemId === 'car_battery') {
      const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.3, 0.28)), brassRealMat);
      const capL = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.045, 0.045, 0.09, 8)), rustMat);
      capL.position.set(-0.12, 0.18, 0);
      const capR = capL.clone();
      capR.position.x = 0.12;
      g.add(body, capL, capR);
    } else if (itemId === 'shotgun_ammo') {
      const box = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.26, 0.15, 0.2)), mat);
      g.add(box);
    } else if (itemId === 'tunnel_valve') {
      const rim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.25, 0.04, 8, 16)), mat);
      const sp1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.48, 0.045, 0.045)), mat);
      const sp2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.045, 0.48, 0.045)), mat);
      g.add(rim, sp1, sp2);
    } else if (itemId === 'fuse') {
      const cyl = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.1, 0.1, 0.38, 10)), mat);
      cyl.rotation.z = Math.PI / 2;
      g.add(cyl);
    } else if (itemId === 'hammer') {
      const hdl = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.032, 0.038, 0.5, 8)), darkWoodMat);
      hdl.rotation.z = Math.PI / 4;
      const head = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.1, 0.1)), rustMat);
      head.position.set(-0.16, 0.16, 0);
      head.rotation.z = -Math.PI / 4;
      g.add(hdl, head);
    } else {
      const box = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.08, 0.38)), mat);
      g.add(box);
    }

    const glow = new THREE.PointLight(meta.color, 1.85, 4.4, 1.8);
    glow.position.set(0, 0.25, 0);
    g.add(glow);

    return g;
  };

  let shotgunPickup: WorldPickup | null = null;
  const spawnPickup = (id: string, itemId: ItemId, x: number, y: number, z: number): WorldPickup => {
    const mesh = createPickupMesh(itemId);
    mesh.position.set(x, y, z);
    group.add(mesh);

    const hitSphere = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.55, 8, 8)),
      trackMat(new THREE.MeshBasicMaterial({ visible: false })),
    );
    hitSphere.userData = { interactableId: id };
    mesh.add(hitSphere);
    raycastTargets.push(hitSphere);

    const pickup: WorldPickup = {
      id,
      itemId,
      mesh,
      colliderTarget: hitSphere,
      baseY: y,
      collected: false,
    };
    pickups.push(pickup);
    interactables.push({
      id,
      kind: 'pickup',
      mesh,
      pickup,
      baseLabel: ITEM_METADATA[itemId].label,
    });
    if (itemId === 'shotgun_weapon') {
      shotgunPickup = pickup;
    }
    return pickup;
  };

  // Place every puzzle item, defensive item, & readable lore note clearly across the mansion
  // (Shuffled across ALL rooms every new game run by randomizeItemPositions()!)
  spawnPickup('p_shotgun_weapon', 'shotgun_weapon', 15.8, 1.15, 2.2);
  spawnPickup('p_ammo_bed', 'shotgun_ammo', -12.8, 1.08, 11.8);
  spawnPickup('p_pepper_spray', 'pepper_spray', -9.2, 1.05, 8.6);
  spawnPickup('p_bloody_letter', 'bloody_letter', -15.8, 1.24, 5.2);
  spawnPickup('p_screwdriver', 'screwdriver', -15.8, 1.24, 7.6);
  spawnPickup('p_gas_can', 'gas_can', -14.2, 0.28, 4.4);
  spawnPickup('p_code', 'padlock_code', -13.0, 1.08, -4.5);
  spawnPickup('p_bird_seed', 'bird_seed', -10.8, 1.08, 1.6);
  spawnPickup('p_cogwheel', 'cogwheel', -14.2, 0.94, -9.8);
  spawnPickup('p_car_key', 'car_key', -8.8, 1.08, 1.6);
  spawnPickup('p_master_key', 'master_key', 12.8, 1.12, -6.9); // Kitchen table default
  spawnPickup('p_valve', 'tunnel_valve', -4.5, 0.94, -10.2);
  spawnPickup('p_hammer', 'hammer', 15.8, 1.14, 8.2);
  spawnPickup('p_fuse', 'fuse', 15.8, 1.14, 0.8);
  spawnPickup('p_battery', 'car_battery', 16.0, 1.14, -1.6);
  spawnPickup('p_ammo_gar', 'shotgun_ammo', 15.8, 1.14, 9.6);
  spawnPickup('p_ammo_lair', 'shotgun_ammo', 5.2, 0.28, -34.2);

  // Valid randomized room slots across Ground Floor, Kitchen, Shelves, 2nd Floor Balcony & Upper Loft!
  const ITEM_SPAWN_SLOTS: Array<{ x: number; y: number; z: number }> = [
    { x: -12.8, y: 1.08, z: 11.8 },                 // Bedroom nightstand
    { x: -15.8, y: 1.24, z: 5.5 },                  // Bedroom dresser
    { x: -15.8, y: 1.24, z: 7.5 },                  // Bedroom dresser south
    { x: -13.0, y: 1.08, z: -4.5 },                 // Study desk
    { x: -14.2, y: 0.94, z: -9.8 },                 // Study crate
    { x: -10.6, y: 1.08, z: 1.6 },                  // Study side table
    { x: -8.6, y: 1.08, z: 1.6 },                   // Study side table east
    { x: -5.45, y: 1.16, z: 1.8 },                  // Left hallway shelf lower
    { x: -5.45, y: 1.8, z: 3.1 },                   // Left hallway shelf mid
    { x: -4.5, y: 0.94, z: -10.2 },                 // North hallway table
    { x: 12.8, y: 1.12, z: -6.9 },                  // Kitchen dining table
    { x: 12.0, y: 1.16, z: -11.3 },                 // Kitchen north counter
    { x: 14.2, y: 1.16, z: -11.3 },                 // Kitchen counter east
    { x: 16.2, y: 1.16, z: -6.6 },                  // Kitchen east counter
    { x: 15.8, y: 1.14, z: 8.2 },                   // Garage south bench
    { x: 15.8, y: 1.14, z: 2.2 },                   // Garage middle bench
    { x: 15.8, y: 1.14, z: -1.6 },                  // Garage north bench
    { x: 4.3, y: FLOOR_2_Y + 0.34, z: -4.2 },       // 2nd Floor East balcony
    { x: 0.0, y: FLOOR_2_Y + 0.34, z: -10.2 },      // 2nd Floor North bridge
    { x: -4.3, y: FLOOR_2_Y + 0.34, z: 1.5 },       // 2nd Floor West gallery
    { x: -12.6, y: FLOOR_2_Y + 1.08, z: 11.4 },     // Upper Loft crate
    { x: -15.8, y: FLOOR_2_Y + 1.18, z: 6.4 },      // Upper Loft table
  ];

  const randomizeItemPositions = (excludeShotgun = false) => {
    const pool = [...ITEM_SPAWN_SLOTS];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    let idx = 0;
    for (const p of pickups) {
      if (p.id === 'p_ammo_lair') continue; // Keep Lair ammo near Boss
      if (excludeShotgun && p.itemId === 'shotgun_weapon') continue;
      if (p.itemId === 'bloody_letter') {
        // Always keep readable bloody letter in Bedroom or Upper Loft
        const slot =
          Math.random() < 0.5
            ? { x: -15.8, y: 1.24, z: 5.5 }
            : { x: -12.6, y: FLOOR_2_Y + 1.08, z: 11.4 };
        p.mesh.position.set(slot.x, slot.y, slot.z);
        p.baseY = slot.y;
        continue;
      }
      const slot = pool[idx % pool.length];
      idx++;
      p.mesh.position.set(slot.x, slot.y, slot.z);
      p.baseY = slot.y;
    }
  };

  // Floor height lookup supporting Ground Floor, Wooden Staircase ramp, 2nd Floor Balcony & Upper Loft
  const getFloorHeightAt = (x: number, z: number, currentY: number): number => {
    // Staircase ramp (X: 3.1..5.7, Z: 10.2 (y=0) -> Z: 2.2 (y=3.0))
    if (x >= 2.85 && x <= 5.85 && z >= 1.85 && z <= 10.6) {
      const t = THREE.MathUtils.clamp((stairStartZ - z) / (stairStartZ - stairEndZ), 0, 1);
      const stairY = t * FLOOR_2_Y;
      if (Math.abs(stairY - currentY) < 1.35) {
        return stairY;
      }
    }
    // 2nd Floor elevated slabs (only snap when player is already near/above 2nd floor!)
    if (currentY >= 1.9) {
      const onEastLanding = x >= 2.75 && x <= 5.9 && z >= -11.9 && z <= 2.35;
      const onNorthBridge = x >= -5.9 && x <= 5.9 && z >= -11.9 && z <= -8.1;
      const onWestGallery = x >= -5.9 && x <= -2.75 && z >= -8.3 && z <= 10.1;
      const onUpperLoft = x >= -16.9 && x <= -5.85 && z >= 3.05 && z <= 12.9;
      if (onEastLanding || onNorthBridge || onWestGallery || onUpperLoft) {
        return FLOOR_2_Y;
      }
    }
    return 0;
  };

  // Seamless hot-swap of all verified real scanned PBR textures & cropped atlases
  const applyRealAssets = (assets: RealAssetLibrary) => {
    const swap = (
      mat: THREE.MeshStandardMaterial,
      set?: { map: THREE.Texture; normalMap?: THREE.CanvasTexture },
      tint = 0xffffff,
      rough?: number,
      metal?: number,
    ) => {
      if (!set) return;
      mat.color.setHex(tint);
      mat.map = set.map;
      if (set.normalMap) mat.normalMap = set.normalMap;
      if (rough !== undefined) mat.roughness = rough;
      if (metal !== undefined) mat.metalness = metal;
      mat.needsUpdate = true;
    };

    swap(floorMat, assets.houseFloorWood, 0xbab0a4, 0.82, 0.05);
    swap(runnerMat, assets.hallwayTile, 0x999590, 0.72, 0.08);
    swap(wallMat, assets.dirtyPlaster, 0xa89f92, 0.9, 0.02);
    swap(brickWallMat, assets.brickWall, 0xb8a69a, 0.92, 0.03);
    swap(peelingGreenMat, assets.peelingGreenWall, 0xb4b8b0, 0.88, 0.05);
    swap(darkWoodMat, assets.driftwood, 0x8e867c, 0.86, 0.04);
    swap(warmWoodMat, assets.warmDoorWood ?? assets.driftwood, 0xc29872, 0.78, 0.06);
    swap(blackMetalMat, assets.scratchedBlackMetal ?? assets.darkRustMetal, 0xb8bcbe, 0.48, 0.72);
    swap(kitchenTileMat, assets.hallwayTile, 0x8d887e, 0.68, 0.06);
    swap(plankWoodMat, assets.plankWood, 0xb8aea2, 0.88, 0.04);
    swap(shotgunSteelRealMat, assets.shotgunBarrel, 0xc8ccc8, 0.42, 0.84);
    swap(shotgunWoodRealMat, assets.shotgunWood, 0xb8a896, 0.62, 0.06);
    swap(ceilingMat, assets.concreteWall, 0x828488, 0.94, 0.02);
    swap(concreteMat, assets.mossyConcrete, 0x9ba098, 0.88, 0.06);
    swap(lairWallMat, assets.redGrungeWall, 0xa37874, 0.82, 0.08);
    swap(rustMat, assets.heavyRustMetal, 0xb5aba2, 0.68, 0.62);
    swap(bronzeMetalMat, assets.ribbedBronzeMetal, 0xa89e94, 0.62, 0.55);
    swap(boatHullMat, assets.corrodedBlueMetal, 0x99a8b5, 0.74, 0.42);
    swap(pipeMetalMat, assets.darkRustMetal, 0xa39c96, 0.58, 0.68);
    swap(brassRealMat, assets.brassMetal, 0xebd398, 0.34, 0.88);
    swap(mossBankMat, assets.mossGround, 0x7e8a70, 0.95, 0.02);
    swap(toxicBarrelMat, assets.toxicMoss, 0xbcd4a8, 0.55, 0.35);
    if (assets.bloodSplatterTex) {
      for (const bm of bloodDecalMatList) {
        bm.map = assets.bloodSplatterTex;
        bm.color.setHex(0xb81a14);
        if (assets.bloodSplatterNormal) bm.normalMap = assets.bloodSplatterNormal;
        bm.needsUpdate = true;
      }
    }

    if (assets.tireTread) {
      carTireMat.color.setHex(0xffffff);
      carTireMat.map = assets.tireTread;
      carTireMat.needsUpdate = true;
    }
    if (assets.heavyRustMetal) {
      carPaintMat.color.setHex(0x888f8a);
      carPaintMat.map = assets.heavyRustMetal.map;
      if (assets.heavyRustMetal.normalMap) carPaintMat.normalMap = assets.heavyRustMetal.normalMap;
      carPaintMat.needsUpdate = true;
    }
    if (assets.bookCover) {
      bookMat.color.setHex(0xcab9a4);
      bookMat.map = assets.bookCover;
      bookMat.needsUpdate = true;
    }
    if (assets.bookSpine) {
      bookSpineMat.color.setHex(0xd4c3ae);
      bookSpineMat.map = assets.bookSpine;
      bookSpineMat.needsUpdate = true;
    }
    if (assets.clockDial) {
      clockDialMat.color.setHex(0xffffff);
      clockDialMat.map = assets.clockDial;
      clockDialMat.needsUpdate = true;
    }
    if (assets.ventGrate) {
      ventGrateMat.color.setHex(0xffffff);
      ventGrateMat.map = assets.ventGrate;
      ventGrateMat.needsUpdate = true;
    }
    if (assets.highVoltageSign) {
      hvSignMat.color.setHex(0xffffff);
      hvSignMat.map = assets.highVoltageSign;
      hvSignMat.needsUpdate = true;
    }
    if (assets.gasolineLabel) {
      gasLabelMat.color.setHex(0xffffff);
      gasLabelMat.map = assets.gasolineLabel;
      gasLabelMat.needsUpdate = true;
    }
    if (assets.pepperSprayLabel) {
      pepperLabelMat.color.setHex(0xffffff);
      pepperLabelMat.map = assets.pepperSprayLabel;
      pepperLabelMat.needsUpdate = true;
    }
    if (assets.birdSeedBag) {
      birdSeedMat.color.setHex(0xffffff);
      birdSeedMat.map = assets.birdSeedBag;
      birdSeedMat.needsUpdate = true;
    }
    if (assets.bloodyLetterTex) {
      letterNoteMat.color.setHex(0xffffff);
      letterNoteMat.map = assets.bloodyLetterTex;
      letterNoteMat.needsUpdate = true;
    }
    if (assets.codeNoteTex) {
      codeNoteMat.color.setHex(0xffffff);
      codeNoteMat.map = assets.codeNoteTex;
      codeNoteMat.needsUpdate = true;
    }
    if (assets.grannyPortraits[0]) {
      artMat0.color.setHex(0xdcd8d0);
      artMat0.map = assets.grannyPortraits[0];
      artMat0.needsUpdate = true;
    }
    if (assets.grannyPortraits[1]) {
      artMat1.color.setHex(0xdcd8d0);
      artMat1.map = assets.grannyPortraits[1];
      artMat1.needsUpdate = true;
    }
  };

  const update = (elapsed: number, dt: number, progress: EscapeProgress) => {
    for (const fl of flickerLights) {
      const wave =
        Math.sin(elapsed * 19.3 + fl.seed) *
        Math.sin(elapsed * 7.1 + fl.seed * 2.3);
      const drop = wave > 0.82 ? 0.3 : wave > 0.72 ? 0.68 : 1.0;
      fl.light.intensity = fl.base * drop;
      fl.bulbMat.color.setScalar(0.38 + drop * 0.62);
    }

    for (const p of pickups) {
      if (p.collected) continue;
      p.mesh.position.y = p.baseY + Math.sin(elapsed * 2.2 + p.baseY * 4) * 0.05;
      p.mesh.rotation.y += dt * 0.75;
    }

    for (const it of interactables) {
      if (it.kind === 'decor_door' && it.hinge) {
        const tgt = it.open ? (it.openYaw ?? -Math.PI * 0.56) : (it.closedYaw ?? 0);
        it.hinge.rotation.y = THREE.MathUtils.damp(it.hinge.rotation.y, tgt, 6, dt);
      }
    }

    const sewerTarget = progress.sewerFuse && progress.sewerValve ? -Math.PI * 0.56 : 0;
    sewerGateHinge.rotation.y = THREE.MathUtils.damp(sewerGateHinge.rotation.y, sewerTarget, 4.5, dt);

    const doorUnlocked =
      progress.doorKey && progress.doorCogwheel && progress.doorCode && progress.doorPlanks;
    doorHinge.rotation.y = THREE.MathUtils.damp(
      doorHinge.rotation.y,
      doorUnlocked ? Math.PI * 0.52 : 0,
      4.5,
      dt,
    );

    spiritUrnGroup.visible = !progress.spiritUrnCollected;
    spiritUrnGroup.position.y = 1.56 + Math.sin(elapsed * 2.1) * 0.1;
    spiritUrnGroup.rotation.y += dt * 0.9;
    spiritBarrier.visible = !progress.bossWeakened && !progress.spiritUrnCollected;
    spiritBarrier.rotation.y -= dt * 0.85;
    spiritBarrier.rotation.x += dt * 0.45;
    altarLight.intensity = progress.bossWeakened ? 22 + Math.sin(elapsed * 5) * 4 : 14;

    boatGroup.position.y = -0.18 + Math.sin(elapsed * 1.4) * 0.045;
    boatGroup.rotation.z = Math.sin(elapsed * 1.1) * 0.03;

    planks.forEach((p) => (p.visible = !progress.doorPlanks));
    brassLock.visible = !progress.doorKey;
    keypadMat.color.setHex(progress.doorCode ? 0x39ff88 : 0xff3b30);
    cogwheelSlot.rotation.y += progress.doorCogwheel ? dt * 2.2 : 0;
    batteryGlow.color.setHex(progress.carBattery ? 0x39ff88 : 0xff3b30);
    gasGlow.color.setHex(progress.carGas ? 0x39ff88 : 0xff3b30);
    sewerStatusLight.color.setHex(
      progress.sewerFuse && progress.sewerValve ? 0x39ff88 : 0xff3326,
    );
    const carReady = progress.carBattery && progress.carGas;
    readyLight.intensity = carReady ? 6.5 : 0;
    carHeadlights.forEach((hl) => (hl.intensity = carReady ? 18 : 0));
  };

  return {
    group,
    colliders,
    interactables,
    pickups,
    shotgunPickup,
    raycastTargets,
    flickerLights,
    spiritUrnGroup,
    spiritBarrier,
    carHeadlights,
    waterMesh,
    doorVisuals: { planks, brassLock, cogwheelSlot, keypadMat, doorHinge },
    sewerGateHinge,
    sewerGateCollider,
    sewerStatusLight,
    carVisuals: { batteryGlow, gasGlow, readyLight },
    altarLight,
    getFloorHeightAt,
    randomizeItemPositions,
    applyRealAssets,
    update,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
