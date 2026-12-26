import { useEffect, useRef } from 'react'

export function useMediaSession({ session, track, isPlaying, duration, canControl, commands }) {
  const latest = useRef(commands)
  const hasTrack = Boolean(track?.id && track.id !== 'empty')
  const total = Number(duration || track?.duration)
  useEffect(() => { latest.current = commands })

  useEffect(() => {
    if (!session) return
    const seek = time => {
      if (Number.isFinite(time)) latest.current.seek(Math.max(0, time))
    }
    // Keep no-op handlers for listeners so browser defaults cannot bypass room roles.
    const guard = run => canControl ? run : () => {}
    return session.bind({
      play: guard(() => latest.current.play()),
      pause: guard(() => latest.current.pause()),
      nexttrack: guard(() => latest.current.next()),
      previoustrack: guard(() => latest.current.previous()),
      seekto: guard(({ seekTime }) => seek(seekTime)),
      seekforward: guard(({ seekOffset = 10 }) => seek(latest.current.position() + seekOffset)),
      seekbackward: guard(({ seekOffset = 10 }) => seek(latest.current.position() - seekOffset)),
    })
  }, [session, canControl])

  useEffect(() => {
    if (!session) return
    return () => {
      session.metadata(null)
      session.state('none')
      session.position()
    }
  }, [session])

  useEffect(() => {
    session?.metadata(hasTrack ? track : null)
  }, [session, hasTrack, track?.id, track?.title, track?.artist, track?.album, track?.cover])

  useEffect(() => {
    if (!session) return
    session.state(hasTrack ? (isPlaying ? 'playing' : 'paused') : 'none')
    if (!hasTrack || !Number.isFinite(total) || total <= 0) {
      session.position()
      return
    }
    const publish = () => session.position(latest.current.position(), total, latest.current.rate?.())
    publish()
    if (!isPlaying) return
    const timer = setInterval(publish, 5000)
    return () => clearInterval(timer)
  }, [session, hasTrack, track?.id, total, isPlaying])
}
