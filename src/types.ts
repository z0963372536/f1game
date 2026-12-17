import type * as THREE from 'three';

export type TrackId = 'classic' | 'night' | 'alpine' | 'suzuka' | 'hanoi' | 'cota';

export type WeatherMode = 'dry' | 'wet';

export type CameraMode = 'tcam' | 'cockpit' | 'chase';

export type GamePhase = 'menu' | 'countdown' | 'racing';

export interface InputState {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1 (right) .. +1 (left)
  drs: boolean;
}

export interface TelemetryState {
  speedKmh: number;
  rpm: number;
  maxRpm: number;
  gear: number; // 1..8, 0 = R
  throttle: number;
  brake: number;
  steerAngle: number;
  drsActive: boolean;
  drsAvailable: boolean;
  onCurb: boolean;
  offTrack: boolean;
  lateralG: number;
  longitudinalG: number;
  lapNumber: number;
  currentLapTimeMs: number;
  bestLapTimeMs: number | null;
  lastLapTimeMs: number | null;
  liveDeltaMs: number | null;
  sectorIndex: number; // 0, 1, 2
  sectorTimesMs: [number | null, number | null, number | null];
  bestSectorTimesMs: [number | null, number | null, number | null];
  tireWear: [number, number, number, number]; // FL, FR, RL, RR (100 = fresh, 0 = worn)
  fuelPercent: number; // 0..100
  fuelLapsRemaining: number;
  trackProgress: number; // 0..1
  worldX: number;
  worldZ: number;
  heading: number;
  countdownLights: number; // 0..5, -1 when lights out
}

export interface TrackSample {
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  normal: THREE.Vector3;
  right: THREE.Vector3;
  width: number;
  distance: number;
  curvature: number;
}
