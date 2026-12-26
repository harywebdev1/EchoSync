import test from 'node:test'
import assert from 'node:assert/strict'
import {expireVoiceNotes} from '../supabase/functions/cleanup-voice-notes/expire.js'

function fixture() {
  const objects = new Set(['old','room','recent'])
  const messages = new Set(objects)
  const filters = {}
  const client = {
    rpc: async () => ({data:[...objects].map(name=>({name}))}),
    storage:{from:()=>({
      getPublicUrl:path=>({data:{publicUrl:path}}),
      async remove(paths) {
        if(client.failRemove)return {error:new Error('storage')}
        paths.forEach(path=>objects.delete(path))
        return {data:paths}
      }
    })},
    from:()=>({
      update:()=>({
        eq(key,value){ filters[key]=value;return this },
        lt(key,value){ filters[key]=value;return this },
        async in(key,urls){
          if(client.failUpdate)return {error:new Error('database')}
          assert.equal(filters.context_type,'lounge')
          assert.equal(filters.created_at,'1970-01-02T00:00:00.000Z')
          for(const path of urls)if(path!=='room' && path!=='recent')messages.delete(path)
          return {}
        }
      }),
      select:()=>({in:async()=>({data:[...messages].map(voice_url=>({voice_url}))})})
    })
  }
  return {objects,messages,client}
}

test('failed message update leaves every candidate available for retry',async()=>{
  const {objects,client}=fixture()
  client.failUpdate=true
  await assert.rejects(expireVoiceNotes(client,172800000),/database/)
  assert.equal(objects.size,3)
})

test('storage failure retries safely and preserves room and fresh references',async()=>{
  const {objects,messages,client}=fixture()
  client.failRemove=true
  await assert.rejects(expireVoiceNotes(client,172800000),/storage/)
  assert.equal(objects.size,3)
  assert.equal(messages.has('old'),false)
  client.failRemove=false
  assert.deepEqual(await expireVoiceNotes(client,172800000),{removed:1})
  assert.deepEqual(await expireVoiceNotes(client,172800000),{removed:0})
  assert.deepEqual([...objects],['room','recent'])
})
