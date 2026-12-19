// @vitest-environment jsdom
// launch-run-4 H5 — คีย์บอร์ดมือถือเปิด → body.keyboard-open (แถบเมนูล่างหลบ ช่องพิมพ์แชทชิดคีย์บอร์ด)
import { afterEach, describe, expect, it } from 'vitest'
import { render, cleanup } from '@testing-library/react'
import { isKeyboardOpen, useKeyboardOpenClass, KEYBOARD_MIN_PX } from '../useKeyboardOpenClass'

describe('isKeyboardOpen', () => {
  it('closed when the visual viewport is (almost) the window height — URL bar changes are not a keyboard', () => {
    expect(isKeyboardOpen(740, 740)).toBe(false)
    expect(isKeyboardOpen(740, 740 - KEYBOARD_MIN_PX)).toBe(false)
  })
  it('open when the viewport shrinks more than the threshold (360x740 phone keyboard ≈ 300px)', () => {
    expect(isKeyboardOpen(740, 440)).toBe(true)
    expect(isKeyboardOpen(932, 932 - KEYBOARD_MIN_PX - 1)).toBe(true)
  })
})

function Probe() {
  useKeyboardOpenClass()
  return null
}

class FakeVV extends EventTarget { height = 740 }

describe('useKeyboardOpenClass', () => {
  afterEach(() => { cleanup(); document.body.className = '' })

  it('toggles body.keyboard-open on visualViewport resize and removes it on unmount', () => {
    const vv = new FakeVV()
    Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true })
    Object.defineProperty(window, 'innerHeight', { value: 740, configurable: true })
    const { unmount } = render(<Probe />)
    expect(document.body.classList.contains('keyboard-open')).toBe(false)
    vv.height = 420
    vv.dispatchEvent(new Event('resize'))
    expect(document.body.classList.contains('keyboard-open')).toBe(true)
    vv.height = 740
    vv.dispatchEvent(new Event('resize'))
    expect(document.body.classList.contains('keyboard-open')).toBe(false)
    vv.height = 420
    vv.dispatchEvent(new Event('resize'))
    unmount()
    expect(document.body.classList.contains('keyboard-open')).toBe(false)
  })
})
