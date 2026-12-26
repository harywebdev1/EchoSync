// Called only by a native host after identity verification, before hydration.
// The target must provide isolated, atomic transactions with rollback on throw.
export async function migrateLibrary({ userId, source, target }) {
  if (typeof userId !== 'string' || !userId.trim()) throw new Error('Missing account')
  const key = 'echosync.offline.v1:' + encodeURIComponent(userId)
  return target.transaction(async tx => {
    if (await tx.getItem(key) != null) return false
    async function map(name) {
      const raw = await source.getItem(name)
      if (raw == null) return {}
      const data = JSON.parse(raw)
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid library map')
      return data
    }
    const account = async (name, fallback) => {
      const data = await map(name)
      return Object.hasOwn(data, userId) ? data[userId] : fallback
    }
    const playlists = await account('echosync_playlists_v1', [])
    const likes = await account('echosync.likes.v1', [])
    const recent = await account('echosync_recent_v1', [])
    if (![playlists, likes, recent].every(Array.isArray)) throw new Error('Invalid account lists')
    const library = await map('echosync.library.v1')
    const tracks = Object.create(null)
    const ids = new Set([...likes, ...recent].map(item => item?.id || item))
    for (const playlist of playlists) {
      if (!Array.isArray(playlist?.trackIds)) throw new Error('Invalid playlist')
      for (const id of playlist.trackIds) ids.add(id)
    }
    for (const id of ids) {
      if (typeof id !== 'string' || !id) throw new Error('Invalid track id')
      if (Object.hasOwn(library, id) && library[id]?.track) tracks[id] = library[id].track
    }
    const payload = JSON.stringify({
      version: 1, userId, playlists, likes, recent, tracks,
      settings: await account('echosync_settings_v1', {}),
      taste: await account('echosync_taste_profile_v1', {}),
    }, (field, value) => ['streamUrl', 'previewUrl'].includes(field) ? undefined : value)
    await tx.setItem(key, payload)
    if (await tx.getItem(key) !== payload) throw new Error('Library verification failed')
    return true
  })
}
