import type { RCPoint } from './rcTransient'
export const PLAYBACK_SECONDS = 8
export function advancePlayback(progress: number, elapsedSeconds: number, speed: number): number {
  return Math.min(1, Math.max(0, progress + Math.max(0, elapsedSeconds) * speed / PLAYBACK_SECONDS))
}
export function sampleAtProgress(points: RCPoint[], progress: number): number {
  const target = Math.max(0, Math.min(1, progress)) * points[points.length-1].time_seconds
  let lo = 0, hi = points.length - 1
  while (hi-lo>1) { const mid = Math.floor((lo+hi)/2); if(points[mid].time_seconds <= target) lo=mid; else hi=mid }
  return target-points[lo].time_seconds <= points[hi].time_seconds-target ? lo : hi
}
export function flowRatio(current: number, peak: number): number {
  return peak > 0 ? Math.max(-1, Math.min(1, current / peak)) : 0
}
