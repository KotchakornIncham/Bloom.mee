// @vitest-environment jsdom
/*============================================================================*\
  useFocusTrap.test.tsx — [launch-run-2 งาน F1] Tab วนอยู่ในป็อปอัพ, ป็อปอัพซ้อน → ชั้นบนสุดคุม,
  ปิดแล้วโฟกัสกลับปุ่มที่เปิด
\*============================================================================*/
import { afterEach, describe, expect, it } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useRef, useState } from 'react'
import { useFocusTrap } from '../useFocusTrap'

function Dialog({ name, children }: { name: string; children?: React.ReactNode }) {
  const ref = useRef<HTMLDivElement | null>(null)
  useFocusTrap(ref)
  return (
    <div ref={ref} tabIndex={-1} role="dialog" aria-label={name}>
      <button>{name} first</button>
      <button>{name} last</button>
      {children}
    </div>
  )
}

function App() {
  const [open, setOpen] = useState(false)
  const [nested, setNested] = useState(false)
  return (
    <>
      <button onClick={() => setOpen(true)}>open</button>
      <button>outside</button>
      {open && (
        <Dialog name="outer">
          <button onClick={() => setNested(true)}>open nested</button>
          <button onClick={() => setOpen(false)}>close outer</button>
          {nested && (
            <div>
              <Dialog name="inner" />
              <button onClick={() => setNested(false)}>close inner</button>
            </div>
          )}
        </Dialog>
      )}
    </>
  )
}

const tab = (shift = false) => fireEvent.keyDown(document, { key: 'Tab', shiftKey: shift })

afterEach(cleanup)

describe('useFocusTrap', () => {
  it('moves focus into the dialog, wraps Tab both ways, and returns focus on close', () => {
    render(<App />)
    const opener = screen.getByText('open')
    opener.focus()
    act(() => { opener.click() })
    expect(screen.getByRole('dialog', { name: 'outer' }).contains(document.activeElement)).toBe(true)

    screen.getByText('close outer').focus()
    tab()
    expect(document.activeElement).toBe(screen.getByText('outer first'))
    tab(true)
    expect(document.activeElement).toBe(screen.getByText('close outer'))

    act(() => { screen.getByText('close outer').click() })
    expect(document.activeElement).toBe(opener)
  })

  it('only the topmost dialog traps Tab', () => {
    render(<App />)
    act(() => { screen.getByText('open').click() })
    act(() => { screen.getByText('open nested').click() })
    screen.getByText('inner last').focus()
    tab()
    expect(document.activeElement).toBe(screen.getByText('inner first'))
  })
})
