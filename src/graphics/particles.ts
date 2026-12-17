import * as THREE from 'three';

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  active: boolean;
}

function createCloudPuffTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  // Overlapping soft lobes for an organic dust/smoke puff silhouette
  const lobes = [
    { x: 64, y: 64, r: 40, a: 0.34 },
    { x: 46, y: 58, r: 30, a: 0.28 },
    { x: 82, y: 60, r: 30, a: 0.28 },
    { x: 60, y: 46, r: 28, a: 0.25 },
    { x: 68, y: 80, r: 28, a: 0.22 }
  ];
  for (const l of lobes) {
    const grad = ctx.createRadialGradient(l.x, l.y, 2, l.x, l.y, l.r);
    grad.addColorStop(0, `rgba(240, 235, 225, ${l.a})`);
    grad.addColorStop(0.55, `rgba(220, 212, 198, ${l.a * 0.45})`);
    grad.addColorStop(1, 'rgba(200, 192, 178, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(l.x, l.y, l.r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class ParticleSystem {
  public group = new THREE.Group();

  // 1. Crisp Velocity-Aligned Titanium Sparks (LineSegments)
  private readonly maxSparks = 160;
  private sparkPool: Particle[] = [];
  private sparkPositions: Float32Array;
  private sparkColors: Float32Array;
  private sparkGeo: THREE.BufferGeometry;
  private sparkIdx = 0;

  // 2. Turbulent Dust / Tire Smoke / Wet Rooster-Tail Mist Plumes
  private readonly maxDust = 480;
  private dustPool: Particle[] = [];
  private dustPositions: Float32Array;
  private dustGeo: THREE.BufferGeometry;
  private dustMat: THREE.PointsMaterial;
  private dustIdx = 0;

  // 3. Kicked-Up Gravel Pebbles (InstancedMesh)
  private readonly maxPebbles = 90;
  private pebblePool: Particle[] = [];
  private pebbleMesh: THREE.InstancedMesh;
  private pebbleDummy = new THREE.Object3D();
  private pebbleIdx = 0;

  // 4. Dynamic Tire Skidmarks (InstancedMesh)
  private readonly maxSkids = 420;
  private skidMesh: THREE.InstancedMesh;
  private skidIdx = 0;
  private skidDummy = new THREE.Object3D();
  private lastSkidPos = new THREE.Vector3(0, -999, 0);

  // 5. 3D Falling Rain Streaks (Wet Weather)
  private readonly rainCount = 720;
  private activeRainCount = 720;
  private isMobile = false;
  private rainOffsets: Float32Array;
  private rainPositions: Float32Array;
  private rainGeo: THREE.BufferGeometry;
  private rainLines: THREE.LineSegments;

  constructor() {
    // 1. High-Definition Titanium Spark Streaks
    this.sparkPositions = new Float32Array(this.maxSparks * 2 * 3);
    this.sparkColors = new Float32Array(this.maxSparks * 2 * 3);
    for (let i = 0; i < this.maxSparks; i++) {
      this.sparkPool.push({ x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.3, active: false });
      this.sparkPositions[i * 6 + 1] = -999;
      this.sparkPositions[i * 6 + 4] = -999;
    }
    this.sparkGeo = new THREE.BufferGeometry();
    this.sparkGeo.setAttribute('position', new THREE.BufferAttribute(this.sparkPositions, 3));
    this.sparkGeo.setAttribute('color', new THREE.BufferAttribute(this.sparkColors, 3));

    const sparkMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const sparks = new THREE.LineSegments(this.sparkGeo, sparkMat);
    sparks.frustumCulled = false;
    this.group.add(sparks);

    // 2. Turbulent Dust / Tire Smoke Plumes
    this.dustPositions = new Float32Array(this.maxDust * 3);
    for (let i = 0; i < this.maxDust; i++) {
      this.dustPool.push({ x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.9, active: false });
      this.dustPositions[i * 3 + 1] = -999;
    }
    this.dustGeo = new THREE.BufferGeometry();
    this.dustGeo.setAttribute('position', new THREE.BufferAttribute(this.dustPositions, 3));

    this.dustMat = new THREE.PointsMaterial({
      size: 1.45,
      map: createCloudPuffTexture(),
      transparent: true,
      depthWrite: false,
      color: 0xd6cab6
    });
    const dust = new THREE.Points(this.dustGeo, this.dustMat);
    dust.frustumCulled = false;
    this.group.add(dust);

    // 3. Kicked-Up Fine Gravel Pebbles
    const pebbleGeo = new THREE.IcosahedronGeometry(0.019, 0);
    const pebbleMat = new THREE.MeshStandardMaterial({
      color: 0x6f6556,
      roughness: 0.95,
      metalness: 0.05
    });
    this.pebbleMesh = new THREE.InstancedMesh(pebbleGeo, pebbleMat, this.maxPebbles);
    this.pebbleMesh.frustumCulled = false;
    this.pebbleDummy.position.set(0, -999, 0);
    this.pebbleDummy.updateMatrix();
    for (let i = 0; i < this.maxPebbles; i++) {
      this.pebblePool.push({ x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.65, active: false });
      this.pebbleMesh.setMatrixAt(i, this.pebbleDummy.matrix);
    }
    this.pebbleMesh.instanceMatrix.needsUpdate = true;
    this.group.add(this.pebbleMesh);

    // 4. Dynamic Tire Skidmarks
    const skidGeo = new THREE.PlaneGeometry(0.36, 1.35);
    skidGeo.rotateX(-Math.PI / 2);
    const skidMat = new THREE.MeshBasicMaterial({
      color: 0x090a0c,
      transparent: true,
      opacity: 0.42,
      depthWrite: false
    });
    this.skidMesh = new THREE.InstancedMesh(skidGeo, skidMat, this.maxSkids);
    this.skidMesh.frustumCulled = false;
    this.skidDummy.position.set(0, -999, 0);
    this.skidDummy.updateMatrix();
    for (let i = 0; i < this.maxSkids; i++) {
      this.skidMesh.setMatrixAt(i, this.skidDummy.matrix);
    }
    this.skidMesh.instanceMatrix.needsUpdate = true;
    this.group.add(this.skidMesh);

    // 5. 3D Falling Rain Streaks
    this.rainOffsets = new Float32Array(this.rainCount * 3);
    this.rainPositions = new Float32Array(this.rainCount * 2 * 3);
    for (let i = 0; i < this.rainCount; i++) {
      this.rainOffsets[i * 3] = (Math.random() - 0.5) * 56;
      this.rainOffsets[i * 3 + 1] = Math.random() * 24;
      this.rainOffsets[i * 3 + 2] = (Math.random() - 0.5) * 56;
    }
    this.rainGeo = new THREE.BufferGeometry();
    this.rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    const rainMat = new THREE.LineBasicMaterial({
      color: 0xcbd5e1,
      transparent: true,
      opacity: 0.42,
      depthWrite: false
    });
    this.rainLines = new THREE.LineSegments(this.rainGeo, rainMat);
    this.rainLines.frustumCulled = false;
    this.rainLines.visible = false;
    this.group.add(this.rainLines);
  }

  public setMobileOptimization(enabled: boolean) {
    this.isMobile = enabled;
    this.activeRainCount = enabled ? 240 : this.rainCount;
    this.rainGeo.setDrawRange(0, this.activeRainCount * 2);
  }

  private spawnSpark(x: number, y: number, z: number, vx: number, vy: number, vz: number) {
    const p = this.sparkPool[this.sparkIdx];
    this.sparkIdx = (this.sparkIdx + 1) % this.maxSparks;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.life = 0;
    p.maxLife = 0.16 + Math.random() * 0.24;
    p.active = true;
  }

  private spawnDust(x: number, y: number, z: number, vx: number, vy: number, vz: number) {
    const p = this.dustPool[this.dustIdx];
    this.dustIdx = (this.dustIdx + 1) % this.maxDust;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.life = 0;
    p.maxLife = 0.55 + Math.random() * 0.55;
    p.active = true;
  }

  private spawnPebble(x: number, y: number, z: number, vx: number, vy: number, vz: number) {
    const p = this.pebblePool[this.pebbleIdx];
    this.pebbleIdx = (this.pebbleIdx + 1) % this.maxPebbles;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.life = 0;
    p.maxLife = 0.45 + Math.random() * 0.4;
    p.active = true;
  }

  /** Burst of bright sparks from the car's side/nose upon barrier collision */
  public emitImpactSparks(
    carPos: THREE.Vector3,
    heading: number,
    wallSide: number,
    intensity: number
  ) {
    const sinH = Math.sin(heading);
    const cosH = Math.cos(heading);
    const leftX = cosH;
    const leftZ = -sinH;
    const count = Math.round(12 + intensity * 22);
    // wallSide > 0 is right side of track (-leftX/-leftZ in car frame)
    const sideOffset = -wallSide * 0.95;

    for (let i = 0; i < count; i++) {
      const zOff = (Math.random() - 0.35) * 2.8;
      const sx = carPos.x + sinH * zOff + leftX * sideOffset;
      const sz = carPos.z + cosH * zOff + leftZ * sideOffset;
      const sy = carPos.y + 0.25 + Math.random() * 0.35;

      const sprayOut = wallSide * (3 + Math.random() * 7) * intensity;
      const kickBack = -(8 + Math.random() * 14);
      this.spawnSpark(
        sx,
        sy,
        sz,
        sinH * kickBack + leftX * sprayOut + (Math.random() - 0.5) * 4,
        2.5 + Math.random() * 5.5 * intensity,
        cosH * kickBack + leftZ * sprayOut + (Math.random() - 0.5) * 4
      );
    }
  }

  public update(
    dt: number,
    carPos: THREE.Vector3,
    heading: number,
    speedKmh: number,
    brake: number,
    steerAngle: number,
    lateralG: number,
    onCurb: boolean,
    offTrack: boolean,
    isWet = false
  ) {
    // 0. Update 3D falling rain around the car when wet
    this.rainLines.visible = isWet;
    if (isWet) {
      const rCount = this.activeRainCount;
      for (let i = 0; i < rCount; i++) {
        let oy = this.rainOffsets[i * 3 + 1] - 32 * dt;
        let ox = this.rainOffsets[i * 3] - 2.5 * dt;
        if (oy < 0) {
          oy += 24;
          ox = (Math.random() - 0.5) * 56;
          this.rainOffsets[i * 3 + 2] = (Math.random() - 0.5) * 56;
        }
        this.rainOffsets[i * 3] = ox;
        this.rainOffsets[i * 3 + 1] = oy;
        const px = carPos.x + ox;
        const py = carPos.y + oy;
        const pz = carPos.z + this.rainOffsets[i * 3 + 2];
        const b = i * 6;
        this.rainPositions[b] = px;
        this.rainPositions[b + 1] = py;
        this.rainPositions[b + 2] = pz;
        this.rainPositions[b + 3] = px + 0.14;
        this.rainPositions[b + 4] = py + 1.15;
        this.rainPositions[b + 5] = pz + 0.08;
      }
      (this.rainGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
    const sinH = Math.sin(heading);
    const cosH = Math.cos(heading);
    const leftX = cosH;
    const leftZ = -sinH;

    // 1. Emit crisp titanium sparks from rear floor (shifts to outer loaded floor edge when turning)
    const isCornerLoaded = Math.abs(lateralG) > 1.4 && speedKmh > 145;
    const sparkRate =
      (speedKmh > 235 ? 6 : 0) +
      (onCurb && speedKmh > 115 ? 4 : 0) +
      (isCornerLoaded ? 4 : 0);

    // Turning left (+steerAngle) loads the outer right side (-leftX/-leftZ)
    const steerBias = THREE.MathUtils.clamp(-steerAngle * 2.2, -0.65, 0.65);
    const centrifugalPush = THREE.MathUtils.clamp(-lateralG * 1.4, -7.5, 7.5);

    for (let i = 0; i < sparkRate; i++) {
      if (Math.random() < 0.8) {
        const latOffset = steerBias + (Math.random() - 0.5) * 0.36;
        const rearX = carPos.x - sinH * 1.9 + leftX * latOffset;
        const rearZ = carPos.z - cosH * 1.9 + leftZ * latOffset;
        const kickSpeed = 14 + Math.random() * 18;
        const spread = (Math.random() - 0.5) * 4.5 + centrifugalPush;
        this.spawnSpark(
          rearX,
          carPos.y + 0.08,
          rearZ,
          -sinH * kickSpeed + leftX * spread,
          1.4 + Math.random() * (isCornerLoaded ? 4.4 : 3.6),
          -cosH * kickSpeed + leftZ * spread
        );
      }
    }

    // 2. Emit billowing sand/gravel dust (off-track), fine wet spray mist + droplets, or tire smoke (braking)
    if (offTrack && speedKmh > 20) {
      this.dustMat.size = 1.45;
      this.dustMat.opacity = 0.78;
      this.dustMat.color.setHex(0xc8b99e);
      const speedRatio = Math.min(1.5, speedKmh / 140);
      for (const side of [-0.85, 0.85]) {
        const wx = carPos.x - sinH * 1.65 + leftX * side;
        const wz = carPos.z - cosH * 1.65 + leftZ * side;

        // Billowing sand plume thrown backward into wake
        for (let k = 0; k < 2; k++) {
          this.spawnDust(
            wx + (Math.random() - 0.5) * 0.35,
            carPos.y + 0.18,
            wz + (Math.random() - 0.5) * 0.35,
            -sinH * (5 + Math.random() * 6) * speedRatio + (Math.random() - 0.5) * 3.2,
            1.2 + Math.random() * 2.2 * speedRatio,
            -cosH * (5 + Math.random() * 6) * speedRatio + (Math.random() - 0.5) * 3.2
          );
        }

        // Kicked-up gravel pebbles
        if (Math.random() < 0.65) {
          this.spawnPebble(
            wx,
            carPos.y + 0.14,
            wz,
            -sinH * (6 + Math.random() * 8) + (Math.random() - 0.5) * 3.5,
            2.4 + Math.random() * 3.6,
            -cosH * (6 + Math.random() * 8) + (Math.random() - 0.5) * 3.5
          );
        }
      }
    } else if (isWet && speedKmh > 38) {
      // Continuous silky F1 rooster-tail mist plume (reduced overdraw on mobile GPUs)
      const sprayRatio = Math.min(1.5, speedKmh / 190);
      this.dustMat.size = this.isMobile ? 3.2 : 4.6;
      this.dustMat.opacity = this.isMobile ? 0.14 : 0.095;
      this.dustMat.color.setHex(0xe2e8f0);

      // Center diffuser + rear wheel cone expanding backward & upward
      const plumeCount = this.isMobile
        ? Math.min(2, 1 + Math.floor(speedKmh / 140))
        : Math.min(6, 2 + Math.floor(speedKmh / 55));
      for (let k = 0; k < plumeCount; k++) {
        const spread = (Math.random() - 0.5) * 1.9;
        const backDist = 1.85 + Math.random() * 1.2;
        const wx = carPos.x - sinH * backDist + leftX * spread;
        const wz = carPos.z - cosH * backDist + leftZ * spread;
        const p = this.dustPool[this.dustIdx];
        this.dustIdx = (this.dustIdx + 1) % this.maxDust;
        p.x = wx;
        p.y = carPos.y + 0.42 + Math.random() * 0.45;
        p.z = wz;
        p.vx = -sinH * (4 + Math.random() * 5) * sprayRatio + leftX * spread * 0.85;
        p.vy = 1.3 + Math.random() * 2.1 * sprayRatio;
        p.vz = -cosH * (4 + Math.random() * 5) * sprayRatio + leftZ * spread * 0.85;
        p.life = 0;
        p.maxLife = this.isMobile ? 0.72 + Math.random() * 0.3 : 1.15 + Math.random() * 0.65;
        p.active = true;
      }

      // Subtle front-wheel mist swept past sidepods (desktop only to save mobile fill-rate)
      if (!this.isMobile) {
        for (const side of [-0.92, 0.92]) {
          if (Math.random() < 0.65) {
            const fx = carPos.x + sinH * 1.35 + leftX * side;
            const fz = carPos.z + cosH * 1.35 + leftZ * side;
            const p = this.dustPool[this.dustIdx];
            this.dustIdx = (this.dustIdx + 1) % this.maxDust;
            p.x = fx;
            p.y = carPos.y + 0.32;
            p.z = fz;
            p.vx = -sinH * (3.5 + Math.random() * 3) * sprayRatio + leftX * side * 1.5;
            p.vy = 0.8 + Math.random() * 1.2 * sprayRatio;
            p.vz = -cosH * (3.5 + Math.random() * 3) * sprayRatio + leftZ * side * 1.5;
            p.life = 0;
            p.maxLife = 0.75 + Math.random() * 0.35;
            p.active = true;
          }
        }
      }
    } else if (brake > 0.65 && speedKmh > 95) {
      this.dustMat.size = 1.45;
      this.dustMat.opacity = 0.68;
      this.dustMat.color.setHex(0xe2e8f0);
      for (const side of [-0.84, 0.84]) {
        if (Math.random() < 0.6) {
          const wx = carPos.x + sinH * 1.65 + leftX * side;
          const wz = carPos.z + cosH * 1.65 + leftZ * side;
          this.spawnDust(
            wx,
            carPos.y + 0.15,
            wz,
            -sinH * 2.5 + (Math.random() - 0.5) * 1.8,
            0.7 + Math.random() * 1.2,
            -cosH * 2.5 + (Math.random() - 0.5) * 1.8
          );
        }
      }
    }

    // 3. Stamp dynamic tire skidmarks under heavy braking or high-G cornering
    if (
      !offTrack &&
      speedKmh > 75 &&
      (brake > 0.6 || Math.abs(lateralG) > 2.35) &&
      carPos.distanceToSquared(this.lastSkidPos) > 0.9
    ) {
      this.lastSkidPos.copy(carPos);
      for (const side of [-0.84, 0.84]) {
        const wx = carPos.x - sinH * 1.55 + leftX * side;
        const wz = carPos.z - cosH * 1.55 + leftZ * side;
        this.skidDummy.position.set(wx, carPos.y + 0.022, wz);
        this.skidDummy.rotation.set(0, heading, 0);
        this.skidDummy.updateMatrix();
        this.skidMesh.setMatrixAt(this.skidIdx, this.skidDummy.matrix);
        this.skidIdx = (this.skidIdx + 1) % this.maxSkids;
      }
      this.skidMesh.instanceMatrix.needsUpdate = true;
    }

    // Step Crisp Spark Streaks
    for (let i = 0; i < this.maxSparks; i++) {
      const p = this.sparkPool[i];
      const base = i * 6;
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        this.sparkPositions[base + 1] = -999;
        this.sparkPositions[base + 4] = -999;
        continue;
      }
      p.vy -= 15.0 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < carPos.y + 0.02) {
        p.y = carPos.y + 0.02;
        p.vy = Math.abs(p.vy) * 0.45;
      }

      const fade = 1 - p.life / p.maxLife;
      const streakTime = 0.026;

      // Head vertex (bright white-gold core)
      this.sparkPositions[base] = p.x;
      this.sparkPositions[base + 1] = p.y;
      this.sparkPositions[base + 2] = p.z;
      this.sparkColors[base] = 1.0 * fade;
      this.sparkColors[base + 1] = 0.92 * fade;
      this.sparkColors[base + 2] = 0.58 * fade;

      // Tail vertex (trailing orange-amber glow)
      this.sparkPositions[base + 3] = p.x - p.vx * streakTime;
      this.sparkPositions[base + 4] = p.y - p.vy * streakTime;
      this.sparkPositions[base + 5] = p.z - p.vz * streakTime;
      this.sparkColors[base + 3] = 1.0 * fade;
      this.sparkColors[base + 4] = 0.34 * fade;
      this.sparkColors[base + 5] = 0.03 * fade;
    }
    this.sparkGeo.attributes.position.needsUpdate = true;
    this.sparkGeo.attributes.color.needsUpdate = true;

    // Step Dust / Smoke with air drag & upward wake drift
    const dustDrag = Math.exp(-2.6 * dt);
    for (let i = 0; i < this.maxDust; i++) {
      const p = this.dustPool[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        this.dustPositions[i * 3 + 1] = -999;
        continue;
      }
      p.vx *= dustDrag;
      p.vz *= dustDrag;
      p.vy = p.vy * dustDrag + 0.45 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      this.dustPositions[i * 3] = p.x;
      this.dustPositions[i * 3 + 1] = p.y;
      this.dustPositions[i * 3 + 2] = p.z;
    }
    this.dustGeo.attributes.position.needsUpdate = true;

    // Step Gravel Pebbles
    let pebbleChanged = false;
    for (let i = 0; i < this.maxPebbles; i++) {
      const p = this.pebblePool[i];
      if (!p.active) continue;
      pebbleChanged = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        this.pebbleDummy.position.set(0, -999, 0);
        this.pebbleDummy.updateMatrix();
        this.pebbleMesh.setMatrixAt(i, this.pebbleDummy.matrix);
        continue;
      }
      p.vy -= 14.5 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < carPos.y + 0.02) {
        p.y = carPos.y + 0.02;
        p.vy = Math.abs(p.vy) * 0.35;
      }
      this.pebbleDummy.position.set(p.x, p.y, p.z);
      this.pebbleDummy.rotation.set(p.life * 8, p.life * 6, 0);
      this.pebbleDummy.updateMatrix();
      this.pebbleMesh.setMatrixAt(i, this.pebbleDummy.matrix);
    }
    if (pebbleChanged) {
      this.pebbleMesh.instanceMatrix.needsUpdate = true;
    }
  }
}
