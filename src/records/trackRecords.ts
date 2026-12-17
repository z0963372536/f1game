import type { TrackId, WeatherMode } from '../types';

export type MedalTier = 'gold' | 'silver' | 'bronze';

export interface TrackMedalTargets {
  goldMs: number;
  silverMs: number;
  bronzeMs: number;
}

export interface GhostFrame {
  t: number; // elapsed lap ms
  x: number;
  y: number;
  z: number;
  h: number; // heading rad
}

export interface SavedTrackRecord {
  bestLapMs: number | null;
  bestProfile: (number | null)[] | null;
  ghostFrames: GhostFrame[] | null;
  wetBestLapMs?: number | null;
  wetBestProfile?: (number | null)[] | null;
  wetGhostFrames?: GhostFrame[] | null;
  bestRaceRank?: number | null;
  raceWins?: number;
  bestRaceTimeMs?: number | null;
}

// Calibrated to in-game track pace (+6s Gold / +12s Silver / +18s Bronze)
export const TRACK_MEDAL_TARGETS: Record<TrackId, TrackMedalTargets> = {
  classic: { goldMs: 38000, silverMs: 44000, bronzeMs: 50000 },
  night: { goldMs: 45000, silverMs: 51000, bronzeMs: 57000 },
  alpine: { goldMs: 48000, silverMs: 54000, bronzeMs: 60000 },
  suzuka: { goldMs: 50000, silverMs: 56000, bronzeMs: 62000 },
  hanoi: { goldMs: 55000, silverMs: 61000, bronzeMs: 67000 },
  cota: { goldMs: 46000, silverMs: 52000, bronzeMs: 58000 }
};

export const TRACK_WET_MEDAL_TARGETS: Record<TrackId, TrackMedalTargets> = {
  classic: { goldMs: 43000, silverMs: 49000, bronzeMs: 55000 },
  night: { goldMs: 50000, silverMs: 56000, bronzeMs: 62000 },
  alpine: { goldMs: 53000, silverMs: 59000, bronzeMs: 65000 },
  suzuka: { goldMs: 55000, silverMs: 61000, bronzeMs: 67000 },
  hanoi: { goldMs: 60000, silverMs: 66000, bronzeMs: 72000 },
  cota: { goldMs: 51000, silverMs: 57000, bronzeMs: 63000 }
};

const STORAGE_PREFIX = 'apex_gp_record_v1_';

export function getTargetsForWeather(
  trackId: TrackId,
  weather: WeatherMode = 'dry'
): TrackMedalTargets {
  return weather === 'wet' ? TRACK_WET_MEDAL_TARGETS[trackId] : TRACK_MEDAL_TARGETS[trackId];
}

export function getMedalForTime(
  trackId: TrackId,
  lapMs: number | null,
  weather: WeatherMode = 'dry'
): MedalTier | null {
  if (lapMs === null || !Number.isFinite(lapMs)) return null;
  const targets = getTargetsForWeather(trackId, weather);
  if (lapMs <= targets.goldMs) return 'gold';
  if (lapMs <= targets.silverMs) return 'silver';
  if (lapMs <= targets.bronzeMs) return 'bronze';
  return null;
}

export function getNextTargetForTime(
  trackId: TrackId,
  bestLapMs: number | null,
  weather: WeatherMode = 'dry'
): { tier: MedalTier; targetMs: number } {
  const targets = getTargetsForWeather(trackId, weather);
  if (bestLapMs === null || bestLapMs > targets.bronzeMs) {
    return { tier: 'bronze', targetMs: targets.bronzeMs };
  }
  if (bestLapMs > targets.silverMs) {
    return { tier: 'silver', targetMs: targets.silverMs };
  }
  return { tier: 'gold', targetMs: targets.goldMs };
}

export function formatMedalBadge(tier: MedalTier | null): string {
  if (tier === 'gold') return '🥇 GOLD';
  if (tier === 'silver') return '🥈 SILVER';
  if (tier === 'bronze') return '🥉 BRONZE';
  return '---';
}

export function loadTrackRecord(trackId: TrackId): SavedTrackRecord {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + trackId);
    if (!raw) {
      return {
        bestLapMs: null,
        bestProfile: null,
        ghostFrames: null,
        wetBestLapMs: null,
        wetBestProfile: null,
        wetGhostFrames: null,
        bestRaceRank: null,
        raceWins: 0,
        bestRaceTimeMs: null
      };
    }
    const parsed = JSON.parse(raw) as Partial<SavedTrackRecord>;
    return {
      bestLapMs: typeof parsed.bestLapMs === 'number' ? parsed.bestLapMs : null,
      bestProfile: Array.isArray(parsed.bestProfile) ? parsed.bestProfile : null,
      ghostFrames: Array.isArray(parsed.ghostFrames) ? parsed.ghostFrames : null,
      wetBestLapMs: typeof parsed.wetBestLapMs === 'number' ? parsed.wetBestLapMs : null,
      wetBestProfile: Array.isArray(parsed.wetBestProfile) ? parsed.wetBestProfile : null,
      wetGhostFrames: Array.isArray(parsed.wetGhostFrames) ? parsed.wetGhostFrames : null,
      bestRaceRank: typeof parsed.bestRaceRank === 'number' ? parsed.bestRaceRank : null,
      raceWins: typeof parsed.raceWins === 'number' ? parsed.raceWins : 0,
      bestRaceTimeMs: typeof parsed.bestRaceTimeMs === 'number' ? parsed.bestRaceTimeMs : null
    };
  } catch {
    return {
      bestLapMs: null,
      bestProfile: null,
      ghostFrames: null,
      wetBestLapMs: null,
      wetBestProfile: null,
      wetGhostFrames: null,
      bestRaceRank: null,
      raceWins: 0,
      bestRaceTimeMs: null
    };
  }
}

export function saveTrackRecord(trackId: TrackId, record: Partial<SavedTrackRecord>): void {
  try {
    const existing = loadTrackRecord(trackId);
    localStorage.setItem(STORAGE_PREFIX + trackId, JSON.stringify({ ...existing, ...record }));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function saveTimeTrialRecord(
  trackId: TrackId,
  weather: WeatherMode,
  lapMs: number,
  bestProfile: (number | null)[] | null,
  ghostFrames: GhostFrame[] | null
): void {
  if (weather === 'wet') {
    saveTrackRecord(trackId, {
      wetBestLapMs: lapMs,
      wetBestProfile: bestProfile,
      wetGhostFrames: ghostFrames
    });
  } else {
    saveTrackRecord(trackId, {
      bestLapMs: lapMs,
      bestProfile,
      ghostFrames
    });
  }
}

export function loadTimeTrialForWeather(
  trackId: TrackId,
  weather: WeatherMode
): { bestLapMs: number | null; bestProfile: (number | null)[] | null; ghostFrames: GhostFrame[] | null } {
  const rec = loadTrackRecord(trackId);
  if (weather === 'wet') {
    return {
      bestLapMs: rec.wetBestLapMs ?? null,
      bestProfile: rec.wetBestProfile ?? null,
      ghostFrames: rec.wetGhostFrames ?? null
    };
  }
  return {
    bestLapMs: rec.bestLapMs,
    bestProfile: rec.bestProfile,
    ghostFrames: rec.ghostFrames
  };
}

export function saveRaceResultRecord(
  trackId: TrackId,
  rank: number,
  finishTimeMs: number
): void {
  const existing = loadTrackRecord(trackId);
  const prevRank = existing.bestRaceRank ?? null;
  const bestRaceRank = prevRank === null ? rank : Math.min(prevRank, rank);
  const raceWins = (existing.raceWins ?? 0) + (rank === 1 ? 1 : 0);
  const prevTime = existing.bestRaceTimeMs ?? null;
  const bestRaceTimeMs =
    prevTime === null ? finishTimeMs : Math.min(prevTime, finishTimeMs);
  saveTrackRecord(trackId, {
    bestRaceRank,
    raceWins,
    bestRaceTimeMs
  });
}

/**
 * Grand Prix 3D Trophies are strictly unlocked by finishing P1 (Gold), P2 (Silver), or P3 (Bronze) in Race Mode.
 */
export function getTrophyTierForTrack(trackId: TrackId): MedalTier | null {
  const rec = loadTrackRecord(trackId);
  if (rec.bestRaceRank === 1) return 'gold';
  if (rec.bestRaceRank === 2) return 'silver';
  if (rec.bestRaceRank === 3) return 'bronze';
  return null;
}

export function sampleGhostFrame(
  frames: GhostFrame[],
  timeMs: number
): { x: number; y: number; z: number; heading: number } | null {
  if (!frames || frames.length < 2) return null;
  if (timeMs <= frames[0].t) {
    const f = frames[0];
    return { x: f.x, y: f.y, z: f.z, heading: f.h };
  }
  const last = frames[frames.length - 1];
  if (timeMs >= last.t) {
    return { x: last.x, y: last.y, z: last.z, heading: last.h };
  }

  let lo = 0;
  let hi = frames.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (frames[mid].t <= timeMs) lo = mid;
    else hi = mid;
  }

  const a = frames[lo];
  const b = frames[hi];
  const span = Math.max(1, b.t - a.t);
  const alpha = (timeMs - a.t) / span;

  let diff = b.h - a.h;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;

  return {
    x: a.x + (b.x - a.x) * alpha,
    y: a.y + (b.y - a.y) * alpha,
    z: a.z + (b.z - a.z) * alpha,
    heading: a.h + diff * alpha
  };
}
