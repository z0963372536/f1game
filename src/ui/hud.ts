import type { TrackData } from '../graphics/track';
import {
  formatMedalBadge,
  getMedalForTime,
  getNextTargetForTime,
  getTargetsForWeather,
  loadTimeTrialForWeather
} from '../records/trackRecords';
import type { CameraMode, TelemetryState, TrackId, WeatherMode } from '../types';

function formatLapTime(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return '--:--.---';
  const totalMs = Math.max(0, Math.round(ms));
  const mins = Math.floor(totalMs / 60000);
  const secs = Math.floor((totalMs % 60000) / 1000);
  const millis = totalMs % 1000;
  return `${mins}:${String(secs).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

function formatSectorTime(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return '--.--';
  return (ms / 1000).toFixed(2);
}

export class HudManager {
  private lapEl = document.getElementById('hud-lap')!;
  private totalLapsEl = document.getElementById('hud-total-laps')!;
  private posBadgeEl = document.getElementById('hud-pos-badge')!;
  private posNumEl = document.getElementById('hud-pos-num')!;
  private posTotalEl = document.getElementById('hud-pos-total')!;
  private sectorEl = document.getElementById('hud-sector')!;
  private currentLapEl = document.getElementById('hud-current-lap')!;
  private deltaEl = document.getElementById('hud-delta')!;
  private bestLapEl = document.getElementById('hud-best-lap')!;
  private lastLapEl = document.getElementById('hud-last-lap')!;
  private targetLabelEl = document.getElementById('hud-target-label')!;
  private medalTargetEl = document.getElementById('hud-medal-target')!;
  private s1El = document.getElementById('hud-s1')!;
  private s2El = document.getElementById('hud-s2')!;
  private s3El = document.getElementById('hud-s3')!;

  private speedEl = document.getElementById('hud-speed')!;
  private gearEl = document.getElementById('hud-gear')!;
  private suggestGearEl = document.getElementById('hud-suggest-gear')!;
  private mfdGearEl = document.getElementById('hud-mfd-gear')!;
  private shiftFlagEl = document.getElementById('hud-shift-flag')!;
  private throttleFill = document.getElementById('hud-throttle-fill')!;
  private brakeFill = document.getElementById('hud-brake-fill')!;
  private gforceEl = document.getElementById('hud-gforce')!;
  private drsTagEl = document.getElementById('hud-drs-tag')!;
  private touchDrsBtn = document.getElementById('touch-drs-btn');
  private camLabelEl = document.getElementById('hud-cam-label')!;
  private audioLabelEl = document.getElementById('hud-audio-label')!;
  private toastEl = document.getElementById('hud-toast')!;
  private medalCelEl = document.getElementById('medal-celebration')!;
  private medalCelIconEl = document.getElementById('medal-cel-icon')!;
  private medalCelTitleEl = document.getElementById('medal-cel-title')!;
  private medalCelSubEl = document.getElementById('medal-cel-sub')!;
  private medalCelTimer: number | null = null;
  private vignetteEl = document.getElementById('speed-vignette')!;

  private tireFills = [
    document.querySelector('#tire-fl .gt-tire-fill') as HTMLElement,
    document.querySelector('#tire-fr .gt-tire-fill') as HTMLElement,
    document.querySelector('#tire-rl .gt-tire-fill') as HTMLElement,
    document.querySelector('#tire-rr .gt-tire-fill') as HTMLElement
  ];
  private fuelPctEl = document.getElementById('hud-fuel-pct')!;
  private fuelLapsEl = document.getElementById('hud-fuel-laps')!;

  private speedoCanvas = document.getElementById('speedo-canvas') as HTMLCanvasElement;
  private speedoCtx = this.speedoCanvas.getContext('2d')!;
  private tachCanvas = document.getElementById('tach-canvas') as HTMLCanvasElement;
  private tachCtx = this.tachCanvas.getContext('2d')!;
  private mfdCanvas = document.getElementById('mfd-canvas') as HTMLCanvasElement;
  private mfdCtx = this.mfdCanvas.getContext('2d')!;
  private mobileClusterCanvas = document.getElementById('mobile-cluster-canvas') as HTMLCanvasElement;
  private mobileClusterCtx = this.mobileClusterCanvas.getContext('2d')!;

  private lightsOverlay = document.getElementById('lights-overlay')!;
  private lightsText = document.getElementById('lights-text')!;
  private launchRpmWrap = document.getElementById('launch-rpm-wrap');
  private launchRpmFill = document.getElementById('launch-rpm-fill');
  private lightPods = Array.from(document.querySelectorAll('.light-pod'));
  private tireCompounds = Array.from(document.querySelectorAll<HTMLElement>('.gt-tire-compound'));

  private rpmSegs: HTMLDivElement[] = [];
  private minimapCanvas = document.getElementById('minimap-canvas') as HTMLCanvasElement;
  private minimapCtx = this.minimapCanvas.getContext('2d')!;
  private mapPoints: { x: number; y: number }[] = [];
  private mapBounds = { minX: 0, maxX: 1, minZ: 0, maxZ: 1, scale: 1, offX: 0, offY: 0 };
  private toastTimer: number | null = null;
  private totalDistanceKm = 82808.9;
  private lastTickTime = performance.now();
  private trackId: TrackId = 'classic';
  private weather: WeatherMode = 'dry';

  constructor(track: TrackData, trackId: TrackId = 'classic') {
    this.trackId = trackId;
    this.buildRpmStrip();
    this.initMinimap(track);
    this.refreshMenuTrackRecords();
  }

  public setTrack(track: TrackData, trackId?: TrackId) {
    if (trackId) this.trackId = trackId;
    this.initMinimap(track);
  }

  public setWeather(weather: WeatherMode) {
    this.weather = weather;
    const isWet = weather === 'wet';
    this.tireCompounds.forEach((el) => {
      el.textContent = isWet ? 'W' : 'SS';
      el.style.color = isWet ? '#38bdf8' : '';
    });
    this.refreshMenuTrackRecords();
  }

  public refreshMenuTrackRecords() {
    const cards = document.querySelectorAll<HTMLElement>('.track-card[data-track]');
    cards.forEach((card) => {
      const id = card.getAttribute('data-track') as TrackId | null;
      if (!id) return;
      let recEl = card.querySelector<HTMLElement>('.track-record');
      if (!recEl) {
        recEl = document.createElement('small');
        recEl.className = 'track-record';
        card.appendChild(recEl);
      }
      const rec = loadTimeTrialForWeather(id, this.weather);
      const medal = getMedalForTime(id, rec.bestLapMs, this.weather);
      recEl.classList.remove('medal-gold', 'medal-silver', 'medal-bronze');
      if (rec.bestLapMs !== null) {
        if (medal) recEl.classList.add(`medal-${medal}`);
        const badge = medal ? `${formatMedalBadge(medal)} · ` : '';
        recEl.textContent = `${badge}BEST ${formatLapTime(rec.bestLapMs)}`;
      } else {
        const targets = getTargetsForWeather(id, this.weather);
        recEl.textContent = `🥇 GOLD ${formatLapTime(targets.goldMs)}`;
      }
    });
  }

  private buildRpmStrip() {
    const container = document.getElementById('rpm-leds')!;
    container.innerHTML = '';
    for (let i = 0; i < 48; i++) {
      const seg = document.createElement('div');
      seg.className = 'gt-rpm-seg';
      container.appendChild(seg);
      this.rpmSegs.push(seg);
    }
  }

  private initMinimap(track: TrackData) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const s of track.samples) {
      if (s.position.x < minX) minX = s.position.x;
      if (s.position.x > maxX) maxX = s.position.x;
      if (s.position.z < minZ) minZ = s.position.z;
      if (s.position.z > maxZ) maxZ = s.position.z;
    }

    const w = this.minimapCanvas.width;
    const h = this.minimapCanvas.height;
    const pad = 16;
    const spanX = Math.max(1, maxX - minX);
    const spanZ = Math.max(1, maxZ - minZ);
    const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanZ);
    const offX = (w - spanX * scale) * 0.5 - minX * scale;
    const offY = (h - spanZ * scale) * 0.5 - minZ * scale;

    this.mapBounds = { minX, maxX, minZ, maxZ, scale, offX, offY };
    this.mapPoints = track.samples
      .filter((_, idx) => idx % 4 === 0)
      .map((s) => ({
        x: s.position.x * scale + offX,
        y: s.position.z * scale + offY
      }));
  }

  public setCameraLabel(mode: CameraMode) {
    this.camLabelEl.textContent =
      mode === 'cockpit' ? 'COCKPIT' : mode === 'chase' ? 'CHASE' : 'T-CAM';
  }

  public setAudioLabel(muted: boolean) {
    this.audioLabelEl.textContent = muted ? 'OFF' : 'ON';
  }

  public showToast(msg: string, durationMs = 2200) {
    this.toastEl.textContent = msg;
    this.toastEl.classList.remove('hidden');
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.add('hidden');
    }, durationMs);
  }

  public showMedalCelebration(
    tier: 'gold' | 'silver' | 'bronze',
    lapMs: number,
    weather: WeatherMode,
    isBest: boolean
  ) {
    this.medalCelIconEl.textContent = tier === 'gold' ? '🥇' : tier === 'silver' ? '🥈' : '🥉';
    this.medalCelTitleEl.textContent =
      tier === 'gold'
        ? 'GOLD MEDAL! 金牌達成！'
        : tier === 'silver'
          ? 'SILVER MEDAL! 銀牌達成！'
          : 'BRONZE MEDAL! 銅牌達成！';
    const wTag = weather === 'wet' ? '🌧 WET' : '☀ DRY';
    const bestTag = isBest ? ' · NEW BEST!' : '';
    this.medalCelSubEl.textContent = `${formatLapTime(lapMs)} · ${wTag}${bestTag}`;
    this.medalCelEl.classList.remove('hidden', 'gold', 'silver', 'bronze');
    this.medalCelEl.classList.add(tier);
    if (this.medalCelTimer !== null) {
      window.clearTimeout(this.medalCelTimer);
    }
    this.medalCelTimer = window.setTimeout(() => {
      this.medalCelEl.classList.add('hidden');
    }, 3400);
  }

  public updateLights(lightsCount: number, rpm = 0) {
    if (lightsCount < 0) {
      this.lightsOverlay.classList.add('hidden');
      return;
    }
    this.lightsOverlay.classList.remove('hidden');
    this.lightPods.forEach((pod, idx) => {
      pod.classList.toggle('on', idx < lightsCount);
    });
    if (this.launchRpmWrap) {
      this.launchRpmWrap.style.display = lightsCount > 0 ? 'flex' : 'none';
    }
    if (this.launchRpmFill) {
      const pct = Math.min(100, Math.max(0, (rpm / 13200) * 100));
      this.launchRpmFill.style.width = `${pct.toFixed(1)}%`;
    }
    this.lightsText.textContent =
      lightsCount === 0 ? 'LIGHTS OUT & AWAY WE GO!' : 'STAND BY...';
  }

  public setRaceHud(isRace: boolean, positionRank: number, totalCars: number, totalLaps: number) {
    this.posBadgeEl.classList.toggle('hidden', !isRace);
    if (isRace) {
      const suffix =
        positionRank === 1 ? 'st' : positionRank === 2 ? 'nd' : positionRank === 3 ? 'rd' : 'th';
      this.posNumEl.innerHTML = `${positionRank}<span style="font-size:0.46em;vertical-align:super;margin-left:1px">${suffix}</span>`;
      this.posNumEl.classList.remove('p1', 'p2', 'p3');
      if (positionRank === 1) this.posNumEl.classList.add('p1');
      else if (positionRank === 2) this.posNumEl.classList.add('p2');
      else if (positionRank === 3) this.posNumEl.classList.add('p3');
      this.posTotalEl.textContent = `/ ${totalCars}`;
      this.totalLapsEl.textContent = `/${totalLaps}`;
    } else {
      this.totalLapsEl.textContent = '';
    }
  }

  public update(
    t: TelemetryState,
    ghostPos: { x: number; z: number } | null = null,
    aiMarkers: { x: number; z: number; color: string }[] = []
  ) {
    const now = performance.now();
    const dtHours = Math.min(0.1, (now - this.lastTickTime) / 1000) / 3600;
    this.lastTickTime = now;
    this.totalDistanceKm += t.speedKmh * dtHours;

    this.lapEl.textContent = String(t.lapNumber);
    this.sectorEl.textContent = `S${t.sectorIndex + 1}`;
    this.currentLapEl.textContent = formatLapTime(t.currentLapTimeMs);
    this.bestLapEl.textContent = formatLapTime(t.bestLapTimeMs);
    this.lastLapEl.textContent = formatLapTime(t.lastLapTimeMs);

    const earnedMedal = getMedalForTime(this.trackId, t.bestLapTimeMs, this.weather);
    const nextTarget = getNextTargetForTime(this.trackId, t.bestLapTimeMs, this.weather);
    const tierIcon = nextTarget.tier === 'gold' ? '🥇' : nextTarget.tier === 'silver' ? '🥈' : '🥉';
    if (earnedMedal === 'gold') {
      this.targetLabelEl.textContent = 'MEDAL';
      this.medalTargetEl.textContent = '🥇 GOLD';
      this.medalTargetEl.style.color = '#fde047';
    } else {
      this.targetLabelEl.textContent = 'TARGET';
      this.medalTargetEl.textContent = `${tierIcon} ${formatLapTime(nextTarget.targetMs)}`;
      this.medalTargetEl.style.color = '#cbd5e1';
    }

    // Live Delta vs Best Lap
    if (t.liveDeltaMs === null) {
      this.deltaEl.textContent = '---';
      this.deltaEl.className = 'lap-delta';
    } else {
      const sign = t.liveDeltaMs <= 0 ? '-' : '+';
      this.deltaEl.textContent = `${sign}${(Math.abs(t.liveDeltaMs) / 1000).toFixed(3)}`;
      this.deltaEl.className = `lap-delta ${t.liveDeltaMs <= 0 ? 'ahead' : 'behind'}`;
    }

    // Sector splits with best-sector highlight
    const secEls = [this.s1El, this.s2El, this.s3El];
    for (let i = 0; i < 3; i++) {
      secEls[i].textContent = formatSectorTime(t.sectorTimesMs[i]);
      const cur = t.sectorTimesMs[i];
      const best = t.bestSectorTimesMs[i];
      if (cur !== null && best !== null && cur <= best + 5) {
        secEls[i].style.color = '#c084fc';
      } else {
        secEls[i].style.color = '#f8fafc';
      }
    }

    // Top Trapezoid: Speed, Gear, Suggested Gear & RPM Strip
    const gearText = t.gear === 0 ? 'R' : String(t.gear);
    this.speedEl.textContent = String(Math.round(t.speedKmh));
    this.gearEl.textContent = gearText;
    this.mfdGearEl.textContent = gearText;

    const rpmNorm = Math.max(0, Math.min(1, t.rpm / t.maxRpm));
    const showShift = rpmNorm > 0.89 && t.gear > 0 && t.gear < 8;
    this.shiftFlagEl.classList.toggle('active', showShift);
    this.suggestGearEl.textContent = showShift ? String(t.gear + 1) : '';

    const activeCount = Math.round(rpmNorm * this.rpmSegs.length);
    for (let i = 0; i < this.rpmSegs.length; i++) {
      this.rpmSegs[i].classList.toggle('on', i < activeCount);
    }

    // Vertical Brake & Throttle Bars
    this.throttleFill.style.height = `${Math.round(t.throttle * 100)}%`;
    this.brakeFill.style.height = `${Math.round(t.brake * 100)}%`;

    // 4-Tire Wear
    for (let i = 0; i < 4; i++) {
      const w = t.tireWear[i];
      const el = this.tireFills[i];
      if (el) {
        el.style.height = `${Math.round(w)}%`;
        el.style.backgroundColor = w > 75 ? '#f1f5f9' : w > 45 ? '#fbbf24' : '#ef4444';
      }
    }

    // Fuel & G-Force
    this.fuelPctEl.textContent = `${Math.round(t.fuelPercent)}%`;
    this.fuelLapsEl.textContent = `~${t.fuelLapsRemaining.toFixed(0)}L`;
    const totalG = Math.hypot(t.lateralG, t.longitudinalG);
    this.gforceEl.textContent = `${totalG.toFixed(1)}G`;
    this.drsTagEl.textContent = t.drsActive ? 'DRS ON' : t.drsAvailable ? 'DRS [E]' : 'AUTO';
    this.drsTagEl.style.color = t.drsActive ? '#22c55e' : t.drsAvailable ? '#fbbf24' : '#cbd5e1';
    if (this.touchDrsBtn) {
      this.touchDrsBtn.classList.toggle('ready', t.drsAvailable && !t.drsActive);
      this.touchDrsBtn.classList.toggle('active', t.drsActive);
    }

    this.vignetteEl.style.opacity = (0.3 + Math.min(0.45, (t.speedKmh / 330) * 0.45)).toFixed(2);

    this.drawSpeedometer(t.speedKmh, t.fuelPercent, t.brake);
    this.drawTachometer(rpmNorm, t.throttle);
    this.drawMFD(totalG, t.throttle);
    this.drawMobileCluster(t, rpmNorm);
    this.drawMinimap(t, ghostPos, aiMarkers);
  }

  private drawSpeedometer(speedKmh: number, fuelPercent: number, brake: number) {
    const ctx = this.speedoCtx;
    const w = this.speedoCanvas.width;
    const h = this.speedoCanvas.height;
    ctx.clearRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.52;
    const r = 70;
    const startA = Math.PI * 0.75;
    const endA = Math.PI * 2.25;
    const span = endA - startA;

    // Dial backdrop (more transparent so track stays visible)
    ctx.fillStyle = 'rgba(18, 20, 26, 0.28)';
    ctx.beginPath();
    ctx.arc(cx, cy, r + 4, startA - 0.05, endA + 0.05);
    ctx.fill();

    // Base ring
    ctx.beginPath();
    ctx.arc(cx, cy, r, startA, endA);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Active white speed sweep arc (0..360 km/h)
    const speedRatio = Math.min(1, speedKmh / 360);
    ctx.beginPath();
    ctx.arc(cx, cy, r, startA, startA + span * speedRatio);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 5;
    ctx.stroke();

    // Ticks & Labels (0, 60, 120, 180, 240, 300, 360)
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let s = 0; s <= 360; s += 20) {
      const a = startA + (s / 360) * span;
      const isMajor = s % 60 === 0;
      const rIn = r - (isMajor ? 10 : 6);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn);
      ctx.lineTo(cx + Math.cos(a) * (r - 2), cy + Math.sin(a) * (r - 2));
      ctx.strokeStyle = isMajor ? '#ffffff' : 'rgba(255,255,255,0.45)';
      ctx.lineWidth = isMajor ? 1.6 : 1;
      ctx.stroke();

      if (isMajor) {
        const lr = r - 19;
        ctx.fillStyle = '#e2e8f0';
        ctx.fillText(String(s), cx + Math.cos(a) * lr, cy + Math.sin(a) * lr);
      }
    }

    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = '9px sans-serif';
    ctx.fillText('km/h', cx, cy - 28);

    // Brake (!) icon inside dial
    if (brake > 0.1) {
      ctx.strokeStyle = '#ef4444';
      ctx.fillStyle = '#ef4444';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx + 28, cy - 12, 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = 'bold 10px sans-serif';
      ctx.fillText('!', cx + 28, cy - 12);
    }

    // Inner Fuel Sub-Dial (E -- F)
    const fCy = cy + 20;
    const fR = 22;
    const fStart = Math.PI * 0.9;
    const fEnd = Math.PI * 2.1;
    ctx.beginPath();
    ctx.arc(cx, fCy, fR, fStart, fEnd);
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, fCy, fR, fStart, fStart + (fEnd - fStart) * (fuelPercent / 100));
    ctx.strokeStyle = fuelPercent < 18 ? '#ef4444' : '#f8fafc';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 8px sans-serif';
    ctx.fillText('E', cx - 28, fCy + 6);
    ctx.fillText('F', cx + 28, fCy + 6);
    ctx.fillText('⛽', cx, fCy + 1);

    // Digital Odometer Box
    ctx.fillStyle = 'rgba(10, 12, 16, 0.48)';
    ctx.fillRect(cx - 32, cy + 36, 64, 15);
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.strokeRect(cx - 32, cy + 36, 64, 15);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 9.5px monospace';
    ctx.fillText(this.totalDistanceKm.toFixed(1).padStart(8, '0'), cx, cy + 44);
  }

  private drawTachometer(rpmNorm: number, throttle: number) {
    const ctx = this.tachCtx;
    const w = this.tachCanvas.width;
    const h = this.tachCanvas.height;
    ctx.clearRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.52;
    const r = 70;
    const startA = Math.PI * 0.75;
    const endA = Math.PI * 2.25;
    const span = endA - startA;

    // Dial backdrop (more transparent so track stays visible)
    ctx.fillStyle = 'rgba(18, 20, 26, 0.28)';
    ctx.beginPath();
    ctx.arc(cx, cy, r + 4, startA - 0.05, endA + 0.05);
    ctx.fill();

    // Base ring
    ctx.beginPath();
    ctx.arc(cx, cy, r, startA, endA);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Redline zone (11.5..13.2 -> 87%..100%)
    ctx.beginPath();
    ctx.arc(cx, cy, r, startA + span * 0.85, endA);
    ctx.strokeStyle = 'rgba(220, 38, 38, 0.6)';
    ctx.lineWidth = 5;
    ctx.stroke();

    // Glowing Crimson RPM Sweep Arc
    ctx.beginPath();
    ctx.arc(cx, cy, r, startA, startA + span * rpmNorm);
    ctx.strokeStyle = '#ff3b3b';
    ctx.lineWidth = 5.5;
    ctx.stroke();

    // Ticks & Labels (0..14 x1000rpm)
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let k = 0; k <= 14; k++) {
      const a = startA + (k / 14) * span;
      const isMajor = k % 2 === 0;
      const rIn = r - (isMajor ? 10 : 6);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn);
      ctx.lineTo(cx + Math.cos(a) * (r - 2), cy + Math.sin(a) * (r - 2));
      ctx.strokeStyle = k >= 12 ? '#ef4444' : isMajor ? '#ffffff' : 'rgba(255,255,255,0.45)';
      ctx.lineWidth = isMajor ? 1.6 : 1;
      ctx.stroke();

      if (isMajor) {
        const lr = r - 19;
        ctx.fillStyle = k >= 12 ? '#fca5a5' : '#e2e8f0';
        ctx.fillText(String(k), cx + Math.cos(a) * lr, cy + Math.sin(a) * lr);
      }
    }

    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = '8.5px sans-serif';
    ctx.fillText('x1000rpm', cx, cy - 28);

    // Inner Turbo / Boost Sub-Dial (-1 .. 0 .. 1 .. 2 x100 kPa)
    const bCy = cy + 20;
    const bR = 21;
    const bStart = Math.PI * 0.72;
    const bEnd = Math.PI * 2.28;
    ctx.beginPath();
    ctx.arc(cx, bCy, bR, bStart, bEnd);
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 3;
    ctx.stroke();

    const boostNorm = Math.min(1, 0.18 + throttle * rpmNorm * 0.82);
    ctx.beginPath();
    ctx.arc(cx, bCy, bR, bStart, bStart + (bEnd - bStart) * boostNorm);
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '8px sans-serif';
    ctx.fillText('x100', cx, bCy + 19);
    ctx.fillText('kPa', cx, bCy + 27);
  }

  private drawMFD(totalG: number, throttle: number) {
    const ctx = this.mfdCtx;
    const w = this.mfdCanvas.width;
    const h = this.mfdCanvas.height;
    ctx.clearRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.92;
    const r = 46;
    const startA = Math.PI * 1.12;
    const endA = Math.PI * 1.88;
    const span = endA - startA;

    // Blue outer arc
    ctx.beginPath();
    ctx.arc(cx, cy, r, startA, endA);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Inner segmented white load arc (G-force / traction load)
    const loadRatio = Math.min(1, Math.max(0.15, (totalG / 4.2) * 0.7 + throttle * 0.3));
    const segs = 12;
    const litSegs = Math.round(loadRatio * segs);
    for (let i = 0; i < segs; i++) {
      const a0 = startA + (i / segs) * span + 0.015;
      const a1 = startA + ((i + 1) / segs) * span - 0.015;
      ctx.beginPath();
      ctx.arc(cx, cy, r - 6, a0, a1);
      ctx.strokeStyle = i < litSegs ? '#ffffff' : 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 4;
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = 'bold 8px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('LOW', 20, h - 6);
    ctx.fillText('HIGH', w - 20, h - 6);
  }

  private drawMobileCluster(t: TelemetryState, rpmNorm: number) {
    const ctx = this.mobileClusterCtx;
    const w = this.mobileClusterCanvas.width;
    const h = this.mobileClusterCanvas.height;
    ctx.clearRect(0, 0, w, h);

    const arcCx = 66;
    const arcCy = 66;
    const arcR = 54;
    const stripEndX = w - 24;
    const topY = arcCy - arcR; // 12
    const innerR = 32;
    const stripBotY = arcCy - innerR; // 34

    // 1. Left-Arc + Top-Horizontal RPM Track (Mustang Track Mode style)
    const drawRail = (r: number, yVal: number) => {
      ctx.beginPath();
      ctx.arc(arcCx, arcCy, r, Math.PI * 0.72, Math.PI * 1.5);
      ctx.lineTo(stripEndX, yVal);
      ctx.strokeStyle = 'rgba(239, 35, 35, 0.85)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    };
    drawRail(arcR, topY);
    drawRail(innerR, stripBotY);

    // Progressive RPM color fill: blue (low) -> white (mid) -> amber -> red (approaching shift)
    const arcFrac = 0.25; // 0..3.25k on left arc, 3.25k..13k on horizontal bar
    const midR = (arcR + innerR) * 0.5;
    const bandW = arcR - innerR - 3;

    const fillArcNorm = Math.min(1, rpmNorm / arcFrac);
    if (fillArcNorm > 0) {
      const a0 = Math.PI * 0.72;
      const a1 = a0 + (Math.PI * 1.5 - a0) * fillArcNorm;
      ctx.beginPath();
      ctx.arc(arcCx, arcCy, midR, a0, a1);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
      ctx.lineWidth = bandW;
      ctx.stroke();
    }
    if (rpmNorm > arcFrac) {
      const barFrac = (rpmNorm - arcFrac) / (1 - arcFrac);
      const fillX = arcCx + (stripEndX - arcCx) * barFrac;
      const grad = ctx.createLinearGradient(arcCx, 0, stripEndX, 0);
      grad.addColorStop(0.0, 'rgba(56, 189, 248, 0.70)');
      grad.addColorStop(0.55, 'rgba(224, 242, 254, 0.85)');
      grad.addColorStop(0.75, 'rgba(251, 146, 60, 0.90)');
      grad.addColorStop(0.92, 'rgba(239, 35, 35, 0.96)');
      ctx.fillStyle = grad;
      ctx.fillRect(arcCx, topY + 1.5, fillX - arcCx, bandW);
    }

    // RPM Ticks & Numbers (0..13)
    ctx.font = 'bold 9.5px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let k = 0; k <= 13; k++) {
      const frac = k / 13;
      const isRedline = k >= 11;
      if (frac <= arcFrac) {
        const a = Math.PI * 0.72 + (frac / arcFrac) * (Math.PI * 1.5 - Math.PI * 0.72);
        ctx.beginPath();
        ctx.moveTo(arcCx + Math.cos(a) * (arcR - 7), arcCy + Math.sin(a) * (arcR - 7));
        ctx.lineTo(arcCx + Math.cos(a) * (arcR - 1), arcCy + Math.sin(a) * (arcR - 1));
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        ctx.fillStyle = '#f8fafc';
        ctx.fillText(String(k), arcCx + Math.cos(a) * (arcR - 14), arcCy + Math.sin(a) * (arcR - 14));
      } else {
        const x = arcCx + ((frac - arcFrac) / (1 - arcFrac)) * (stripEndX - arcCx);
        ctx.beginPath();
        ctx.moveTo(x, topY + 1);
        ctx.lineTo(x, isRedline ? stripBotY - 1 : topY + 6);
        ctx.strokeStyle = isRedline ? '#ef4444' : '#ffffff';
        ctx.lineWidth = isRedline ? 1.8 : 1.2;
        ctx.stroke();

        ctx.fillStyle = isRedline ? '#fca5a5' : '#f8fafc';
        ctx.fillText(String(k), x, topY + 14);
      }
    }

    // Crisp White RPM Pointer Needle
    if (rpmNorm <= arcFrac) {
      const a = Math.PI * 0.72 + (rpmNorm / arcFrac) * (Math.PI * 1.5 - Math.PI * 0.72);
      ctx.beginPath();
      ctx.moveTo(arcCx + Math.cos(a) * innerR, arcCy + Math.sin(a) * innerR);
      ctx.lineTo(arcCx + Math.cos(a) * arcR, arcCy + Math.sin(a) * arcR);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.6;
      ctx.stroke();
    } else {
      const x = arcCx + ((rpmNorm - arcFrac) / (1 - arcFrac)) * (stripEndX - arcCx);
      ctx.beginPath();
      ctx.moveTo(x, topY);
      ctx.lineTo(x, stripBotY);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(226, 232, 240, 0.8)';
    ctx.font = '8px sans-serif';
    ctx.fillText('RPM x1000', arcCx + 10, arcCy + 16);

    // 2. Frameless Center/Right Digital Speed + Gear + Fuel Readout
    const centerX = 252;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 6;

    // Wide & Bold Digital Speed
    ctx.save();
    ctx.translate(centerX - 14, 75);
    ctx.scale(1.22, 1.0);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 38px "Arial Black", "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(String(Math.round(t.speedKmh)), 0, 0);
    ctx.restore();

    ctx.fillStyle = 'rgba(203, 213, 225, 0.85)';
    ctx.font = '900 10px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('KM/H', centerX - 8, 83);

    // Wide & Bold Gear (colored amber/red near shift)
    ctx.save();
    ctx.translate(centerX + 56, 75);
    ctx.scale(1.22, 1.0);
    ctx.fillStyle = rpmNorm > 0.88 ? '#ef4444' : '#fbbf24';
    ctx.font = '900 38px "Arial Black", "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(t.gear === 0 ? 'R' : String(t.gear), 0, 0);
    ctx.restore();

    // Gear strip (R 1 2 3 4 5 6 7 8)
    const gears = ['R', '1', '2', '3', '4', '5', '6', '7', '8'];
    const curG = t.gear === 0 ? 'R' : String(t.gear);
    ctx.font = 'bold 10px monospace';
    gears.forEach((g, idx) => {
      const gx = centerX - 42 + idx * 16;
      ctx.fillStyle = g === curG ? '#fbbf24' : 'rgba(255,255,255,0.38)';
      ctx.fillText(g, gx, 112);
    });

    // Brake (!) & Fuel %
    if (t.brake > 0.1) {
      ctx.fillStyle = '#ef4444';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText('(!)', centerX - 72, 102);
    }
    ctx.fillStyle = t.fuelPercent < 18 ? '#ef4444' : '#cbd5e1';
    ctx.font = 'bold 9.5px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`FUEL ${Math.round(t.fuelPercent)}%`, centerX + 106, 76);

    ctx.shadowBlur = 0;
  }

  private drawMinimap(
    t: TelemetryState,
    ghostPos: { x: number; z: number } | null = null,
    aiMarkers: { x: number; z: number; color: string }[] = []
  ) {
    const ctx = this.minimapCtx;
    const w = this.minimapCanvas.width;
    const h = this.minimapCanvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.beginPath();
    this.mapPoints.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 6;
    ctx.lineJoin = 'round';
    ctx.stroke();

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    if (this.mapPoints.length > 0) {
      const s = this.mapPoints[0];
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(s.x - 4, s.y - 2, 8, 4);
    }

    if (ghostPos) {
      const gx = ghostPos.x * this.mapBounds.scale + this.mapBounds.offX;
      const gy = ghostPos.z * this.mapBounds.scale + this.mapBounds.offY;
      ctx.save();
      ctx.translate(gx, gy);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    }

    for (const ai of aiMarkers) {
      const ax = ai.x * this.mapBounds.scale + this.mapBounds.offX;
      const ay = ai.z * this.mapBounds.scale + this.mapBounds.offY;
      ctx.save();
      ctx.translate(ax, ay);
      ctx.fillStyle = ai.color;
      ctx.beginPath();
      ctx.arc(0, 0, 4.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    }

    const cx = t.worldX * this.mapBounds.scale + this.mapBounds.offX;
    const cy = t.worldZ * this.mapBounds.scale + this.mapBounds.offY;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = '#ff1e1e';
    ctx.beginPath();
    ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }
}
