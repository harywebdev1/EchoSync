const key = 'echosync.chatSounds'
let context
let last = -Infinity
let enabled = true
try { enabled = localStorage.getItem(key) !== 'off' } catch {}

export const chatSoundsEnabled = () => enabled
export function setChatSounds(value) {
  enabled = value
  try { localStorage.setItem(key, value ? 'on' : 'off') } catch {}
  unlock()
}
function unlock() {
  if (!enabled || context?.state === 'running') return
  try {
    context ??= new (window.AudioContext || window.webkitAudioContext)()
    context.resume().catch(() => {})
  } catch { /* Audio can be unavailable in embedded browsers. */ }
}
export function listenForChatAudio() {
  window.addEventListener('pointerup', unlock)
  window.addEventListener('keydown', unlock)
  return () => {
    window.removeEventListener('pointerup', unlock)
    window.removeEventListener('keydown', unlock)
    context?.close().catch(() => {})
    context = undefined
  }
}

// A short, soft notification pulse, independent of the music transport.
export function pingChat() {
  if (!enabled || context?.state !== 'running' || performance.now() - last < 450) return
  last = performance.now()
  const start = context.currentTime
  const tone = context.createOscillator()
  const gain = context.createGain()
  tone.frequency.setValueAtTime(840, start)
  tone.frequency.exponentialRampToValueAtTime(650, start + .11)
  gain.gain.setValueAtTime(0, start)
  gain.gain.linearRampToValueAtTime(.045, start + .008)
  gain.gain.exponentialRampToValueAtTime(.0001, start + .17)
  tone.connect(gain).connect(context.destination)
  tone.onended = () => { tone.disconnect(); gain.disconnect() }
  tone.start(start)
  tone.stop(start + .18)
}
