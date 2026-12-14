import { useSocialProfiles, type SocialProfile } from '../../hooks/useSocialProfiles'
import { useSocial } from '../../context/SocialContext'
import { BADGE_ICONS } from '../../config/iconAssets'
import UserAvatar from '../ui/UserAvatar'
import { tr } from '../../i18n/phrases'

/*============================================================================*\
  FriendsListPanel — [แก้ตามที่ระบุ] "เพื่อน" = ติดตามกันทั้งสองฝ่ายเท่านั้น
  ────────────────────────────────────────────────────────────────────────────
  แบ่ง 3 กลุ่ม:
    • เพื่อน — ติดตามกันและกัน (มีปุ่ม "แชท")
    • กำลังติดตาม — เราติดตามแล้ว รอเขาติดตามกลับ (ยังไม่นับเป็นเพื่อน)
    • ติดตามคุณ — เขาติดตามเรา กด "ติดตามกลับ" แล้วเป็นเพื่อนกัน
  กดที่แถวเปิดโปรไฟล์ (requestViewProfile เช็ค privacy ให้เอง)
\*============================================================================*/
interface FriendsListPanelProps {
  onBack: () => void
  onOpenChat: (friendId: string, friendName: string) => void
}

export default function FriendsListPanel({ onBack, onOpenChat }: FriendsListPanelProps) {
  const { following, followers, friends, toggleFollow, requestViewProfile } = useSocial()
  // mock: รายชื่อจำลองเดิม · live: id จริงจาก /social/following + /social/followers → ชื่อ/รูปจากข้อมูล backend ที่มี
  const { resolveMany, nameOf } = useSocialProfiles()
  const byId = (ids: string[]) => resolveMany(ids).map((p) => ({ ...p, username: nameOf(p) }))

  const friendPlayers = byId(friends)
  const pendingPlayers = byId(following.filter((id) => !followers.includes(id)))
  const followBackPlayers = byId(followers.filter((id) => !following.includes(id)))

  const row = (player: Omit<SocialProfile, 'username'> & { username: string }, actions: React.ReactNode) => (
    <div key={player.id} className="story-friend-row">
      <button className="story-friend-row__clickable" onClick={() => requestViewProfile(player.id, player.username)}>
        <div className="story-avatar story-avatar--sm"><UserAvatar avatarUrl={player.avatarUrl} fallback={player.username.trim().charAt(0).toUpperCase() || '?'} /></div>
        <span className="story-friend-row__name">{player.username}</span>
      </button>
      {actions}
    </div>
  )

  return (
    <div className="story-subpage">
      <div className="story-subpage__head">
        <button className="story-subpage__back" onClick={onBack} title={tr('กลับ')} aria-label={tr('กลับ')}><img src={BADGE_ICONS.back} className="icon-img" alt="" /></button>
        <span className="story-subpage__title">{tr('เพื่อน')}</span>
      </div>

      <div className="story-activity-group-label">{tr('เพื่อน (')}{friendPlayers.length}{tr(') · ติดตามกันและกัน')}</div>
      {friendPlayers.length === 0
        ? <div className="story-empty-state story-empty-state--compact">{tr('ยังไม่มีเพื่อน ติดตามกันทั้งสองฝ่ายแล้วจะเป็นเพื่อนกัน')}</div>
        : friendPlayers.map((p) => row(p, (
          <>
            <button className="story-follow-btn" onClick={() => onOpenChat(p.id, p.username)}>{tr('แชท')}</button>
            <button className="story-follow-btn story-follow-btn--following" onClick={() => toggleFollow(p.id)}>{tr('เลิกติดตาม')}</button>
          </>
        )))}

      {pendingPlayers.length > 0 && (
        <>
          <div className="story-activity-group-label">{tr('กำลังติดตาม (')}{pendingPlayers.length}{tr(') · รอติดตามกลับ')}</div>
          {pendingPlayers.map((p) => row(p, (
            <button className="story-follow-btn story-follow-btn--following" onClick={() => toggleFollow(p.id)} title={tr('แตะเพื่อเลิกติดตาม')}>{tr('กำลังติดตาม')}</button>
          )))}
        </>
      )}

      {followBackPlayers.length > 0 && (
        <>
          <div className="story-activity-group-label">{tr('ติดตามคุณ (')}{followBackPlayers.length})</div>
          {followBackPlayers.map((p) => row(p, (
            <button className="story-follow-btn" onClick={() => toggleFollow(p.id)}>{tr('ติดตามกลับ')}</button>
          )))}
        </>
      )}
    </div>
  )
}
