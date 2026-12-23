/*  [launch-run-10 D9-06] CSS filter → เมทริกซ์พิกเซล: ค่าตามสเปก W3C Filter Effects (เทียบค่าที่รู้ผลแน่นอน) */
import { describe, expect, it } from 'vitest'
import { applyCssFilter, cssFilterMatrix } from '../cssFilterPixels'
import { LEAF_HEALTH_FILTER, TRUNK_HEALTH_FILTER } from '../../components/tree/treeHealth'

const px = (r: number, g: number, b: number, a = 255) => new Uint8ClampedArray([r, g, b, a])

describe('cssFilterMatrix', () => {
  it('none / empty → null (no work)', () => {
    expect(cssFilterMatrix('none')).toBeNull()
    expect(cssFilterMatrix('')).toBeNull()
    expect(cssFilterMatrix(undefined)).toBeNull()
  })
  it('unknown functions are skipped', () => expect(cssFilterMatrix('blur(4px)')).toBeNull())
})

describe('applyCssFilter (known results)', () => {
  it('brightness(0.5) halves every channel', () => {
    const d = px(200, 100, 50); applyCssFilter(d, 'brightness(0.5)')
    expect([...d]).toEqual([100, 50, 25, 255])
  })
  it('contrast(0) → mid grey', () => {
    const d = px(10, 200, 250); applyCssFilter(d, 'contrast(0)')
    expect([...d]).toEqual([128, 128, 128, 255])
  })
  it('grayscale(1) of pure green = luminance grey', () => {
    const d = px(0, 255, 0); applyCssFilter(d, 'grayscale(1)')
    expect(d[0]).toBe(d[1]); expect(d[1]).toBe(d[2]); expect(d[0]).toBe(Math.round(0.7152 * 255))
  })
  it('sepia(1) of white = spec sepia white (255, 255, 239)', () => {
    const d = px(255, 255, 255); applyCssFilter(d, 'sepia(1)')
    expect([...d]).toEqual([255, 255, 239, 255])
  })
  it('hue-rotate(0) and saturate(1) are identity', () => {
    const d = px(12, 160, 90); applyCssFilter(d, 'hue-rotate(0deg) saturate(1)')
    expect([...d]).toEqual([12, 160, 90, 255])
  })
  it('percent units work like fractions', () => {
    const a = px(200, 100, 50), b = px(200, 100, 50)
    applyCssFilter(a, 'brightness(50%)'); applyCssFilter(b, 'brightness(0.5)')
    expect([...a]).toEqual([...b])
  })
  it('alpha is untouched and fully transparent pixels are skipped', () => {
    const d = new Uint8ClampedArray([200, 100, 50, 128, 9, 9, 9, 0]); applyCssFilter(d, 'brightness(0.5)')
    expect([...d]).toEqual([100, 50, 25, 128, 9, 9, 9, 0])
  })
  it('order matters: functions apply left to right', () => {
    const a = px(100, 100, 100), b = px(100, 100, 100)
    applyCssFilter(a, 'brightness(2) contrast(0.5)'); applyCssFilter(b, 'contrast(0.5) brightness(2)')
    expect([...a]).not.toEqual([...b])
    expect(a[0]).toBe(Math.round((200 / 255 - 0.5) * 0.5 * 255 + 127.5))
  })
})

describe('the real wilt filters turn leaves less green', () => {
  const green = () => px(70, 150, 60)
  const greenness = (d: Uint8ClampedArray) => d[1] - (d[0] + d[2]) / 2
  it('wilting < healthy and dying < wilting (leaves)', () => {
    const h = green(), w = green(), dy = green()
    applyCssFilter(w, LEAF_HEALTH_FILTER.wilting); applyCssFilter(dy, LEAF_HEALTH_FILTER.dying)
    expect(greenness(w)).toBeLessThan(greenness(h))
    expect(greenness(dy)).toBeLessThan(greenness(w))
  })
  it('dying trunk is darker than healthy', () => {
    const t = px(150, 100, 60); applyCssFilter(t, TRUNK_HEALTH_FILTER.dying)
    expect(t[0] + t[1] + t[2]).toBeLessThan(150 + 100 + 60)
  })
})
