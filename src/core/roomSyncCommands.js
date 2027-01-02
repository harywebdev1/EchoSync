import { commandStamp, compareCommands } from './roomCommandPolicy.js'

export function createRoomSyncCommands({
    lastAppliedVersionRef, localActionGraceUntilRef, currentUserRef, tabIdRef, roomClockRef,
    joinTimerRef, activeRoomRef, channelRef, applyRemoteState, loadRoomStateSnapshot,
}) {
  function nextCommand(roomId) {
    const previous = lastAppliedVersionRef.current[roomId]
    const stamp = { stateVersion: Math.max(Date.now(), commandStamp(previous).version + 1), lastActorId: currentUserRef.current?.id || tabIdRef.current }
    lastAppliedVersionRef.current[roomId] = stamp
    localActionGraceUntilRef.current[roomId] = Date.now() + 2500
    roomClockRef.current = { ...roomClockRef.current, ...stamp }
    return stamp
  }
  function acceptCommand(data) {
    const roomId = data.roomId || data.room?.id
    const previous = lastAppliedVersionRef.current[roomId]
    const order = previous ? compareCommands(data, previous) : 1
    if (order < 0 || (order === 0 && Number(data.ts) < Number(previous.ts))) return false
    if (data.heartbeat && order === 0 && (Date.now() < (localActionGraceUntilRef.current[roomId] || 0) || (previous && commandStamp(data).actor !== commandStamp(previous).actor))) return false
    lastAppliedVersionRef.current[roomId] = data
    return true
  }

  function scheduleRoomSync(roomId) {
    clearTimeout(joinTimerRef.current)
    joinTimerRef.current = setTimeout(() => requestRoomSync(roomId), 140)
  }

  function requestRoomSync(roomId, { reconnect = false } = {}) {
    if (!roomId || activeRoomRef.current !== roomId) return
    channelRef.current?.postMessage({
      type: 'join-sync-request',
      roomId,
      sender: tabIdRef.current,
      ts: Date.now(),
    })
    if (reconnect) {
      channelRef.current?.refreshClock?.(roomId)
      return
    }
    const stored = loadRoomStateSnapshot()
    if (stored?.roomId === roomId && stored.ts && Date.now() - stored.ts < 15000) {
      applyRemoteState(stored)
    }
  }

  return { nextCommand, acceptCommand, scheduleRoomSync, requestRoomSync }
}
