// A short burst of data is not a recovery if the player is waiting again.
export function watchStall(audio, isCurrent, finish) {
  let mark = audio.currentTime || 0
  let timer = setTimeout(check, mark > 0 ? 8000 : 15000)
  function check() {
    if (!isCurrent() || audio.paused || audio.ended) return finish('cancelled')
    if (!audio.error && audio.currentTime > mark + 0.05) {
      if (audio.readyState >= 3) return finish('playing')
      mark = audio.currentTime
      timer = setTimeout(check, 8000)
      return
    }
    if (!audio.error && globalThis.document?.hidden) { timer = setTimeout(check, 8000); return }
    finish('stalled')
  }
  return () => clearTimeout(timer)
}
