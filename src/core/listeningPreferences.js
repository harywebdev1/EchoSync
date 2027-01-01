export function listeningPreferences(input) {
  const out = {}
  for (const key of ['autoplay','autoTranslate','defaultPlaylistPublic','shuffleEnabled']) {
    if (typeof input?.[key] === 'boolean') out[key] = input[key]
  }
  if (['auto','high','normal','saver'].includes(input?.quality)) out.quality = input.quality
  if (['off','all','one'].includes(input?.repeatMode)) out.repeatMode = input.repeatMode
  if (Number.isFinite(input?.defaultVolume) && input.defaultVolume >= 0 && input.defaultVolume <= 1) out.defaultVolume = input.defaultVolume
  return out
}

export async function syncPreferences(auth, id, changes, active) {
  const {data,error} = await auth.getUser()
  if (error) throw error
  if (!active() || data.user?.id !== id) return
  const existing = listeningPreferences(data.user.user_metadata?.listening)
  const patch = listeningPreferences(changes)
  if (!Object.keys(patch).length) return existing
  const listening = {...existing,...patch}
  const result = await auth.updateUser({data:{listening}})
  if (result.error) throw result.error
  return listening
}
