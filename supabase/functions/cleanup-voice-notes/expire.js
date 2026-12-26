// The storage objects are the retry queue. Keep them until message updates succeed.
export async function expireVoiceNotes(client, now = Date.now()) {
  const { data, error } = await client.rpc('echosync_expired_voice_notes')
  if (error) throw error
  const bucket = client.storage.from('voice-notes')
  const cutoff = new Date(now - 86400000).toISOString()
  const paths = (data || []).map(row => row.name)
  let removed = 0
  // Bound the URL length of PostgREST filters, even for a full 500-object run.
  for (let i = 0; i < paths.length; i += 20) {
    const batch = paths.slice(i, i + 20)
    const urls = batch.map(path => bucket.getPublicUrl(path).data.publicUrl)
    const updated = await client.from('messages')
      .update({ kind: 'text', text: 'Voice note expired after 24 hours', voice_url: null, voice_duration: null })
      .eq('context_type', 'lounge').lt('created_at', cutoff).in('voice_url', urls)
    if (updated.error) throw updated.error

    // A room or a newer message may have acquired the URL after the initial scan.
    const remaining = await client.from('messages').select('voice_url').in('voice_url', urls)
    if (remaining.error) throw remaining.error
    const protectedUrls = new Set(remaining.data.map(row => row.voice_url))
    const expired = batch.filter((_, index) => !protectedUrls.has(urls[index]))
    if (!expired.length) continue
    const result = await bucket.remove(expired)
    if (result.error) throw result.error
    removed += result.data?.length ?? 0
  }
  return { removed }
}
