// Only packaged builds need an explicit backend. Web keeps relative URLs.
export function createApiResolver(configured = '') {
  const raw = configured.trim()
  if (!raw) return path => path
  const url = new URL(raw)
  if (url.protocol !== 'https:' || url.username || url.password ||
      url.pathname !== '/' || url.search || url.hash) {
    throw new Error('VITE_API_ORIGIN must be an HTTPS origin without credentials, path, query or fragment')
  }
  return path => typeof path === 'string' && path.startsWith('/api/') ? url.origin + path : path
}

export const apiUrl = createApiResolver(import.meta.env?.VITE_API_ORIGIN)

export function proxyMedia(source) {
  if (!source || source.startsWith('/api/')) return apiUrl(source)
  const prefix = apiUrl('/api/media?')
  if (source.startsWith(prefix)) return source
  return prefix + 'url=' + encodeURIComponent(source)
}
