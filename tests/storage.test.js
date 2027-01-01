import { createAuthStorage } from '../src/lib/supabaseClient.js'
import { readQueueSession, saveQueueSession } from '../src/platform/web/queueSession.js'
import { createCloudAdapter } from '../src/cloud/cloudAdapter.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createAccountSession } from '../src/core/accountSession.js'
import { createStorageAdapter } from '../src/core/storageAdapter.js'
import { migrateLibrary } from '../src/core/libraryMigration.js'

function store() {
  const data = new Map()
  return { data, getItem: key => data.get(key), setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) }
}

test('sign out clears remembered identity even when tab storage fails', () => {
  const disk = store(), tab = store()
  let blocked = false
  const session = createAccountSession({ tab: () => {
    if (blocked) throw Error('unavailable')
    return tab
  }, persistent: () => disk, activeKey:'active', rememberKey:'remember' })
  session.write('a', true)
  tab.data.clear()
  assert.equal(session.read(), 'a')
  session.write('b')
  assert.equal(disk.data.size, 0)
  session.write('b', true)
  blocked = true
  assert.equal(session.read(), null)
  session.clear()
  assert.equal(disk.data.size, 0)
})

test('unreadable library maps cannot be replaced by a partial save', () => {
  const disk = store()
  const adapter = createStorageAdapter({getStorage: () => disk})
  const save = () => adapter.updateMap('lists', old => ({...old, a:[]}))
  for (const raw of ['{','null','[]']) {
    disk.setItem('lists',raw)
    assert.equal(save(),false)
    assert.equal(disk.getItem('lists'),raw)
  }
  disk.setItem('lists','{"b":[1]}')
  assert.ok(save())
  assert.deepEqual(adapter.read('lists'),{a:[],b:[1]})
  disk.getItem = () => { throw Error('denied') }
  assert.equal(save(),false)
})

test('native library copy rolls back on interruption, retries and isolates accounts', async () => {
  const source = store(), committed = store()
  source.setItem('echosync_playlists_v1', JSON.stringify({a:[{trackIds:['one','missing']}],b:[{trackIds:['private']}]}))
  source.setItem('echosync.library.v1', JSON.stringify({one:{track:{title:'Saved',streamUrl:'expired'}}, private:{track:{title:'Other'}}}))
  const before = [...source.data]
  let fail = true
  const target = {async transaction(run) {
    const stage = store()
    for (const pair of committed.data) stage.setItem(...pair)
    const result = await run(stage)
    if (fail) throw Error('interrupted')
    for (const pair of stage.data) committed.setItem(...pair)
    return result
  }}
  const copy = () => migrateLibrary({source,target,userId:'a'})
  await assert.rejects(copy(), /interrupted/)
  assert.equal(committed.data.size,0)
  fail = false
  assert.equal(await copy(),true)
  assert.equal(await copy(),false)
  const data = JSON.parse([...committed.data.values()][0])
  assert.deepEqual(data.tracks,{one:{title:'Saved'}})
  assert.deepEqual(data.playlists[0].trackIds,['one','missing'])
  assert.deepEqual([...source.data],before)
})

test('signup throttling preserves sign-in and never resends automatically', async () => {
  let attempts = 0
  const adapter = createCloudAdapter({ auth: {
    signUp: async () => { attempts++; return { error: { code: 'over_email_send_rate_limit' } } },
    signInWithPassword: async () => ({ data: { session: 'ok' } })
  } })
  await assert.rejects(adapter.authenticate('signup', {}), { retryAfter: 60 })
  assert.equal((await adapter.authenticate('signin', {})).session, 'ok')
  assert.equal(attempts, 1)
})

test('queue sessions isolate users, prune unavailable tracks and clear on logout', () => {
  const data = new Map()
  const original = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage')
  try {
    Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: {
      getItem: key => data.get(key), setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key)
    } })
    const library = { a: { id: 'a' }, b: { id: 'b' } }
    saveQueueSession('alice', ['a','missing','b'], ['b','missing','a'], 2, true)
    assert.deepEqual(readQueueSession('alice', library, true), { ids: ['a','b'], order: ['b','a'], index: 1 })
    assert.deepEqual(readQueueSession('bob', library, true).ids, [])
    saveQueueSession('alice', [])
    assert.equal(data.size, 0)
    Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, get() { throw Error('denied') } })
    saveQueueSession('alice', ['a'], [], 0, false)
    assert.deepEqual(readQueueSession('alice', library, false).ids, [])
  } finally {
    if (original) Object.defineProperty(globalThis, 'sessionStorage', original)
    else delete globalThis.sessionStorage
  }
})

test('SMTP delivery failures are distinct from quota errors', async () => {
  const adapter = createCloudAdapter({ auth: {
    signUp: async () => ({ error: { status: 500, message: 'Error sending confirmation email' } })
  } })
  await assert.rejects(adapter.authenticate('signup', {}), error =>
    !error.retryAfter && error.message.includes('continue with Google'))
})

function authStore() {
  const values = new Map()
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key)
  }
}

test('unchecked login survives reload and refresh without persisting to another browser session', async () => {
  const local = authStore(), tab = authStore()
  const storage = createAuthStorage(local, tab)
  await storage.duringSignIn(false, () => storage.setItem('auth', 'first'))
  const reload = createAuthStorage(local, tab)
  assert.equal(reload.getItem('auth'), 'first')
  reload.setItem('auth', 'refreshed')
  assert.equal(tab.getItem('auth'), 'refreshed')
  assert.equal(createAuthStorage(local, authStore()).getItem('auth'), null)
  reload.removeItem('auth')
  assert.equal(reload.getItem('auth'), null)
})

test('failed login resets preference and remembered sessions persist until sign-out', async () => {
  const local = authStore(), storage = createAuthStorage(local, authStore())
  await assert.rejects(storage.duringSignIn(false, async () => { throw Error('failed') }))
  storage.setItem('auth', 'default')
  assert.equal(local.getItem('auth'), 'default')
  await storage.duringSignIn(true, () => storage.setItem('auth', 'saved'))
  const next = createAuthStorage(local, authStore())
  assert.equal(next.getItem('auth'), 'saved')
  next.removeItem('auth')
  assert.equal(storage.getItem('auth'), null)
})

function migrationFixture(profile, playlists = []) {
  const writes = []
  const adapter = createCloudAdapter({from: table => ({
    insert(row) { return this.upsert(row) },
    upsert(row) { writes.push([table, structuredClone(row)]); return {data:row} }
  })})
  adapter.loadOwn = async () => ({profile, playlists})
  return {adapter, writes}
}

test('cloud login retains legacy likes and richer song metadata', async () => {
  const {adapter, writes} = migrationFixture({liked_tracks:['a',{trackId:'b',title:'Blue'},{id:'c',title:'Cloud'}]})
  const result = await adapter.hydrate({id:'one'}, {likes:[{id:'c'}, {id:'d'}]})
  assert.deepEqual(result.profile.liked_tracks.map(t=>t.id), ['a','b','c','d'])
  assert.equal(writes[0][1].liked_tracks[2].title,'Cloud')
})

test('retrying a migration preserves playlist edits and only imports missing lists', async () => {
  const existing = {id:'one:p',name:'Edited',tracks:[{id:'new'}]}
  const {adapter,writes} = migrationFixture({},[existing])
  const result = await adapter.hydrate({id:'one'}, {playlists:[
    {id:'p',name:'Old',trackIds:['old']},{id:'q',name:'Other',trackIds:['second']}
  ]})
  assert.deepEqual(writes.filter(([table])=>table==='playlists').map(([,row])=>row.id),['one:q'])
  assert.deepEqual(result.playlists[0],existing)
})

test('already migrated profile ignores another account’s local likes, taste and playlists', async () => {
  const {adapter,writes} = migrationFixture({privacy_settings:{local_migrated:true},liked_tracks:['mine'],taste_profile:{events:2}})
  const data = await adapter.hydrate({id:'two'}, {likes:[{id:'other'}],taste:{events:9},playlists:[{id:'other'}]})
  assert.deepEqual(data.profile.liked_tracks,[{id:'mine'}])
  assert.equal(data.profile.taste_profile.events,2)
  assert.deepEqual(data.playlists,[])
  assert.deepEqual(writes.map(([table])=>table),['profiles'])
})

import {syncPreferences} from '../src/core/listeningPreferences.js'

test('two clients merge independent playback changes and ignore switched accounts',async()=>{
  let listening = {autoplay:true, quality:'normal',token:'omit'}
  const device = () => ({
    getUser:async()=>({data:{user:{id:'a',user_metadata:{listening}}}}),
    updateUser:async({data})=>{listening=data.listening;return {}}
  })
  const a=device(), b=device(), active=()=>true
  await syncPreferences(a,'a',{autoplay:false},active)
  await syncPreferences(b,'a',{quality:'saver',defaultVolume:2},active)
  assert.deepEqual(await syncPreferences(a,'a',{},active),{autoplay:false,quality:'saver'})
  await syncPreferences(b,'b',{quality:'high'},active)
  await syncPreferences(a,'a',{quality:'high'},()=>false)
  assert.equal(listening.quality,'saver')
})

test('signup distinguishes existing accounts from confirmation and active sessions', async () => {
  const signup = result => createCloudAdapter({ auth: { signUp: async () => result } }).authenticate('signup', {})
  for (const result of [
    { data: { user: { identities: [] }, session: null } },
    { error: { code: 'user_already_exists' } },
    { error: { message: 'User already registered' } }
  ]) assert.deepEqual(await signup(result), { existingAccount: true })
  for (const data of [
    { user: { identities: [{}] }, session: null },
    { user: { identities: [] }, session: {} }
  ]) assert.deepEqual(await signup({ data }), data)
})
