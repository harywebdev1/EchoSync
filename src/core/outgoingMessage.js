import { uid, clockNow } from '../lib/appServices.js'

export function outgoingMessage({ lounge = false, user, author, reply, text, voice }) {
  const message = {
    id: uid(lounge ? 'lounge' : 'msg'),
    author,
    userName: user?.name || 'Listener',
    time: clockNow(),
    createdAt: Date.now(),
    reactions: [],
    read: lounge,
    text: voice ? '' : text.trim().slice(0, lounge ? 1000 : 500),
  }
  if (lounge) message.authorHandle = user?.handle || 'listener'
  if (reply) {
    const { id, name, handle } = reply
    const quote = reply.text || 'Voice note'
    message.replyTo = { id, name, handle, text: voice ? quote : quote.slice(0, lounge ? 180 : 140) }
  }
  if (voice) {
    const duration = Math.max(1, Number(voice.duration) || 1)
    message.type = 'voice'
    message.voiceData = voice.dataUrl
    message.duration = lounge ? Math.min(45, duration) : duration
    message.waveform = Array.isArray(voice.waveform) ? voice.waveform : []
  }
  return message
}
