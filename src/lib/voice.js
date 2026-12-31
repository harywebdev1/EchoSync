export function makeVoiceWaveform(seed = '', bars = 28) {
  const source = String(seed)
  let hash = 0
  for (let index = 0; index < source.length; index += 1) hash = (hash * 31 + source.charCodeAt(index)) % 100000
  return Array.from({ length: bars }, (_, index) => {
    const phase = Math.sin((hash + index * 37) * 0.017) * 0.5 + 0.5
    const wave = Math.sin((index + 1) * 0.83 + (hash % 17)) * 0.22
    return Math.min(1, Math.max(0.16, 0.3 + phase * 0.58 + wave))
  })
}

export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('Could not read voice note'))
    reader.readAsDataURL(blob)
  })
}

export async function isUsableVoiceBlob(blob, peaks) {
  if (!blob || blob.size <= 120) return false
  const AudioContextClass = window.AudioContext || window.webkitAudioContext
  if (!AudioContextClass) return false
  const context = new AudioContextClass()
  try {
    const decoded = await context.decodeAudioData(await blob.arrayBuffer())
    if (peaks && decoded.length) {
      const samples = decoded.getChannelData(0)
      const stride = Math.ceil(samples.length / 28)
      for(let i=0;i<samples.length;i+=stride) {
        let peak=0
        for(let j=i;j<Math.min(i+stride,samples.length);j++) peak=Math.max(peak,Math.abs(samples[j]))
        peaks.push(peak)
      }
      const max=Math.max(.01,...peaks)
      peaks.forEach((value,i)=>{peaks[i]=value/max})
    }
    return decoded.length > 0 && decoded.duration > 0
  } catch {
    return false
  } finally {
    await context.close().catch(() => {})
  }
}
