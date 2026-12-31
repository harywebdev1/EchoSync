import { findActiveLyricLine } from '../../core/lrcParser.js'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Sparkles, Music2, AlertCircle, RefreshCw, Globe } from 'lucide-react'
import { usePlaybackProgress } from '../../state/playbackStore'
import { Cover } from '../Cover'

export function LyricsPanel({
  track,
  lyrics,
  canControl,
  onSeek,
  onLock,
  onRetry,
  showTrack = true,
  translateOn = false,
  translating = false,
  onToggleTranslate,
}) {
  const scrollRef = useRef(null)
  const resumeTimer = useRef(null)
  const [autoScroll, setAutoScroll] = useState(true)
  const [pausedHint, setPausedHint] = useState(false)
  const progress = usePlaybackProgress()
  const translateAvailable = lyrics?.status === 'ready'
    && lyrics.translatable !== false
    && lyrics.language !== 'en'
    && lyrics.language !== 'hi'
    && Boolean(lyrics.lines?.length)
  const _languageLabel = lyrics?.status === 'ready'
    ? lyrics.language === 'hi'
      ? 'HINGLISH'
      : lyrics.language === 'ur'
        ? 'URDU'
        : lyrics.language === 'en'
          ? 'ENGLISH'
          : lyrics.language === 'other'
            ? 'TRANSLATED'
            : ''
    : ''

  const activeIndex = useMemo(() => {
    if (lyrics?.status !== 'ready' || lyrics.type !== 'synced' || !lyrics.lines?.length) return -1
    return findActiveLyricLine(lyrics.lines, progress)
  }, [lyrics, progress])

  useEffect(() => {
    if (!autoScroll || activeIndex < 0 || !scrollRef.current) return
    if (pausedHint) return
    const container = scrollRef.current
    const line = container.querySelector(`[data-lyric-index="${activeIndex}"]`)
    if (!line) return
    const top = line.offsetTop - container.clientHeight * 0.32
    container.scrollTo({ top: Math.max(0, top), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  }, [activeIndex, autoScroll, pausedHint, track?.id])

  useEffect(() => {
    setPausedHint(false)
    return () => clearTimeout(resumeTimer.current)
  }, [track?.id, autoScroll])

  const pauseAutoScroll = () => {
    if (!autoScroll) return
    setPausedHint(true)
    clearTimeout(resumeTimer.current)
    resumeTimer.current = setTimeout(() => setPausedHint(false), 6000)
  }

  function toggleFollow() {
    clearTimeout(resumeTimer.current)
    if (pausedHint) setPausedHint(false)
    else setAutoScroll(value => !value)
  }

  const seekLine = (line) => {
    if (!canControl) {
      onLock()
      return
    }
    if (pausedHint) toggleFollow()
    onSeek(line.time)
  }

  return (
    <div className="lyrics-shell">
      {showTrack && (
        <div className="lyrics-track">
          <Cover track={track} size="cover-size-sm" />
          <div className="lyrics-track-copy">
            <strong>{track?.title || 'Nothing playing'}</strong>
            <span>{track?.artist || 'EchoSync'}</span>
          </div>
        </div>
      )}

      <div
        className="lyrics-body"
        ref={scrollRef}
        onWheel={pauseAutoScroll}
        onTouchMove={pauseAutoScroll}
      >
        {lyrics?.status === 'loading' && (
          <div className="lyrics-skeleton">
            <span /><span /><span /><span /><span /><span />
          </div>
        )}

        {lyrics?.status === 'error' && (
          <div className="lyrics-placeholder">
            <AlertCircle />
            <h4>Lyrics aren't available for this track yet</h4>
            <p>You can keep listening and try again later.</p>
            <button className="retry-btn" onClick={onRetry}><RefreshCw /> Try again</button>
          </div>
        )}

        {lyrics?.status === 'idle' && (
          <div className="lyrics-placeholder">
            <Music2 />
            <h4>Lyrics, when you want them</h4>
            <p>Play a track and the words will find their place here.</p>
          </div>
        )}

        {lyrics?.status === 'ready' && lyrics.type === 'plain' && (
          <div className="plain-lyrics">
            {(lyrics.lines || []).map((line, index) => {
              const translated = translateOn && line.enText && line.enText.toLowerCase() !== line.text.trim().toLowerCase()
                ? line.enText
                : null
              return (
                <div className={`plain-line ${translated ? 'translated' : ''}`} key={`${line.time}-${index}`}>
                  {translated ? (
                    <span className="lyric-dual">
                      <span className="lyric-en">{translated}</span>
                      <span className="lyric-orig">{line.sourceText || line.text}</span>
                    </span>
                  ) : line.text}
                </div>
              )
            })}
          </div>
        )}

        {lyrics?.status === 'ready' && lyrics.type === 'synced' && (
          <>
            {lyrics.lines.map((line, index) => {
              const translated = translateOn && line.enText && line.enText.toLowerCase() !== line.text.trim().toLowerCase()
                ? line.enText
                : null
              return (
                <button
                  key={`${line.time}-${index}`}
                  className={`lyric-line ${index === activeIndex ? 'active' : ''} ${translated ? 'translated' : ''}`}
                  data-lyric-index={index} aria-current={index === activeIndex ? 'true' : undefined}
                  onClick={() => seekLine(line)}
                  title={translated ? (line.sourceText || line.text) : undefined}
                >
                  {translated ? (
                    <span className="lyric-dual">
                      <span className="lyric-en">{translated}</span>
                      <span className="lyric-orig">{line.sourceText || line.text}</span>
                    </span>
                  ) : line.text}
                </button>
              )
            })}
            {lyrics.instrumental && (
              <div className="lyrics-placeholder" style={{ minHeight: 100 }}>
                <p>This one lets the instruments do the talking.</p>
              </div>
            )}
          </>
        )}

        {lyrics?.status === 'none' && (
          <div className="lyrics-placeholder">
            <Sparkles />
            <h4>Lyrics aren't available for this track yet</h4>

          </div>
        )}
      </div>

      <div className="lyrics-foot">
        {translateAvailable && onToggleTranslate && (
          <button
            className={`translate-btn ${translateOn ? 'on' : ''}`}
            onClick={onToggleTranslate}
            disabled={translating}
          >
            {translating ? <span className="spinner" /> : <Globe />}
            {translating ? 'Translating lyrics to English…' : translateOn ? 'Showing English' : 'Translate to English'}
          </button>
        )}
        {lyrics?.status === 'ready' && lyrics.type === 'synced' && <button className={`auto-toggle ${autoScroll ? 'on' : ''}`} aria-pressed={autoScroll && !pausedHint} onClick={toggleFollow}>
          <Sparkles />
          {pausedHint && autoScroll ? 'Resume sync' : autoScroll ? 'Auto-scroll' : 'Enable auto-scroll'}
        </button>}
      </div>
    </div>
  )
}
