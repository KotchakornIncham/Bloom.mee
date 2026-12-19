import { useMemo } from 'react'
import { usePosts } from '../../context/PostContext'
import { useSocial } from '../../context/SocialContext'
import PostCard from './PostCard'
import type { LeaderboardPlayer } from '../../config/leaderboardData'
import { useSocialProfiles } from '../../hooks/useSocialProfiles'
import { BADGE_ICONS } from '../../config/iconAssets'
import UserAvatar from '../ui/UserAvatar'
import { tr } from '../../i18n/phrases'
import { useQuery } from '@tanstack/react-query'
import { queryKeys } from '../../services/queryKeys'
import { getPublicProfile } from '../../services/api/user.api'

/*============================================================================*\
  OtherProfileView — [ใหม่ — ข้อ 9/10/11/15] หน้าโปรไฟล์ "คนอื่น" เปิดจาก list เพื่อน/
  คนกดไลค์/คนคอมเมนต์ (ผ่าน requestViewProfile ใน SocialContext ซึ่งเช็ค privacy ให้แล้ว
  ก่อนจะมาถึงหน้านี้ได้ — ถ้าปิดโปรไฟล์ไว้จะไม่มีทางมาถึงหน้านี้เลย เจอแต่ toast แทน)

  [ข้อจำกัดของ mock] ระบบนี้มีแค่บัญชีเดียวจริง (เรา) — "คนอื่น" ทั้งหมดคือ mock player
  ชุดเดียวกับ MOCK_LEADERBOARD_PLAYERS (p1-p7) · โหมด live ใช้ข้อมูลจริงผ่าน useSocialProfiles
  (ข้อมูลต้นไม้มีเฉพาะคนที่อยู่ในกระดานจัดอันดับ — backend ยังไม่มี endpoint โปรไฟล์ตาม id)
\*============================================================================*/
interface OtherProfileViewProps {
  userId: string
  username: string
  onBack: () => void
  onViewTree: (player: LeaderboardPlayer) => void
  /** [ใหม่ตามที่ระบุ] เปิดแชทกับคนนี้ (เฉพาะเพื่อน = ติดตามกันทั้งสองฝ่าย) */
  onOpenChat?: (friendId: string, friendName: string) => void
}

export default function OtherProfileView({ userId, username, onBack, onViewTree, onOpenChat }: OtherProfileViewProps) {
  const { posts } = usePosts()
  const { followStatus, toggleFollow } = useSocial()
  const status = followStatus(userId)
  const FOLLOW_LABEL = { none: 'ติดตาม', followsYou: 'ติดตามกลับ', following: 'กำลังติดตาม', friend: 'เพื่อน ✓' } as const
  const { resolve } = useSocialProfiles()
  const profile = resolve(userId)
  // [launch-run-4 H3] bio ที่เจ้าของเขียนไว้ — ดึงจาก GET /users/:id (backend คุมสิทธิ์: ส่วนตัว/บล็อก = ไม่มี bio)
  const { data: publicProfile } = useQuery({
    queryKey: queryKeys.publicProfile(userId),
    queryFn: () => getPublicProfile(userId),
    staleTime: 60_000,
    retry: false,
  })
  const bio = publicProfile?.bio ?? null
  const player = profile.player
  const publicPosts = useMemo(
    () => posts.filter((p) => p.userId === userId && !p.isAnonymous),
    [posts, userId],
  )
  // รูปโปรไฟล์: จากข้อมูลผู้เล่น หรือจากโพสต์สาธารณะของคนนี้ (backend แนบ author.avatarUrl มา)
  const avatarUrl = profile.avatarUrl ?? publicPosts.find((p) => p.authorAvatarUrl)?.authorAvatarUrl ?? null

  return (
    <div className="story-subpage">
      <div className="story-subpage__head">
        <button className="story-subpage__back" onClick={onBack} title={tr('กลับ')} aria-label={tr('กลับ')}><img src={BADGE_ICONS.back} className="icon-img" alt="" /></button>
        <span className="story-subpage__title">{tr('โปรไฟล์')}</span>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 18 }}>
        <div className="story-avatar story-avatar--lg"><UserAvatar avatarUrl={avatarUrl} fallback={username.trim().charAt(0).toUpperCase() || '?'} /></div>
        <div style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-xl)', color: 'var(--g800)' }}>{username}</div>
      </div>

      {bio && (
        <p className="other-profile__bio" data-testid="other-profile-bio" data-user-content>{bio}</p>
      )}

      <div style={{ display: 'flex', gap: 10, marginBottom: 22, flexWrap: 'wrap' }}>
        {/* [แก้ตามที่ระบุ] ติดตามแล้วแต่เขายังไม่ติดตามกลับ = "กำลังติดตาม" · ติดตามกันทั้งสองฝ่าย = เพื่อน */}
        <button
          className={`story-follow-btn${status === 'following' || status === 'friend' ? ' story-follow-btn--following' : ''}`}
          onClick={() => toggleFollow(userId)}
          title={status === 'following' || status === 'friend' ? tr('แตะเพื่อเลิกติดตาม') : undefined}
        >
          {tr(FOLLOW_LABEL[status])}
        </button>
        {status === 'friend' && onOpenChat && (
          <button className="story-follow-btn" onClick={() => onOpenChat(userId, username)}>{tr('💬 แชท')}</button>
        )}
        {player ? (
          <button className="story-btn-outline" style={{ padding: '9px 18px', borderRadius: 999 }} onClick={() => onViewTree(player)}>
            <img src={BADGE_ICONS.tree} className="icon-img" alt="" /> {tr('ดูต้นไม้')}
          </button>
        ) : (
          <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>{tr('ยังไม่มีข้อมูลต้นไม้ของผู้ใช้นี้')}</span>
        )}
      </div>

      <div style={{ fontWeight: 800, fontSize: 'var(--fs-md)', marginBottom: 12 }}>{tr('โพสต์')}</div>
      {publicPosts.length === 0 ? (
        <div className="story-empty-state">{tr('ยังไม่มีโพสต์สาธารณะ')}</div>
      ) : (
        <div className="story-feed__list">
          {publicPosts.map((p) => <PostCard key={p.id} post={p} />)}
        </div>
      )}
    </div>
  )
}
