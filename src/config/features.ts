/*============================================================================*\
  features.ts — สวิตช์ฟีเจอร์ที่ตั้งผ่าน env ตอน build
  ────────────────────────────────────────────────────────────────────────────
  VITE_ENABLE_PASSWORD_RESET=true → แสดงลิงก์ "ลืมรหัสผ่าน?" (หน้า Login) และ "กู้รหัสผ่าน" (หน้า Register)
    ค่าเริ่มต้น "ปิด" — เปิดเมื่อ backend ตั้ง mailer แล้ว (RESEND_API_KEY + MAIL_FROM + FRONTEND_URL)
    ไม่งั้นผู้ใช้ขอรีเซ็ตแล้วจะไม่ได้อีเมลเลย หน้า /forgot-password และ /reset-password ยังเข้าได้ตรงๆ
\*============================================================================*/

export function isPasswordResetEnabled(value: unknown = import.meta.env.VITE_ENABLE_PASSWORD_RESET): boolean {
  return typeof value === 'string' && value.trim().toLowerCase() === 'true'
}
