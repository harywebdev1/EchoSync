import { createClient } from 'npm:@supabase/supabase-js@2.118.0'
import { expireVoiceNotes } from './expire.js'
Deno.serve(async request => {
 const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||''
 const cleanupSecret=Deno.env.get('ECHOSYNC_CLEANUP_SECRET')
 const authorized=cleanupSecret ? request.headers.get('x-echosync-cleanup-secret')===cleanupSecret : request.headers.get('authorization')===`Bearer ${key}`
 if(!key || !authorized)return new Response('Unauthorized',{status:401})
 const client=createClient(Deno.env.get('SUPABASE_URL')!,key,{auth:{persistSession:false}})
 try {
  return Response.json(await expireVoiceNotes(client))
 } catch {
  return Response.json({error:'Voice cleanup incomplete. Retry scheduled.'},{status:500})
 }
})
