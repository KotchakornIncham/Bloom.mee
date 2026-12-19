import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useUser } from '../../context/UserContext'
import { usePosts } from '../../context/PostContext'
import { useSocial } from '../../context/SocialContext'
import { BADGE_ICONS } from '../../config/iconAssets'
import { sendChatMessage, useChatThreads } from '../../utils/chatStore'
import PostPreviewMini from './PostPreviewMini'
import { ShareIcon } from './storyIcons'
import { WaterStreakBadge } from '../friends/FriendWater'
import { formatDate, currentDateLanguage } from '../../utils/dateFormat'
import { tr } from '../../i18n/phrases'
import { isMockMode } from '../../services/http'
import { useKeyboardOpenClass } from '../../hooks/useKeyboardOpenClass'
import { markChatSeen, useLiveThread, type LiveChatMessage } from '../../hooks/useLiveChat'

/*============================================================================*\
  ChatThreadPage — [ใหม่ตามที่ระบุ] ห้องแชทกับเพื่อน 1 คน (แสดงแทนที่หน้าฟีด)
  ฟองข้อความของเรา = เขียวอ่อนชิดขวา · ของเพื่อน = การ์ดครีมชิดซ้าย · โพสต์ที่แชร์ = การ์ดย่อ แตะเปิดโพสต์
\*============================================================================*/
interface ChatThreadPageProps {
  friendId: string
  friendName: string
  onBack: () => void
  onOpenPost: (postId: string) => void
  /** ปุ่ม "รดน้ำต้นไม้" ในแผงหยดน้ำ → ไปหน้าดูต้นไม้ของเพื่อนคนนี้ */
  onViewTree: (friendId: string) => void
}

export default function ChatThreadPage({ friendId, friendName, onBack, onOpenPost, onViewTree }: ChatThreadPageProps) {
  const { userData } = useUser()
  const { posts } = usePosts()
  const { isFriend, requestViewProfile } = useSocial()
  // [launch-run-4 H4] โหมด live = backend จริง + polling · mock/ผู้ทดสอบ = เก็บในเครื่องเหมือนเดิม
  const live = !isMockMode()
  const threads = useChatThreads(userData.id)
  const liveThread = useLiveThread(userData.id, friendId, live)
  const localMessages = threads[friendId]?.messages
  const messages: LiveChatMessage[] = useMemo(
    () => (live ? liveThread.messages : (localMessages ?? [])),
    [live, liveThread.messages, localMessages],
  )
  const [text, setText] = useState('')
  useKeyboardOpenClass() // [launch-run-4 H5] คีย์บอร์ดเปิด → ซ่อนแถบเมนูล่าง ช่องพิมพ์ชิดคีย์บอร์ด
  const listRef = useRef<HTMLDivElement | null>(null)
  /** ผู้ใช้อยู่ท้ายห้องไหม — ถ้ากำลังเลื่อนอ่านข้อความเก่า ข้อความใหม่ต้องไม่ดึงจอลงเอง */
  const atBottomRef = useRef(true)
  const [newBelow, setNewBelow] = useState(false)
  const lastIdRef = useRef<string | null>(null)

  const scrollToBottom = () => {
    const el = listRef.current
    if (el) el.scrollTop = el.scrollHeight
    atBottomRef.current = true
    setNewBelow(false)
  }
  const onScroll = () => {
    const el = listRef.current
    if (!el) return
    atBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
    if (atBottomRef.current) setNewBelow(false)
  }

  useLayoutEffect(() => {
    const last = messages.at(-1)
    if (!last || last.id === lastIdRef.current) return
    const first = lastIdRef.current === null
    lastIdRef.current = last.id
    if (first || last.from === 'me' || atBottomRef.current) scrollToBottom()
    else setNewBelow(true)
  }, [messages])

  // เปิดห้องอยู่ = อ่านแล้วถึงข้อความล่าสุด (ใช้คิดตัวเลขยังไม่อ่านในรายการแชท/กระดิ่ง)
  useEffect(() => {
    if (!live) return
    const latest = messages.filter((m) => !m.pending && !m.failed).at(-1)
    if (latest) markChatSeen(userData.id, friendId, latest.createdAt)
  }, [live, messages, userData.id, friendId])

  const canChat = isFriend(friendId)
  const handleSend = () => {
    if (!text.trim() || !canChat) return
    if (live) void liveThread.send({ text: text.trim() }).catch(() => { /* ฟองข้อความขึ้น "ส่งไม่สำเร็จ" */ })
    else sendChatMessage(userData.id, friendId, friendName, { text: text.trim() })
    setText('')
  }

  return (
    <div className="story-chat">
      <div className="story-chat__head">
        <button className="story-subpage__back" onClick={onBack} title={tr('กลับไปหน้าแชท')} aria-label={tr('กลับ')}><img src={BADGE_ICONS.back} className="icon-img" alt="" /></button>
        <button className="story-chat__who" onClick={() => requestViewProfile(friendId, friendName)}>
          <div className="story-avatar story-avatar--sm">{friendName.trim().charAt(0).toUpperCase()}</div>
          <span className="story-chat__name">{friendName}</span>
        </button>
        {/* [ใหม่ตามที่ระบุ] หยดน้ำ + จำนวนวันที่รดน้ำให้กัน ข้างชื่อ — แตะดูสถานะ + ปุ่มรดน้ำต้นไม้/กู้คืน */}
        {canChat && <WaterStreakBadge friendId={friendId} friendName={friendName} onWater={() => onViewTree(friendId)} />}
      </div>

      <div className="story-chat__messages" ref={listRef} onScroll={onScroll} data-testid="chat-messages">
        {messages.length === 0 && (!live || liveThread.loaded) && <div className="story-empty-state">{tr('เริ่มพูดคุยกับ')} {friendName} {tr('ได้เลย 🌱')}</div>}
        {messages.map((m) => {
          const mine = m.from === 'me'
          const post = m.postId ? posts.find((p) => p.id === m.postId) : null
          return (
            <div key={m.id} className={`story-chat__msg${mine ? ' story-chat__msg--me' : ''}${m.pending ? ' story-chat__msg--pending' : ''}`} data-message-id={m.pending ? undefined : m.id}>
              {m.postId ? (
                post
                  ? <PostPreviewMini post={post} onClick={() => onOpenPost(post.id)} />
                  : <div className="story-chat__bubble story-chat__bubble--muted">{tr('โพสต์นี้ถูกลบไปแล้ว')}</div>
              ) : (
                <div className="story-chat__bubble" data-user-content>{m.text}</div>
              )}
              <span className="story-chat__time">
                {m.failed ? tr('ส่งไม่สำเร็จ') : m.pending ? tr('กำลังส่ง...') : formatDate(new Date(m.createdAt), currentDateLanguage(), { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
          )
        })}
      </div>
      {newBelow && (
        <button className="story-chat__new-below" onClick={scrollToBottom} data-testid="chat-new-below">{tr('ข้อความใหม่ ↓')}</button>
      )}

      <div className="story-chat__composer">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') handleSend() }}
          placeholder={canChat ? tr('ส่งข้อความถึง {v0}...', { v0: friendName }) : tr('แชทได้เฉพาะเพื่อน (ติดตามกันทั้งสองฝ่าย)')}
          disabled={!canChat}
        />
        <button onClick={handleSend} disabled={!text.trim() || !canChat} aria-label={tr('ส่ง')} title={tr('ส่ง')}><ShareIcon /></button>
      </div>
    </div>
  )
}
