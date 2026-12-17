import type { TrackId } from '../types';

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
  bestRaceRank?: number | null;
  raceWins?: number;
  bestRaceTimeMs?: number | null;
}

export const TRACK_MEDAL_TARGETS: Record<TrackId, TrackMedalTargets> = {
  classic: { goldMs: 56000, silverMs: 62000, bronzeMs: 70000 },
  night: { goldMs: 68000, silverMs: 76000, bronzeMs: 86000 },
  alpine: { goldMs: 74000, silverMs: 82000, bronzeMs: 92000 },
  suzuka: { goldMs: 86000, silverMs: 95000, bronzeMs: 106000 },
  hanoi: { goldMs: 76000, silverMs: 85000, bronzeMs: 96000 },
  cota: { goldMs: 90000, silverMs: 99000, bronzeMs: 110000 }
};

const STORAGE_PREFIX = 'apex_gp_record_v1_';

export function getMedalForTime(trackId: TrackId, lapMs: number | null): MedalTier | null {
  if (lapMs === null || !Number.isFinite(lapMs)) return null;
  const targets = TRACK_MEDAL_TARGETS[trackId];
  if (lapMs <= targets.goldMs) return 'gold';
  if (lapMs <= targets.silverMs) return 'silver';
  if (lapMs <= targets.bronzeMs) return 'bronze';
  return null;
}

export function getNextTargetForTime(
  trackId: TrackId,
  bestLapMs: number | null
): { tier: MedalTier; targetMs: number } {
  const targets = TRACK_MEDAL_TARGETS[trackId];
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
      return { bestLapMs: null, bestProfile: null, ghostFrames: null };
    }
    const parsed = JSON.parse(raw) as Partial<SavedTrackRecord>;
    return {
      bestLapMs: typeof parsed.bestLapMs === 'number' ? parsed.bestLapMs : null,
      bestProfile: Array.isArray(parsed.bestProfile) ? parsed.bestProfile : null,
      ghostFrames: Array.isArray(parsed.ghostFrames) ? parsed.ghostFrames : null,
      bestRaceRank: typeof parsed.bestRaceRank === 'number' ? parsed.bestRaceRank : null,
      raceWins: typeof parsed.raceWins === 'number' ? parsed.raceWins : 0,
      bestRaceTimeMs: typeof parsed.bestRaceTimeMs === 'number' ? parsed.bestRaceTimeMs : null
    };
  } catch {
    return {
      bestLapMs: null,
      bestProfile: null,
      ghostFrames: null,
      bestRaceRank: null,
      raceWins: 0,
      bestRaceTimeMs: null
    };
  }
}

export function saveTrackRecord(trackId: TrackId, record: SavedTrackRecord): void {
  try {
    const existing = loadTrackRecord(trackId);
    localStorage.setItem(STORAGE_PREFIX + trackId, JSON.stringify({ ...existing, ...record }));
  } catch {
    // Ignore storage quota errors cleanly
  }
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
    ...existing,
    bestRaceRank,
    raceWins,
    bestRaceTimeMs
  });
}

export function getTrophyTierForTrack(trackId: TrackId): MedalTier | null {
  const rec = loadTrackRecord(trackId);
  const ttMedal = getMedalForTime(trackId, rec.bestLapMs);
  const gpMedal: MedalTier | null =
    rec.bestRaceRank === 1
      ? 'gold'
      : rec.bestRaceRank === 2
        ? 'silver'
        : rec.bestRaceRank === 3
          ? 'bronze'
          : null;
  const order: Record<MedalTier, number> = { gold: 3, silver: 2, bronze: 1 };
  if (!ttMedal) return gpMedal;
  if (!gpMedal) return ttMedal;
  return order[ttMedal] >= order[gpMedal] ? ttMedal : gpMedal;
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

  // Binary search for bracketing frames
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

  // Shortest-angle heading interpolation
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
