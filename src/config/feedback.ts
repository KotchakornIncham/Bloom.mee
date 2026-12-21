/*============================================================================*\
  feedback.ts — [launch-run-6 K2] ลิงก์ฟอร์ม "รายงานปัญหา" (ฟอร์มภายนอก เช่น Google Forms)
  ────────────────────────────────────────────────────────────────────────────
  ตั้งที่ Vercel: VITE_FEEDBACK_FORM_URL (Production) แล้ว Redeploy — ดู launch-run-6/DEPLOY_CHECKLIST-6.md
  • รับเฉพาะ https:// ที่มีโดเมนจริง ไม่มีช่องว่าง/ข้อมูลล็อกอินใน URL (user:pass@) — ไม่ผ่าน = null = ซ่อนปุ่มทั้งหมด
  • ไม่ต่อข้อมูลผู้ใช้ใดๆ ลงใน URL (ไม่มี token, อีเมล, id) — เปิดตามที่ตั้งไว้ตรงตัว
\*============================================================================*/

export function getFeedbackFormUrl(value: unknown = import.meta.env.VITE_FEEDBACK_FORM_URL): string | null {
  if (typeof value !== 'string') return null
  const raw = value.trim()
  if (!raw.startsWith('https://') || /\s/.test(raw)) return null
  try {
    const url = new URL(raw)
    if (url.protocol !== 'https:' || !url.hostname || !url.hostname.includes('.')) return null
    if (url.username || url.password) return null
    return raw
  } catch {
    return null
  }
}
