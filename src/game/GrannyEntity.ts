import * as THREE from 'three';
import {
  HOUSE_MAX_X,
  HOUSE_MAX_Z,
  HOUSE_MIN_X,
  HOUSE_MIN_Z,
  LAIR_MAX_X,
  LAIR_MAX_Z,
  LAIR_MIN_X,
  LAIR_MIN_Z,
  PATROL_WAYPOINTS,
} from '../constants';
import { PBRTextureLibrary } from '../graphics/ProceduralPBR';
import { AABBCollider, DifficultyConfig, GrannyState, JumpscareType } from '../types';

interface SpiderLeg {
  hip: THREE.Group;
  knee: THREE.Group;
  side: number;
  phaseOffset: number;
  baseYaw: number;
}

const _dir = new THREE.Vector3();
const _target = new THREE.Vector3();
const GRANNY_RADIUS = 0.56;

function createBloodshotEyeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ddd2c4';
  ctx.fillRect(0, 0, 128, 128);
  // Bloodshot red veins radiating from iris
  ctx.strokeStyle = 'rgba(165, 22, 18, 0.72)';
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2 + Math.random() * 0.18;
    ctx.lineWidth = 1 + Math.random() * 1.4;
    ctx.beginPath();
    ctx.moveTo(64 + Math.cos(a) * 58, 64 + Math.sin(a) * 58);
    ctx.quadraticCurveTo(
      64 + Math.cos(a + 0.18) * 38,
      64 + Math.sin(a - 0.15) * 38,
      64 + Math.cos(a) * 20,
      64 + Math.sin(a) * 20,
    );
    ctx.stroke();
  }
  // Pale ghostly yellow iris + dilated black pupil
  const g = ctx.createRadialGradient(64, 64, 5, 64, 64, 24);
  g.addColorStop(0, '#090606');
  g.addColorStop(0.45, '#120806');
  g.addColorStop(0.68, '#d4b86a');
  g.addColorStop(1, '#543e18');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(64, 64, 24, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Dual-Form Articulated Granny Entity:
 * - Upright 1.9m tall bipedal Granny with dirty white dress, blood-stained wooden bat,
 *   bloodshot eyes, and bloody gums/yellow teeth inside the Main House & Main Menu.
 * - Mutated 6-legged Spider Granny form ONLY inside the Sewer Tunnel, Underground Lair,
 *   or during Spider Pounce jumpscares.
 * - Supports mode-wise auto-respawn timers (Easy 80s .. Impossible 5s) & idle menu animations.
 */
export class GrannyEntity {
  readonly root = new THREE.Group();
  readonly hitCollider: THREE.Mesh;

  // Dual form roots
  private bipedalGroup = new THREE.Group();
  private spiderGroup = new THREE.Group();

  // Bipedal rig pivots
  private bpTorso = new THREE.Group();
  private bpHead = new THREE.Group();
  private bpJaw = new THREE.Group();
  private bpArmL = new THREE.Group();
  private bpArmR = new THREE.Group();
  private bpLegL = new THREE.Group();
  private bpLegR = new THREE.Group();
  private bpBat = new THREE.Group();

  // Spider rig pivots
  private spBody = new THREE.Group();
  private spHead = new THREE.Group();
  private spJaw = new THREE.Group();
  private legs: SpiderLeg[] = [];

  private contactShadow: THREE.Mesh;
  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];
  private ownedTextures: THREE.Texture[] = [];

  state: GrannyState = GrannyState.PATROL;
  isSpiderForm = false;
  freezeTimer = 0;
  respawnTimer = 0;
  private stunTimer = 0;
  private investigateTimer = 0;
  private investigatePos = new THREE.Vector3();
  private waypointIndex = 2;
  private gaitTime = 0;
  private scuttleStepTimer = 0;
  private hitFlashTimer = 0;
  private aiCheckTimer = 0;
  private stuckTimer = 0;
  private lastPosX = 0;
  private lastPosZ = -8;
  private activeJumpscare: JumpscareType = 'eye_lunge';
  private jumpscareElapsed = 0;
  private menuJerkTimer = 2.0;
  private menuJerkAmt = 0;
  private menuStepPhase = 0;
  private doorOpenAnim = 0;

  private eyeMat: THREE.MeshBasicMaterial;
  private eyeGlowMat: THREE.MeshBasicMaterial;
  private fleshMat: THREE.MeshStandardMaterial;
  private armSkinMat: THREE.MeshStandardMaterial;
  private legSkinMat: THREE.MeshStandardMaterial;
  private clothMat: THREE.MeshStandardMaterial;
  private hairMat: THREE.MeshStandardMaterial;
  private gumsMat: THREE.MeshStandardMaterial;
  private teethMat: THREE.MeshStandardMaterial;
  private batWoodMat: THREE.MeshStandardMaterial;
  private batBloodMat: THREE.MeshStandardMaterial;

  onScuttleStep?: (dist: number) => void;
  onTriggerJumpscare?: () => void;
  onRespawnNeeded?: () => void;

  constructor(pbr: PBRTextureLibrary) {
    this.root.name = 'GrannyEntity';
    this.root.position.set(0, 0, -8.0);

    const eyeTex = createBloodshotEyeTexture();
    this.ownedTextures.push(eyeTex);

    this.clothMat = new THREE.MeshStandardMaterial({
      color: 0xcbc7bf,
      map: pbr.grannyCloth.map,
      normalMap: pbr.grannyCloth.normalMap,
      normalScale: new THREE.Vector2(1.4, 1.4),
      roughnessMap: pbr.grannyCloth.roughnessMap,
      aoMap: pbr.grannyCloth.aoMap,
      roughness: 0.92,
      metalness: 0.03,
      side: THREE.DoubleSide,
    });

    this.fleshMat = new THREE.MeshStandardMaterial({
      color: 0xd9c8bc,
      map: pbr.grannyFlesh.map,
      normalMap: pbr.grannyFlesh.normalMap,
      normalScale: new THREE.Vector2(1.4, 1.4),
      roughnessMap: pbr.grannyFlesh.roughnessMap,
      aoMap: pbr.grannyFlesh.aoMap,
      roughness: 0.82,
      metalness: 0.04,
    });

    this.armSkinMat = this.fleshMat.clone();
    this.legSkinMat = this.fleshMat.clone();

    this.batWoodMat = new THREE.MeshStandardMaterial({
      map: pbr.darkWood.map,
      color: 0x8f6b49,
      roughness: 0.88,
      metalness: 0.04,
    });

    this.batBloodMat = new THREE.MeshStandardMaterial({
      color: 0x7d100e,
      roughness: 0.25,
      metalness: 0.14,
    });

    this.hairMat = new THREE.MeshStandardMaterial({
      color: 0x26201c,
      roughness: 0.95,
      side: THREE.DoubleSide,
    });

    this.gumsMat = new THREE.MeshStandardMaterial({
      color: 0x6b0c0c,
      roughness: 0.28,
      metalness: 0.08,
    });

    this.teethMat = new THREE.MeshStandardMaterial({
      color: 0xc2aa5e,
      roughness: 0.52,
      metalness: 0.04,
    });

    const hairMat = this.hairMat;
    const gumsMat = this.gumsMat;
    const teethMat = this.teethMat;

    const clawMat = new THREE.MeshStandardMaterial({
      color: 0x1a1312,
      roughness: 0.35,
      metalness: 0.25,
    });

    this.eyeMat = new THREE.MeshBasicMaterial({ map: eyeTex });
    this.eyeGlowMat = new THREE.MeshBasicMaterial({ color: 0xffd86b });

    this.materials.push(
      this.clothMat,
      this.fleshMat,
      this.armSkinMat,
      this.legSkinMat,
      this.batWoodMat,
      this.batBloodMat,
      hairMat,
      gumsMat,
      teethMat,
      clawMat,
      this.eyeMat,
      this.eyeGlowMat,
    );

    // Contact shadow grounded directly on floor
    const shGeo = new THREE.PlaneGeometry(1.75, 1.75);
    const shMat = new THREE.MeshBasicMaterial({
      map: pbr.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    });
    this.contactShadow = new THREE.Mesh(shGeo, shMat);
    this.contactShadow.rotation.x = -Math.PI / 2;
    this.contactShadow.position.y = 0.02;
    this.root.add(this.contactShadow);
    this.geometries.push(shGeo);
    this.materials.push(shMat);

    this.buildBipedalRig(hairMat, gumsMat, teethMat);
    this.buildSpiderRig(hairMat, gumsMat, teethMat, clawMat);

    this.root.add(this.bipedalGroup);
    this.root.add(this.spiderGroup);
    this.setSpiderForm(false);

    // Tall generous hit collider covering bipedal & spider silhouettes
    const hitGeo = new THREE.BoxGeometry(1.05, 1.98, 1.05);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    this.hitCollider = new THREE.Mesh(hitGeo, hitMat);
    this.hitCollider.position.set(0, 0.99, 0);
    this.hitCollider.userData = { isGranny: true };
    this.root.add(this.hitCollider);
    this.geometries.push(hitGeo);
    this.materials.push(hitMat);
  }

  private buildBipedalRig(
    hairMat: THREE.Material,
    gumsMat: THREE.Material,
    teethMat: THREE.Material,
  ): void {
    // Grounded legs (feet sit cleanly on y = 0)
    const legGeo = new THREE.CylinderGeometry(0.065, 0.048, 0.86, 8);
    legGeo.translate(0, -0.43, 0);
    const footGeo = new THREE.BoxGeometry(0.11, 0.06, 0.22);
    this.geometries.push(legGeo, footGeo);

    [
      { g: this.bpLegL, x: -0.14 },
      { g: this.bpLegR, x: 0.14 },
    ].forEach(({ g, x }) => {
      g.position.set(x, 0.86, 0);
      const legMesh = new THREE.Mesh(legGeo, this.legSkinMat);
      const footMesh = new THREE.Mesh(footGeo, this.legSkinMat);
      footMesh.position.set(0, -0.83, 0.06);
      g.add(legMesh, footMesh);
      this.bipedalGroup.add(g);
    });

    // Upper body pivot (~0.92m waist height)
    this.bpTorso.position.set(0, 0.92, 0);
    this.bipedalGroup.add(this.bpTorso);

    // Long dirty white/pale dress skirt reaching near floor
    const skirtGeo = new THREE.CylinderGeometry(0.2, 0.34, 1.12, 14, 1, false);
    const skirt = new THREE.Mesh(skirtGeo, this.clothMat);
    skirt.position.set(0, -0.24, 0);
    skirt.castShadow = true;
    this.bpTorso.add(skirt);
    this.geometries.push(skirtGeo);

    // Upper hunched dress bodice
    const chestGeo = new THREE.CylinderGeometry(0.19, 0.21, 0.56, 12);
    const chest = new THREE.Mesh(chestGeo, this.clothMat);
    chest.position.set(0, 0.42, 0.02);
    chest.rotation.x = 0.08;
    chest.castShadow = true;
    this.bpTorso.add(chest);
    this.geometries.push(chestGeo);

    // Thin neck
    const neckGeo = new THREE.CylinderGeometry(0.055, 0.075, 0.16, 8);
    const neck = new THREE.Mesh(neckGeo, this.fleshMat);
    neck.position.set(0, 0.74, 0.04);
    this.bpTorso.add(neck);
    this.geometries.push(neckGeo);

    // Head (~1.76m center -> ~1.92m total height!)
    this.bpHead.position.set(0, 0.88, 0.06);
    this.bpTorso.add(this.bpHead);

    const skullGeo = new THREE.SphereGeometry(0.145, 16, 16);
    skullGeo.scale(0.84, 1.1, 0.94);
    const skull = new THREE.Mesh(skullGeo, this.fleshMat);
    skull.castShadow = true;
    this.bpHead.add(skull);
    this.geometries.push(skullGeo);

    // Stringy grey-black horror hair & bun
    const bunGeo = new THREE.SphereGeometry(0.095, 10, 10);
    const bun = new THREE.Mesh(bunGeo, hairMat);
    bun.position.set(0, 0.08, -0.11);
    this.bpHead.add(bun);
    const hairStrGeo = new THREE.ConeGeometry(0.045, 0.36, 6);
    for (let i = 0; i < 8; i++) {
      const ang = (i / 7 - 0.5) * Math.PI * 1.1;
      const st = new THREE.Mesh(hairStrGeo, hairMat);
      st.position.set(Math.sin(ang) * 0.12, -0.02, -0.04 - Math.cos(ang) * 0.07);
      st.rotation.z = ang * 0.55;
      st.rotation.x = Math.PI * 0.92;
      this.bpHead.add(st);
    }
    this.geometries.push(bunGeo, hairStrGeo);

    // Bloodshot Vein Eyes
    const sockGeo = new THREE.SphereGeometry(0.036, 8, 8);
    const eyeGeo = new THREE.SphereGeometry(0.026, 12, 12);
    const sockMat = new THREE.MeshBasicMaterial({ color: 0x0d0404 });
    this.materials.push(sockMat);
    [-0.048, 0.048].forEach((ex) => {
      const sock = new THREE.Mesh(sockGeo, sockMat);
      sock.position.set(ex, 0.032, 0.112);
      const eye = new THREE.Mesh(eyeGeo, this.eyeMat);
      eye.position.set(ex, 0.032, 0.126);
      eye.rotation.y = Math.PI / 2;
      this.bpHead.add(sock, eye);
    });
    this.geometries.push(sockGeo, eyeGeo);

    // Open screaming mouth with Bloody Gums & Rotten Yellow Teeth
    this.bpJaw.position.set(0, -0.06, 0.06);
    this.bpHead.add(this.bpJaw);
    const jawGeo = new THREE.BoxGeometry(0.11, 0.085, 0.1);
    const jaw = new THREE.Mesh(jawGeo, this.fleshMat);
    jaw.position.set(0, -0.04, 0.02);
    const gumGeo = new THREE.BoxGeometry(0.085, 0.05, 0.06);
    const gums = new THREE.Mesh(gumGeo, gumsMat);
    gums.position.set(0, -0.015, 0.05);
    const toothGeo = new THREE.BoxGeometry(0.014, 0.022, 0.014);
    for (let i = -2; i <= 2; i++) {
      const ut = new THREE.Mesh(toothGeo, teethMat);
      ut.position.set(i * 0.016, 0.018, 0.072);
      const lt = new THREE.Mesh(toothGeo, teethMat);
      lt.position.set(i * 0.016, -0.032, 0.072);
      this.bpJaw.add(ut, lt);
    }
    this.bpJaw.add(jaw, gums);
    this.geometries.push(jawGeo, gumGeo, toothGeo);

    // Subtle ominous eye glow
    const faceGlow = new THREE.PointLight(0xd99b66, 0.75, 3.6, 2);
    faceGlow.position.set(0, 0.04, 0.45);
    this.bpHead.add(faceGlow);

    // Stretched thin pale arms + hands
    const armGeo = new THREE.CylinderGeometry(0.042, 0.032, 0.66, 8);
    armGeo.translate(0, -0.33, 0);
    const handGeo = new THREE.BoxGeometry(0.07, 0.11, 0.04);
    this.geometries.push(armGeo, handGeo);

    this.bpArmL.position.set(-0.23, 0.64, 0.02);
    this.bpArmL.rotation.set(-0.28, 0, -0.14);
    const armL = new THREE.Mesh(armGeo, this.armSkinMat);
    const handL = new THREE.Mesh(handGeo, this.armSkinMat);
    handL.position.set(0, -0.68, 0);
    this.bpArmL.add(armL, handL);
    this.bpTorso.add(this.bpArmL);

    this.bpArmR.position.set(0.23, 0.64, 0.02);
    this.bpArmR.rotation.set(-0.55, 0, 0.12);
    const armR = new THREE.Mesh(armGeo, this.armSkinMat);
    const handR = new THREE.Mesh(handGeo, this.armSkinMat);
    handR.position.set(0, -0.68, 0);
    this.bpArmR.add(armR, handR);
    this.bpTorso.add(this.bpArmR);

    // Blood-stained wooden bat gripped in Granny's right hand
    this.bpBat.position.set(0, -0.66, 0.06);
    this.bpBat.rotation.set(1.22, 0.12, -0.18);
    const batGeo = new THREE.CylinderGeometry(0.046, 0.022, 0.92, 9);
    const batShaft = new THREE.Mesh(batGeo, this.batWoodMat);
    batShaft.position.y = 0.34;
    const tipGeo = new THREE.CylinderGeometry(0.049, 0.042, 0.34, 9);
    const batBlood = new THREE.Mesh(tipGeo, this.batBloodMat);
    batBlood.position.y = 0.64;
    this.bpBat.add(batShaft, batBlood);
    this.bpArmR.add(this.bpBat);
    this.geometries.push(batGeo, tipGeo);
  }

  private buildSpiderRig(
    hairMat: THREE.Material,
    gumsMat: THREE.Material,
    teethMat: THREE.Material,
    clawMat: THREE.Material,
  ): void {
    this.spBody.position.set(0, 0.78, 0);
    this.spiderGroup.add(this.spBody);

    const torsoGeo = new THREE.CylinderGeometry(0.24, 0.34, 0.78, 12);
    const torso = new THREE.Mesh(torsoGeo, this.clothMat);
    torso.rotation.x = Math.PI * 0.42;
    torso.position.set(0, 0.08, -0.05);
    this.spBody.add(torso);

    const sacGeo = new THREE.SphereGeometry(0.42, 12, 10);
    sacGeo.scale(0.95, 0.78, 1.28);
    const sac = new THREE.Mesh(sacGeo, this.clothMat);
    sac.position.set(0, 0.14, -0.58);
    this.spBody.add(sac);

    this.spHead.position.set(0, 0.24, 0.42);
    this.spBody.add(this.spHead);
    const skullGeo = new THREE.SphereGeometry(0.21, 14, 14);
    skullGeo.scale(0.86, 1.06, 0.96);
    this.spHead.add(new THREE.Mesh(skullGeo, this.fleshMat));

    this.spJaw.position.set(0, -0.1, 0.08);
    this.spHead.add(this.spJaw);
    const jawGeo = new THREE.BoxGeometry(0.18, 0.12, 0.18);
    const gum = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.07, 0.09), gumsMat);
    gum.position.set(0, -0.01, 0.08);
    const toothGeo = new THREE.BoxGeometry(0.02, 0.032, 0.02);
    for (let i = -2; i <= 2; i++) {
      const t = new THREE.Mesh(toothGeo, teethMat);
      t.position.set(i * 0.026, -0.03, 0.11);
      this.spJaw.add(t);
    }
    this.spJaw.add(new THREE.Mesh(jawGeo, this.fleshMat), gum);

    const eyeGeo = new THREE.SphereGeometry(0.032, 10, 10);
    [-0.072, 0.072].forEach((ex) => {
      const eye = new THREE.Mesh(eyeGeo, this.eyeMat);
      eye.position.set(ex, 0.035, 0.2);
      eye.rotation.y = Math.PI / 2;
      this.spHead.add(eye);
    });

    const strandGeo = new THREE.ConeGeometry(0.055, 0.42, 6);
    for (let i = 0; i < 7; i++) {
      const ang = (i / 6 - 0.5) * Math.PI * 1.1;
      const st = new THREE.Mesh(strandGeo, hairMat);
      st.position.set(Math.sin(ang) * 0.16, 0.05, -0.06 - Math.cos(ang) * 0.08);
      st.rotation.z = ang * 0.65;
      st.rotation.x = Math.PI * 0.86;
      this.spHead.add(st);
    }

    const upperGeo = new THREE.CylinderGeometry(0.042, 0.062, 0.68, 7);
    upperGeo.translate(0, 0.34, 0);
    const lowerGeo = new THREE.CylinderGeometry(0.022, 0.044, 0.92, 7);
    lowerGeo.translate(0, 0.46, 0);
    const clawGeo = new THREE.ConeGeometry(0.03, 0.22, 6);
    clawGeo.translate(0, 0.11, 0);

    const legConfigs = [
      { side: -1, z: 0.26, yaw: 0.58, phase: 0 },
      { side: 1, z: 0.26, yaw: -0.58, phase: Math.PI },
      { side: -1, z: -0.06, yaw: 0.05, phase: Math.PI },
      { side: 1, z: -0.06, yaw: -0.05, phase: 0 },
      { side: -1, z: -0.42, yaw: -0.58, phase: 0.4 },
      { side: 1, z: -0.42, yaw: 0.58, phase: Math.PI + 0.4 },
    ];
    for (const cfg of legConfigs) {
      const hip = new THREE.Group();
      hip.position.set(cfg.side * 0.26, 0.06, cfg.z);
      hip.rotation.order = 'YXZ';
      hip.rotation.y = cfg.yaw;
      hip.rotation.z = cfg.side * -1.02;
      this.spBody.add(hip);
      hip.add(new THREE.Mesh(upperGeo, this.fleshMat));

      const knee = new THREE.Group();
      knee.position.set(0, 0.68, 0);
      knee.rotation.z = cfg.side * -1.58;
      hip.add(knee);
      knee.add(new THREE.Mesh(lowerGeo, this.fleshMat));
      const claw = new THREE.Mesh(clawGeo, clawMat);
      claw.position.set(0, 0.92, 0);
      knee.add(claw);

      this.legs.push({ hip, knee, side: cfg.side, phaseOffset: cfg.phase, baseYaw: cfg.yaw });
    }

    this.geometries.push(
      torsoGeo,
      sacGeo,
      skullGeo,
      jawGeo,
      toothGeo,
      eyeGeo,
      strandGeo,
      upperGeo,
      lowerGeo,
      clawGeo,
    );
  }

  setSpiderForm(spider: boolean): void {
    this.isSpiderForm = spider;
    this.bipedalGroup.visible = !spider;
    this.spiderGroup.visible = spider;
    this.contactShadow.scale.setScalar(spider ? 1.35 : 0.9);
  }

  applyRealTextures(
    rawFlesh?: { map: THREE.Texture; normalMap?: THREE.CanvasTexture },
    driftwood?: { map: THREE.Texture; normalMap?: THREE.CanvasTexture },
    grannyCloth?: { map: THREE.Texture; normalMap?: THREE.CanvasTexture },
    extra?: {
      eyeTex?: THREE.Texture;
      batWood?: { map: THREE.Texture; normalMap?: THREE.CanvasTexture };
      dressCloth?: { map: THREE.Texture; normalMap?: THREE.CanvasTexture };
      faceSkin?: { map: THREE.Texture; normalMap?: THREE.CanvasTexture };
      armSkin?: { map: THREE.Texture; normalMap?: THREE.CanvasTexture };
      legSet?: { map: THREE.Texture; normalMap?: THREE.CanvasTexture };
      upperTeeth?: { map: THREE.Texture; normalMap?: THREE.Texture };
      hairTex?: THREE.Texture;
      hairNormal?: THREE.Texture;
      bloodTex?: THREE.Texture;
      bloodNormal?: THREE.Texture;
    },
  ): void {
    if (extra?.eyeTex) {
      this.eyeMat.map = extra.eyeTex;
      this.eyeMat.needsUpdate = true;
    }
    if (extra?.bloodTex) {
      this.batBloodMat.map = extra.bloodTex;
      this.batBloodMat.transparent = false;
      this.batBloodMat.color.setHex(0xaa1412);
      if (extra.bloodNormal) this.batBloodMat.normalMap = extra.bloodNormal;
      this.batBloodMat.needsUpdate = true;
    } else if (rawFlesh) {
      this.batBloodMat.map = rawFlesh.map;
      if (rawFlesh.normalMap) this.batBloodMat.normalMap = rawFlesh.normalMap;
      this.batBloodMat.needsUpdate = true;
    }
    if (extra?.batWood) {
      this.batWoodMat.color.setHex(0xcca98c);
      this.batWoodMat.map = extra.batWood.map;
      if (extra.batWood.normalMap) this.batWoodMat.normalMap = extra.batWood.normalMap;
      this.batWoodMat.needsUpdate = true;
    } else if (driftwood) {
      this.batWoodMat.map = driftwood.map;
      if (driftwood.normalMap) this.batWoodMat.normalMap = driftwood.normalMap;
      this.batWoodMat.needsUpdate = true;
    }
    if (extra?.dressCloth) {
      this.clothMat.color.setHex(0xd4cec4);
      this.clothMat.map = extra.dressCloth.map;
      if (extra.dressCloth.normalMap) this.clothMat.normalMap = extra.dressCloth.normalMap;
      this.clothMat.needsUpdate = true;
    } else if (grannyCloth) {
      this.clothMat.color.setHex(0xd6d2ca);
      this.clothMat.map = grannyCloth.map;
      if (grannyCloth.normalMap) this.clothMat.normalMap = grannyCloth.normalMap;
      this.clothMat.needsUpdate = true;
    }
    if (extra?.faceSkin) {
      this.fleshMat.color.setHex(0xe2d4c8);
      this.fleshMat.map = extra.faceSkin.map;
      if (extra.faceSkin.normalMap) this.fleshMat.normalMap = extra.faceSkin.normalMap;
      this.fleshMat.needsUpdate = true;
    }
    if (extra?.armSkin) {
      this.armSkinMat.color.setHex(0xdfd0c4);
      this.armSkinMat.map = extra.armSkin.map;
      if (extra.armSkin.normalMap) this.armSkinMat.normalMap = extra.armSkin.normalMap;
      this.armSkinMat.needsUpdate = true;
    }
    if (extra?.legSet) {
      this.legSkinMat.color.setHex(0xddd0c4);
      this.legSkinMat.map = extra.legSet.map;
      if (extra.legSet.normalMap) this.legSkinMat.normalMap = extra.legSet.normalMap;
      this.legSkinMat.needsUpdate = true;
    }
    if (extra?.upperTeeth) {
      this.teethMat.color.setHex(0xffffff);
      this.teethMat.map = extra.upperTeeth.map;
      if (extra.upperTeeth.normalMap) this.teethMat.normalMap = extra.upperTeeth.normalMap;
      this.teethMat.needsUpdate = true;
      this.gumsMat.map = extra.upperTeeth.map;
      if (extra.upperTeeth.normalMap) this.gumsMat.normalMap = extra.upperTeeth.normalMap;
      this.gumsMat.needsUpdate = true;
    }
    if (extra?.hairTex) {
      this.hairMat.color.setHex(0x6b5c4e);
      this.hairMat.map = extra.hairTex;
      if (extra.hairNormal) this.hairMat.normalMap = extra.hairNormal;
      this.hairMat.alphaTest = 0.25;
      this.hairMat.transparent = true;
      this.hairMat.needsUpdate = true;
    }
  }

  triggerDoorOpen(): void {
    this.doorOpenAnim = 0.72;
  }

  reset(position: { x: number; y: number; z: number }, scale: number, active: boolean): void {
    this.root.position.set(position.x, position.y, position.z);
    this.root.scale.setScalar(scale);
    this.root.visible = active;
    this.state = GrannyState.PATROL;
    this.freezeTimer = 0;
    this.respawnTimer = 0;
    this.stunTimer = 0;
    this.investigateTimer = 0;
    this.hitFlashTimer = 0;
    this.aiCheckTimer = 0;
    this.stuckTimer = 0;
    this.waypointIndex = 1;
    this.lastPosX = position.x;
    this.lastPosZ = position.z;
    this.setSpiderForm(position.z < HOUSE_MIN_Z);
    this.bpTorso.rotation.set(0, 0, 0);
    this.bpTorso.position.y = 0.92;
    this.bpHead.rotation.set(0, 0, 0);
    this.bpJaw.rotation.x = 0.08;
    this.spBody.position.y = 0.78;
    this.spBody.rotation.set(0, 0, 0);
    this.fleshMat.emissive.setHex(0x000000);
    this.clothMat.emissive.setHex(0x000000);
  }

  /**
   * Creepy alive idle animation for the exact Main Menu & Options hallway screen!
   */
  updateMenuIdle(dt: number, elapsed: number): void {
    this.root.visible = true;
    this.setSpiderForm(false);
    this.root.scale.setScalar(1.06);
    this.root.position.set(-0.2, 0, 2.8);
    this.root.rotation.y = Math.sin(elapsed * 0.28) * 0.14;

    this.menuStepPhase += dt;
    // Occasional eerie slight step forward/back
    const swayZ = Math.sin(elapsed * 0.35) * 0.22;
    this.root.position.z = 2.8 + swayZ;

    // Breathing + sway
    this.bpTorso.position.y = 0.92 + Math.sin(elapsed * 1.9) * 0.018;
    this.bpTorso.rotation.z = Math.sin(elapsed * 0.9) * 0.032;
    this.bpTorso.rotation.x = 0.04 + Math.sin(elapsed * 1.5) * 0.025;

    // Random creepy head jerk & slow look around
    this.menuJerkTimer -= dt;
    if (this.menuJerkTimer <= 0) {
      this.menuJerkTimer = 1.8 + Math.random() * 2.8;
      this.menuJerkAmt = (Math.random() - 0.5) * 0.42;
    }
    this.menuJerkAmt = THREE.MathUtils.damp(this.menuJerkAmt, 0, 4.5, dt);
    this.bpHead.rotation.y = Math.sin(elapsed * 0.65) * 0.22 + this.menuJerkAmt * 0.5;
    this.bpHead.rotation.z = Math.sin(elapsed * 0.48) * 0.08 + this.menuJerkAmt;
    this.bpJaw.rotation.x = 0.08 + Math.max(0, Math.sin(elapsed * 1.3)) * 0.14;

    // Bat twitch in right arm
    this.bpArmR.rotation.x = -0.45 + Math.sin(elapsed * 1.2) * 0.08;
    this.bpBat.rotation.z = -0.18 + Math.sin(elapsed * 3.1) * 0.06 + this.menuJerkAmt * 0.35;
    this.bpArmL.rotation.x = -0.18 + Math.cos(elapsed * 1.1) * 0.06;
    this.bpLegL.rotation.x = Math.sin(elapsed * 0.35) * 0.08;
    this.bpLegR.rotation.x = -Math.sin(elapsed * 0.35) * 0.08;
  }

  onPepperSprayHit(duration = 5.0): void {
    if (this.state === GrannyState.DEFEATED || this.state === GrannyState.CRAWL_JUMPSCARE) return;
    this.state = GrannyState.STUNNED;
    this.freezeTimer = Math.max(this.freezeTimer, duration);
    this.stunTimer = Math.max(this.stunTimer, duration);
    this.fleshMat.emissive.setHex(0x163d5c);
    this.clothMat.emissive.setHex(0x112d45);
  }

  alertToNoise(pos: THREE.Vector3): void {
    if (
      this.state === GrannyState.STUNNED ||
      this.state === GrannyState.DEFEATED ||
      this.state === GrannyState.CRAWL_JUMPSCARE
    ) {
      return;
    }
    if (pos.x < HOUSE_MIN_X + 0.5 || pos.x > HOUSE_MAX_X - 0.5) return;
    this.investigatePos.copy(pos);
    this.investigateTimer = 8.0;
    if (this.state === GrannyState.PATROL) {
      this.state = GrannyState.INVESTIGATE;
    }
  }

  onShotgunHit(stunDuration: number, isDefeated: boolean, respawnDelaySec: number): void {
    this.hitFlashTimer = 0.28;
    this.fleshMat.emissive.setHex(0x661111);
    this.clothMat.emissive.setHex(0x440808);
    if (isDefeated) {
      this.state = GrannyState.DEFEATED;
      this.stunTimer = 1.6;
      this.respawnTimer = respawnDelaySec;
      this.eyeGlowMat.color.setHex(0x42e8d4);
    } else {
      this.state = GrannyState.STUNNED;
      this.stunTimer = stunDuration;
    }
  }

  positionForJumpscare(camera: THREE.Camera, kind: JumpscareType): void {
    this.state = GrannyState.CRAWL_JUMPSCARE;
    this.activeJumpscare = kind;
    this.jumpscareElapsed = 0;
    this.root.visible = true;

    const useSpider = kind === 'spider_pounce';
    this.setSpiderForm(useSpider);

    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const dist = kind === 'teeth_bite' ? 0.56 : kind === 'eye_lunge' ? 0.68 : 0.88;
    this.root.position.copy(camera.position).addScaledVector(forward, dist);
    this.root.position.y = useSpider ? camera.position.y - 0.72 : camera.position.y - 1.72;
    this.root.lookAt(camera.position.x, this.root.position.y, camera.position.z);
    this.bpJaw.rotation.x = kind === 'teeth_bite' ? 0.72 : 0.48;
    this.spJaw.rotation.x = 0.82;
  }

  private moveWithWallCollision(
    nx: number,
    nz: number,
    colliders: AABBCollider[],
  ): { x: number; z: number } {
    let x = nx;
    let z = nz;

    for (const c of colliders) {
      if (!c.active || c.minY > 2.2) continue;
      const closestX = Math.max(c.minX, Math.min(x, c.maxX));
      const closestZ = Math.max(c.minZ, Math.min(z, c.maxZ));
      const dx = x - closestX;
      const dz = z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < GRANNY_RADIUS * GRANNY_RADIUS) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = GRANNY_RADIUS - dist;
          x += (dx / dist) * push;
          z += (dz / dist) * push;
        } else {
          const dLeft = Math.abs(x - c.minX);
          const dRight = Math.abs(c.maxX - x);
          const dTop = Math.abs(z - c.minZ);
          const dBot = Math.abs(c.maxZ - z);
          const minD = Math.min(dLeft, dRight, dTop, dBot);
          if (minD === dLeft) x = c.minX - GRANNY_RADIUS;
          else if (minD === dRight) x = c.maxX + GRANNY_RADIUS;
          else if (minD === dTop) z = c.minZ - GRANNY_RADIUS;
          else z = c.maxZ + GRANNY_RADIUS;
        }
      }
    }

    const pad = 0.88;
    if (z >= HOUSE_MIN_Z) {
      x = THREE.MathUtils.clamp(x, HOUSE_MIN_X + pad, HOUSE_MAX_X - pad);
      z = Math.min(z, HOUSE_MAX_Z - pad);
    } else if (z > LAIR_MAX_Z) {
      x = THREE.MathUtils.clamp(x, -2.8 + pad, 2.8 - pad);
    } else {
      x = THREE.MathUtils.clamp(x, LAIR_MIN_X + pad, LAIR_MAX_X - pad);
      z = THREE.MathUtils.clamp(z, LAIR_MIN_Z + pad, LAIR_MAX_Z - pad);
    }

    return { x, z };
  }

  update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    playerCrouching: boolean,
    cfg: DifficultyConfig,
    colliders: AABBCollider[],
  ): number {
    if (!cfg.grannyActive) return 999;

    const dx = playerPos.x - this.root.position.x;
    const dz = playerPos.z - this.root.position.z;
    const dist = Math.hypot(dx, dz);

    // Handle mode-wise auto-respawn countdown when knocked down/defeated
    if (this.state === GrannyState.DEFEATED) {
      if (this.stunTimer > 0) {
        this.stunTimer -= dt;
        this.bpTorso.rotation.x = THREE.MathUtils.damp(this.bpTorso.rotation.x, 1.35, 6, dt);
        this.spBody.position.y = THREE.MathUtils.damp(this.spBody.position.y, 0.28, 6, dt);
        if (this.stunTimer <= 0) {
          this.root.visible = false;
        }
      }
      this.respawnTimer -= dt;
      if (this.respawnTimer <= 0) {
        this.onRespawnNeeded?.();
      }
      return 999;
    }

    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
      if (this.hitFlashTimer === 0 && this.freezeTimer <= 0) {
        this.fleshMat.emissive.setHex(0x000000);
        this.clothMat.emissive.setHex(0x000000);
      }
    }

    if (this.state === GrannyState.CRAWL_JUMPSCARE) {
      this.jumpscareElapsed += dt;
      if (this.activeJumpscare === 'spider_pounce') {
        this.spBody.position.y = 0.56 + Math.sin(elapsed * 45) * 0.08;
        this.spHead.rotation.z = Math.sin(elapsed * 52) * 0.24;
        this.spJaw.rotation.x = 0.72 + Math.sin(elapsed * 40) * 0.18;
        for (const leg of this.legs) {
          leg.hip.rotation.y = leg.baseYaw + Math.sin(elapsed * 38 + leg.phaseOffset) * 0.35;
        }
      } else if (this.activeJumpscare === 'bat_swing') {
        const swing = Math.min(1, this.jumpscareElapsed * 3.8);
        this.bpArmR.rotation.x = -1.9 + swing * 2.15;
        this.bpTorso.rotation.y = -0.35 + swing * 0.75;
        this.bpHead.rotation.z = Math.sin(elapsed * 30) * 0.16;
      } else {
        this.bpHead.rotation.z = Math.sin(elapsed * 44) * 0.18;
        this.bpJaw.rotation.x =
          (this.activeJumpscare === 'teeth_bite' ? 0.65 : 0.42) + Math.sin(elapsed * 38) * 0.22;
        this.bpArmL.rotation.x = -1.15 + Math.sin(elapsed * 26) * 0.18;
        this.bpArmR.rotation.x = -1.15 - Math.sin(elapsed * 26) * 0.18;
      }
      return dist;
    }

    // Spider form restriction: ONLY in Sewer Tunnel & Underground Lair (never inside normal house!)
    const shouldBeSpider = this.root.position.z < HOUSE_MIN_Z;
    if (shouldBeSpider !== this.isSpiderForm) {
      this.setSpiderForm(shouldBeSpider);
    }

    if (this.freezeTimer > 0) {
      this.freezeTimer = Math.max(0, this.freezeTimer - dt);
      if (this.freezeTimer === 0) {
        this.fleshMat.emissive.setHex(0x000000);
        this.clothMat.emissive.setHex(0x000000);
      }
    }

    if (this.state === GrannyState.STUNNED) {
      this.stunTimer -= dt;
      this.bpTorso.rotation.x = THREE.MathUtils.damp(this.bpTorso.rotation.x, 0.75, 5, dt);
      this.bpHead.rotation.z = Math.sin(elapsed * 12) * 0.12;
      this.spBody.position.y = THREE.MathUtils.damp(this.spBody.position.y, 0.34, 6, dt);
      if (this.stunTimer <= 0) {
        this.state = GrannyState.CHASE;
        this.bpTorso.rotation.x = 0;
        this.fleshMat.emissive.setHex(0x000000);
        this.clothMat.emissive.setHex(0x000000);
      }
      return dist;
    }

    // Throttled AI detection (~0.18s)
    this.aiCheckTimer -= dt;
    if (this.aiCheckTimer <= 0) {
      this.aiCheckTimer = 0.18;
      const playerInside =
        playerPos.x >= HOUSE_MIN_X &&
        playerPos.x <= HOUSE_MAX_X &&
        playerPos.z <= HOUSE_MAX_Z &&
        !(playerPos.z < LAIR_MAX_Z && playerPos.x < LAIR_MIN_X);
      const effectiveDetect = playerCrouching ? cfg.detectRange * 0.58 : cfg.detectRange;
      if (playerInside && dist < effectiveDetect) {
        this.state = GrannyState.CHASE;
      } else if (this.state === GrannyState.CHASE && (!playerInside || dist > cfg.detectRange * 1.4)) {
        this.state = GrannyState.INVESTIGATE;
        this.investigatePos.set(
          THREE.MathUtils.clamp(playerPos.x, HOUSE_MIN_X + 1.5, HOUSE_MAX_X - 1.5),
          0,
          THREE.MathUtils.clamp(playerPos.z, LAIR_MIN_Z + 1.5, HOUSE_MAX_Z - 1.5),
        );
        this.investigateTimer = 5.5;
      }
    }

    let moveSpeed = 0;
    if (this.state === GrannyState.CHASE) {
      _target.set(playerPos.x, 0, playerPos.z);
      moveSpeed = cfg.grannySpeed;
      if (dist < 1.48) {
        this.onTriggerJumpscare?.();
        return dist;
      }
    } else if (this.state === GrannyState.INVESTIGATE) {
      this.investigateTimer -= dt;
      _target.copy(this.investigatePos);
      moveSpeed = cfg.grannyPatrolSpeed * 1.3;
      if (
        this.investigateTimer <= 0 ||
        Math.hypot(_target.x - this.root.position.x, _target.z - this.root.position.z) < 1.4
      ) {
        this.state = GrannyState.PATROL;
      }
    } else {
      const wp = PATROL_WAYPOINTS[this.waypointIndex];
      _target.set(wp.x, wp.y, wp.z);
      moveSpeed = cfg.grannyPatrolSpeed;
      if (Math.hypot(_target.x - this.root.position.x, _target.z - this.root.position.z) < 1.4) {
        this.waypointIndex = (this.waypointIndex + 1) % PATROL_WAYPOINTS.length;
      }
    }

    _dir.set(_target.x - this.root.position.x, 0, _target.z - this.root.position.z);
    const len = _dir.length();
    if (len > 0.05) {
      _dir.divideScalar(len);
      const next = this.moveWithWallCollision(
        this.root.position.x + _dir.x * moveSpeed * dt,
        this.root.position.z + _dir.z * moveSpeed * dt,
        colliders,
      );
      this.root.position.x = next.x;
      this.root.position.z = next.z;

      const moved = Math.hypot(next.x - this.lastPosX, next.z - this.lastPosZ);
      this.lastPosX = next.x;
      this.lastPosZ = next.z;
      if (moved < moveSpeed * dt * 0.25) {
        this.stuckTimer += dt;
        if (this.stuckTimer > 1.2) {
          this.stuckTimer = 0;
          this.waypointIndex = (this.waypointIndex + 1) % PATROL_WAYPOINTS.length;
          if (this.state === GrannyState.INVESTIGATE) this.state = GrannyState.PATROL;
        }
      } else {
        this.stuckTimer = 0;
      }

      const desiredYaw = Math.atan2(_dir.x, _dir.z);
      let diff = desiredYaw - this.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.root.rotation.y += diff * Math.min(1, dt * 6.5);
    }

    const chasing = this.state === GrannyState.CHASE;
    const gaitRate = chasing ? 10.5 : 5.2;
    this.gaitTime += dt * gaitRate;

    if (this.isSpiderForm) {
      this.spBody.position.y = 0.72 + Math.sin(this.gaitTime * 2) * 0.06;
      this.spBody.rotation.z = Math.sin(this.gaitTime) * 0.07;
      for (const leg of this.legs) {
        const wave = Math.sin(this.gaitTime + leg.phaseOffset);
        const lift = Math.max(0, Math.cos(this.gaitTime + leg.phaseOffset));
        leg.hip.rotation.y = leg.baseYaw + wave * 0.34;
        leg.hip.rotation.z = leg.side * (-1.02 + lift * 0.28);
        leg.knee.rotation.z = leg.side * (-1.58 - lift * 0.2);
      }
    } else {
      const stride = Math.sin(this.gaitTime) * (chasing ? 0.42 : 0.22);
      this.bpLegL.rotation.x = stride;
      this.bpLegR.rotation.x = -stride;
      this.bpTorso.position.y = 0.92 + Math.abs(Math.sin(this.gaitTime)) * 0.04;
      this.bpTorso.rotation.x = chasing ? 0.22 : 0.06;
      this.bpTorso.rotation.z = Math.sin(this.gaitTime) * 0.05;
      if (this.doorOpenAnim > 0) {
        this.doorOpenAnim = Math.max(0, this.doorOpenAnim - dt);
        const reach = Math.sin((1 - this.doorOpenAnim / 0.72) * Math.PI);
        // Distinct Granny left-hand door-push animation!
        this.bpArmL.rotation.x = -1.55 * reach;
        this.bpArmL.rotation.z = -0.05;
      } else {
        this.bpArmL.rotation.x = (chasing ? -0.95 : -0.3) - stride * 0.5;
        this.bpArmL.rotation.z = -0.14;
      }
      this.bpArmR.rotation.x = (chasing ? -1.15 : -0.55) + stride * 0.35;
      this.bpHead.rotation.z = Math.sin(this.gaitTime * 0.5) * 0.1;
      this.bpJaw.rotation.x = chasing ? 0.42 + Math.sin(elapsed * 8) * 0.12 : 0.08;
    }

    this.scuttleStepTimer -= dt;
    if (this.scuttleStepTimer <= 0) {
      this.scuttleStepTimer = chasing ? 0.22 : 0.44;
      this.onScuttleStep?.(dist);
    }

    return dist;
  }

  dispose(): void {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.ownedTextures.forEach((t) => t.dispose());
  }
}
