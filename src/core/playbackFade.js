// Only the media ended event owns queue advancement. A stalled clock
// must also stop the fade, and a seek back must restore full gain.
export function playbackFadeGain(position, duration, seconds) {
  if (!Number.isFinite(duration) || duration <= 0 ||
      !Number.isFinite(position) || !Number.isFinite(seconds) || seconds < 1) return 1
  return Math.max(0, Math.min(1, (duration - position) / seconds))
}
