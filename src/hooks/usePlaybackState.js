import { readQueueSession } from '../platform/web/queueSession.js'
import { useState, useRef } from 'react'
import { SOLO_ROOM_ID } from '../lib/appServices.js'

// Playback state and media refs survive view navigation in the root controller.
export function usePlaybackState(userId, library, shuffled) {
const [initial] = useState(() => readQueueSession(userId, library, shuffled))
const [soloQueue, setSoloQueue] = useState(initial.ids)
const [soloPlayOrder, setSoloPlayOrder] = useState(initial.order)
const [currentByRoom, setCurrentByRoom] = useState({ [SOLO_ROOM_ID]: initial.index })
const [isPlaying, setIsPlaying] = useState(false)
const [duration, setDuration] = useState(0)
const [volume, setVolume] = useState(0.82)
const [muted, setMuted] = useState(false)
const [crossfadeGain, setCrossfadeGain] = useState(1)
const [pendingPlayId, setPendingPlayId] = useState('')
const [seekSignal, setSeekSignal] = useState(0)
const [recoverySignal, setRecoverySignal] = useState(0)
const [buffering, setBuffering] = useState(false)
const [streamRecovering, setStreamRecovering] = useState(false)
const sleepPausedRef = useRef(false)
const audioRef = useRef(null)
const youtubeRef = useRef(null)
const youtubeHostRef = useRef(null)
const loadedUrlRef = useRef('')
const pendingSeekRef = useRef(null)
const progressRef = useRef(0)
const lastPauseAtRef = useRef(0)
const playAttemptIdRef = useRef(0)
const resumeAttemptRef = useRef({ id: 0, trackId: '', resumeTime: 0, validate: false })
const advanceCheckRef = useRef(null)
const queueIdsRef = useRef([])
const currentIndexRef = useRef(initial.index)
const isPlayingRef = useRef(false)
const canControlRef = useRef(true)
const handleEndedRef = useRef(null)
const hasInteractedRef = useRef(false)
const stallTimerRef = useRef(null)
const recoveryRef = useRef({ id: '', at: 0, active: false })
const soloSnapshotRef = useRef({ track: null, currentTime: 0, isPlaying: false, queue: [], index: 0 })
const soloResumeRef = useRef(null)
const soloQueueRef = useRef(initial.ids)
const soloPlayOrderRef = useRef(initial.order)
const shuffleSeedRef = useRef(1)
const previousShuffleRef = useRef(false)
const playRequestRef = useRef({ seq: 0, id: '' })
  return { sleepPausedRef, soloQueue,
    setSoloQueue,
    soloPlayOrder,
    setSoloPlayOrder,
    currentByRoom,
    setCurrentByRoom,
    isPlaying,
    setIsPlaying,
    duration,
    setDuration,
    volume,
    setVolume,
    muted,
    setMuted,
    crossfadeGain,
    setCrossfadeGain,
    pendingPlayId,
    setPendingPlayId,
    seekSignal,
    setSeekSignal,
    recoverySignal,
    setRecoverySignal,
    buffering,
    setBuffering,
    streamRecovering,
    setStreamRecovering,
    audioRef, youtubeRef, youtubeHostRef,
    loadedUrlRef,
    pendingSeekRef,
    progressRef,
    lastPauseAtRef,
    playAttemptIdRef,
    resumeAttemptRef,
    advanceCheckRef,
    queueIdsRef,
    currentIndexRef,
    isPlayingRef,
    canControlRef,
    handleEndedRef,
    hasInteractedRef,
    stallTimerRef,
    recoveryRef,
    soloSnapshotRef,
    soloResumeRef,
    soloQueueRef,
    soloPlayOrderRef,
    shuffleSeedRef,
    previousShuffleRef,
    playRequestRef }
}
