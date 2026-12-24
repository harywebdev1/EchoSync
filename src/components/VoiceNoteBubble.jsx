import { useEffect, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { formatTime } from '../lib/time'
import { makeVoiceWaveform } from '../lib/voice'

import { getSupabaseClient, isCloudVoiceUrl } from '../lib/supabaseClient'

export function VoiceNoteBubble({ message, isActive, onActivate, onDeactivate }) {
  const audioRef = useRef(null)
  const [playing, setPlaying] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const duration = Math.max(1, Number(message.duration) || 1)
  const waveform = Array.isArray(message.waveform) && message.waveform.length
    ? message.waveform
    : makeVoiceWaveform(message.id)
  const pct = Math.min(1, elapsed / duration)

  useEffect(() => {
    if (isActive) return
    const audio = audioRef.current
    if (audio && !audio.paused) {
      audio.pause()
      setPlaying(false)
    }
  }, [isActive])

  useEffect(() => () => {
    const audio = audioRef.current
    if (audio) audio.pause()
  }, [])

  const cloud = isCloudVoiceUrl(message.voiceData)
  const [unavailable, setUnavailable] = useState(false)
  const request = useRef(0)
  useEffect(() => () => { request.current++ }, [message.voiceData])

  const toggle = async () => {
    const audio = audioRef.current
    if (!audio) return
    if (playing) {
      audio.pause()
      setPlaying(false)
      onDeactivate()
      return
    }
    const attempt = ++request.current
    setUnavailable(false)
    try {
      if (cloud) {
        // Stored URLs identify objects. Only a short-lived grant can play one.
        const path = new URL(message.voiceData).pathname.split('/public/voice-notes/')[1]
        const client = await getSupabaseClient()
        const {data,error} = await client.storage.from('voice-notes').createSignedUrl(path, 60)
        if (attempt !== request.current) return
        if (error || !data?.signedUrl) throw error
        audio.src = data.signedUrl
        audio.currentTime = elapsed
      }
      onActivate()
      await audio.play()
      if (attempt === request.current) setPlaying(true)
    } catch {
      if (attempt !== request.current) return
      setUnavailable(true)
      setPlaying(false)
      onDeactivate()
    }
  }

  return (
    <div className={`voice-note-bubble ${playing ? 'playing' : ''}`} data-testid="voice-note-bubble">
      {unavailable && <span role="status">Voice note unavailable</span>}
      <audio
        ref={audioRef}
        src={cloud ? undefined : message.voiceData}
        preload="metadata"
        onTimeUpdate={(event) => setElapsed(event.currentTarget.currentTime || 0)}
        onEnded={() => {
          setPlaying(false)
          setElapsed(0)
          onDeactivate()
        }}
        onError={() => {
          setPlaying(false)
          onDeactivate()
        }}
      />
      <button className="voice-note-play" onClick={toggle} aria-label={playing ? 'Pause voice note' : 'Play voice note'}>
        {playing ? <Pause /> : <Play />}
      </button>
      <div className="voice-note-wave" aria-hidden="true">
        {waveform.map((height, index) => (
          <i
            key={index}
            className={index / waveform.length <= pct ? 'played' : ''}
            style={{ height: `${Math.max(3, height * 22)}px` }}
          />
        ))}
      </div>
      <span className="voice-note-time">{formatTime(playing ? elapsed : duration)}</span>
    </div>
  )
}
