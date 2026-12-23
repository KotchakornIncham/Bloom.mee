import { useMemo, useState } from 'react'
import { useLockBodyScroll } from '../../hooks/useLockBodyScroll'
import { useEscapeKey } from '../../hooks/useEscapeKey'
import { usePosts } from '../../context/PostContext'
import { useUser } from '../../context/UserContext'
import { useSavedPostIds } from '../../utils/savedPosts'
import { useSocial } from '../../context/SocialContext'
import type { LeaderboardPlayer } from '../../config/leaderboardData'
import StoryHeader from './StoryHeader'
import StoryFeed from './StoryFeed'
import StorySidebar, { type StoryView } from './StorySidebar'
import ActivityPanel from './ActivityPanel'
import ComposeStoryModal from './ComposeStoryModal'
import StoryProfilePage from './StoryProfilePage'
import OtherProfileView from './OtherProfileView'
import FriendsListPanel from './FriendsListPanel'
import ChatListPage from './ChatListPage'
import { useSocialProfiles } from '../../hooks/useSocialProfiles'
import ChatThreadPage from './ChatThreadPage'
import ContentSettingsPage from './ContentSettingsPage'
import PostListPage from './PostListPage'
import PostCard from './PostCard'
import './Story.css'
import { BADGE_ICONS } from '../../config/iconAssets'
import PageTour from '../tour/PageTour'
import { phraseCtx, usePhrase } from '../../i18n/phrases'

/*============================================================================*\
  StoryOverlay — [แก้รอบนี้] หน้าหลักของฟีเจอร์ "สตอรี่"
  ────────────────────────────────────────────────────────────────────────────
  เปิดจากปุ่ม 📖 มุมซ้ายล่างของ Dashboard → เริ่มที่ฟีดหลักเสมอ (view='feed') แล้วนำทางไป
  หน้าอื่นภายในตัวเอง (search อยู่ที่ sidebar เสมอ, กิจกรรม/เพื่อน/โปรไฟล์ ฯลฯ เป็น view
  เต็มจอแบบเดียวกันหมดแล้ว — ข้อ 14 เลิกทำกิจกรรมเป็น popup ลอย)

  [แก้ข้อ 4] เอาปุ่ม Home ลอยกลางจอออกแล้ว ปิดผ่านปุ่ม ✕ มาตรฐานใน StoryHeader แทน — กลับ
  หน้าแรกจริงๆ ใช้ปุ่ม "หน้าแรก" ของ ActionMenuBar หลักที่ลอยทับ Story อยู่แล้ว (z-index สูง
  กว่า) ไม่ต้องมี logic ซ้ำในนี้ — onGoHome prop เดิมจึงถูกตัดออก

  [ใหม่ — ข้อ 15] onViewTree/onEditProfile รับมาจาก Dashboard.tsx ตรงๆ (เหมือน onClose)
  เพื่อ reuse viewingPlayer pattern + หน้าตั้งค่าโปรไฟล์กลางที่มีอยู่แล้ว ไม่สร้างซ้ำในนี้
\*============================================================================*/

interface StoryOverlayProps {
  onClose: () => void
  onViewTree: (player: LeaderboardPlayer | null) => void
  onEditProfile: () => void
  /** [เพิ่มตามที่ระบุ] เปิด Story ไปที่โพสต์นี้ทันที (กดแจ้งเตือนไลค์/คอมเมนต์/แชร์) —
   *  โชว์เป็น popup เล็กลอยทับฟีด reuse pattern เดียวกับที่ ActivityPanel.tsx ใช้เปิด
   *  โพสต์จากรายการกิจกรรม (openedPostId + story-modal-backdrop + PostCard) แค่ยกขึ้นมา
   *  ไว้ระดับ StoryOverlay เพื่อให้เปิดได้ทันทีตั้งแต่ mount โดยไม่ต้องผ่านหน้ากิจกรรมก่อน */
  initialPostId?: string | null
  /** [launch-run-9 Q3] เปิดโปรไฟล์มาจากปุ่ม "ดูโปรไฟล์" บนต้นไม้คนอื่น → ปุ่มกลับต้องพากลับไปต้นไม้ที่ดูอยู่ */
  onProfileBack?: () => void
  /** [launch-run-10 R2] เปิดห้องแชทนี้ทันที (กดแจ้งเตือนข้อความใหม่) */
  initialChat?: { id: string; name: string } | null
}

export default function StoryOverlay({ onClose, onViewTree, onEditProfile, initialPostId = null, onProfileBack, initialChat = null }: StoryOverlayProps) {
  const p = usePhrase()
  useLockBodyScroll()

  const { posts } = usePosts()
  const { userData } = useUser()
  // [แก้] ค้นหาต้องอยู่ที่ SocialContext ตัวเดียว (ไม่ใช่ local state ในนี้) เพราะ
  // searchResults/isSearching ผูก useQuery ไว้กับ searchQuery ของ context นั้นโดยตรง —
  // ถ้าใช้ local state คนละตัวกัน พิมพ์คำค้นแล้ว sidebar จะไม่มีวันเห็นผลลัพธ์เลย
  const {
    searchQuery, setSearchQuery,
    viewProfileTarget, clearViewProfileTarget, showPrivacyToast, dismissPrivacyToast,
  } = useSocial()
  const { resolve: resolveProfile } = useSocialProfiles()

  // [แก้บั๊กจากการทดสอบจริง] viewProfileTarget อยู่ใน SocialContext (คงอยู่ข้าม mount/unmount
  // ของ StoryOverlay) — ถ้าปิด Story ระหว่างเปิดดูโปรไฟล์คนอื่นค้างอยู่ (เช่นกด "ดูต้นไม้" ซึ่ง
  // ปิด Story ทิ้งเลย) โดยไม่ได้กด "←" ย้อนกลับก่อน ค่านี้จะค้างและเปิด Story รอบถัดไปจะเจอ
  // หน้าโปรไฟล์เดิมทันที กด sidebar อะไรก็ไม่ขยับ (เงื่อนไข viewProfileTarget เช็คก่อน view
  // เสมอ) ต้อง clear ทุกครั้งที่ปิด Story จริงๆ ด้วย ไม่ใช่แค่ตอนกดย้อนกลับในหน้าโปรไฟล์
  const handleClose = () => {
    clearViewProfileTarget()
    onClose()
  }
  useEscapeKey(handleClose)

  const [view, setView] = useState<StoryView>(initialChat ? 'chat' : 'feed')
  /** [ใหม่ตามที่ระบุ] ห้องแชทที่เปิดอยู่ (แสดงแทนที่หน้าฟีด) */
  const [chatWith, setChatWith] = useState<{ id: string; name: string } | null>(initialChat)
  const [showCompose, setShowCompose] = useState(false)
  const [searchFocused, setSearchFocused] = useState(false)
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)
  /** จอกว้าง: แถบเมนูข้างแสดงอยู่ตลอด — กดสามขีดเพื่อซ่อน/แสดง */
  const [desktopSidebarHidden, setDesktopSidebarHidden] = useState(false)
  const handleToggleSidebar = () => {
    if (window.matchMedia('(max-width: 900px)').matches) setMobileSidebarOpen((v) => !v)
    else setDesktopSidebarHidden((v) => !v)
  }
  const [openedPostId, setOpenedPostId] = useState(initialPostId)
  const openedPost = openedPostId ? posts.find((p) => p.id === openedPostId) ?? null : null

  const anonymousPosts = useMemo(
    () => posts.filter((p) => p.userId === userData.id && p.isAnonymous),
    [posts, userData.id],
  )
  const likedPosts = useMemo(() => posts.filter((p) => p.likedByMe), [posts])
  // [ใหม่ตามที่ระบุ] โพสต์ที่กดบันทึก (บุ๊กมาร์กขวาของโพสต์) — เรียงตามที่บันทึกล่าสุดก่อน
  const savedIds = useSavedPostIds(userData.id)
  const savedPosts = useMemo(
    () => savedIds.map((id) => posts.find((p) => p.id === id)).filter((p): p is (typeof posts)[number] => !!p),
    [savedIds, posts],
  )

  // เหตุผลเดียวกับ handleClose ด้านบน — นำทางผ่าน sidebar จริงๆ ก็ถือว่าผู้ใช้ตั้งใจออกจาก
  // โหมด "ดูโปรไฟล์คนอื่น" แล้วเช่นกัน ต้อง clear ก่อนเปลี่ยน view ทุกครั้ง
  const handleNavigate = (next: StoryView) => {
    clearViewProfileTarget()
    setChatWith(null)
    setView(next)
    setMobileSidebarOpen(false)
  }
  const backToFeed = () => { setChatWith(null); setView('feed') }
  const openChat = (friendId: string, friendName: string) => {
    clearViewProfileTarget()
    setView('chat')
    setChatWith({ id: friendId, name: friendName })
    setMobileSidebarOpen(false)
  }

  // "ดูต้นไม้" ปิด Story ทิ้งไปเลย (เหมือน handleClose) — clear เหตุผลเดียวกันเป๊ะ
  const handleViewTree = (player: LeaderboardPlayer | null) => {
    clearViewProfileTarget()
    onViewTree(player)
  }

  return (
    <div className="story-overlay">
      <PageTour tourId="story" />
      <StoryHeader
        query={searchQuery}
        searchFocused={searchFocused}
        onQueryChange={setSearchQuery}
        onFocus={() => setSearchFocused(true)}
        onBlur={() => setSearchFocused(false)}
        onOpenActivity={() => handleNavigate('activity')}
        onToggleMobileSidebar={handleToggleSidebar}
        onClose={handleClose}
      />

      <div className="story-body">
        {viewProfileTarget ? (
          viewProfileTarget.userId === userData.id ? (
            <StoryProfilePage onBack={clearViewProfileTarget} onEditProfile={onEditProfile} onViewTree={() => handleViewTree(null)} />
          ) : (
            <OtherProfileView
              userId={viewProfileTarget.userId}
              username={viewProfileTarget.username}
              onBack={onProfileBack ? () => { clearViewProfileTarget(); onProfileBack() } : clearViewProfileTarget}
              onViewTree={handleViewTree}
              onOpenChat={openChat}
            />
          )
        ) : (
          <>
            {view === 'feed' && <StoryFeed onCompose={() => setShowCompose(true)} />}
            {view === 'profile' && <StoryProfilePage onBack={backToFeed} onEditProfile={onEditProfile} onViewTree={() => handleViewTree(null)} />}
            {view === 'friends' && <FriendsListPanel onBack={backToFeed} onOpenChat={openChat} />}
            {view === 'chat' && !chatWith && <ChatListPage onBack={backToFeed} onOpenChat={openChat} />}
            {view === 'chat' && chatWith && (
              <ChatThreadPage
                key={chatWith.id}
                friendId={chatWith.id}
                friendName={chatWith.name}
                onBack={() => setChatWith(null)}
                onOpenPost={setOpenedPostId}
                onViewTree={(id) => {
                  const player = resolveProfile(id).player
                  if (player) handleViewTree(player)
                }}
              />
            )}
            {view === 'activity' && <ActivityPanel onBack={backToFeed} />}
            {view === 'contentSettings' && <ContentSettingsPage onBack={backToFeed} />}
            {view === 'anonymousPosts' && (
              <PostListPage title={p('โพสต์ปิดโปรไฟล์')} posts={anonymousPosts} emptyMessage={p('ยังไม่มีโพสต์แบบไม่ระบุตัวตน')} onBack={backToFeed} />
            )}
            {view === 'likedPosts' && (
              <PostListPage title={p('ที่ถูกใจ')} posts={likedPosts} emptyMessage={p('ยังไม่ได้กดถูกใจโพสต์ไหนเลย')} onBack={backToFeed} />
            )}
            {view === 'savedPosts' && (
              <PostListPage title={p(phraseCtx('บันทึก', 'savedPosts'))} posts={savedPosts} emptyMessage={p('ยังไม่ได้บันทึกโพสต์ไหนเลย กดไอคอนบุ๊กมาร์กขวาของโพสต์เพื่อเก็บไว้ดูทีหลัง')} onBack={backToFeed} />
            )}
          </>
        )}

        {mobileSidebarOpen && <div className="story-sidebar__scrim" onClick={() => setMobileSidebarOpen(false)} />}
        <div className={`story-sidebar${mobileSidebarOpen ? ' story-sidebar--open' : ''}${desktopSidebarHidden ? ' story-sidebar--hidden' : ''}`}>
          <button className="story-subpage__back story-sidebar__close-mobile" onClick={() => setMobileSidebarOpen(false)}><img src={BADGE_ICONS.close} className="icon-img" alt="" /> {p('ปิดเมนู')}</button>
          <StorySidebar onNavigate={handleNavigate} active={viewProfileTarget ? undefined : view} />
        </div>

        {view !== 'chat' && <button className="story-compose-fab" data-tour="story-compose" title={p('สร้างสตอรี่ใหม่')} onClick={() => setShowCompose(true)}>+</button>}
      </div>

      {showCompose && <ComposeStoryModal onClose={() => setShowCompose(false)} />}

      {/* [เพิ่มตามที่ระบุ] popup โพสต์ที่เปิดจากแจ้งเตือน — pattern เดียวกับ ActivityPanel.tsx */}
      {openedPost && (
        <div className="story-modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpenedPostId(null) }}>
          <div className="story-modal-card" style={{ maxWidth: 520, padding: 0 }}>
            <PostCard post={openedPost} />
            <div style={{ padding: 16 }}>
              <button className="story-btn-ghost" style={{ width: '100%', padding: '10px 0', borderRadius: 999 }} onClick={() => setOpenedPostId(null)}>{p('ปิด')}</button>
            </div>
          </div>
        </div>
      )}

      {/* [แก้ตามที่ระบุ] ป็อปอัพแจ้งเมื่อกดดูโปรไฟล์ของคนที่ปิดโปรไฟล์ไว้ — การ์ดแบบกระดานจัดอันดับ */}
      {showPrivacyToast && (
        <div className="story-modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) dismissPrivacyToast() }}>
          <div className="story-modal-card story-privacy-card" role="alertdialog" aria-labelledby="story-privacy-title">
            <div className="story-modal-card__title">{p('โปรไฟล์ส่วนตัว')}</div>
            <div className="story-privacy-card__icon" aria-hidden="true">🔒</div>
            <p id="story-privacy-title" className="story-privacy-card__text">{p('ผู้โพสต์ปิดโปรไฟล์ไว้ ไม่ได้เปิดเป็นสาธารณะ')}</p>
            <p className="story-privacy-card__sub">{p('คุณยังกดถูกใจและแสดงความคิดเห็นในโพสต์ได้ตามปกติ')}</p>
            <button className="lb-btn lb-btn--wide" onClick={dismissPrivacyToast}>{p('ตกลง')}</button>
          </div>
        </div>
      )}
    </div>
  )
}
