// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { LanguageProvider } from '../../../context/LanguageContext'
import ActionMenuBar from '../ActionMenuBar'

// [launch-run-10 R2] จุด/ตัวเลขแชทใหม่บนปุ่มสตอรี่ (แชทอยู่ในหน้าสตอรี่)
function renderBar(chatUnreadCount?: number) {
  const noop = () => {}
  render(
    <LanguageProvider>
      <ActionMenuBar active="home" onOpenQuestCategory={noop} onOpenShop={noop} onOpenProfile={noop} onOpenStory={noop} onGoHome={noop} chatUnreadCount={chatUnreadCount} />
    </LanguageProvider>,
  )
}

afterEach(() => { cleanup(); window.localStorage.clear() })

describe('ActionMenuBar chat badge', () => {
  it('hidden when nothing is unread', () => {
    renderBar(0)
    expect(screen.queryByTestId('nav-chat-unread')).toBeNull()
    cleanup()
    renderBar()
    expect(screen.queryByTestId('nav-chat-unread')).toBeNull()
  })

  it('shows the count on the story button, capped at 9+', () => {
    renderBar(3)
    const badge = screen.getByTestId('nav-chat-unread')
    expect(badge.textContent).toBe('3')
    expect(badge.closest('[data-tour="nav-story"]')).not.toBeNull()
    expect(badge.getAttribute('aria-label')).toBe('แชทที่มีข้อความใหม่ 3 ห้อง')
    cleanup()
    renderBar(14)
    expect(screen.getByTestId('nav-chat-unread').textContent).toBe('9+')
  })

  it('English label', () => {
    window.localStorage.setItem('bloom:language', JSON.stringify('en'))
    renderBar(2)
    expect(screen.getByTestId('nav-chat-unread').getAttribute('aria-label')).toBe('2 chats with new messages')
  })
})
