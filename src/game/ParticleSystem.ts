import * as THREE from 'three';

interface BurstParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
}

export class ParticleSystem {
  readonly group = new THREE.Group();
  private dustPoints: THREE.Points;
  private dustPositions: Float32Array;
  private dustSpeeds: Float32Array;

  private emberPoints: THREE.Points;
  private emberPositions: Float32Array;
  private emberSeeds: Float32Array;

  private dripPoints: THREE.Points;
  private dripPositions: Float32Array;

  private bloodPoints: THREE.Points;
  private bloodPositions: Float32Array;
  private bloodParticles: BurstParticle[] = [];
  private maxBlood = 64;

  private sparkPoints: THREE.Points;
  private sparkPositions: Float32Array;
  private sparkParticles: BurstParticle[] = [];
  private maxSparks = 32;

  private sprayPoints: THREE.Points;
  private sprayPositions: Float32Array;
  private sprayParticles: BurstParticle[] = [];
  private maxSpray = 48;
  private sprayMat: THREE.PointsMaterial;

  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];

  constructor(dustSprite: THREE.Texture) {
    // 1. Atmospheric dust motes throughout the grand mansion
    const dustCount = 320;
    this.dustPositions = new Float32Array(dustCount * 3);
    this.dustSpeeds = new Float32Array(dustCount);
    for (let i = 0; i < dustCount; i++) {
      this.dustPositions[i * 3] = (Math.random() - 0.5) * 32;
      this.dustPositions[i * 3 + 1] = 0.25 + Math.random() * 4.4;
      this.dustPositions[i * 3 + 2] = -36 + Math.random() * 48;
      this.dustSpeeds[i] = 0.08 + Math.random() * 0.16;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(this.dustPositions, 3));
    const dustMat = new THREE.PointsMaterial({
      map: dustSprite,
      color: 0xd9cbb0,
      size: 0.095,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.dustPoints = new THREE.Points(dustGeo, dustMat);
    this.dustPoints.frustumCulled = false;
    this.group.add(this.dustPoints);
    this.geometries.push(dustGeo);
    this.materials.push(dustMat);

    // 2. Ethereal teal spirit embers rising around Underground Ritual Altar
    const emberCount = 65;
    this.emberPositions = new Float32Array(emberCount * 3);
    this.emberSeeds = new Float32Array(emberCount);
    for (let i = 0; i < emberCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = 0.5 + Math.random() * 3.0;
      this.emberPositions[i * 3] = Math.cos(ang) * rad;
      this.emberPositions[i * 3 + 1] = 0.3 + Math.random() * 4.2;
      this.emberPositions[i * 3 + 2] = -31.2 + Math.sin(ang) * rad;
      this.emberSeeds[i] = Math.random() * Math.PI * 2;
    }
    const emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute('position', new THREE.BufferAttribute(this.emberPositions, 3));
    const emberMat = new THREE.PointsMaterial({
      map: dustSprite,
      color: 0x5ef5de,
      size: 0.13,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.emberPoints = new THREE.Points(emberGeo, emberMat);
    this.emberPoints.frustumCulled = false;
    this.group.add(this.emberPoints);
    this.geometries.push(emberGeo);
    this.materials.push(emberMat);

    // 3. Sewer dripping water droplets
    const dripCount = 22;
    this.dripPositions = new Float32Array(dripCount * 3);
    for (let i = 0; i < dripCount; i++) {
      this.dripPositions[i * 3] = (Math.random() - 0.5) * 4.6;
      this.dripPositions[i * 3 + 1] = Math.random() * 4.2;
      this.dripPositions[i * 3 + 2] = -12.8 - Math.random() * 11.0;
    }
    const dripGeo = new THREE.BufferGeometry();
    dripGeo.setAttribute('position', new THREE.BufferAttribute(this.dripPositions, 3));
    const dripMat = new THREE.PointsMaterial({
      color: 0x99b8c2,
      size: 0.055,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    this.dripPoints = new THREE.Points(dripGeo, dripMat);
    this.dripPoints.frustumCulled = false;
    this.group.add(this.dripPoints);
    this.geometries.push(dripGeo);
    this.materials.push(dripMat);

    // 4. Blood splatter burst pool
    this.bloodPositions = new Float32Array(this.maxBlood * 3);
    this.bloodPositions.fill(-999);
    const bloodGeo = new THREE.BufferGeometry();
    bloodGeo.setAttribute('position', new THREE.BufferAttribute(this.bloodPositions, 3));
    const bloodMat = new THREE.PointsMaterial({
      map: dustSprite,
      color: 0x8f0d0d,
      size: 0.16,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    this.bloodPoints = new THREE.Points(bloodGeo, bloodMat);
    this.bloodPoints.frustumCulled = false;
    this.group.add(this.bloodPoints);
    this.geometries.push(bloodGeo);
    this.materials.push(bloodMat);

    // 5. Electric spark pool (fuse box & shotgun impact)
    this.sparkPositions = new Float32Array(this.maxSparks * 3);
    this.sparkPositions.fill(-999);
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(this.sparkPositions, 3));
    const sparkMat = new THREE.PointsMaterial({
      map: dustSprite,
      color: 0xffd27a,
      size: 0.12,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.sparkPoints = new THREE.Points(sparkGeo, sparkMat);
    this.sparkPoints.frustumCulled = false;
    this.group.add(this.sparkPoints);
    this.geometries.push(sparkGeo);
    this.materials.push(sparkMat);

    // 6. Pepper spray / muzzle smoke puff pool (uses real Remote.png puff sprite once loaded)
    this.sprayPositions = new Float32Array(this.maxSpray * 3);
    this.sprayPositions.fill(-999);
    const sprayGeo = new THREE.BufferGeometry();
    sprayGeo.setAttribute('position', new THREE.BufferAttribute(this.sprayPositions, 3));
    this.sprayMat = new THREE.PointsMaterial({
      map: dustSprite,
      color: 0xe6e0b8,
      size: 0.58,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    this.sprayPoints = new THREE.Points(sprayGeo, this.sprayMat);
    this.sprayPoints.frustumCulled = false;
    this.group.add(this.sprayPoints);
    this.geometries.push(sprayGeo);
    this.materials.push(this.sprayMat);
  }

  setSmokeSprite(tex: THREE.Texture): void {
    this.sprayMat.map = tex;
    this.sprayMat.needsUpdate = true;
  }

  spawnBloodBurst(origin: THREE.Vector3, count = 26): void {
    for (let i = 0; i < count; i++) {
      if (this.bloodParticles.length >= this.maxBlood) {
        this.bloodParticles.shift();
      }
      const speed = 1.6 + Math.random() * 3.8;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.65;
      this.bloodParticles.push({
        x: origin.x + (Math.random() - 0.5) * 0.18,
        y: origin.y + (Math.random() - 0.5) * 0.25,
        z: origin.z + (Math.random() - 0.5) * 0.18,
        vx: Math.sin(phi) * Math.cos(theta) * speed,
        vy: Math.cos(phi) * speed * 0.8 + 0.8,
        vz: Math.sin(phi) * Math.sin(theta) * speed,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.5,
        size: 0.14,
      });
    }
  }

  spawnSparks(origin: THREE.Vector3, count = 14): void {
    for (let i = 0; i < count; i++) {
      if (this.sparkParticles.length >= this.maxSparks) {
        this.sparkParticles.shift();
      }
      const speed = 1.5 + Math.random() * 4.2;
      this.sparkParticles.push({
        x: origin.x,
        y: origin.y,
        z: origin.z,
        vx: (Math.random() - 0.5) * speed,
        vy: 0.5 + Math.random() * speed * 0.7,
        vz: (Math.random() - 0.5) * speed,
        life: 0,
        maxLife: 0.25 + Math.random() * 0.35,
        size: 0.1,
      });
    }
  }

  spawnSprayCloud(origin: THREE.Vector3, dir: THREE.Vector3, count = 22): void {
    for (let i = 0; i < count; i++) {
      if (this.sprayParticles.length >= this.maxSpray) {
        this.sprayParticles.shift();
      }
      const speed = 2.6 + Math.random() * 3.8;
      this.sprayParticles.push({
        x: origin.x + (Math.random() - 0.5) * 0.2,
        y: origin.y + (Math.random() - 0.5) * 0.18,
        z: origin.z + (Math.random() - 0.5) * 0.2,
        vx: dir.x * speed + (Math.random() - 0.5) * 1.4,
        vy: dir.y * speed * 0.6 + (Math.random() - 0.3) * 0.8,
        vz: dir.z * speed + (Math.random() - 0.5) * 1.4,
        life: 0,
        maxLife: 0.85 + Math.random() * 0.9,
        size: 0.58,
      });
    }
  }

  update(dt: number, elapsed: number): void {
    // Dust drift
    for (let i = 0; i < this.dustSpeeds.length; i++) {
      const idx = i * 3;
      this.dustPositions[idx] += Math.sin(elapsed * 0.3 + i) * 0.018 * dt;
      this.dustPositions[idx + 1] += this.dustSpeeds[i] * dt * 0.32;
      if (this.dustPositions[idx + 1] > 4.6) {
        this.dustPositions[idx + 1] = 0.2;
      }
    }
    this.dustPoints.geometry.attributes.position.needsUpdate = true;

    // Spirit embers orbit upward
    for (let i = 0; i < this.emberSeeds.length; i++) {
      const idx = i * 3;
      const s = this.emberSeeds[i];
      this.emberPositions[idx + 1] += (0.34 + (s % 0.25)) * dt;
      this.emberPositions[idx] += Math.sin(elapsed * 1.1 + s) * 0.14 * dt;
      this.emberPositions[idx + 2] += Math.cos(elapsed * 0.9 + s) * 0.14 * dt;
      if (this.emberPositions[idx + 1] > 4.8) {
        const ang = Math.random() * Math.PI * 2;
        const rad = 0.5 + Math.random() * 2.5;
        this.emberPositions[idx] = Math.cos(ang) * rad;
        this.emberPositions[idx + 1] = 0.25;
        this.emberPositions[idx + 2] = -31.2 + Math.sin(ang) * rad;
      }
    }
    this.emberPoints.geometry.attributes.position.needsUpdate = true;

    // Sewer water drips
    for (let i = 0; i < this.dripPositions.length / 3; i++) {
      const idx = i * 3;
      this.dripPositions[idx + 1] -= 4.8 * dt;
      if (this.dripPositions[idx + 1] < 0.05) {
        this.dripPositions[idx + 1] = 4.2;
      }
    }
    this.dripPoints.geometry.attributes.position.needsUpdate = true;

    // Blood splatter physics
    for (let i = this.bloodParticles.length - 1; i >= 0; i--) {
      const p = this.bloodParticles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.bloodParticles.splice(i, 1);
        continue;
      }
      p.vy -= 9.5 * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.03, p.y + p.vy * dt);
      p.z += p.vz * dt;
    }
    for (let i = 0; i < this.maxBlood; i++) {
      const idx = i * 3;
      if (i < this.bloodParticles.length) {
        this.bloodPositions[idx] = this.bloodParticles[i].x;
        this.bloodPositions[idx + 1] = this.bloodParticles[i].y;
        this.bloodPositions[idx + 2] = this.bloodParticles[i].z;
      } else {
        this.bloodPositions[idx + 1] = -999;
      }
    }
    this.bloodPoints.geometry.attributes.position.needsUpdate = true;

    // Spark physics
    for (let i = this.sparkParticles.length - 1; i >= 0; i--) {
      const p = this.sparkParticles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.sparkParticles.splice(i, 1);
        continue;
      }
      p.vy -= 7.2 * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.05, p.y + p.vy * dt);
      p.z += p.vz * dt;
    }
    for (let i = 0; i < this.maxSparks; i++) {
      const idx = i * 3;
      if (i < this.sparkParticles.length) {
        this.sparkPositions[idx] = this.sparkParticles[i].x;
        this.sparkPositions[idx + 1] = this.sparkParticles[i].y;
        this.sparkPositions[idx + 2] = this.sparkParticles[i].z;
      } else {
        this.sparkPositions[idx + 1] = -999;
      }
    }
    this.sparkPoints.geometry.attributes.position.needsUpdate = true;

    // Pepper spray mist / smoke puff drift
    for (let i = this.sprayParticles.length - 1; i >= 0; i--) {
      const p = this.sprayParticles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.sprayParticles.splice(i, 1);
        continue;
      }
      p.vx *= 0.94;
      p.vy = p.vy * 0.94 + 0.18 * dt;
      p.vz *= 0.94;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
    }
    for (let i = 0; i < this.maxSpray; i++) {
      const idx = i * 3;
      if (i < this.sprayParticles.length) {
        this.sprayPositions[idx] = this.sprayParticles[i].x;
        this.sprayPositions[idx + 1] = this.sprayParticles[i].y;
        this.sprayPositions[idx + 2] = this.sprayParticles[i].z;
      } else {
        this.sprayPositions[idx + 1] = -999;
      }
    }
    this.sprayPoints.geometry.attributes.position.needsUpdate = true;
  }

  dispose(): void {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
  }
}
