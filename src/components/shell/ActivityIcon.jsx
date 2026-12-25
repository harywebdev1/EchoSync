import { Music2, MessageCircle, Radio, Bell } from 'lucide-react'

const icons = { music: Music2, chat: MessageCircle, room: Radio }

export function ActivityIcon({ category }) {
  const Icon = icons[category] || Bell
  return <Icon size={18} aria-hidden="true" />
}
