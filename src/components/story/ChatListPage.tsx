import { useMemo } from 'react'
import { useSocialProfiles } from '../../hooks/useSocialProfiles'
import { useSocial } from '../../context/SocialContext'
import { useUser } from '../../context/UserContext'
import { usePosts } from '../../context/PostContext'
import { BADGE_ICONS } from '../../config/iconAssets'
import { lastMessageAt, useChatThreads } from '../../utils/chatStore'
import { WaterStreakChip } from '../friends/FriendWater'
import UserAvatar from '../ui/UserAvatar'
import { formatDate, currentDateLanguage } from '../../utils/dateFormat'
import { isSameBangkokDay } from '../../utils/progression'
import { tr } from '../../i18n/phrases'

/*============================================================================*\
  ChatListPage — [ใหม่ตามที่ระบุ] เมนู "แชท" (ต่อจาก "เพื่อน") แสดงแทนที่หน้าฟีด
  รายชื่อเพื่อนที่เคยสนทนาด้วย (ล่าสุดขึ้นก่อน) + ข้อความล่าสุด · แตะเพื่อเปิดห้องแชท
  ด้านล่าง: เพื่อนที่ยังไม่เคยแชท แตะเพื่อเริ่มสนทนา
\*============================================================================*/
function timeShort(iso: string): string {
  if (!iso) return ''
  const d = new Date(iso)
  // [launch-run-3 G2-07] "วันนี้" ตามเวลาไทย ไม่ใช่โซนเวลาเครื่อง
  if (isSameBangkokDay(d)) return formatDate(d, currentDateLanguage(), { hour: '2-digit', minute: '2-digit' })
  return formatDate(d, currentDateLanguage(), { day: 'numeric', month: 'short' })
}

interface ChatListPageProps {
  onBack: () => void
  onOpenChat: (friendId: string, friendName: string) => void
}

export default function ChatListPage({ onBack, onOpenChat }: ChatListPageProps) {
  const { userData } = useUser()
  const { friends } = useSocial()
  const { posts } = usePosts()
  const threads = useChatThreads(userData.id)

  const conversations = useMemo(
    () => Object.values(threads).filter((t) => t.messages.length > 0).sort((a, b) => lastMessageAt(b).localeCompare(lastMessageAt(a))),
    [threads],
  )
  const { resolveMany, nameOf } = useSocialProfiles()
  const newChatFriends = resolveMany(friends)
    .filter((p) => !threads[p.id]?.messages.length)
    .map((p) => ({ ...p, username: nameOf(p) }))

  const preview = (friendId: string) => {
    const last = threads[friendId]?.messages.at(-1)
    if (!last) return ''
    const prefix = last.from === 'me' ? tr('คุณ: ') : ''
    if (last.postId) {
      const post = posts.find((p) => p.id === last.postId)
      return post && !post.isAnonymous
        ? tr('{v0}ส่งโพสต์ของ {v1}', { v0: prefix, v1: post.authorName })
        : tr('{v0}ส่งโพสต์', { v0: prefix })
    }
    return prefix + (last.text ?? '')
  }

  return (
    <div className="story-subpage">
      <div className="story-subpage__head">
        <button className="story-subpage__back" onClick={onBack} title={tr('กลับ')} aria-label={tr('กลับ')}><img src={BADGE_ICONS.back} className="icon-img" alt="" /></button>
        <span className="story-subpage__title">{tr('แชท')}</span>
      </div>

      {conversations.length === 0 && (
        <div className="story-empty-state story-empty-state--compact">{tr('ยังไม่มีการสนทนา ส่งโพสต์ให้เพื่อน หรือเลือกเพื่อนด้านล่างเพื่อเริ่มแชท')}</div>
      )}

      <div className="story-chat-list">
        {conversations.map((t) => (
          <button key={t.friendId} className="story-chat-list__row" onClick={() => onOpenChat(t.friendId, t.friendName)}>
            <div className="story-avatar story-avatar--sm">{t.friendName.trim().charAt(0).toUpperCase()}</div>
            <span className="story-chat-list__body">
              <span className="story-chat-list__name">{t.friendName}</span>
              <span className="story-chat-list__preview">{preview(t.friendId)}</span>
            </span>
            {/* [ใหม่ตามที่ระบุ] เพื่อนที่เราเคยรดน้ำให้ — หยดน้ำ (สีตามสถานะ) + จำนวนวัน / กู้คืนหยดน้ำ */}
            <WaterStreakChip friendId={t.friendId} />
            <span className="story-chat-list__time">{timeShort(lastMessageAt(t))}</span>
          </button>
        ))}
      </div>

      {newChatFriends.length > 0 && (
        <>
          <div className="story-activity-group-label">{tr('เริ่มแชทกับเพื่อน')}</div>
          <div className="story-chat-new">
            {newChatFriends.map((p) => (
              <button key={p.id} className="story-chat-new__item" onClick={() => onOpenChat(p.id, p.username)}>
                <div className="story-avatar"><UserAvatar avatarUrl={p.avatarUrl} fallback={p.username.trim().charAt(0).toUpperCase() || '?'} /></div>
                <span>{p.username}</span>
                {/* เพื่อนที่รดน้ำให้กันแล้วแต่ยังไม่เคยแชท — โชว์หยดน้ำ+จำนวนวันใต้ชื่อด้วย */}
                <WaterStreakChip friendId={p.id} />
              </button>
            ))}
          </div>
        </>
      )}
      {friends.length === 0 && (
        <div className="story-empty-state story-empty-state--compact">{tr('แชทได้เฉพาะเพื่อน (ติดตามกันทั้งสองฝ่าย)')}</div>
      )}
    </div>
  )
}
