import * as THREE from 'three';
import type { TrackData } from '../graphics/track';
import type { AiDifficulty, TeamPreset } from '../types';

export interface AiRacerConfig {
  team: TeamPreset;
  difficulty: AiDifficulty;
  paceOffset: number; // e.g., -0.04 .. +0.04
  baseLaneOffset: number; // natural preferred lateral offset
  brakingLookAhead: number; // 20..34 samples (late braker vs smooth)
  apexStyle: number; // -1 (inside apex hugger) .. +1 (wide sweeping line)
  gridSlot: number;
  totalLaps: number;
  isWet: boolean;
}

export interface RaceParticipantState {
  id: string;
  name: string;
  cssColor: string;
  isPlayer: boolean;
  position: THREE.Vector3;
  heading: number;
  speedMs: number;
  lateralVel: number;
  lap: number;
  progress: number; // 0..1
  totalDistance: number;
  finished: boolean;
  finishTimeMs: number | null;
  bestLapMs: number | null;
}

export class AiRacer {
  public readonly id: string;
  public readonly team: TeamPreset;
  public position = new THREE.Vector3();
  public heading = 0;
  public speedMs = 0;
  public lateralVel = 0;
  public steerAngle = 0;
  public lap = 1;
  public progress = 0;
  public totalDistance = 0;
  public finished = false;
  public finishTimeMs: number | null = null;
  public bestLapMs: number | null = null;

  private track: TrackData;
  private sampleIdx = 0;
  private prevProgress = 0.99;
  private lateralOffset = 0;
  private targetLateralOffset = 0;
  private difficulty: AiDifficulty;
  private paceOffset: number;
  private baseLaneOffset: number;
  private brakingLookAhead: number;
  private apexStyle: number;
  private totalLaps: number;
  private isWet: boolean;
  private currentLapMs = 0;
  private raceElapsedMs = 0;
  private reactionDelay = 0;

  constructor(track: TrackData, config: AiRacerConfig) {
    this.id = config.team.id;
    this.team = config.team;
    this.track = track;
    this.difficulty = config.difficulty;
    this.paceOffset = config.paceOffset;
    this.baseLaneOffset = config.baseLaneOffset;
    this.brakingLookAhead = config.brakingLookAhead;
    this.apexStyle = config.apexStyle;
    this.totalLaps = config.totalLaps;
    this.isWet = config.isWet;
    this.placeOnGrid(config.gridSlot);
  }

  public placeOnGrid(slotIndex: number) {
    const start = this.track.samples[0];
    const row = Math.floor(slotIndex / 2);
    const col = slotIndex % 2 === 0 ? -1 : 1;
    const backDist = 8 + row * 11;
    const lat = col * 2.85;

    this.position
      .copy(start.position)
      .addScaledVector(start.tangent, -backDist)
      .addScaledVector(start.right, lat);
    this.position.y = start.position.y;
    this.heading = Math.atan2(start.tangent.x, start.tangent.z);
    this.speedMs = 0;
    this.lateralVel = 0;
    this.steerAngle = 0;
    this.lap = 1;
    this.progress = 0.99 - row * 0.002;
    this.prevProgress = this.progress;
    this.totalDistance = -backDist;
    this.lateralOffset = lat;
    this.targetLateralOffset = lat;
    this.finished = false;
    this.finishTimeMs = null;
    this.bestLapMs = null;
    this.currentLapMs = 0;
    this.raceElapsedMs = 0;
    this.sampleIdx = this.track.samples.length - 3;

    const baseDelay = this.difficulty === 'easy' ? 0.35 : this.difficulty === 'medium' ? 0.16 : 0.04;
    this.reactionDelay = baseDelay + (slotIndex % 3) * 0.12 + Math.random() * 0.1;
  }

  public step(dt: number, canDrive: boolean, otherCars: RaceParticipantState[]) {
    const clampedDt = Math.min(dt, 0.05);
    const samples = this.track.samples;
    const count = samples.length;
    const halfW = this.track.trackWidth * 0.5;

    const closest = this.track.getClosestSample(this.position.x, this.position.z, this.sampleIdx);
    this.sampleIdx = closest.index;

    if (!canDrive) {
      return;
    }

    this.raceElapsedMs += clampedDt * 1000;
    this.currentLapMs += clampedDt * 1000;

    if (this.reactionDelay > 0) {
      this.reactionDelay -= clampedDt;
      return;
    }

    // Look ahead for upcoming corners using this driver's individual braking style
    let maxCurv = 0;
    for (let look = 2; look <= this.brakingLookAhead; look++) {
      const s = samples[(closest.index + look) % count];
      const weight = 1 - (look - 2) / (this.brakingLookAhead + 4);
      maxCurv = Math.max(maxCurv, s.curvature * (0.55 + 0.45 * weight));
    }

    const diffFactor =
      (this.difficulty === 'easy' ? 0.87 : this.difficulty === 'medium' ? 0.96 : 1.03) +
      this.paceOffset;
    const wetFactor = this.isWet ? 0.89 : 1.0;
    const inDrs = (this.track.drsZoneMask[closest.index] ?? false) && !this.finished;
    const straightTop = (inDrs ? 355 : 334) / 3.6;

    // Fast F1 pace: keep corners in 5th-7th gear (~215-305 km/h) and tight hairpins ~180 km/h
    const cornerNorm = THREE.MathUtils.clamp((maxCurv - 0.014) / 0.052, 0, 1);
    const baseTargetSpeed = THREE.MathUtils.lerp(straightTop, 185 / 3.6, Math.pow(cornerNorm, 1.15));
    let targetSpeed = baseTargetSpeed * diffFactor * wetFactor * (this.finished ? 0.55 : 1.0);

    // Individualized cornering & overtaking lines (apex huggers vs wide sweepers + dynamic weave)
    const timeSway = Math.sin(this.raceElapsedMs * 0.0008 + this.baseLaneOffset) * 1.1;
    let desiredLat =
      this.baseLaneOffset * (1 - cornerNorm * 0.35) +
      this.apexStyle * cornerNorm * 2.2 +
      timeSway * (1 - cornerNorm);
    for (const other of otherCars) {
      if (other.id === this.id) continue;
      const distDiff = other.totalDistance - this.totalDistance;
      if (distDiff > 0.5 && distDiff < 28) {
        const dx = other.position.x - this.position.x;
        const dz = other.position.z - this.position.z;
        const otherLat = dx * closest.sample.right.x + dz * closest.sample.right.z;
        const latGap = otherLat - this.lateralOffset;
        if (Math.abs(latGap) < 3.0) {
          desiredLat = otherLat >= 0 ? -4.0 : 4.0;
          if (distDiff < 10.5 && Math.abs(latGap) < 2.1) {
            targetSpeed = Math.min(targetSpeed, Math.max(20, other.speedMs * 0.94));
          }
          break;
        }
      }
    }

    // Accelerate or brake smoothly toward targetSpeed
    if (this.speedMs < targetSpeed) {
      const speedRatio = Math.max(0, this.speedMs / Math.max(10, straightTop));
      const accel = 31.5 * diffFactor * Math.pow(1 - Math.min(0.95, speedRatio * 0.9), 0.72);
      this.speedMs = Math.min(targetSpeed, this.speedMs + accel * clampedDt);
    } else {
      const decel = (this.isWet ? 28 : 36) * diffFactor;
      this.speedMs = Math.max(targetSpeed, this.speedMs - decel * clampedDt);
    }

    this.targetLateralOffset = THREE.MathUtils.clamp(desiredLat, -(halfW - 1.6), halfW - 1.6);
    this.lateralOffset = THREE.MathUtils.lerp(
      this.lateralOffset,
      this.targetLateralOffset,
      1 - Math.exp(-3.2 * clampedDt)
    );

    // Steer toward look-ahead spline point with lateralOffset
    const lookIdx = (closest.index + 6) % count;
    const targetSample = samples[lookIdx];
    const targetPt = targetSample.position
      .clone()
      .addScaledVector(targetSample.right, this.lateralOffset);

    const desiredHeading = Math.atan2(targetPt.x - this.position.x, targetPt.z - this.position.z);
    let hDiff = desiredHeading - this.heading;
    while (hDiff > Math.PI) hDiff -= Math.PI * 2;
    while (hDiff < -Math.PI) hDiff += Math.PI * 2;

    this.steerAngle = THREE.MathUtils.clamp(hDiff * 0.65, -0.45, 0.45);
    this.heading += hDiff * Math.min(1, 9.5 * clampedDt);

    this.position.x += Math.sin(this.heading) * this.speedMs * clampedDt;
    this.position.z += Math.cos(this.heading) * this.speedMs * clampedDt;

    // Keep AI inside barrier bounds
    const post = this.track.getClosestSample(this.position.x, this.position.z, this.sampleIdx);
    this.sampleIdx = post.index;
    const wallLimit = halfW + 5.8;
    if (Math.abs(post.lateralOffset) > wallLimit) {
      const sign = Math.sign(post.lateralOffset);
      this.position.x = post.sample.position.x + post.sample.right.x * sign * wallLimit;
      this.position.z = post.sample.position.z + post.sample.right.z * sign * wallLimit;
      this.speedMs *= 0.85;
    }
    this.position.y = post.sample.position.y;

    // Lap & total race distance tracking
    const prog = post.index / count;
    if (this.prevProgress > 0.85 && prog < 0.15) {
      if (this.currentLapMs > 8000) {
        if (this.bestLapMs === null || this.currentLapMs < this.bestLapMs) {
          this.bestLapMs = this.currentLapMs;
        }
        this.lap++;
        if (!this.finished && this.lap > this.totalLaps) {
          this.finished = true;
          this.finishTimeMs = this.raceElapsedMs;
        }
      }
      this.currentLapMs = 0;
    }
    this.prevProgress = prog;
    this.progress = prog;
    this.totalDistance = (this.lap - 1) * this.track.totalLength + post.sample.distance;
  }
}

export interface CarCollisionBody {
  id: string;
  position: THREE.Vector3;
  heading: number;
  speedMs: number;
  lateralVel: number;
  isPlayer: boolean;
}

/**
 * Resolves physical 2-axle capsule collisions between all cars in Race Mode.
 * Returns player impact info if the player collided this frame.
 */
export function resolveCarCollisions(
  bodies: CarCollisionBody[]
): { intensity: number; side: number } | null {
  let playerImpact: { intensity: number; side: number } | null = null;
  const axleOffset = 1.35;
  const minDist = 1.98;
  const minDistSq = minDist * minDist;

  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i];
      const b = bodies[j];

      // Quick broadphase check (cars are 5.5m long)
      const bdx = b.position.x - a.position.x;
      const bdz = b.position.z - a.position.z;
      if (bdx * bdx + bdz * bdz > 36) continue;

      const sinA = Math.sin(a.heading);
      const cosA = Math.cos(a.heading);
      const sinB = Math.sin(b.heading);
      const cosB = Math.cos(b.heading);

      let deepest = 0;
      let bestNx = 0;
      let bestNz = 0;

      for (const oa of [-axleOffset, axleOffset]) {
        const ax = a.position.x + sinA * oa;
        const az = a.position.z + cosA * oa;
        for (const ob of [-axleOffset, axleOffset]) {
          const bx = b.position.x + sinB * ob;
          const bz = b.position.z + cosB * ob;
          const dx = bx - ax;
          const dz = bz - az;
          const dSq = dx * dx + dz * dz;
          if (dSq < minDistSq && dSq > 0.0001) {
            const d = Math.sqrt(dSq);
            const pen = minDist - d;
            if (pen > deepest) {
              deepest = pen;
              bestNx = dx / d;
              bestNz = dz / d;
            }
          }
        }
      }

      if (deepest > 0) {
        // Separate both cars equally along collision normal
        const push = deepest * 0.52;
        a.position.x -= bestNx * push;
        a.position.z -= bestNz * push;
        b.position.x += bestNx * push;
        b.position.z += bestNz * push;

        // Compute relative velocity along normal
        const vax = sinA * a.speedMs + cosA * a.lateralVel;
        const vaz = cosA * a.speedMs - sinA * a.lateralVel;
        const vbx = sinB * b.speedMs + cosB * b.lateralVel;
        const vbz = cosB * b.speedMs - sinB * b.lateralVel;

        const relVn = (vbx - vax) * bestNx + (vbz - vaz) * bestNz;
        if (relVn < 0) {
          const impulse = -relVn * 0.64; // restitution ~0.28 across equal masses
          const dvax = -bestNx * impulse;
          const dvaz = -bestNz * impulse;
          const dvbx = bestNx * impulse;
          const dvbz = bestNz * impulse;

          // Project velocity delta back into forward speed & lateral velocity
          a.speedMs = Math.max(-15, a.speedMs + (dvax * sinA + dvaz * cosA));
          a.lateralVel += dvax * cosA - dvaz * sinA;
          b.speedMs = Math.max(-15, b.speedMs + (dvbx * sinB + dvbz * cosB));
          b.lateralVel += dvbx * cosB - dvbz * sinB;

          const impactSpeed = Math.abs(relVn) * 3.6;
          if (impactSpeed > 12 && (a.isPlayer || b.isPlayer)) {
            const p = a.isPlayer ? a : b;
            const nx = a.isPlayer ? bestNx : -bestNx;
            const nz = a.isPlayer ? bestNz : -bestNz;
            const sideDot = nx * Math.cos(p.heading) - nz * Math.sin(p.heading);
            playerImpact = {
              intensity: THREE.MathUtils.clamp(impactSpeed / 95, 0.15, 0.95),
              side: sideDot >= 0 ? -1 : 1
            };
          }
        }
      }
    }
  }

  return playerImpact;
}
