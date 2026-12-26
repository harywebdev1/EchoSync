// A WebView may expose only part of the Media Session API.
function optional(operation) {
  try { return operation() } catch { return undefined }
}

export function createWebMediaSession(session, Metadata) {
  if (!session) return null
  function bind(actions) {
    let active = true
    const registered = []
    for (const [name, run] of Object.entries(actions)) {
      optional(() => {
        session.setActionHandler(name, details => {
          if (active) run(details ?? {})
        })
        registered.push(name)
      })
    }
    return () => {
      active = false
      for (const name of registered) optional(() => session.setActionHandler(name, null))
    }
  }

  function metadata(track) {
    if (!Metadata) return
    if (!track) {
      optional(() => { session.metadata = null })
      return
    }
    const fields = { title: track.title || '', artist: track.artist || '', album: track.album || '' }
    const artwork = track.cover ? [{ src: track.cover }] : []
    const value = optional(() => new Metadata({ ...fields, artwork })) ?? optional(() => new Metadata(fields))
    optional(() => { session.metadata = value ?? null })
  }

  function position(time, duration, rate = 1) {
    if (!Number.isFinite(duration) || duration <= 0) {
      optional(() => session.setPositionState?.())
      return
    }
    if (!Number.isFinite(time)) return
    optional(() => session.setPositionState?.({
      duration, playbackRate: Number.isFinite(rate) && rate > 0 ? rate : 1,
      position: Math.max(0, Math.min(duration, time)),
    }))
  }

  function state(value) {
    optional(() => { session.playbackState = value })
  }

  return { bind, metadata, position, state }
}

export const webMediaSession = createWebMediaSession(
  optional(() => globalThis.navigator?.mediaSession), globalThis.MediaMetadata
)
