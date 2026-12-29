import * as THREE from 'three';
import { PBRTextureLibrary } from '../graphics/ProceduralPBR';

/**
 * First-person composite Shotgun + Tactical Flashlight viewmodel mounted to the camera.
 */
export class ViewModel {
  readonly root = new THREE.Group();
  private gunGroup = new THREE.Group();
  private pumpMesh: THREE.Mesh;
  private muzzleLight: THREE.PointLight;
  private muzzleFlashMesh: THREE.Mesh;
  private flashlight: THREE.SpotLight;
  private flashlightTarget = new THREE.Object3D();
  private volCone: THREE.Mesh;

  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];

  private recoil = 0;
  private flashTimer = 0;
  private pumpAnim = 0;
  private handAnim = 0;
  private handGroup = new THREE.Group();
  private bobTime = 0;
  private swayX = 0;
  private swayY = 0;
  private flashlightOn = true;
  private steelMat: THREE.MeshStandardMaterial;
  private walnutMat: THREE.MeshStandardMaterial;

  constructor(pbr: PBRTextureLibrary) {
    this.root.name = 'FirstPersonViewModel';

    this.steelMat = new THREE.MeshStandardMaterial({
      map: pbr.bluedSteel.map,
      normalMap: pbr.bluedSteel.normalMap,
      roughnessMap: pbr.bluedSteel.roughnessMap,
      roughness: 0.36,
      metalness: 0.88,
    });

    this.walnutMat = new THREE.MeshStandardMaterial({
      map: pbr.walnutStock.map,
      normalMap: pbr.walnutStock.normalMap,
      roughnessMap: pbr.walnutStock.roughnessMap,
      roughness: 0.56,
      metalness: 0.08,
    });

    const steelMat = this.steelMat;
    const walnutMat = this.walnutMat;

    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xc29842,
      roughness: 0.3,
      metalness: 0.9,
    });

    const shellMat = new THREE.MeshStandardMaterial({
      color: 0x99201c,
      roughness: 0.48,
      metalness: 0.1,
    });

    this.materials.push(steelMat, walnutMat, brassMat, shellMat);

    // Position shotgun bottom-right of camera view
    this.gunGroup.position.set(0.24, -0.22, -0.34);
    this.root.add(this.gunGroup);

    // Receiver body
    const recGeo = new THREE.BoxGeometry(0.056, 0.072, 0.24);
    const receiver = new THREE.Mesh(recGeo, steelMat);
    this.gunGroup.add(receiver);

    // Walnut stock trailing backward
    const stockGeo = new THREE.BoxGeometry(0.05, 0.088, 0.28);
    const stock = new THREE.Mesh(stockGeo, walnutMat);
    stock.position.set(0, -0.028, 0.23);
    stock.rotation.x = 0.16;
    this.gunGroup.add(stock);

    // Main barrel (upper)
    const barrelGeo = new THREE.CylinderGeometry(0.017, 0.018, 0.52, 12);
    barrelGeo.rotateX(Math.PI / 2);
    const barrel = new THREE.Mesh(barrelGeo, steelMat);
    barrel.position.set(0, 0.018, -0.34);
    this.gunGroup.add(barrel);

    // Magazine tube (lower)
    const magGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.44, 10);
    magGeo.rotateX(Math.PI / 2);
    const mag = new THREE.Mesh(magGeo, steelMat);
    mag.position.set(0, -0.016, -0.3);
    this.gunGroup.add(mag);

    // Ribbed walnut pump forend (slides on rack animation!)
    const pumpGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.19, 10);
    pumpGeo.rotateX(Math.PI / 2);
    this.pumpMesh = new THREE.Mesh(pumpGeo, walnutMat);
    this.pumpMesh.position.set(0, -0.018, -0.26);
    this.gunGroup.add(this.pumpMesh);

    // Brass bead front sight
    const sightGeo = new THREE.SphereGeometry(0.006, 8, 8);
    const sight = new THREE.Mesh(sightGeo, brassMat);
    sight.position.set(0, 0.039, -0.58);
    this.gunGroup.add(sight);

    // Side saddle spare red shells (detail read)
    const shGeo = new THREE.CylinderGeometry(0.009, 0.009, 0.056, 8);
    shGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < 3; i++) {
      const sh = new THREE.Mesh(shGeo, shellMat);
      sh.position.set(-0.034, -0.005, -0.04 + i * 0.042);
      this.gunGroup.add(sh);
    }

    // Muzzle flash sprite + dynamic blast light
    const flashGeo = new THREE.ConeGeometry(0.11, 0.28, 7);
    flashGeo.rotateX(-Math.PI / 2);
    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xffd27a,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.muzzleFlashMesh = new THREE.Mesh(flashGeo, flashMat);
    this.muzzleFlashMesh.position.set(0, 0.018, -0.68);
    this.gunGroup.add(this.muzzleFlashMesh);

    this.muzzleLight = new THREE.PointLight(0xffb85c, 0, 12, 2);
    this.muzzleLight.position.set(0, 0.04, -0.72);
    this.gunGroup.add(this.muzzleLight);

    this.geometries.push(recGeo, stockGeo, barrelGeo, magGeo, pumpGeo, sightGeo, shGeo, flashGeo);
    this.materials.push(flashMat);

    // Tactical mounted flashlight SpotLight (casts long moody cone across the grand mansion!)
    this.flashlight = new THREE.SpotLight(0xfff1d4, 24.0, 32, Math.PI * 0.24, 0.58, 1.35);
    this.flashlight.position.set(0.08, -0.06, -0.18);
    this.flashlightTarget.position.set(0, -0.04, -8);
    this.root.add(this.flashlight);
    this.root.add(this.flashlightTarget);
    this.flashlight.target = this.flashlightTarget;

    // Subtle volumetric beam haze cone
    const coneGeo = new THREE.ConeGeometry(1.1, 4.4, 18, 1, true);
    coneGeo.translate(0, -2.2, 0);
    coneGeo.rotateX(Math.PI / 2);
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xffe9c2,
      transparent: true,
      opacity: 0.022,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.volCone = new THREE.Mesh(coneGeo, coneMat);
    this.volCone.position.set(0.14, -0.12, -0.45);
    this.root.add(this.volCone);
    this.geometries.push(coneGeo);
    this.materials.push(coneMat);

    // First-person articulated Player Hand (reaches forward & twists to open doors / grab items!)
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xd0a990,
      roughness: 0.72,
      metalness: 0.04,
    });
    const sleeveMat = new THREE.MeshStandardMaterial({
      color: 0x26292e,
      roughness: 0.92,
      metalness: 0.04,
    });
    this.materials.push(skinMat, sleeveMat);

    this.handGroup.position.set(-0.28, -0.42, -0.32);
    this.handGroup.visible = false;
    this.root.add(this.handGroup);

    const forearmGeo = new THREE.CylinderGeometry(0.036, 0.044, 0.28, 10);
    forearmGeo.rotateX(Math.PI / 2);
    const forearm = new THREE.Mesh(forearmGeo, sleeveMat);
    forearm.position.set(0, 0, 0.14);
    this.handGroup.add(forearm);

    const palmGeo = new THREE.BoxGeometry(0.088, 0.028, 0.095);
    const palm = new THREE.Mesh(palmGeo, skinMat);
    palm.position.set(0, 0.008, -0.025);
    this.handGroup.add(palm);

    const fingerGeo = new THREE.CylinderGeometry(0.009, 0.011, 0.068, 7);
    fingerGeo.rotateX(Math.PI / 2);
    [-0.032, -0.011, 0.011, 0.032].forEach((fx, i) => {
      const len = i === 1 || i === 2 ? 1.08 : i === 0 ? 0.86 : 0.94;
      const f = new THREE.Mesh(fingerGeo, skinMat);
      f.scale.set(1, 1, len);
      f.position.set(fx, 0.006, -0.095 - (len - 0.9) * 0.02);
      f.rotation.x = 0.24;
      this.handGroup.add(f);
    });
    const thumb = new THREE.Mesh(fingerGeo, skinMat);
    thumb.scale.set(1.1, 1.1, 0.78);
    thumb.position.set(0.052, 0.01, -0.035);
    thumb.rotation.set(0.18, -0.68, 0);
    this.handGroup.add(thumb);
    this.geometries.push(forearmGeo, palmGeo, fingerGeo);
  }

  setVisible(v: boolean): void {
    this.gunGroup.visible = v;
  }

  setFlashlight(on: boolean): void {
    this.flashlightOn = on;
    this.flashlight.visible = on;
    this.volCone.visible = on;
  }

  applyRealTextures(
    shotgunBarrel?: { map: THREE.Texture; normalMap?: THREE.CanvasTexture },
    shotgunWood?: { map: THREE.Texture; normalMap?: THREE.CanvasTexture },
    flashlightCookie?: THREE.Texture,
  ): void {
    if (shotgunBarrel) {
      this.steelMat.color.setHex(0xc8ccc8);
      this.steelMat.map = shotgunBarrel.map;
      if (shotgunBarrel.normalMap) this.steelMat.normalMap = shotgunBarrel.normalMap;
      this.steelMat.roughness = 0.42;
      this.steelMat.metalness = 0.82;
      this.steelMat.needsUpdate = true;
    }
    if (shotgunWood) {
      this.walnutMat.color.setHex(0xb8a896);
      this.walnutMat.map = shotgunWood.map;
      if (shotgunWood.normalMap) this.walnutMat.normalMap = shotgunWood.normalMap;
      this.walnutMat.roughness = 0.62;
      this.walnutMat.needsUpdate = true;
    }
    if (flashlightCookie) {
      this.flashlight.map = flashlightCookie;
    }
  }

  triggerFire(): void {
    this.recoil = 1.0;
    this.flashTimer = 0.085;
    this.pumpAnim = 0.58;
    this.muzzleLight.intensity = 16;
    (this.muzzleFlashMesh.material as THREE.MeshBasicMaterial).opacity = 0.92;
    this.muzzleFlashMesh.rotation.z = Math.random() * Math.PI;
  }

  triggerHandOpen(): void {
    this.handAnim = 0.62;
    this.handGroup.visible = true;
  }

  addLookSway(dx: number, dy: number): void {
    this.swayX = THREE.MathUtils.clamp(this.swayX - dx * 0.00045, -0.035, 0.035);
    this.swayY = THREE.MathUtils.clamp(this.swayY + dy * 0.00045, -0.03, 0.03);
  }

  update(
    dt: number,
    elapsed: number,
    moving: boolean,
    sprinting: boolean,
    crouching: boolean,
    grannyDist: number,
  ): void {
    // Recoil & muzzle flash decay
    this.recoil = Math.max(0, this.recoil - dt * 5.2);
    if (this.flashTimer > 0) {
      this.flashTimer -= dt;
      if (this.flashTimer <= 0) {
        this.muzzleLight.intensity = 0;
        (this.muzzleFlashMesh.material as THREE.MeshBasicMaterial).opacity = 0;
      }
    }

    // Pump rack slide animation
    if (this.pumpAnim > 0) {
      this.pumpAnim = Math.max(0, this.pumpAnim - dt);
      const t = 1 - this.pumpAnim / 0.58;
      const pull = t < 0.45 ? Math.sin((t / 0.45) * Math.PI) : 0;
      this.pumpMesh.position.z = -0.26 + pull * 0.085;
    } else {
      this.pumpMesh.position.z = -0.26;
    }

    // Walk / sprint bob
    const freq = moving ? (sprinting ? 12.5 : 7.8) : 1.7;
    this.bobTime += dt * freq;
    const bobAmt = moving ? (sprinting ? 0.018 : 0.01) : 0.0025;
    const bobX = Math.cos(this.bobTime * 0.5) * bobAmt;
    const bobY = Math.sin(this.bobTime) * bobAmt;

    this.swayX = THREE.MathUtils.damp(this.swayX, 0, 8, dt);
    this.swayY = THREE.MathUtils.damp(this.swayY, 0, 8, dt);

    const sprintDrop = sprinting ? -0.045 : 0;
    const crouchShift = crouching ? -0.02 : 0;
    this.gunGroup.position.set(
      0.24 + bobX + this.swayX,
      -0.22 + bobY + this.swayY + sprintDrop + crouchShift,
      -0.34 + this.recoil * 0.11,
    );
    this.gunGroup.rotation.set(
      this.recoil * 0.28 + (sprinting ? -0.2 : 0),
      this.swayX * 1.4,
      (sprinting ? 0.24 : 0) - this.swayX * 0.8,
    );

    // Player Hand open/reach/push animation for doors & item pickups
    if (this.handAnim > 0) {
      this.handAnim = Math.max(0, this.handAnim - dt);
      const p = 1 - this.handAnim / 0.62;
      const reach = Math.sin(p * Math.PI);
      const twist = p > 0.25 && p < 0.72 ? Math.sin(((p - 0.25) / 0.47) * Math.PI) : 0;
      this.handGroup.position.set(
        -0.22 + reach * 0.19,
        -0.38 + reach * 0.26,
        -0.28 - reach * 0.29,
      );
      this.handGroup.rotation.set(-0.22 + reach * 0.48, -0.18 + twist * 0.28, twist * -0.58);
      if (this.handAnim <= 0) {
        this.handGroup.visible = false;
      }
    }

    // Subtle horror flashlight flicker when Granny draws very close
    if (this.flashlightOn) {
      const scareFlicker =
        grannyDist < 6.5 && Math.sin(elapsed * 37) * Math.cos(elapsed * 23) > 0.72 ? 0.3 : 1.0;
      this.flashlight.intensity = 15.5 * scareFlicker;
      (this.volCone.material as THREE.MeshBasicMaterial).opacity = 0.022 * scareFlicker;
    }
  }

  dispose(): void {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
  }
}
