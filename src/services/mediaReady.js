const RESUME_RELOAD_TIMEOUT = 1500

export function waitForMediaReady(audio, timeout = RESUME_RELOAD_TIMEOUT) {
  return new Promise((resolve) => {
    let settled = false
    const finish = (ready) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      audio.removeEventListener('loadedmetadata', onReady)
      audio.removeEventListener('canplay', onReady)
      audio.removeEventListener('error', onError)
      resolve(ready)
    }
    const onReady = () => finish(true)
    const onError = () => finish(false)
    const timer = setTimeout(() => finish(false), timeout)
    audio.addEventListener('loadedmetadata', onReady, { once: true })
    audio.addEventListener('canplay', onReady, { once: true })
    audio.addEventListener('error', onError, { once: true })
  })
}
