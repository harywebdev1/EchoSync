import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createAccountActions } from '../src/hooks/accountActions.js'
import { outgoingMessage } from '../src/core/outgoingMessage.js'
import { createRoomSyncCommands } from '../src/core/roomSyncCommands.js'

test('local login preserves remember choice and rejects duplicate signup', () => {
  const accounts = { sam: { name: 'Sam', handle: 'sam', email: 'sam@example.test', password: 'fixture', id: 'sam' } }
  const sessions = []
  const actions = createAccountActions({
    accounts, cloud: { configured: false }, finishAuth: (...args) => sessions.push(args),
    setActivePlaylistId: () => {}, showToast: () => {},
  })
  assert.match(actions.signUp({ email: ' SAM@example.test ', username: 'another', password: 'fixture' }).error, /already registered/)
  assert.ok(actions.signIn({ identifier: '@sam', password: 'wrong' }).error)
  assert.deepEqual(sessions, [])
  actions.signIn({ identifier: '@SAM', password: 'fixture', remember: false })
  assert.deepEqual(sessions, [['sam', false]])
})

test('cloud signup forwards the existing account response without starting a local session', async () => {
  const actions = createAccountActions({ cloud: { configured: true, auth: async (mode, input) => {
    assert.equal(mode, 'signup')
    assert.equal(input.email, 'sam@example.test')
    return { existingAccount: true }
  } } })
  assert.deepEqual(await actions.signUp({ email: 'sam@example.test', password: 'fixture' }), { existingAccount: true })
})

test('room and lounge messages preserve distinct limits and voice replies', () => {
  for (const lounge of [false, true]) {
    const base = { lounge, author: 'sam', user: { handle: 'sam' }, text: 'x'.repeat(1100) }
    const msg = outgoingMessage({ ...base, reply: { id: '1', text: base.text } })
    assert.equal(msg.text.length, lounge ? 1000 : 500)
    assert.equal(msg.replyTo.text.length, lounge ? 180 : 140)
    assert.equal(msg.read, lounge)
    assert.equal(msg.authorHandle, lounge ? 'sam' : undefined)
    assert.equal(outgoingMessage({ ...base, reply: { id: '2' } }).replyTo.text, 'Voice note')
    const voice = outgoingMessage({ ...base, voice: { duration: 52, dataUrl: 'fixture' } })
    assert.equal(voice.duration, lounge ? 45 : 52)
    assert.equal(voice.text, '')
    assert.deepEqual(voice.waveform, [])
  }
})

test('room commands reject stale state and ignore a delayed request after switching rooms', async () => {
  const activeRoomRef = { current: 'a' }
  const sent = []
  const sync = createRoomSyncCommands({
    activeRoomRef, joinTimerRef: {}, currentUserRef: {}, tabIdRef: { current: 'tab' },
    roomClockRef: {}, lastAppliedVersionRef: { current: {} }, localActionGraceUntilRef: { current: {} },
    channelRef: { current: { postMessage: event => sent.push(event.roomId) } },
    loadRoomStateSnapshot: () => null,
  })
  const stamp = sync.nextCommand('a')
  assert.equal(sync.acceptCommand({ roomId: 'a', stateVersion: stamp.stateVersion - 1 }), false)
  assert.equal(sync.acceptCommand({ roomId: 'a', ...stamp, heartbeat: true }), false)
  assert.equal(sync.acceptCommand({ roomId: 'b', stateVersion: 1 }), true)
  sync.scheduleRoomSync('a')
  activeRoomRef.current = 'b'
  await new Promise(resolve => setTimeout(resolve, 180))
  sync.requestRoomSync('b')
  assert.deepEqual(sent, ['b'])
})
