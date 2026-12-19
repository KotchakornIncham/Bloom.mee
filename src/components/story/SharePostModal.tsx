import { useRef, useState } from 'react'
import type { PostData } from '../../types'
import { useSocial } from '../../context/SocialContext'
import { useUser } from '../../context/UserContext'
import { useEscapeKey } from '../../hooks/useEscapeKey'
import { useFocusTrap } from '../../hooks/useFocusTrap'
import { useSocialProfiles } from '../../hooks/useSocialProfiles'
import { sendChatMessage } from '../../utils/chatStore'
import PostPreviewMini from './PostPreviewMini'
import UserAvatar from '../ui/UserAvatar'
import { usePhrase } from '../../i18n/phrases'
import { isMockMode } from '../../services/http'
import { encodePostShare, postMessage } from '../../services/api/message.api'

/*============================================================================*\
  SharePostModal — ปุ่ม p('ส่ง') ในโพสต์ → เลือกเพื่อนแล้วส่งโพสต์เข้าแชทของเพื่อนคนนั้น
  [แก้ตามที่ระบุ] ส่งได้เฉพาะ "เพื่อน" (ติดตามกันทั้งสองฝ่าย) · โพสต์ที่ส่งไปอยู่ในแชท (เมนู "แชท")
  ยังบันทึกลงหน้ากิจกรรมเหมือนเดิมด้วย (sharePostToFriend)
\*============================================================================*/
export default function SharePostModal({ post, onClose }: { post: PostData; onClose: () => void }) {
  const p = usePhrase()
  useEscapeKey(onClose)
  const dialogRef = useRef<HTMLDivElement | null>(null)
  useFocusTrap(dialogRef)
  const { friends, sharePostToFriend } = useSocial()
  const { userData } = useUser()
  const [sentTo, setSentTo] = useState<string[]>([])
  const [note, setNote] = useState('')

  const { resolveMany, nameOf } = useSocialProfiles()
  const friendPlayers = resolveMany(friends).map((p) => ({ ...p, username: nameOf(p) }))

  const handleSend = (friendId: string, friendName: string) => {
    if (sentTo.includes(friendId)) return
    if (isMockMode()) {
      sendChatMessage(userData.id, friendId, friendName, { postId: post.id })
      if (note.trim()) sendChatMessage(userData.id, friendId, friendName, { text: note.trim() })
    } else {
      // [launch-run-4 H4] โหมด live: ส่งเข้าแชทจริงที่ backend (เดิมเก็บแค่ในเครื่องผู้ส่ง เพื่อนไม่เคยเห็น)
      const text = note.trim()
      void postMessage(friendId, encodePostShare(post.id))
        .then(() => (text ? postMessage(friendId, text) : undefined))
        .catch(() => { /* กิจกรรม "แชร์ให้คุณ" ยังถูกส่งผ่าน sharePostToFriend ด้านล่าง */ })
    }
    sharePostToFriend(post.id, friendId)
    setSentTo((prev) => [...prev, friendId])
  }

  return (
    <div className="story-modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="story-modal-card story-modal-card--post" ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={p('ส่งให้เพื่อน')}>
        <div className="story-modal-card__title">{p('ส่งให้เพื่อน')}</div>
        <PostPreviewMini post={post} />
        {friendPlayers.length === 0 ? (
          <div className="story-empty-state">{p('ยังไม่มีเพื่อน เพื่อนคือคนที่ติดตามกันทั้งสองฝ่าย ลองติดตามคนที่ติดตามคุณอยู่ดูสิ')}</div>
        ) : (
          <>
            <input
              className="story-share-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={p('เขียนข้อความถึงเพื่อน (ไม่บังคับ)')}
            />
            <div className="story-comments-list">
              {friendPlayers.map((friend) => {
                const sent = sentTo.includes(friend.id)
                return (
                  <div key={friend.id} className="story-friend-row">
                    <div className="story-avatar story-avatar--sm"><UserAvatar avatarUrl={friend.avatarUrl} fallback={friend.username.trim().charAt(0).toUpperCase() || '?'} /></div>
                    <span className="story-friend-row__name">{friend.username}</span>
                    <button className={`story-follow-btn${sent ? ' story-follow-btn--following' : ''}`} onClick={() => handleSend(friend.id, friend.username)} disabled={sent}>
                      {sent ? p('ส่งแล้ว ✓') : p('ส่ง')}
                    </button>
                  </div>
                )
              })}
            </div>
          </>
        )}
        <button className="story-btn-ghost" style={{ width: '100%', padding: '10px 0', borderRadius: 999, marginTop: 10 }} onClick={onClose}>{p('ปิด')}</button>
      </div>
    </div>
  )
}
