import {useChatTools} from './useChatTools'
import { followsAuthor, useChatFlow } from './useChatFlow.jsx'
import { useDrawerSwipe } from '../player/usePlayerSwipe'
import { MessageContextMenu } from './MessageContextMenu.jsx'
import { SongDrop } from './SongDrop.jsx'
import { useSocial } from './SocialContext.jsx'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AtSign,
  Globe2,
  MessageCircle,
  Mic,
  Send,
  Smile,
  Sparkles,
  X,
  ChevronDown,
} from 'lucide-react'
import { Avatar } from '../Avatar'
import { MessageText } from '../MessageText'
import { VoiceNoteBubble } from '../VoiceNoteBubble'
import { LYRIC_EMOJIS } from '../../lib/chat'
import { formatTime } from '../../lib/time'
import { blobToDataUrl, isUsableVoiceBlob } from '../../lib/voice'

export function PublicLoungeDrawer({
  open,
  messages,
  currentUser,
  members,
  typingMember,
  room,
  inRoom,
  draft,
  onDraft,
  chatActions, onSend,
  onSendVoice,
  onVoiceNotePlay,
  onReact,
  onDelete,
  onReply,
  replyTo,
  onCancelReply,
  onClose,
  onOpenRoomChat,
  onInviteUser,
  invitingId,
  onLogin,
}) {
  const social = useSocial()
  const chatRef = useRef(null)
  const inputRef = useRef(null)
  const [emojiOpen, setEmojiOpen] = useState(false)
  const [menuFor, setMenuFor] = useState(null)
  const [mention, setMention] = useState(null)
  const [highlightId, setHighlightId] = useState(null)
  const [voicePlayingId, setVoicePlayingId] = useState(null)
  const [recording, setRecording] = useState(false)
  const [recordSeconds, setRecordSeconds] = useState(0)
  const [recordHint, setRecordHint] = useState('')
  const highlightTimer = useRef(null)
  const recorderRef = useRef(null)
  const recordStreamRef = useRef(null)
  const recordChunksRef = useRef([])
  const recordTimerRef = useRef(null)
  const recordAttemptRef = useRef(0)
  const recordStartedAtRef = useRef(0)
  const recordCancelledRef = useRef(false)
  const finishingRef = useRef(false)
  const recordFailedRef = useRef(false)
  const memberList = useMemo(() => Object.values(members || {}).filter(Boolean), [members])
  const mentionMatches = mention
    ? memberList
      .filter((member) => {
        const query = mention.query.toLowerCase()
        if (!query) return true
        return member.handle?.toLowerCase().includes(query) || member.name?.toLowerCase().includes(query)
      })
      .slice(0, 6)
    : []

  const tools=useChatTools(chatActions,null,open,messages,chatRef)
  const flow = useChatFlow(chatRef, open && 'lounge', messages, currentUser?.id, typingMember?.id, inputRef)

  useEffect(() => {
    if (!open) return
    setMenuFor(null)
    setMention(null)
    setHighlightId(null)
  }, [open])

  useEffect(() => () => {
    clearTimeout(highlightTimer.current)
    recordCancelledRef.current = true
    clearInterval(recordTimerRef.current)
    const recorder = recorderRef.current
    if (recorder && recorder.state !== 'inactive') {
      try { recorder.stop() } catch { /* already stopped */ }
    }
    recordStreamRef.current?.getTracks?.().forEach((track) => track.stop())
    onVoiceNotePlay?.(false)
  }, [onVoiceNotePlay])

  useEffect(() => {
    onVoiceNotePlay?.(Boolean(voicePlayingId))
  }, [voicePlayingId, onVoiceNotePlay])

  const stopRecordingHardware = () => {
    clearInterval(recordTimerRef.current)
    recordTimerRef.current = null
    const recorder = recorderRef.current
    if (recorder && recorder.state !== 'inactive') {
      try { recorder.stop() } catch { /* already stopped */ }
    }
    recorderRef.current = null
    recordStreamRef.current?.getTracks?.().forEach((track) => track.stop())
    recordStreamRef.current = null
    recordChunksRef.current = []
  }

  const resetRecording = () => {
    recordAttemptRef.current += 1
    stopRecordingHardware()
    recordStartedAtRef.current = 0
    recordCancelledRef.current = false
    finishingRef.current = false
    recordFailedRef.current = false
    setRecording(false)
    setRecordSeconds(0)
    setRecordHint('')
  }

  const cancelRecording = () => {
    if (!recordStartedAtRef.current && !recording) return
    recordCancelledRef.current = true
    resetRecording()
  }

  const failRecording = (reason) => {
    resetRecording()
    recordCancelledRef.current = true
    recordFailedRef.current = true
    setRecordHint(typeof reason==='string'?reason:'Microphone access blocked or no audio captured — voice note was not sent.')
  }

  const startRecording = async () => {
    if (!currentUser) {
      onLogin?.()
      return
    }
    if (recording || finishingRef.current || recordStartedAtRef.current) return
    finishingRef.current = false
    recordCancelledRef.current = false
    recordFailedRef.current = false
    recordChunksRef.current = []
    const recordingId = ++recordAttemptRef.current
    recordStartedAtRef.current = Date.now()
    setRecording(true)
    setRecordSeconds(0)
    setRecordHint('')
    recordTimerRef.current = setInterval(() => {
      const seconds = Math.floor((Date.now() - recordStartedAtRef.current) / 1000)
      setRecordSeconds(seconds)
      if (seconds >= 45) finishRecording(false)
    }, 250)
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
        throw new Error('MediaRecorder unavailable')
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (recordCancelledRef.current || finishingRef.current || recordAttemptRef.current !== recordingId) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      recordStreamRef.current = stream
      const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4']
      const mimeType = candidates.find((type) => MediaRecorder.isTypeSupported?.(type))
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType, audioBitsPerSecond: 32000 } : undefined)
      recorder.ondataavailable = (event) => {
        if (event.data?.size) recordChunksRef.current.push(event.data)
      }
      recorder.onerror = () => {
        if (recordAttemptRef.current === recordingId) failRecording()
      }
      recorderRef.current = recorder
      recorder.start(250)
    } catch {
      if (recordAttemptRef.current !== recordingId || finishingRef.current) return
      failRecording()
    }
  }

  const finishRecording = async (discard = false) => {
    if (!recordStartedAtRef.current || finishingRef.current) return
    finishingRef.current = true
    const recordingId = recordAttemptRef.current
    clearInterval(recordTimerRef.current)
    recordTimerRef.current = null
    const duration = Math.max(1, Math.min(45, (Date.now() - recordStartedAtRef.current) / 1000))
    const recorder = recorderRef.current
    if (discard) {
      recordCancelledRef.current = true
      resetRecording()
      return
    }
    setRecordHint('Sending voice note…')
    const waveform=[]
    let dataUrl = ''
    try {
      if (recorder && recorder.state !== 'inactive' && !recordFailedRef.current) {
        dataUrl = await new Promise((resolve) => {
          let settled = false
          const complete = async () => {
            if (settled) return
            settled = true
            try {
              const blob = new Blob(recordChunksRef.current, { type: recorder.mimeType || 'audio/webm' })
              resolve(await isUsableVoiceBlob(blob,waveform) ? await blobToDataUrl(blob) : '')
            } catch {
              resolve('')
            }
          }
          recorder.onstop = complete
          try { recorder.stop() } catch { complete() }
          setTimeout(complete, 1500)
        })
      }
    } catch {
      dataUrl = ''
    }
    if (recordAttemptRef.current !== recordingId || recordCancelledRef.current) return
    if (!dataUrl || recordFailedRef.current) {
      failRecording()
      return
    }
    stopRecordingHardware()
    const sentDuration = duration
    try { await onSendVoice?.({
      dataUrl,
      duration: Number(sentDuration.toFixed(1)),
      waveform,
    }) } catch { failRecording('Voice note upload failed — nothing was sent. Retry.'); return }
    recordStartedAtRef.current = 0
    recordCancelledRef.current = false
    finishingRef.current = false
    recordFailedRef.current = false
    setRecording(false)
    setRecordSeconds(0)
    setRecordHint('')
    setVoicePlayingId(null)
  }

  const handleDraftChange = (event) => {
    const value = event.target.value
    const cursor = event.target.selectionStart || value.length
    onDraft(value)
    const beforeCursor = value.slice(0, cursor)
    const match = beforeCursor.match(/(?:^|\s)@([\w.]{0,24})$/)
    if (match) setMention({ query: match[1], start: beforeCursor.length - match[1].length - 1 })
    else setMention(null)
  }

  const insertMention = (member) => {
    if (!member) return
    const start = mention ? mention.start : draft.length
    const end = mention ? mention.start + mention.query.length + 1 : draft.length
    const next = `${draft.slice(0, start)}@${member.handle} ${draft.slice(end)}`
    onDraft(next)
    setMention(null)
    requestAnimationFrame(() => inputRef.current?.focus())
  }

  const scrollToLoungeMessage = (id) => {
    const node = chatRef.current?.querySelector(`[data-lounge-id="${id}"]`)
    if (!node) return
    node.scrollIntoView({ behavior: 'smooth', block: 'center' })
    setHighlightId(id)
    clearTimeout(highlightTimer.current)
    highlightTimer.current = setTimeout(() => setHighlightId(null), 1800)
  }

  const submitMessage = () => {
    setMention(null)
    setEmojiOpen(false)
    onSend()
  }

  const drawer = useDrawerSwipe(onClose)
  return (
    <aside ref={drawer.ref} className={`social lounge-drawer ${open ? 'mobile-open' : ''}`} data-testid="lounge-drawer">
      <div className="social-top" {...drawer.header}>
        {inRoom ? (
          <div className="social-tabs">
            <button className="social-tab" onClick={() => onOpenRoomChat('chat')}>
              <MessageCircle /> Room chat
            </button>
            <button className="social-tab active" data-testid="lounge-active-tab">
              <Globe2 /> Public Lounge
            </button>
            <button className="social-tab" onClick={() => onOpenRoomChat('lyrics')}>
              <Sparkles /> Lyrics
            </button>
          </div>
        ) : (
          <div className="lounge-drawer-title">
            <Globe2 />
            <span>Public Lounge</span>
          </div>
        )}
        <span className="lounge-online-count"><i className="lounge-online-dot" /> {Object.values(members).filter(member => member.online).length} online</span>
        {tools.tools}
        <button className="icon-btn social-close" onClick={onClose} aria-label="Close lounge" data-testid="lounge-close-btn">
          <X />
        </button>
      </div>

      <div className="chat-body lounge-body" ref={chatRef} onScroll={flow.scroll}>
        <div className="chat-day"><span>Messages clear after 24h</span></div>
        {!messages.length && (
          <div className="lounge-empty">
            <span><Globe2 /></span>
            <strong>Start the conversation</strong>
            <p>Say hello, share a voice note, or invite someone you met here into a private room.</p>
          </div>
        )}
        {messages.map((message,index) => {
          const author = members[message.author] || {
            id: message.author,
            name: message.userName || 'Listener',
            handle: message.authorHandle || 'listener',
          }
          const mine = message.author === currentUser?.id
          return (
            <div
              data-grouped={followsAuthor(messages,index)} className={`msg-row lounge-msg ${mine ? 'mine' : ''} ${highlightId === message.id ? 'highlight' : ''}`}
              key={message.id}
              data-lounge-id={message.id}
              data-testid="lounge-message"
            >
              {!mine && (
                <button className="lounge-avatar-btn" onClick={() => social.openProfile(author.id)} aria-label={`Open ${author.name}'s profile`}>
                  <Avatar member={author} size="sm" online={Boolean(author.online)} />
                </button>
              )}
              <div className="msg-main">
<div {...flow.bubble(()=>onReply(message, author))} className={`bubble lounge-bubble ${message.type === 'voice' ? 'voice' : ''}`}>
                {!mine && (
                  <div className="msg-author">
                    <button className="lounge-author-btn" onClick={() => social.openProfile(author.id)}>@{author.handle}</button>
                  </div>
                )}
                                  {message.replyTo && (
                    <button className="reply-quote" onClick={() => scrollToLoungeMessage(message.replyTo.id)}>
                      <strong>@{message.replyTo.handle || message.replyTo.name}</strong>
                      <span>{message.replyTo.text || 'Voice note'}</span>
                    </button>
                  )}
                  {message.type === 'song' && message.track ? <SongDrop track={message.track}/> : message.type === 'voice' && message.voiceData ? (
                    <VoiceNoteBubble
                      message={message}
                      isActive={voicePlayingId === message.id}
                      onActivate={() => setVoicePlayingId(message.id)}
                      onDeactivate={() => setVoicePlayingId((current) => (current === message.id ? null : current))}
                    />
                  ) : (
                    <MessageText text={message.text} members={members} currentUserId={currentUser?.id} onTag={insertMention} />
                  )}
                  {mine && tools.status(message)}<span className="bubble-meta">{message.time}</span>
                  <button className="message-chevron" aria-label="Lounge message options" aria-haspopup="menu" aria-expanded={menuFor?.id === message.id} onClick={event=>setMenuFor(menuFor?.id===message.id?null:{id:message.id,anchor:event.currentTarget})}><ChevronDown size={17} aria-hidden="true"/></button>
                  {menuFor?.id === message.id && <MessageContextMenu {...tools.menu(message,mine)} text={message.text} anchor={menuFor.anchor} onClose={()=>setMenuFor(null)} onReply={()=>{onReply(message, author);requestAnimationFrame(()=>inputRef.current?.focus({preventScroll:true}))}} onProfile={()=>social.openProfile(author.id)} onPlay={message.track ? ()=>social.play(message.track) : undefined} onDelete={mine ? ()=>onDelete(message.id) : undefined} onReact={emoji=>onReact(message.id,emoji)} />}
                </div>
                {message.reactions?.length > 0 && (
                  <div className="msg-reactions">
                    {message.reactions.map((reaction) => {
                      const reacted = (reaction.userIds || []).includes(currentUser?.id)
                      return (
                        <button
                          key={reaction.emoji}
                          className={`reaction ${reacted ? 'mine' : ''}`}
                          onClick={() => onReact(message.id, reaction.emoji)}
                        >
                          {reaction.emoji} <b>{reaction.count}</b>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          )
        })}
        {typingMember && (
          <div className="typing-row">
            <Avatar member={typingMember} size="sm" />
            <div>
              <div className="typing-bubble"><i /><i /><i /></div>
              <span className="typing-label">{typingMember.name.split(' ')[0]} is typing in the Lounge</span>
            </div>
          </div>
        )}
      </div>

          {flow.jump}
      {currentUser ? (
        <div className="chat-composer lounge-composer">
          {!recording && recordHint && (
            <div className="recording-error" role="alert">
              <span>{recordHint}</span>
              <button type="button" onClick={startRecording}>Retry</button>
            </div>
          )}
          {replyTo && (
            <div className="reply-bar">
              <span className="reply-bar-accent" />
              <div>
                <strong>{replyTo.name} <span>@{replyTo.handle}</span></strong>
                <p>{replyTo.text}</p>
              </div>
              <button className="icon-btn" onClick={onCancelReply} aria-label="Cancel reply"><X /></button>
            </div>
          )}
          {mention && mentionMatches.length > 0 && (
            <div className="mention-pop">
              <div className="mention-pop-label">Tag someone in the Lounge</div>
              {mentionMatches.map((member) => (
                <button key={member.id} className="mention-option" onClick={() => insertMention(member)}>
                  <Avatar member={member} size="sm" />
                  <span>
                    <strong>{member.name}</strong>
                    <small>@{member.handle}</small>
                  </span>
                  <em>{member.id === currentUser.id ? 'You' : 'Listener'}</em>
                </button>
              ))}
            </div>
          )}
          {recording ? (
            <div className="recording-console" {...tools.recordGesture(cancelRecording)} data-testid="lounge-recording-bar">
              <span className="recording-dot" aria-label="Hands-free recording" />
              <span className="recording-timer">{formatTime(recordSeconds)}</span>
              <div className="recording-wave" aria-hidden="true">
                {[0.35, 0.68, 0.94, 0.52, 0.8, 0.42, 0.72, 0.58, 0.88, 0.46, 0.76, 0.62].map((height, index) => (
                  <i key={index} style={{ height: `${Math.max(3, height * 18)}px`, animationDelay: `${index * 0.08}s` }} />
                ))}
              </div>
              <span className="recording-hint" title="Hands-free · Swipe left to cancel">{recordHint || `Recording · ${formatTime(45 - recordSeconds)} left`}</span>
              <button className="record-cancel" onClick={cancelRecording}>Cancel</button>
              <button className="record-send" onClick={() => finishRecording(false)}>
                <Send /> Send
              </button>
            </div>
          ) : (
            <>
              {emojiOpen && (
                <div className="emoji-pop">
                  {LYRIC_EMOJIS.slice(0, 12).map((emoji) => (
                    <button key={emoji} onClick={() => onDraft(draft + emoji)}>{emoji}</button>
                  ))}
                </div>
              )}
              <button className="emoji-btn" onClick={() => setEmojiOpen((value) => !value)} aria-label="Add emoji">
                <Smile />
              </button>
              <button
                className="emoji-btn"
                onClick={() => {
                  const prefix = draft && !draft.endsWith(' ') ? ' ' : ''
                  onDraft(`${draft}${prefix}@`)
                  setMention({ query: '', start: draft.length + prefix.length })
                  requestAnimationFrame(() => inputRef.current?.focus())
                }}
                aria-label="Mention someone in the Lounge"
              >
                <AtSign />
              </button>
              <div className="composer-input">
                <input
                  ref={inputRef}
                  value={draft}
                  onChange={handleDraftChange}
                  onKeyDown={(event) => {
                    if (mention && mentionMatches.length && event.key === 'Tab') {
                      event.preventDefault()
                      insertMention(mentionMatches[0])
                      return
                    }
                    if (event.key === 'Enter' && !event.shiftKey) {
                      event.preventDefault()
                      submitMessage()
                    }
                  }}
                  placeholder="Message…"
                  aria-label="Public Lounge message"
                  data-testid="lounge-input"
                />
                <button className="share-song-btn" aria-label="Share song" title="Share current song" onClick={()=>social.shareSong('lounge')}>♫</button>
                <button className="voice-note-btn" {...tools.micGesture(startRecording,cancelRecording,finishRecording)}
                  aria-label="Record a Lounge voice note"
                  title="Record a voice note"
                  data-testid="lounge-voice-btn"
                >
                  <Mic />
                </button>
                <button className="send-btn" onClick={submitMessage} aria-label="Send Lounge message" data-testid="lounge-send-btn">
                  <Send />
                </button>
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="lounge-guest-bar">
          <Globe2 />
          <span>You are reading as a guest.</span>
          <button onClick={onLogin}>Log in to join</button>
        </div>
      )}
    {tools.modal}</aside>
  )
}
