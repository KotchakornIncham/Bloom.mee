// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { LanguageProvider } from '../../../context/LanguageContext'
import StoredPostItsSection from '../StoredPostItsSection'
import type { PostItData } from '../../../types'

// [launch-run-10 R1] คลังโพสอิท: แตะ → ติดบนต้นไม้ / ลบถาวร (ต้องยืนยันก่อนทุกครั้ง)
const note = (over: Partial<PostItData> = {}): PostItData => ({
  id: 'p1', content: 'วันนี้ทำได้ดีแล้ว 🌱', color: '#C8E6C9', positionX: 30, positionY: 40,
  isPinned: false, storedAt: '2026-12-20T03:00:00.000Z', userId: 'u1', createdAt: '2026-12-19T03:00:00.000Z', ...over,
})

function renderSection(props: Partial<Parameters<typeof StoredPostItsSection>[0]> = {}) {
  const onRepin = vi.fn(async () => true)
  const onDelete = vi.fn(async () => true)
  render(
    <LanguageProvider>
      <StoredPostItsSection stored={[note()]} legacy={[]} onRepin={onRepin} onDelete={onDelete} {...props} />
    </LanguageProvider>,
  )
  return { onRepin: props.onRepin ?? onRepin, onDelete: props.onDelete ?? onDelete }
}

afterEach(() => { cleanup(); window.localStorage.clear() })

describe('StoredPostItsSection', () => {
  it('renders nothing when the inventory is empty', () => {
    const { container } = render(
      <LanguageProvider><StoredPostItsSection stored={[]} legacy={[]} onRepin={vi.fn()} onDelete={vi.fn()} /></LanguageProvider>,
    )
    expect(container.textContent).toBe('')
  })

  it('lists stored notes with their colour and text, plus legacy device-only notes', () => {
    renderSection({ legacy: [{ id: 'old', content: 'ของเก่า', color: '#FFF59D', createdAt: null, savedAt: '2026-11-01T00:00:00.000Z' }] })
    const tiles = screen.getAllByTestId('stored-postit')
    expect(tiles).toHaveLength(2)
    expect(tiles[0].textContent).toContain('วันนี้ทำได้ดีแล้ว')
    expect((tiles[0] as HTMLElement).style.background).toContain('rgb(200, 230, 201)')
    expect(screen.getByText(/โพสอิทที่เก็บไว้/).textContent).toContain('(2)')
  })

  it('re-pins the tapped note and reports success', async () => {
    const { onRepin } = renderSection()
    fireEvent.click(screen.getByTestId('stored-postit'))
    await act(async () => { fireEvent.click(screen.getByTestId('stored-postit-pin')) })
    expect(onRepin).toHaveBeenCalledWith('p1')
    expect(screen.getByRole('status').textContent).toContain('ติดกลับบนต้นไม้แล้ว')
  })

  it('never deletes without a second confirmation', async () => {
    const { onDelete } = renderSection()
    fireEvent.click(screen.getByTestId('stored-postit'))
    fireEvent.click(screen.getByTestId('stored-postit-delete'))
    expect(onDelete).not.toHaveBeenCalled()
    expect(screen.getByRole('alert').textContent).toContain('ลบแล้วกู้คืนไม่ได้')
    // ยกเลิก → ยังไม่ลบ กลับไปหน้าเลือก
    fireEvent.click(screen.getByText('ยกเลิก'))
    expect(onDelete).not.toHaveBeenCalled()
    fireEvent.click(screen.getByTestId('stored-postit-delete'))
    await act(async () => { fireEvent.click(screen.getByTestId('stored-postit-delete-confirm')) })
    expect(onDelete).toHaveBeenCalledWith('p1')
  })

  it('shows a clear message when the action fails and keeps the dialog open', async () => {
    renderSection({ onRepin: vi.fn(async () => false) })
    fireEvent.click(screen.getByTestId('stored-postit'))
    await act(async () => { fireEvent.click(screen.getByTestId('stored-postit-pin')) })
    expect(screen.getByRole('status').textContent).toContain('ทำไม่สำเร็จ')
    expect(screen.getByTestId('stored-postit-pin')).toBeTruthy()
  })

  it('uses English text when the language is English', () => {
    window.localStorage.setItem('bloom:language', JSON.stringify('en'))
    renderSection()
    expect(screen.getByText(/Stored post-its/)).toBeTruthy()
    fireEvent.click(screen.getByTestId('stored-postit'))
    expect(screen.getByTestId('stored-postit-pin').textContent).toBe('Pin on tree')
  })
})

describe('StoredPostItsSection limit (launch-run-11 L0a)', () => {
  it('shows usage n/50 and a clear "full" message when re-pinning hits the limit', async () => {
    renderSection({ total: 50, max: 50, onRepin: vi.fn(async () => 'limit' as const) })
    expect(screen.getByTestId('postit-usage').textContent).toBe('ใช้ไป 50/50 ใบ')
    fireEvent.click(screen.getByTestId('stored-postit'))
    await act(async () => { fireEvent.click(screen.getByTestId('stored-postit-pin')) })
    expect(screen.getByRole('status').textContent).toContain('คลังเต็ม')
  })

  it('English usage text', () => {
    window.localStorage.setItem('bloom:language', JSON.stringify('en'))
    renderSection({ total: 12, max: 50 })
    expect(screen.getByTestId('postit-usage').textContent).toBe('12/50 used')
  })
})
