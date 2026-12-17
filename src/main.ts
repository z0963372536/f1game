import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import { createGameTextures, createMountainHorizon, createSkyAndEnvironment } from './graphics/textures';
import { createF1Car } from './graphics/f1Car';
import { createAiCarVisual, type AiCarVisual } from './graphics/aiCar';
import { createGhostCar } from './graphics/ghostCar';
import { createF1Track } from './graphics/track';
import { createTrophyRoom, TROPHY_TRACKS } from './graphics/trophyRoom';
import { ParticleSystem } from './graphics/particles';
import { CarPhysics } from './physics/carPhysics';
import {
  AiRacer,
  resolveCarCollisions,
  type CarCollisionBody,
  type RaceParticipantState
} from './physics/aiRacer';
import { InputManager } from './input/inputManager';
import { SoundEngine } from './audio/soundEngine';
import { HudManager } from './ui/hud';
import {
  formatMedalBadge,
  getMedalForTime,
  getTrophyTierForTrack,
  loadTimeTrialForWeather,
  loadTrackRecord,
  saveRaceResultRecord,
  saveTimeTrialRecord
} from './records/trackRecords';
import {
  TEAM_PRESETS,
  type AiDifficulty,
  type CameraMode,
  type GameMode,
  type GamePhase,
  type TeamColorId,
  type TrackId,
  type WeatherMode
} from './types';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;

// Prevent mobile double-tap zoom, long-press magnifying loupe, and iOS Safari pinch-zoom gestures
document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
document.addEventListener('gesturechange', (e) => e.preventDefault(), { passive: false });
document.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('selectstart', (e) => e.preventDefault());
document.getElementById('touch-controls')?.addEventListener(
  'touchstart',
  (e) => e.preventDefault(),
  { passive: false }
);
const menuOverlay = document.getElementById('menu-overlay')!;
const hudEl = document.getElementById('hud')!;
const btnStart = document.getElementById('btn-start')!;
const btnCamera = document.getElementById('btn-camera')!;
const btnAudio = document.getElementById('btn-audio')!;
const btnRacingLine = document.getElementById('btn-racing-line')!;
const lineLabel = document.getElementById('hud-line-label')!;
const btnSteerMode = document.getElementById('btn-steer-mode')!;
const steerLabel = document.getElementById('hud-steer-label')!;
const btnFullscreen = document.getElementById('btn-fullscreen')!;
const btnReset = document.getElementById('btn-reset')!;
const btnMenu = document.getElementById('btn-menu')!;
const raceResultsOverlay = document.getElementById('race-results-overlay')!;
const resultsHeadline = document.getElementById('results-headline')!;
const resultsList = document.getElementById('results-list')!;
const btnRaceAgain = document.getElementById('btn-race-again')!;
const btnResultsMenu = document.getElementById('btn-results-menu')!;
const raceOptionsPanel = document.getElementById('race-options-panel')!;
const btnTrophyRoom = document.getElementById('btn-trophy-room')!;
const trophyOverlay = document.getElementById('trophy-room-overlay')!;
const btnTrophyBack = document.getElementById('btn-trophy-back')!;
const btnTrophyPrev = document.getElementById('btn-trophy-prev')!;
const btnTrophyNext = document.getElementById('btn-trophy-next')!;
const trophyTrackNameEl = document.getElementById('trophy-track-name')!;
const trophyTierBadgeEl = document.getElementById('trophy-tier-badge')!;
const trophyStatsLineEl = document.getElementById('trophy-stats-line')!;
const btnGalleryTrophies = document.getElementById('btn-gallery-trophies')!;
const btnGalleryMedals = document.getElementById('btn-gallery-medals')!;
const medalWeatherSwitch = document.getElementById('medal-weather-switch')!;
const btnMedalDry = document.getElementById('btn-medal-dry')!;
const btnMedalWet = document.getElementById('btn-medal-wet')!;

// 1. Renderer
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance'
});
const isMobileDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
document.body.classList.toggle('is-mobile-device', isMobileDevice);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobileDevice ? 1.35 : 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.98;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

// 2. Scene & Lighting
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xc7b5a6, 0.00075);

let selectedTrackId: TrackId = 'classic';
let selectedWeather: WeatherMode = 'dry';
let selectedMode: GameMode = 'timetrial';
let selectedLaps = 3;
let selectedDifficulty: AiDifficulty = 'medium';
let selectedTeamId: TeamColorId = 'ferrari';
let skyEnv = createSkyAndEnvironment(renderer, scene, selectedTrackId, selectedWeather);
let mountains = createMountainHorizon(scene, selectedTrackId);

const hemiLight = new THREE.HemisphereLight(0xb8d5ff, 0x6e655c, 0.95);
scene.add(hemiLight);

const sunDir = new THREE.Vector3(0.62, 0.28, -0.73).normalize();
const sunLight = new THREE.DirectionalLight(0xfff1d6, 1.85);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 5;
sunLight.shadow.camera.far = 220;
const d = 48;
sunLight.shadow.camera.left = -d;
sunLight.shadow.camera.right = d;
sunLight.shadow.camera.top = d;
sunLight.shadow.camera.bottom = -d;
sunLight.shadow.bias = -0.0005;
scene.add(sunLight);
scene.add(sunLight.target);

// 3. Camera & Post-Processing
const camera = new THREE.PerspectiveCamera(
  64,
  window.innerWidth / window.innerHeight,
  0.15,
  4200
);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.24,
  0.45,
  0.90
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

// 4. World, Car, Physics, Audio, HUD
const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
const textures = createGameTextures(maxAniso);
let track = createF1Track(textures, selectedTrackId);
scene.add(track.group);

const car = createF1Car(textures);
scene.add(car.root);

const ghostCar = createGhostCar();
scene.add(ghostCar.root);

const trophyRoom = createTrophyRoom(renderer);

interface AiEntry {
  racer: AiRacer;
  visual: AiCarVisual;
}
let aiEntries: AiEntry[] = [];
let raceElapsedMs = 0;
let playerFinished = false;
let playerFinishTimeMs: number | null = null;
let lastCollisionAudioMs = 0;

const clearAiCars = () => {
  for (const entry of aiEntries) {
    scene.remove(entry.visual.root);
  }
  aiEntries = [];
};

const particles = new ParticleSystem();
particles.setMobileOptimization(isMobileDevice);
scene.add(particles.group);

const hud = new HudManager(track);
const sound = new SoundEngine();

let impactShake = 0;

const createPhysicsForTrack = (targetTrack: typeof track, trackId: TrackId) =>
  new CarPhysics(
    targetTrack,
    (lapMs, isBest, bestProfile, bestGhostFrames) => {
      const secs = (lapMs / 1000).toFixed(3);
      const medal = getMedalForTime(trackId, lapMs, selectedWeather);
      if (isBest && selectedMode === 'timetrial') {
        saveTimeTrialRecord(trackId, selectedWeather, lapMs, bestProfile, bestGhostFrames);
        hud.refreshMenuTrackRecords();
      }
      if (selectedMode === 'race') {
        const completedLap = physics.getLapNumber();
        if (completedLap >= selectedLaps && !playerFinished) {
          playerFinished = true;
          playerFinishTimeMs = raceElapsedMs;
          showRaceResults();
        } else {
          hud.showToast(
            isBest ? `LAP ${completedLap}/${selectedLaps} · FASTEST ${secs}s` : `LAP ${completedLap}/${selectedLaps} · ${secs}s`,
            2400
          );
        }
      } else {
        if (medal && isBest) {
          hud.showMedalCelebration(medal, lapMs, selectedWeather, true);
          sound.playMedalFanfare(medal);
        } else {
          hud.showToast(
            isBest ? `NEW BEST LAP! ${secs}s` : `LAP COMPLETED: ${secs}s`,
            2600
          );
        }
      }
    },
    (intensity, wallSide) => {
      impactShake = Math.max(impactShake, intensity * 0.22);
      particles.emitImpactSparks(physics.position, physics.heading, wallSide, intensity);
      sound.playCollision(intensity);
      if (navigator.vibrate) {
        navigator.vibrate(Math.round(25 + intensity * 45));
      }
    },
    loadTimeTrialForWeather(trackId, selectedWeather)
  );

let physics = createPhysicsForTrack(track, selectedTrackId);

const switchTrack = (trackId: TrackId) => {
  selectedTrackId = trackId;
  skyEnv.dispose();
  skyEnv = createSkyAndEnvironment(renderer, scene, trackId, selectedWeather);

  scene.remove(mountains);
  mountains.geometry.dispose();
  mountains = createMountainHorizon(scene, trackId);

  scene.remove(track.group);
  track = createF1Track(textures, trackId, selectedWeather);
  scene.add(track.group);

  physics = createPhysicsForTrack(track, trackId);
  physics.setWeather(selectedWeather === 'wet');
  track.setRacingLineVisible(racingLineVisible);
  ghostCar.setVisible(false);
  hud.setTrack(track, trackId);
  hud.setWeather(selectedWeather);

  if (selectedWeather === 'wet' && trackId !== 'night') {
    scene.fog = new THREE.FogExp2(0x64748b, 0.00112);
    hemiLight.color.setHex(0xcbd5e1);
    hemiLight.groundColor.setHex(0x475569);
    hemiLight.intensity = 1.05;
    sunLight.color.setHex(0xdbeafe);
    sunLight.intensity = 1.05;
    sunDir.set(0.25, 0.55, -0.75).normalize();
    bloomPass.strength = 0.24;
  } else if (trackId === 'night') {
    scene.fog = new THREE.FogExp2(0x0b1224, 0.00105);
    hemiLight.color.setHex(0x88b4ff);
    hemiLight.groundColor.setHex(0x2a3348);
    hemiLight.intensity = 1.05;
    sunLight.color.setHex(0xcbe2ff);
    sunLight.intensity = 0.95;
    sunDir.set(-0.4, 0.55, -0.7).normalize();
    bloomPass.strength = 0.36;
  } else if (trackId === 'alpine') {
    scene.fog = new THREE.FogExp2(0xa9cce8, 0.00055);
    hemiLight.color.setHex(0xc9e4ff);
    hemiLight.groundColor.setHex(0x556b52);
    hemiLight.intensity = 1.05;
    sunLight.color.setHex(0xfffbe8);
    sunLight.intensity = 2.05;
    sunDir.set(0.45, 0.65, -0.58).normalize();
    bloomPass.strength = 0.20;
  } else if (trackId === 'suzuka') {
    scene.fog = new THREE.FogExp2(0xd8c3b4, 0.00065);
    hemiLight.color.setHex(0xc2d8f2);
    hemiLight.groundColor.setHex(0x665e55);
    hemiLight.intensity = 0.98;
    sunLight.color.setHex(0xffeacc);
    sunLight.intensity = 1.9;
    sunDir.set(0.55, 0.36, -0.75).normalize();
    bloomPass.strength = 0.24;
  } else if (trackId === 'hanoi') {
    scene.fog = new THREE.FogExp2(0xd4cbb8, 0.00062);
    hemiLight.color.setHex(0xcce4ff);
    hemiLight.groundColor.setHex(0x635e54);
    hemiLight.intensity = 1.05;
    sunLight.color.setHex(0xfff5dc);
    sunLight.intensity = 1.9;
    sunDir.set(0.45, 0.52, -0.72).normalize();
    bloomPass.strength = 0.22;
  } else if (trackId === 'cota') {
    scene.fog = new THREE.FogExp2(0xdcc2a8, 0.00062);
    hemiLight.color.setHex(0xc8def5);
    hemiLight.groundColor.setHex(0x6e6254);
    hemiLight.intensity = 1.0;
    sunLight.color.setHex(0xfff4d6);
    sunLight.intensity = 1.95;
    sunDir.set(-0.52, 0.44, -0.73).normalize();
    bloomPass.strength = 0.22;
  } else {
    scene.fog = new THREE.FogExp2(0xc7b5a6, 0.00075);
    hemiLight.color.setHex(0xb8d5ff);
    hemiLight.groundColor.setHex(0x6e655c);
    hemiLight.intensity = 0.95;
    sunLight.color.setHex(0xfff1d6);
    sunLight.intensity = 1.85;
    sunDir.set(0.62, 0.28, -0.73).normalize();
    bloomPass.strength = 0.24;
  }
};

const trackCards = Array.from(document.querySelectorAll('.track-card'));
trackCards.forEach((btn) => {
  btn.addEventListener('click', () => {
    const id = btn.getAttribute('data-track') as TrackId | null;
    if (!id || id === selectedTrackId) return;
    trackCards.forEach((c) => c.classList.remove('active'));
    btn.classList.add('active');
    switchTrack(id);
  });
});

const weatherBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('.weather-btn'));
weatherBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const w = btn.getAttribute('data-weather') as WeatherMode | null;
    if (!w || w === selectedWeather) return;
    selectedWeather = w;
    weatherBtns.forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    switchTrack(selectedTrackId);
  });
});

const modeBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('.mode-btn'));
modeBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const m = btn.getAttribute('data-mode') as GameMode | null;
    if (!m || m === selectedMode) return;
    selectedMode = m;
    modeBtns.forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    raceOptionsPanel.classList.toggle('hidden', m !== 'race');
    btnStart.textContent = m === 'race' ? '開始大獎賽' : '開始計時賽';
  });
});

const lapBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('#laps-selector .opt-pill'));
lapBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const laps = Number(btn.getAttribute('data-laps'));
    if (!laps) return;
    selectedLaps = laps;
    lapBtns.forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
  });
});

const diffBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('#diff-selector .opt-pill'));
diffBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const d = btn.getAttribute('data-diff') as AiDifficulty | null;
    if (!d) return;
    selectedDifficulty = d;
    diffBtns.forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
  });
});

const colorSwatches = Array.from(document.querySelectorAll<HTMLButtonElement>('.color-swatch'));
colorSwatches.forEach((btn) => {
  btn.addEventListener('click', () => {
    const tid = btn.getAttribute('data-team') as TeamColorId | null;
    if (!tid) return;
    selectedTeamId = tid;
    colorSwatches.forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    const preset = TEAM_PRESETS.find((t) => t.id === tid);
    if (preset) {
      car.setTeamColor(preset.colorHex);
    }
  });
});

let phase: GamePhase = 'menu';
let cameraMode: CameraMode = 'tcam';
let racingLineVisible = true;
let countdownTimer = 0;
let lastLightStage = 0;

const toggleCamera = () => {
  cameraMode =
    cameraMode === 'tcam'
      ? 'cockpit'
      : cameraMode === 'cockpit'
        ? 'chase'
        : 'tcam';
  hud.setCameraLabel(cameraMode);
  const label =
    cameraMode === 'cockpit'
      ? '視角：駕駛艙第一人稱'
      : cameraMode === 'chase'
        ? '視角：車後上方追尾'
        : '視角：車頂 T-Cam 轉播';
  hud.showToast(label, 1500);
};

const resetCar = () => {
  if (phase === 'racing') {
    physics.resetToNearestTrackPoint();
    hud.showToast('已重置回賽道中心', 1400);
  }
};

const toggleRacingLine = () => {
  racingLineVisible = !racingLineVisible;
  track.setRacingLineVisible(racingLineVisible);
  lineLabel.textContent = racingLineVisible ? 'ON' : 'OFF';
  hud.showToast(`動態煞車線：${racingLineVisible ? '開啟' : '關閉'}`, 1400);
};

const toggleDrs = () => {
  if (phase === 'racing') {
    physics.toggleDrs();
  }
};

const input = new InputManager({
  onToggleCamera: toggleCamera,
  onResetCar: resetCar,
  onToggleDrs: toggleDrs,
  onToggleRacingLine: toggleRacingLine
});

btnCamera.addEventListener('click', toggleCamera);
btnReset.addEventListener('click', resetCar);
btnRacingLine.addEventListener('click', toggleRacingLine);
let userMuted = false;
btnAudio.addEventListener('click', () => {
  sound.init();
  userMuted = !sound.isMuted();
  sound.setMuted(userMuted);
  hud.setAudioLabel(sound.isMuted());
});

const menuSteerBtns = Array.from(
  document.querySelectorAll<HTMLButtonElement>('#menu-steer-selector .opt-pill')
);
const syncMenuSteerUI = (mode: 'gyro' | 'buttons') => {
  menuSteerBtns.forEach((b) => {
    b.classList.toggle('active', b.getAttribute('data-steer') === mode);
  });
  steerLabel.textContent = mode === 'gyro' ? '體感' : '按鍵';
};

menuSteerBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const mode = btn.getAttribute('data-steer') as 'gyro' | 'buttons' | null;
    if (!mode) return;
    input.setSteerMode(mode);
    syncMenuSteerUI(mode);
  });
});

btnSteerMode.addEventListener('click', async () => {
  if (input.getSteerMode() === 'gyro') {
    input.setSteerMode('buttons');
    syncMenuSteerUI('buttons');
    hud.showToast('轉向模式：虛擬按鍵', 1500);
  } else {
    const granted = await input.requestGyroPermission();
    if (granted) {
      input.setSteerMode('gyro');
      syncMenuSteerUI('gyro');
      hud.showToast('轉向模式：陀螺儀（左煞車／右油門）', 1800);
    } else {
      syncMenuSteerUI('buttons');
      hud.showToast('未取得體感權限，維持虛擬按鍵', 1800);
    }
  }
});

const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);
const isStandalone =
  (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
  window.matchMedia('(display-mode: standalone)').matches ||
  window.matchMedia('(display-mode: fullscreen)').matches;

const iosTipEl = document.getElementById('ios-fullscreen-tip');
if (iosTipEl && isIOS && !isStandalone) {
  iosTipEl.classList.remove('hidden');
}

const tryEnterFullscreen = async () => {
  const el = document.documentElement as HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void>;
  };
  try {
    if (!document.fullscreenElement) {
      if (el.requestFullscreen) {
        await el.requestFullscreen();
      } else if (el.webkitRequestFullscreen) {
        await el.webkitRequestFullscreen();
      }
    }
  } catch {
    // Ignored on browsers like iOS Safari that restrict Fullscreen API
  }
};

btnFullscreen.addEventListener('click', async () => {
  if (isIOS && !isStandalone) {
    hud.showToast('iPhone 請點 Safari 分享 ↑ → 加入主畫面，即可全螢幕遊玩', 3400);
    return;
  }
  if (document.fullscreenElement) {
    await document.exitFullscreen().catch(() => {});
  } else {
    await tryEnterFullscreen();
  }
});

const formatRaceTime = (ms: number | null) => {
  if (ms === null) return 'RACING';
  const totalMs = Math.max(0, Math.round(ms));
  const mins = Math.floor(totalMs / 60000);
  const secs = Math.floor((totalMs % 60000) / 1000);
  const millis = totalMs % 1000;
  return `${mins}:${String(secs).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
};

const getSortedStandings = (): RaceParticipantState[] => {
  const playerTeam = TEAM_PRESETS.find((t) => t.id === selectedTeamId) ?? TEAM_PRESETS[0];
  const playerState: RaceParticipantState = {
    id: 'player',
    name: `YOU (${playerTeam.name})`,
    cssColor: playerTeam.cssColor,
    isPlayer: true,
    position: physics.position,
    heading: physics.heading,
    speedMs: physics.speedMs,
    lateralVel: physics.lateralVel,
    lap: physics.getLapNumber(),
    progress: physics.getProgress(),
    totalDistance: playerFinished ? selectedLaps * track.totalLength : physics.getTotalDistance(),
    finished: playerFinished,
    finishTimeMs: playerFinishTimeMs,
    bestLapMs: null
  };
  const all: RaceParticipantState[] = [
    playerState,
    ...aiEntries.map((e) => ({
      id: e.racer.id,
      name: e.racer.team.name,
      cssColor: e.racer.team.cssColor,
      isPlayer: false,
      position: e.racer.position,
      heading: e.racer.heading,
      speedMs: e.racer.speedMs,
      lateralVel: e.racer.lateralVel,
      lap: e.racer.lap,
      progress: e.racer.progress,
      totalDistance: e.racer.totalDistance,
      finished: e.racer.finished,
      finishTimeMs: e.racer.finishTimeMs,
      bestLapMs: e.racer.bestLapMs
    }))
  ];

  all.sort((a, b) => {
    if (a.finished && b.finished) {
      return (a.finishTimeMs ?? 0) - (b.finishTimeMs ?? 0);
    }
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    return b.totalDistance - a.totalDistance;
  });
  return all;
};

const showRaceResults = () => {
  const standings = getSortedStandings();
  const playerRank = standings.findIndex((s) => s.isPlayer) + 1;
  if (playerFinishTimeMs !== null) {
    saveRaceResultRecord(selectedTrackId, playerRank, playerFinishTimeMs);
  }
  const medal = playerRank === 1 ? '🏆 ' : playerRank === 2 ? '🥈 ' : playerRank === 3 ? '🥉 ' : '🏁 ';
  const ord =
    playerRank === 1 ? '1st' : playerRank === 2 ? '2nd' : playerRank === 3 ? '3rd' : `${playerRank}th`;
  resultsHeadline.textContent = `${medal}${ord} Place 完賽！`;
  const leaderDist = standings[0]?.totalDistance ?? 0;
  resultsList.innerHTML = standings
    .map((s, idx) => {
      let timeText = formatRaceTime(s.finishTimeMs);
      if (s.finishTimeMs === null) {
        const gapDist = Math.max(0, leaderDist - s.totalDistance);
        const estGapSec = gapDist / Math.max(58, s.speedMs);
        timeText = `+${estGapSec.toFixed(3)}s`;
      } else if (idx > 0 && standings[0]?.finishTimeMs !== null) {
        const diffSec = Math.max(0, (s.finishTimeMs - standings[0].finishTimeMs) / 1000);
        timeText = `+${diffSec.toFixed(3)}s`;
      }
      return `
      <div class="result-row ${s.isPlayer ? 'player' : ''}">
        <div class="result-left">
          <span>P${idx + 1}</span>
          <span class="result-dot" style="background:${s.cssColor}"></span>
          <span>${s.name}</span>
        </div>
        <span>${timeText}</span>
      </div>`;
    })
    .join('');
  raceResultsOverlay.classList.remove('hidden');
};

const startCountdown = async () => {
  sound.init();
  sound.setMuted(userMuted);
  hud.setAudioLabel(sound.isMuted());
  const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  if (isTouch) {
    void tryEnterFullscreen();
  }
  if (input.getSteerMode() === 'gyro') {
    const granted = await input.requestGyroPermission();
    if (!granted) {
      syncMenuSteerUI('buttons');
    }
  }
  menuOverlay.classList.add('hidden');
  raceResultsOverlay.classList.add('hidden');
  hudEl.classList.remove('hidden');

  clearAiCars();
  raceElapsedMs = 0;
  playerFinished = false;
  playerFinishTimeMs = null;

  if (selectedMode === 'race') {
    const playerSlot = Math.floor(Math.random() * 6);
    physics.resetToStart(playerSlot);

    const remainingTeams = TEAM_PRESETS.filter((t) => t.id !== selectedTeamId);
    const remainingSlots = [0, 1, 2, 3, 4, 5].filter((s) => s !== playerSlot);

    const lanePresets = [-2.8, 2.7, -1.3, 1.5, 0.1];
    const lookAheadPresets = [20, 26, 22, 32, 24];
    const apexStylePresets = [-1.0, 0.9, -0.4, 1.1, 0.2];
    remainingTeams.forEach((team, idx) => {
      const slot = remainingSlots[idx];
      const paceOffset = (idx - 2) * 0.018;
      const racer = new AiRacer(track, {
        team,
        difficulty: selectedDifficulty,
        paceOffset,
        baseLaneOffset: lanePresets[idx % lanePresets.length],
        brakingLookAhead: lookAheadPresets[idx % lookAheadPresets.length],
        apexStyle: apexStylePresets[idx % apexStylePresets.length],
        gridSlot: slot,
        totalLaps: selectedLaps,
        isWet: selectedWeather === 'wet'
      });
      const visual = createAiCarVisual(team.colorHex);
      visual.root.position.copy(racer.position);
      visual.root.rotation.set(0, racer.heading, 0);
      scene.add(visual.root);
      aiEntries.push({ racer, visual });
    });

    hud.setRaceHud(true, playerSlot + 1, 6, selectedLaps);
    hud.showToast(`隨機起跑排位：P${playerSlot + 1} / 6`, 2400);
  } else {
    physics.resetToStart();
    hud.setRaceHud(false, 1, 1, 1);
  }

  phase = 'countdown';
  countdownTimer = 0;
  lastLightStage = 0;
  hud.updateLights(0);
};

const returnToMenu = () => {
  phase = 'menu';
  clearAiCars();
  physics.resetToStart();
  ghostCar.setVisible(false);
  raceResultsOverlay.classList.add('hidden');
  hud.updateLights(-1);
  hud.setRaceHud(false, 1, 1, 1);
  hud.refreshMenuTrackRecords();
  hudEl.classList.add('hidden');
  menuOverlay.classList.remove('hidden');
  sound.setMuted(true);
};

btnStart.addEventListener('click', startCountdown);
btnMenu.addEventListener('click', returnToMenu);
btnRaceAgain.addEventListener('click', startCountdown);
btnResultsMenu.addEventListener('click', returnToMenu);

const updateTrophyCardInfo = () => {
  const idx = trophyRoom.getFocusIndex();
  const meta = TROPHY_TRACKS[idx];
  const rec = loadTrackRecord(meta.id);
  const gMode = trophyRoom.getGalleryMode();
  trophyTrackNameEl.textContent = meta.name;

  if (gMode === 'medals') {
    const dryMedal = getMedalForTime(meta.id, rec.bestLapMs, 'dry');
    const wetMedal = getMedalForTime(meta.id, rec.wetBestLapMs ?? null, 'wet');
    const bestTier = dryMedal ?? wetMedal;
    trophyTierBadgeEl.className = `trophy-tier-pill ${bestTier ?? ''}`;
    trophyTierBadgeEl.textContent = bestTier ? formatMedalBadge(bestTier) : '🔒 未達標';
    const dryStr = rec.bestLapMs !== null ? formatRaceTime(rec.bestLapMs) : '--:--.---';
    const wetStr =
      rec.wetBestLapMs !== null && rec.wetBestLapMs !== undefined
        ? formatRaceTime(rec.wetBestLapMs)
        : '--:--.---';
    trophyStatsLineEl.textContent = `☀ 晴天 ${dryStr} · 🌧 雨天 ${wetStr}`;
  } else {
    const tier = getTrophyTierForTrack(meta.id);
    trophyTierBadgeEl.className = `trophy-tier-pill ${tier ?? ''}`;
    trophyTierBadgeEl.textContent = tier ? formatMedalBadge(tier) : '🔒 未奪牌';
    const bestRankStr = rec.bestRaceRank ? `P${rec.bestRaceRank}` : '--';
    const winsStr = rec.raceWins ? ` · 冠軍 ×${rec.raceWins}` : '';
    const bestRaceStr = rec.bestRaceTimeMs ? ` (${formatRaceTime(rec.bestRaceTimeMs)})` : '';
    trophyStatsLineEl.textContent = `大獎賽最佳名次 ${bestRankStr}${bestRaceStr}${winsStr}`;
  }
};

btnGalleryTrophies.addEventListener('click', () => {
  trophyRoom.setGalleryMode('trophies');
  btnGalleryTrophies.classList.add('active');
  btnGalleryMedals.classList.remove('active');
  medalWeatherSwitch.classList.add('hidden');
  updateTrophyCardInfo();
});

btnGalleryMedals.addEventListener('click', () => {
  trophyRoom.setGalleryMode('medals');
  btnGalleryMedals.classList.add('active');
  btnGalleryTrophies.classList.remove('active');
  medalWeatherSwitch.classList.remove('hidden');
  updateTrophyCardInfo();
});

btnMedalDry.addEventListener('click', () => {
  trophyRoom.setMedalWeather('dry');
  btnMedalDry.classList.add('active');
  btnMedalWet.classList.remove('active');
  updateTrophyCardInfo();
});

btnMedalWet.addEventListener('click', () => {
  trophyRoom.setMedalWeather('wet');
  btnMedalWet.classList.add('active');
  btnMedalDry.classList.remove('active');
  updateTrophyCardInfo();
});

btnTrophyRoom.addEventListener('click', () => {
  phase = 'trophy';
  trophyRoom.scene.environment = scene.environment;
  trophyRoom.refreshTrophies();
  const currentIdx = Math.max(
    0,
    TROPHY_TRACKS.findIndex((t) => t.id === selectedTrackId)
  );
  trophyRoom.setFocusIndex(currentIdx);
  updateTrophyCardInfo();
  menuOverlay.classList.add('hidden');
  trophyOverlay.classList.remove('hidden');
});

btnTrophyBack.addEventListener('click', () => {
  phase = 'menu';
  trophyOverlay.classList.add('hidden');
  menuOverlay.classList.remove('hidden');
});

btnTrophyPrev.addEventListener('click', () => {
  trophyRoom.setFocusIndex(trophyRoom.getFocusIndex() - 1);
  updateTrophyCardInfo();
});

btnTrophyNext.addEventListener('click', () => {
  trophyRoom.setFocusIndex(trophyRoom.getFocusIndex() + 1);
  updateTrophyCardInfo();
});

let trophyDragging = false;
let trophyLastX = 0;
let trophyLastY = 0;
canvas.addEventListener('pointerdown', (e) => {
  if (phase !== 'trophy') return;
  trophyDragging = true;
  trophyLastX = e.clientX;
  trophyLastY = e.clientY;
});
window.addEventListener('pointermove', (e) => {
  if (!trophyDragging || phase !== 'trophy') return;
  trophyRoom.addOrbitDelta(e.clientX - trophyLastX, e.clientY - trophyLastY);
  trophyLastX = e.clientX;
  trophyLastY = e.clientY;
});
window.addEventListener('pointerup', () => {
  trophyDragging = false;
});

const handleResize = () => {
  window.scrollTo(0, 0);
  const w = Math.max(1, Math.round(window.visualViewport?.width ?? window.innerWidth));
  const h = Math.max(1, Math.round(window.visualViewport?.height ?? window.innerHeight));
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  trophyRoom.resize(w, h);
  renderer.setSize(w, h);
  composer.setSize(w, h);
};

const scheduleOrientationResize = () => {
  handleResize();
  window.setTimeout(handleResize, 120);
  window.setTimeout(handleResize, 380);
};

window.addEventListener('resize', scheduleOrientationResize);
window.addEventListener('orientationchange', scheduleOrientationResize);
window.visualViewport?.addEventListener('resize', handleResize);

// Helper vectors for camera tracking
const camWorldPos = new THREE.Vector3();
const camLookTarget = new THREE.Vector3();
const menuOrbitAngle = { value: 0 };

let lastTime = performance.now();

function animate(now: number) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const elapsed = now / 1000;

  if (phase === 'trophy') {
    trophyRoom.update(dt, elapsed);
    renderer.render(trophyRoom.scene, trophyRoom.camera);
    return;
  }

  const inputState = input.getInput(dt);
  let lightsCount = -1;

  if (phase === 'countdown') {
    countdownTimer += dt;
    if (countdownTimer < 5.2) {
      lightsCount = Math.min(5, Math.floor(countdownTimer / 0.9) + 1);
      if (lightsCount > lastLightStage) {
        lastLightStage = lightsCount;
        sound.playLightBeep(false);
      }
    } else {
      // Lights out!
      phase = 'racing';
      lightsCount = 0;
      sound.playLightBeep(true);
      hud.updateLights(0);
      const launchStatus = physics.triggerLaunchBoost(inputState.throttle);
      if (launchStatus === 'perfect') {
        hud.showToast('🚀 PERFECT LAUNCH! 完美彈射起步', 2200);
      } else if (launchStatus === 'good') {
        hud.showToast('⚡ GOOD LAUNCH! 起步良好', 1800);
      }
      window.setTimeout(() => hud.updateLights(-1), 900);
    }
    if (phase === 'countdown') {
      hud.updateLights(lightsCount, physics.rpm);
    }
  }

  // Update 3D gantry lights
  track.gantryLights.forEach((mat, idx) => {
    const isOn = phase === 'countdown' && idx < Math.max(0, lightsCount);
    mat.emissiveIntensity = isOn ? 4.5 : 0;
  });

  const telemetry = physics.step(
    dt,
    inputState,
    phase === 'racing' && !playerFinished,
    lightsCount
  );

  // Race Mode: Step AI opponents & resolve car-to-car collisions
  let aiMarkers: { x: number; z: number; color: string }[] = [];
  if (selectedMode === 'race' && phase !== 'menu' && aiEntries.length > 0) {
    if (phase === 'racing') {
      raceElapsedMs += dt * 1000;
      const participants = getSortedStandings();
      for (const entry of aiEntries) {
        entry.racer.step(dt, true, participants);
      }

      const bodies: CarCollisionBody[] = [
        {
          id: 'player',
          position: physics.position,
          heading: physics.heading,
          speedMs: physics.speedMs,
          lateralVel: physics.lateralVel,
          isPlayer: true
        },
        ...aiEntries.map((e) => ({
          id: e.racer.id,
          position: e.racer.position,
          heading: e.racer.heading,
          speedMs: e.racer.speedMs,
          lateralVel: e.racer.lateralVel,
          isPlayer: false
        }))
      ];

      const impact = resolveCarCollisions(bodies, (aiId, awaySign) => {
        const hit = aiEntries.find((e) => e.racer.id === aiId);
        hit?.racer.triggerYield(awaySign, 0.9);
      });
      physics.speedMs = bodies[0].speedMs;
      physics.lateralVel = bodies[0].lateralVel;
      for (let i = 0; i < aiEntries.length; i++) {
        aiEntries[i].racer.speedMs = bodies[i + 1].speedMs;
        aiEntries[i].racer.lateralVel = bodies[i + 1].lateralVel;
      }

      if (impact && now - lastCollisionAudioMs > 160) {
        lastCollisionAudioMs = now;
        physics.applyCollisionJolt(impact.intensity, impact.side);
        impactShake = Math.max(impactShake, impact.intensity * 0.24);
        particles.emitImpactSparks(physics.position, physics.heading, impact.side, impact.intensity);
        sound.playCollision(impact.intensity);
      }

      const standings = getSortedStandings();
      const playerRank = standings.findIndex((s) => s.isPlayer) + 1;
      hud.setRaceHud(true, playerRank, 6, selectedLaps);
    }

    for (const entry of aiEntries) {
      entry.visual.root.position.copy(entry.racer.position);
      entry.visual.root.rotation.set(0, entry.racer.heading, 0);
      entry.visual.updateVisuals(entry.racer.speedMs, entry.racer.steerAngle, dt);
    }

    aiMarkers = aiEntries.map((e) => ({
      x: e.racer.position.x,
      z: e.racer.position.z,
      color: e.racer.team.cssColor
    }));
  }

  // Sync car transform
  car.root.position.copy(physics.position);
  car.root.rotation.set(0, physics.heading, 0);

  car.updateVisuals({
    speedMs: physics.speedMs,
    steerAngle: physics.steerAngle,
    brake: telemetry.brake,
    rpmRatio: telemetry.rpm / telemetry.maxRpm,
    gear: telemetry.gear,
    speedKmh: telemetry.speedKmh,
    drsActive: telemetry.drsActive,
    rollAngle: physics.rollAngle,
    pitchAngle: physics.pitchAngle,
    dt,
    elapsed
  });

  // Update particle effects (sparks, tire smoke, gravel dust, rain & wet spray, skidmarks)
  particles.update(
    dt,
    physics.position,
    physics.heading,
    telemetry.speedKmh,
    telemetry.brake,
    physics.steerAngle,
    telemetry.lateralG,
    telemetry.onCurb,
    telemetry.offTrack,
    selectedWeather === 'wet'
  );

  // Keep directional shadow box centered on the car
  track.update?.(dt);
  sunLight.position.copy(physics.position).addScaledVector(sunDir, 85);
  sunLight.target.position.copy(physics.position);
  sunLight.target.updateMatrixWorld();

  // Camera placement
  if (phase === 'menu') {
    menuOrbitAngle.value += dt * 0.25;
    const radius = 6.2;
    camera.position.set(
      physics.position.x + Math.sin(menuOrbitAngle.value) * radius,
      physics.position.y + 2.1,
      physics.position.z + Math.cos(menuOrbitAngle.value) * radius
    );
    camera.lookAt(physics.position.x, physics.position.y + 0.55, physics.position.z);
  } else {
    car.root.updateMatrixWorld(true);
    const anchor =
      cameraMode === 'cockpit'
        ? car.cockpitCamAnchor
        : cameraMode === 'chase'
          ? car.chaseCamAnchor
          : car.tCamAnchor;
    anchor.getWorldPosition(camWorldPos);

    // Advanced Dynamic Camera: high-speed aero vibration + curb rumble + collision jolt + G-force surge
    const speedNorm = Math.min(1, telemetry.speedKmh / 330);
    const aeroShake = speedNorm * speedNorm * (cameraMode === 'chase' ? 0.015 : 0.009);
    const curbShake = telemetry.onCurb && telemetry.speedKmh > 25 ? 0.022 : 0;
    const offTrackShake = telemetry.offTrack && telemetry.speedKmh > 20 ? 0.032 : 0;
    const totalShake = aeroShake + curbShake + offTrackShake + impactShake;
    impactShake = Math.max(0, impactShake - dt * 1.15);

    const shakeX = (Math.random() - 0.5) * totalShake;
    const shakeY = (Math.random() - 0.5) * totalShake * 1.25;

    // Longitudinal G-force subtle head surge (recoil on accel, lean forward on brake)
    const surgeScale = cameraMode === 'chase' ? 0.035 : 0.018;
    const surgeOffset = THREE.MathUtils.clamp(-telemetry.longitudinalG * surgeScale, -0.14, 0.14);
    camWorldPos.x += Math.sin(physics.heading) * surgeOffset + shakeX;
    camWorldPos.z += Math.cos(physics.heading) * surgeOffset;
    camWorldPos.y += shakeY;

    // Look-to-apex lead based on steering angle
    const lookDist = cameraMode === 'cockpit' ? 14 : cameraMode === 'chase' ? 9.5 : 14;
    const lookYOffset = cameraMode === 'cockpit' ? 0.42 : cameraMode === 'chase' ? 0.78 : 0.28;
    const apexLead = physics.steerAngle * (cameraMode === 'chase' ? 2.4 : 3.8) * speedNorm;
    const leftX = Math.cos(physics.heading);
    const leftZ = -Math.sin(physics.heading);

    camLookTarget.set(
      physics.position.x + Math.sin(physics.heading) * lookDist + leftX * apexLead,
      physics.position.y + lookYOffset,
      physics.position.z + Math.cos(physics.heading) * lookDist + leftZ * apexLead
    );

    if (cameraMode === 'chase') {
      camera.position.lerp(camWorldPos, 1 - Math.exp(-14 * dt));
    } else {
      camera.position.copy(camWorldPos);
    }
    camera.lookAt(camLookTarget);

    // Dynamic FOV for visceral sense of speed
    const baseFov = cameraMode === 'cockpit' ? 75 : cameraMode === 'chase' ? 60 : 68;
    const speedFovBoost = (telemetry.speedKmh / 330) * 14;
    const targetFov = baseFov + speedFovBoost;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 0.14);
      camera.updateProjectionMatrix();
    }
  }

  if (phase !== 'menu') {
    const ghostPose =
      selectedMode === 'timetrial' && phase === 'racing' ? physics.getGhostPose() : null;
    if (ghostPose) {
      ghostCar.setPose(ghostPose.x, ghostPose.y, ghostPose.z, ghostPose.heading);
      ghostCar.setVisible(true);
    } else {
      ghostCar.setVisible(false);
    }
    hud.update(telemetry, ghostPose, aiMarkers);
    sound.update(telemetry);
  } else {
    ghostCar.setVisible(false);
  }

  composer.render();
}

requestAnimationFrame(animate);
