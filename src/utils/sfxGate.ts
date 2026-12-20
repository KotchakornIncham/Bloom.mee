/**
 * sfxGate.ts — [แก้ตามที่ระบุ] ปิดเสียงเอฟเฟกต์ทั้งระบบชั่วคราว
 * ใช้ตอนเควสฟื้นฟูหน้าดินเริ่ม "กล่อมนอน" — ได้ยินแค่เสียงกล่อมนอนของเควสนั้นอย่างเดียว
 * (เสียงคลิก/เสียงเกม/เสียงสังเคราะห์ทั้งหมดถูกข้าม) · แยกไฟล์เพื่อไม่ให้ import วนกัน
 *
 * [launch-run-4 H7] ระดับเสียงเอฟเฟกต์ 0 ในหน้าตั้งค่า = ปิดเสียงเอฟเฟกต์จริงทั้งระบบ
 * เดิมเสียงสังเคราะห์ (คลิก/ป๊อป/ชิม ผ่าน AudioContext) ใช้ความดังตายตัว ไม่สนสไลเดอร์เลย
 * และ iOS Safari ไม่ยอมให้ตั้ง HTMLAudioElement.volume (ดังเต็มเสมอ) — ตั้ง 0 แล้วยังได้ยิน
 * AudioProvider ซิงค์ settings.sfxVolume มาที่นี่ทุกครั้งที่เปลี่ยน ทุกจุดที่เช็ค isSfxSuppressed()
 * จึงเงียบทันทีโดยไม่ต้องแก้ทีละ component
 */
let suppressed = false
let sfxLevel = 100

export function setSfxSuppressed(value: boolean): void { suppressed = value }
/** ระดับเสียงเอฟเฟกต์ 0-100 จาก settings.sfxVolume (AudioProvider เป็นคนเรียก) */
export function setSfxLevel(level: number): void { sfxLevel = Number.isFinite(level) ? level : 100 }
export function getSfxLevel(): number { return sfxLevel }
export function isSfxSuppressed(): boolean { return suppressed || sfxLevel <= 0 }

/** ค่าเริ่มต้นของสไลเดอร์ "เสียงเอฟเฟกต์" (UIContext SETTINGS_INITIAL ใช้ค่านี้) */
export const DEFAULT_SFX_VOLUME = 80

/** [launch-run-5 D4-07=A] ตัวคูณความดังของเสียงที่ไม่ได้รับระดับเสียงจากผู้เรียก (เสียงสังเคราะห์ คลิก/ป๊อป/ชิม/ยกเลิก
 *  และ playSfx ที่ไม่ส่ง volume) = ระดับสไลเดอร์ ÷ ค่าเริ่มต้น → เป็นสัดส่วนกับสไลเดอร์
 *  ที่ค่าเริ่มต้น (80) = 1 (ดังเท่าเดิมทุกอย่าง) · 100 = 1.25 · 40 = 0.5 · 0 = 0 (และ isSfxSuppressed() กันไว้ก่อนแล้ว) */
export function sfxGainScale(): number {
  return Math.min(100, Math.max(0, sfxLevel)) / DEFAULT_SFX_VOLUME
}
