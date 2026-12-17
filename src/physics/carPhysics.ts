import * as THREE from 'three';
import type { TrackData } from '../graphics/track';
import type { InputState, TelemetryState } from '../types';
import {
  sampleGhostFrame,
  type GhostFrame,
  type SavedTrackRecord
} from '../records/trackRecords';

const GEAR_MAX_SPEEDS_KMH = [0, 92, 138, 182, 224, 262, 294, 318, 336];
const MAX_RPM = 13200;
const IDLE_RPM = 4200;

export class CarPhysics {
  public position = new THREE.Vector3();
  public heading = 0; // radians, 0 = +Z
  public speedMs = 0; // signed forward speed m/s
  public lateralVel = 0;
  public steerAngle = 0;
  public gear = 1;
  public rpm = IDLE_RPM;
  public rollAngle = 0;
  public pitchAngle = 0;
  public drsActive = false;
  private drsArmed = false;
  private isWet = false;

  private track: TrackData;
  private hintSampleIdx = 0;
  private prevProgress = 0;
  private lapNumber = 1;
  private currentLapTimeMs = 0;
  private bestLapTimeMs: number | null = null;
  private lastLapTimeMs: number | null = null;
  private sectorIndex = 0;
  private sectorStartMs = 0;
  private sectorTimesMs: [number | null, number | null, number | null] = [null, null, null];
  private bestSectorTimesMs: [number | null, number | null, number | null] = [null, null, null];
  private tireWear: [number, number, number, number] = [100, 100, 100, 100]; // FL, FR, RL, RR
  private fuelPercent = 100;
  private readonly deltaBuckets = 120;
  private currentLapProfile: (number | null)[] = [];
  private bestLapProfile: (number | null)[] | null = null;
  private currentGhostFrames: GhostFrame[] = [];
  private bestGhostFrames: GhostFrame[] | null = null;
  private lastGhostRecordMs = -100;
  private onLapComplete?: (
    lapMs: number,
    isBest: boolean,
    bestProfile: (number | null)[] | null,
    bestGhostFrames: GhostFrame[] | null
  ) => void;
  private onCollision?: (intensity: number, side: number) => void;
  private lastCollisionTime = 0;
  private impactRoll = 0;
  private impactPitch = 0;

  constructor(
    track: TrackData,
    onLapComplete?: (
      lapMs: number,
      isBest: boolean,
      bestProfile: (number | null)[] | null,
      bestGhostFrames: GhostFrame[] | null
    ) => void,
    onCollision?: (intensity: number, side: number) => void,
    savedRecord?: SavedTrackRecord
  ) {
    this.track = track;
    this.onLapComplete = onLapComplete;
    this.onCollision = onCollision;
    if (savedRecord) {
      this.bestLapTimeMs = savedRecord.bestLapMs;
      this.bestLapProfile = savedRecord.bestProfile ? [...savedRecord.bestProfile] : null;
      this.bestGhostFrames = savedRecord.ghostFrames ? [...savedRecord.ghostFrames] : null;
    }
    this.resetToStart();
  }

  public resetToStart(gridSlot?: number) {
    const start = this.track.samples[0];
    const slot = gridSlot ?? 0;
    const row = Math.floor(slot / 2);
    const col = slot % 2 === 0 ? -1 : 1;
    const backDist = 8 + row * 11;
    const lat = gridSlot === undefined ? 0 : col * 2.85;

    this.position
      .copy(start.position)
      .addScaledVector(start.tangent, -backDist)
      .addScaledVector(start.right, lat);
    this.position.y = start.position.y;
    this.heading = Math.atan2(start.tangent.x, start.tangent.z);
    this.speedMs = 0;
    this.lateralVel = 0;
    this.steerAngle = 0;
    this.gear = 1;
    this.rpm = IDLE_RPM;
    this.rollAngle = 0;
    this.pitchAngle = 0;
    this.lapNumber = 1;
    this.bestLapTimeMs = this.bestLapTimeMs ?? null;
    this.hintSampleIdx = this.track.samples.length - 3;
    this.prevProgress = 0.99 - row * 0.002;
    this.currentLapTimeMs = 0;
    this.sectorIndex = 0;
    this.sectorStartMs = 0;
    this.sectorTimesMs = [null, null, null];
    this.tireWear = [100, 100, 100, 100];
    this.fuelPercent = 100;
    this.currentLapProfile = new Array(this.deltaBuckets).fill(null);
    this.currentGhostFrames = [];
    this.lastGhostRecordMs = -100;
    this.drsArmed = false;
    this.drsActive = false;
  }

  public getProgress(): number {
    return this.prevProgress;
  }

  public getLapNumber(): number {
    return this.lapNumber;
  }

  public getTotalDistance(): number {
    const s = this.track.samples[this.hintSampleIdx];
    const baseDist = s ? s.distance : 0;
    return (this.lapNumber - 1) * this.track.totalLength + baseDist;
  }

  public applyCollisionJolt(intensity: number, side: number) {
    this.impactRoll = side * (0.04 + intensity * 0.09);
    this.impactPitch = -intensity * 0.06;
  }

  public setWeather(wet: boolean) {
    this.isWet = wet;
  }

  public triggerLaunchBoost(throttle: number): 'perfect' | 'good' | 'normal' {
    if (this.rpm >= 7800 && this.rpm <= 11200) {
      this.speedMs = this.isWet ? 13.5 : 16.5;
      return 'perfect';
    }
    if (this.rpm >= 5500 || throttle > 0.25) {
      this.speedMs = this.isWet ? 7.5 : 9.0;
      return 'good';
    }
    return 'normal';
  }

  public toggleDrs() {
    const inZone = this.track.drsZoneMask[this.hintSampleIdx] ?? false;
    if (inZone && Math.abs(this.speedMs) * 3.6 > 130) {
      this.drsArmed = !this.drsArmed;
    }
  }

  public getGhostPose(): { x: number; y: number; z: number; heading: number } | null {
    if (!this.bestGhostFrames || this.bestGhostFrames.length < 2) return null;
    return sampleGhostFrame(this.bestGhostFrames, this.currentLapTimeMs);
  }

  public resetToNearestTrackPoint() {
    const closest = this.track.getClosestSample(this.position.x, this.position.z, this.hintSampleIdx);
    this.hintSampleIdx = closest.index;
    this.position.copy(closest.sample.position);
    this.heading = Math.atan2(closest.sample.tangent.x, closest.sample.tangent.z);
    this.speedMs = 0;
    this.lateralVel = 0;
    this.steerAngle = 0;
  }

  public step(
    dt: number,
    input: InputState,
    canDrive: boolean,
    countdownLights: number
  ): TelemetryState {
    const clampedDt = Math.min(dt, 0.05);

    const closest = this.track.getClosestSample(
      this.position.x,
      this.position.z,
      this.hintSampleIdx
    );
    this.hintSampleIdx = closest.index;

    const halfW = this.track.trackWidth * 0.5;
    const absLat = Math.abs(closest.lateralOffset);
    const onCurb = absLat >= halfW - 0.1 && absLat <= halfW + 1.45;
    const offTrack = absLat > halfW + 1.45;

    // Longitudinal acceleration & braking
    const speedKmh = Math.abs(this.speedMs) * 3.6;
    const throttle = canDrive ? input.throttle : 0;
    const brake = canDrive ? input.brake : 0;

    // DRS Zone detection & manual activation (auto-closes on brake, lift, or zone exit)
    const inDrsZone = this.track.drsZoneMask[closest.index] ?? false;
    const drsAvailable = canDrive && inDrsZone && speedKmh > 130;
    if (!drsAvailable || brake > 0.05 || throttle < 0.35) {
      this.drsArmed = false;
    }
    this.drsActive = drsAvailable && this.drsArmed;

    let accel = 0;
    if (canDrive) {
      if (throttle > 0) {
        // F1 torque curve: explosive low-end, DRS opens +26 km/h top speed & high-speed pull
        const topSpeedMs = (this.drsActive ? 356 : 330) / 3.6;
        const speedRatio = Math.max(0, this.speedMs / topSpeedMs);
        const drsBoost = this.drsActive && speedKmh > 160 ? 1.16 : 1.0;
        const engineForce = 31.5 * drsBoost * Math.pow(1 - Math.min(0.96, speedRatio * 0.92), 0.72);
        accel += throttle * engineForce;
      }

      if (brake > 0) {
        if (this.speedMs > 1.0) {
          // Strong carbon-ceramic braking + aero drag assist (reduced grip in wet)
          const wetBrakeMult = this.isWet ? 0.78 : 1.0;
          accel -= brake * (38.0 + speedKmh * 0.06) * wetBrakeMult;
        } else {
          // Gentle reverse
          accel -= brake * 12.0;
        }
      }
    } else {
      // Featherable engine revving during countdown (climb when holding gas, drop when released)
      if (input.throttle > 0) {
        this.rpm = Math.min(MAX_RPM - 300, this.rpm + input.throttle * 5400 * clampedDt);
      } else {
        this.rpm = Math.max(IDLE_RPM, this.rpm - 4500 * clampedDt);
      }
    }

    // Aerodynamic drag (reduced by 28% when DRS is open) + rolling resistance + gravel drag
    const aeroCoeff = this.drsActive ? 0.00079 : 0.0011;
    const drag = aeroCoeff * this.speedMs * Math.abs(this.speedMs) + 0.35 * Math.sign(this.speedMs);
    const gravelDrag = offTrack ? 4.8 * this.speedMs * 0.14 : 0;
    accel -= drag + gravelDrag;

    const prevSpeed = this.speedMs;
    this.speedMs += accel * clampedDt;
    this.speedMs = THREE.MathUtils.clamp(this.speedMs, -22, 360 / 3.6);
    if (Math.abs(this.speedMs) < 0.12 && throttle === 0 && brake === 0) {
      this.speedMs = 0;
    }

    // Speed-sensitive steering (nimble cornering at all speeds, easy to avoid walls)
    const maxSteerAtLow = 0.48;
    const minSteerAtHigh = 0.175;
    const speedFactor = THREE.MathUtils.clamp(speedKmh / 300, 0, 1);
    const maxSteer = THREE.MathUtils.lerp(maxSteerAtLow, minSteerAtHigh, Math.pow(speedFactor, 0.78));
    const targetSteerAngle = (canDrive ? input.steer : 0) * maxSteer;
    this.steerAngle = THREE.MathUtils.lerp(this.steerAngle, targetSteerAngle, 0.38);

    // Bicycle model yaw rate with strong F1 downforce grip
    const wheelbase = 3.34;
    const yawRate =
      Math.abs(this.speedMs) > 0.3
        ? (this.speedMs / wheelbase) * Math.tan(this.steerAngle) * 1.42
        : 0;
    this.heading += yawRate * clampedDt;

    // Subtle lateral slip for organic cornering feel (stronger slip in wet / on wet curbs)
    const wetSlipMult = this.isWet ? (onCurb ? 1.85 : 1.48) : 1.0;
    const targetLatVel = -yawRate * Math.abs(this.speedMs) * 0.045 * wetSlipMult;
    this.lateralVel = THREE.MathUtils.lerp(this.lateralVel, targetLatVel, 0.22);

    const forwardX = Math.sin(this.heading);
    const forwardZ = Math.cos(this.heading);
    const leftX = Math.cos(this.heading);
    const leftZ = -Math.sin(this.heading);

    this.position.x += (forwardX * this.speedMs + leftX * this.lateralVel) * clampedDt;
    this.position.z += (forwardZ * this.speedMs + leftZ * this.lateralVel) * clampedDt;

    // Barrier collision physics (angle-dependent rebound, momentum loss, and suspension jolt)
    const postClosest = this.track.getClosestSample(
      this.position.x,
      this.position.z,
      this.hintSampleIdx
    );
    this.hintSampleIdx = postClosest.index;
    const wallLimit = halfW + 6.6;
    if (Math.abs(postClosest.lateralOffset) > wallLimit) {
      const sign = Math.sign(postClosest.lateralOffset); // +1 right wall, -1 left wall
      // Compute impact angle: 0 = parallel scrape, 1 = 90 deg head-on crash
      const impactSin = Math.min(
        1,
        Math.abs(forwardX * postClosest.sample.right.x + forwardZ * postClosest.sample.right.z)
      );

      // Push car just inside the barrier surface
      const clampedOffset = sign * (wallLimit - 0.12 - impactSin * 0.35);
      this.position.x = postClosest.sample.position.x + postClosest.sample.right.x * clampedOffset;
      this.position.z = postClosest.sample.position.z + postClosest.sample.right.z * clampedOffset;

      // Angle-dependent speed loss (glancing scrape ~90% kept, head-on crash ~35% kept)
      const speedRetention = Math.max(0.28, 0.91 - impactSin * 0.62);
      this.speedMs *= speedRetention;

      // Physical lateral rebound velocity pushing car back toward track centerline
      // Note: +leftX is -right, so sign * (...) pushes inward toward center
      const reboundSpeed = (2.6 + speedKmh * 0.055 * impactSin) * sign;
      this.lateralVel = reboundSpeed;

      // Suspension chassis jolt on impact
      this.impactRoll = sign * (0.04 + impactSin * 0.11);
      this.impactPitch = -impactSin * 0.09;

      // Deflect heading away from wall (more deflection on steep impact, smooth glide on scrape)
      const trackHeading = Math.atan2(postClosest.sample.tangent.x, postClosest.sample.tangent.z);
      let diff = trackHeading - this.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.heading += diff * (0.48 + impactSin * 0.38);

      // Trigger collision visual/audio/haptic feedback
      const nowMs = performance.now();
      if (speedKmh > 15 && nowMs - this.lastCollisionTime > 120) {
        this.lastCollisionTime = nowMs;
        const impactIntensity = THREE.MathUtils.clamp(
          (speedKmh / 190) * (0.35 + 0.65 * impactSin),
          0.15,
          1.0
        );
        this.onCollision?.(impactIntensity, sign);
      }
    }

    // Track elevation + curb rumble
    const curbBump = onCurb && speedKmh > 25 ? Math.sin(performance.now() * 0.08) * 0.015 : 0;
    this.position.y = postClosest.sample.position.y + curbBump;

    // Automatic 8-speed gearbox & RPM calculation
    const absKmh = Math.abs(this.speedMs) * 3.6;
    if (this.speedMs < -0.5) {
      this.gear = 0; // Reverse shown as R/N
    } else {
      let g = 1;
      for (let i = 1; i <= 8; i++) {
        if (absKmh > GEAR_MAX_SPEEDS_KMH[i] - 6 && i < 8) {
          g = i + 1;
        } else {
          break;
        }
      }
      this.gear = g;
    }

    if (canDrive) {
      const low = GEAR_MAX_SPEEDS_KMH[Math.max(0, this.gear - 1)] * 0.65;
      const high = GEAR_MAX_SPEEDS_KMH[Math.max(1, this.gear)];
      const ratio = THREE.MathUtils.clamp((absKmh - low) / Math.max(20, high - low), 0, 1);
      const targetRpm = IDLE_RPM + ratio * (MAX_RPM - IDLE_RPM);
      this.rpm = THREE.MathUtils.lerp(this.rpm, targetRpm, 0.25);
    }

    // Suspension roll & pitch (with decaying collision impact jolt)
    this.impactRoll *= Math.exp(-9 * clampedDt);
    this.impactPitch *= Math.exp(-9 * clampedDt);
    const longG = (this.speedMs - prevSpeed) / Math.max(0.001, clampedDt) / 9.81;
    const latG = (yawRate * this.speedMs) / 9.81;
    this.rollAngle = THREE.MathUtils.clamp(-latG * 0.022 + this.impactRoll, -0.14, 0.14);
    this.pitchAngle = THREE.MathUtils.clamp(-longG * 0.018 + this.impactPitch, -0.12, 0.12);

    // Lap & Sector Timing + Tire Wear & Fuel Consumption + Live Delta
    const progress = postClosest.index / this.track.samples.length;
    let liveDeltaMs: number | null = null;

    if (canDrive) {
      this.currentLapTimeMs += clampedDt * 1000;

      // Record Ghost Car frame every 100ms (compact & smooth)
      if (this.currentLapTimeMs - this.lastGhostRecordMs >= 100) {
        this.lastGhostRecordMs = this.currentLapTimeMs;
        this.currentGhostFrames.push({
          t: Math.round(this.currentLapTimeMs),
          x: Math.round(this.position.x * 100) / 100,
          y: Math.round(this.position.y * 100) / 100,
          z: Math.round(this.position.z * 100) / 100,
          h: Math.round(this.heading * 1000) / 1000
        });
      }

      // Record progress bucket & compute live delta vs best lap
      const bucket = Math.min(this.deltaBuckets - 1, Math.floor(progress * this.deltaBuckets));
      if (this.currentLapProfile[bucket] === null) {
        this.currentLapProfile[bucket] = this.currentLapTimeMs;
      }
      if (this.bestLapProfile && this.bestLapProfile[bucket] !== null) {
        liveDeltaMs = this.currentLapTimeMs - this.bestLapProfile[bucket]!;
      }

      // Tire wear simulation (~2.2% per lap under normal driving, faster on curbs/gravel/high-G)
      const speedWearFactor = absKmh / 240;
      const gWear = Math.abs(latG) * 0.025 + brake * 0.03 + throttle * 0.015;
      const surfaceMult = offTrack ? 1.85 : onCurb ? 1.35 : 1.0;
      const baseWear = (0.045 * speedWearFactor + gWear) * surfaceMult * clampedDt;

      // Turning left (+latG) loads right tires (FR, RR) more; braking loads fronts (FL, FR)
      const leftLoad = latG < 0 ? 1.35 : 0.78;
      const rightLoad = latG > 0 ? 1.35 : 0.78;
      const frontLoad = 1.0 + brake * 0.45;
      const rearLoad = 1.0 + throttle * 0.4;

      this.tireWear[0] = Math.max(15, this.tireWear[0] - baseWear * leftLoad * frontLoad);
      this.tireWear[1] = Math.max(15, this.tireWear[1] - baseWear * rightLoad * frontLoad);
      this.tireWear[2] = Math.max(15, this.tireWear[2] - baseWear * leftLoad * rearLoad);
      this.tireWear[3] = Math.max(15, this.tireWear[3] - baseWear * rightLoad * rearLoad);

      // Fuel consumption (~2.4% per lap at full push)
      const fuelBurn = (0.015 + throttle * 0.068 * (this.rpm / MAX_RPM)) * clampedDt;
      this.fuelPercent = Math.max(0, this.fuelPercent - fuelBurn);

      // Sector transitions (0 -> 1 at 0.33, 1 -> 2 at 0.66)
      const newSector = progress < 0.333 ? 0 : progress < 0.666 ? 1 : 2;
      if (newSector === 1 && this.sectorIndex === 0) {
        const s1 = this.currentLapTimeMs - this.sectorStartMs;
        this.sectorTimesMs[0] = s1;
        if (this.bestSectorTimesMs[0] === null || s1 < this.bestSectorTimesMs[0]) {
          this.bestSectorTimesMs[0] = s1;
        }
        this.sectorStartMs = this.currentLapTimeMs;
        this.sectorIndex = 1;
      } else if (newSector === 2 && this.sectorIndex === 1) {
        const s2 = this.currentLapTimeMs - this.sectorStartMs;
        this.sectorTimesMs[1] = s2;
        if (this.bestSectorTimesMs[1] === null || s2 < this.bestSectorTimesMs[1]) {
          this.bestSectorTimesMs[1] = s2;
        }
        this.sectorStartMs = this.currentLapTimeMs;
        this.sectorIndex = 2;
      }

      // Crossed finish line forward
      if (this.prevProgress > 0.85 && progress < 0.15) {
        if (this.currentLapTimeMs > 8000) {
          const s3 = this.currentLapTimeMs - this.sectorStartMs;
          this.sectorTimesMs[2] = s3;
          if (this.bestSectorTimesMs[2] === null || s3 < this.bestSectorTimesMs[2]) {
            this.bestSectorTimesMs[2] = s3;
          }

          const completed = this.currentLapTimeMs;
          this.lastLapTimeMs = completed;
          const isBest = this.bestLapTimeMs === null || completed < this.bestLapTimeMs;
          if (isBest) {
            this.bestLapTimeMs = completed;
            this.bestLapProfile = [...this.currentLapProfile];
            this.bestGhostFrames = [...this.currentGhostFrames];
          }
          this.onLapComplete?.(completed, isBest, this.bestLapProfile, this.bestGhostFrames);
          this.lapNumber++;
        }
        this.currentLapTimeMs = 0;
        this.sectorStartMs = 0;
        this.sectorIndex = 0;
        this.currentLapProfile = new Array(this.deltaBuckets).fill(null);
        this.currentGhostFrames = [];
        this.lastGhostRecordMs = -100;
      }
    }
    this.prevProgress = progress;

    const fuelLapsRemaining = Math.max(0, this.fuelPercent / 2.4);

    return {
      speedKmh: absKmh,
      rpm: this.rpm,
      maxRpm: MAX_RPM,
      gear: this.gear,
      throttle,
      brake,
      steerAngle: this.steerAngle,
      drsActive: this.drsActive,
      drsAvailable,
      onCurb,
      offTrack,
      lateralG: latG,
      longitudinalG: longG,
      lapNumber: this.lapNumber,
      currentLapTimeMs: this.currentLapTimeMs,
      bestLapTimeMs: this.bestLapTimeMs,
      lastLapTimeMs: this.lastLapTimeMs,
      liveDeltaMs,
      sectorIndex: this.sectorIndex,
      sectorTimesMs: [...this.sectorTimesMs],
      bestSectorTimesMs: [...this.bestSectorTimesMs],
      tireWear: [...this.tireWear],
      fuelPercent: this.fuelPercent,
      fuelLapsRemaining,
      trackProgress: progress,
      worldX: this.position.x,
      worldZ: this.position.z,
      heading: this.heading,
      countdownLights
    };
  }
}
