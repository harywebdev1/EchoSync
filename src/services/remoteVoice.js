export function createRemoteVoice({ remoteAudioQueueRef, remoteVoiceTimersRef, activeRoomRef, tabIdRef, currentUserRef, setRemoteVoice }) {
  function cleanupRemoteAudio(key, expected) {
    const entry = remoteAudioQueueRef.current.entries[key]
    if (!entry || (expected && entry !== expected)) return
    clearTimeout(entry.cleanupTimer)
    delete remoteAudioQueueRef.current.entries[key]
    try {
      entry.audio.pause()
      entry.audio.removeAttribute('src')
      entry.audio.load()
    } catch {
      /* already detached */
    }
    if (entry.url) URL.revokeObjectURL(entry.url)
  }

  function cleanupAllRemoteVoice() {
    Object.keys(remoteAudioQueueRef.current.entries).forEach((key) => cleanupRemoteAudio(key))
    Object.values(remoteVoiceTimersRef.current).forEach((timer) => clearTimeout(timer))
    remoteVoiceTimersRef.current = {}
    setRemoteVoice({})
  }

  function drainRemoteAudio(key) {
    const entry = remoteAudioQueueRef.current.entries[key]
    if (!entry || entry.failed) return
    const sourceBuffer = entry.sourceBuffer
    if (!sourceBuffer || sourceBuffer.updating) return
    if (entry.queue.length) {
      const chunk = entry.queue.shift()
      try {
        sourceBuffer.appendBuffer(chunk)
      } catch {
        entry.failed = true
      }
      return
    }
    if (entry.ended && entry.mediaSource?.readyState === 'open') {
      try { entry.mediaSource.endOfStream() } catch { /* already ending */ }
    }
  }

  function pushRemoteAudioChunk(data) {
    if (data.roomId !== activeRoomRef.current || data.sender === tabIdRef.current) return
    const key = `${data.roomId}:${data.userId}`
    let entry = remoteAudioQueueRef.current.entries[key]
    if (entry?.ended) {
      cleanupRemoteAudio(key, entry)
      entry = null
    }
    if (!entry) {
      const audio = new Audio()
      audio.autoplay = true
      audio.preload = 'auto'
      entry = {
        key,
        audio,
        mediaSource: null,
        sourceBuffer: null,
        url: '',
        queue: [],
        ended: false,
        failed: false,
        mimeType: data.mimeType || 'audio/webm;codecs=opus',
      }
      remoteAudioQueueRef.current.entries[key] = entry
      audio.addEventListener('ended', () => cleanupRemoteAudio(key, entry))
      const canStream = typeof MediaSource !== 'undefined'
        && MediaSource.isTypeSupported?.(entry.mimeType)
      if (canStream) {
        entry.mediaSource = new MediaSource()
        entry.url = URL.createObjectURL(entry.mediaSource)
        audio.src = entry.url
        entry.mediaSource.addEventListener('sourceopen', () => {
          if (!entry.mediaSource || remoteAudioQueueRef.current.entries[key] !== entry) return
          try {
            entry.sourceBuffer = entry.mediaSource.addSourceBuffer(entry.mimeType)
            entry.sourceBuffer.addEventListener('updateend', () => drainRemoteAudio(key))
          } catch {
            entry.failed = true
          }
          drainRemoteAudio(key)
        }, { once: true })
        audio.play().catch(() => {})
      } else {
        entry.failed = true
      }
    }
    if (data.chunk && !entry.failed) {
      try {
        entry.queue.push(new Uint8Array(data.chunk))
        drainRemoteAudio(key)
      } catch {
        entry.failed = true
      }
    }
  }

  function stopRemoteAudio(roomId, userId) {
    const key = `${roomId}:${userId}`
    const entry = remoteAudioQueueRef.current.entries[key]
    if (!entry) return
    entry.ended = true
    drainRemoteAudio(key)
    clearTimeout(entry.cleanupTimer)
    entry.cleanupTimer = setTimeout(() => cleanupRemoteAudio(key, entry), 1400)
  }

  function markRemoteVoice(roomId, userId) {
    if (roomId !== activeRoomRef.current || userId === currentUserRef.current?.id) return
    setRemoteVoice((previous) => (previous[userId] ? previous : { ...previous, [userId]: true }))
    clearTimeout(remoteVoiceTimersRef.current[userId])
    remoteVoiceTimersRef.current[userId] = setTimeout(() => {
      setRemoteVoice((previous) => {
        const next = { ...previous }
        delete next[userId]
        return next
      })
      delete remoteVoiceTimersRef.current[userId]
      stopRemoteAudio(roomId, userId)
    }, 1500)
  }

  return { cleanupAllRemoteVoice, markRemoteVoice, pushRemoteAudioChunk, stopRemoteAudio }
}
