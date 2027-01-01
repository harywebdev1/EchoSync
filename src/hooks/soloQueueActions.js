import { buildSoloPlayOrder } from '../core/soloQueue.js'
import { SOLO_ROOM_ID } from '../lib/appServices.js'

export function createSoloQueueActions({
    inRoom, soloQueue, soloPlaybackIds, shuffleEnabled, track, currentIndex,
    shuffleSeedRef, soloPlayOrderRef, soloQueueRef, setSoloPlayOrder, setSoloQueue,
    setSettings, setCurrentByRoom, commitSoloQueue, showToast,
}) {
  function applyShuffle(enabled) {
    const currentId = track?.id
    shuffleSeedRef.current += 1
    const order = enabled ? buildSoloPlayOrder(soloQueue, currentId, shuffleSeedRef.current) : soloQueue
    setSoloPlayOrder(enabled ? order : [])
    if (enabled !== shuffleEnabled) setSettings(previous => ({ ...previous, shuffleEnabled: enabled }))
    setCurrentByRoom(previous => ({
      ...previous,
      [SOLO_ROOM_ID]: Math.max(0, order.indexOf(currentId)),
    }))
  }

  function toggleShuffleMode() {
    if (inRoom) return
    if (!soloQueue.length) return showToast('Add a song before enabling shuffle.')
    applyShuffle(!shuffleEnabled)
    showToast(shuffleEnabled ? 'Shuffle off — natural queue restored' : 'Shuffle on')
  }

  function shuffleSoloQueue() {
    if (!soloQueue.length) return showToast('Add a song before shuffling the queue.')
    applyShuffle(true)
    showToast('Queue shuffled')
  }

  function reorderSoloQueue(index, direction, swap = false) {
    if (inRoom) return
    const activeIds = shuffleEnabled ? soloPlaybackIds : soloQueue
    const target = index + direction
    if (index < 0 || index >= activeIds.length || target < 0 || target >= activeIds.length) return
    const nextActive = [...activeIds]
    if (swap) {
      nextActive[index] = activeIds[target]
      nextActive[target] = activeIds[index]
    } else {
      const [moved] = nextActive.splice(index, 1)
      nextActive.splice(target, 0, moved)
    }
    if (shuffleEnabled) {
      setSoloPlayOrder(nextActive)
      soloPlayOrderRef.current = nextActive
    } else {
      setSoloQueue(nextActive)
      soloQueueRef.current = nextActive
    }
  }

  function removeSoloQueueTrack(index) {
    if (inRoom) return
    const activeIds = shuffleEnabled ? soloPlaybackIds : soloQueue
    if (index < 0 || index >= activeIds.length) return
    const removingCurrent = activeIds[index] === track?.id
    if (removingCurrent) return
    const id = activeIds[index]
    const nextNatural = soloQueue.filter((item) => item !== id)
    const nextOrder = shuffleEnabled
      ? soloPlayOrderRef.current.filter((item) => item !== id)
      : nextNatural
    commitSoloQueue(nextNatural, { order: shuffleEnabled ? nextOrder : undefined, currentId: track?.id })
    if (index < currentIndex) {
      setCurrentByRoom((previous) => ({
        ...previous,
        [SOLO_ROOM_ID]: Math.max(0, (previous[SOLO_ROOM_ID] ?? currentIndex) - 1),
      }))
    }
  }

  return { toggleShuffleMode, shuffleSoloQueue, reorderSoloQueue, removeSoloQueueTrack }
}
