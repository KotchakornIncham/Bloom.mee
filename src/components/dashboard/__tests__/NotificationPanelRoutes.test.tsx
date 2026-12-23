// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { LanguageProvider } from '../../../context/LanguageContext'
import NotificationPanel from '../NotificationPanel'
import type { NotificationItem } from '../../../hooks/useNotifications'

vi.mock('../../tour/PageTour', () => ({ default: () => null }))
// jsdom ไม่มี matchMedia (InfoFramePanel ใช้ตัดสินจอเล็ก)
window.matchMedia ??= ((query: string) => ({
  matches: false, media: query, onchange: null,
  addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
})) as unknown as typeof window.matchMedia

// [launch-run-10 R2] แตะแจ้งเตือนแล้วไปที่ที่เหมาะสม: ติดตาม → โปรไฟล์ · รดน้ำ → ต้นไม้เรา · แชท → ห้องแชท
const base = { icon: '💧', createdAt: new Date().toISOString() }
const items: NotificationItem[] = [
  { ...base, id: 'act-1', kind: 'NEW_FOLLOWER', text: 'mint เริ่มติดตามคุณ', profile: { id: 'u2', name: 'mint' } },
  { ...base, id: 'act-2', kind: 'FOLLOWED_BACK', text: 'ploy ติดตามคุณกลับแล้ว ตอนนี้เป็นเพื่อนกัน', profile: { id: 'u3', name: 'ploy' } },
  { ...base, id: 'act-3', kind: 'WATERED_YOUR_TREE', text: 'mint รดน้ำต้นไม้ให้คุณ 💧', openOwnTree: true },
  { ...base, id: 'msg-9', kind: 'NEW_MESSAGE', text: 'mint ส่งข้อความถึงคุณ: "hi"', chat: { id: 'u2', name: 'mint' } },
]

function setup() {
  const fns = { onOpenProfile: vi.fn(), onOpenOwnTree: vi.fn(), onOpenChat: vi.fn(), onRead: vi.fn(), onOpenQuest: vi.fn(), onOpenPost: vi.fn() }
  render(<LanguageProvider><NotificationPanel items={items} onClose={() => {}} {...fns} /></LanguageProvider>)
  return fns
}

afterEach(() => cleanup())

describe('NotificationPanel destinations', () => {
  it('follow / follow-back open that person\'s profile', () => {
    const f = setup()
    fireEvent.click(screen.getByText('mint เริ่มติดตามคุณ'))
    expect(f.onOpenProfile).toHaveBeenCalledWith('u2', 'mint')
    fireEvent.click(screen.getByText(/ploy ติดตามคุณกลับแล้ว/))
    expect(f.onOpenProfile).toHaveBeenCalledWith('u3', 'ploy')
    expect(f.onRead).toHaveBeenCalledWith('act-1')
  })

  it('watered-your-tree opens our own tree', () => {
    const f = setup()
    fireEvent.click(screen.getByText('mint รดน้ำต้นไม้ให้คุณ 💧'))
    expect(f.onOpenOwnTree).toHaveBeenCalledTimes(1)
    expect(f.onOpenProfile).not.toHaveBeenCalled()
  })

  it('a chat notification opens that chat room', () => {
    const f = setup()
    fireEvent.click(screen.getByText(/ส่งข้อความถึงคุณ/))
    expect(f.onOpenChat).toHaveBeenCalledWith('u2', 'mint')
  })

  it('rows with a destination are keyboard-reachable buttons', () => {
    setup()
    const rows = screen.getAllByRole('button').filter((b) => b.className.includes('notification-panel__item'))
    expect(rows).toHaveLength(4)
  })
})
