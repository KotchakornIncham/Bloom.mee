import { lazy, Suspense } from 'react'
import { Routes, Route } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { LazyMotion, domAnimation } from 'framer-motion'
import { AppProvider } from './context/AppContext'
import { AudioProvider } from './context/AudioContext'
import { LanguageProvider } from './context/LanguageContext'
import ErrorBoundary from './components/common/ErrorBoundary'
import RouteFallback from './components/common/RouteFallback'
import RequireSession from './components/common/RequireSession'
import RouteEffects from './components/common/RouteEffects'
import ServerWakeBanner from './components/common/ServerWakeBanner'
import DemoModeBanner from './components/common/DemoModeBanner'
import { ApiError, isRetryable } from './services/http'
import { tr } from './i18n/phrases'

/*============================================================================*\
  App — [แก้รอบนี้]
   1. แยก bundle ตาม route ด้วย React.lazy — เดิมทุก route โหลด bundle เดียวกันหมด
      หน้า Login จึงต้องดาวน์โหลด framer-motion + ต้นไม้ + ระบบเควสทั้งชุดก่อน
      ถึงจะแสดงช่องกรอกรหัสผ่านได้
   2. ครอบ ErrorBoundary — เดิมถ้าคอมโพเนนต์ไหน throw ระหว่างเรนเดอร์ ผู้ใช้เห็นจอขาว
   3. เพิ่ม QueryClientProvider — ชั้นจัดการข้อมูลจากเซิร์ฟเวอร์ (cache/refetch/retry)
   4. LazyMotion + domAnimation — โหลดเฉพาะฟีเจอร์ของ framer-motion ที่ใช้จริง
      ประหยัดประมาณ 25KB gzip โดยเปลี่ยนแค่ <motion.div> เป็น <m.div>

  ลำดับ Provider สำคัญและห้ามสลับ:
    QueryClient → LanguageProvider → AppProvider (User → Progress → UI) → AudioProvider
    AudioProvider ต้องอยู่ในสุดเพราะอ่าน settings.soundEnabled จาก UIContext
    LanguageProvider ไม่พึ่ง context อื่น — ครอบไว้นอก AppProvider ให้ทุกชั้นใช้ t() ได้
\*============================================================================*/

const WelcomeModal = lazy(() => import('./components/welcome/WelcomeModal'))
const Login = lazy(() => import('./pages/Login'))
const Register = lazy(() => import('./pages/Register'))
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'))
const ResetPassword = lazy(() => import('./pages/ResetPassword'))
const MBTISelect = lazy(() => import('./pages/MBTISelect'))
const NotFound = lazy(() => import('./pages/NotFound'))
const Dashboard = lazy(() => import('./components/dashboard/Dashboard'))
/** [experiment — dev only] ต้นไม้ procedural 3D — ผูกกับ import.meta.env.DEV ซึ่ง Vite แทนเป็น false
 *  ตอน build production แล้วตัดทิ้งทั้ง route + dynamic import (three.js ไม่ติดไปใน bundle จริง)
 *  เข้าได้ทาง URL ตรงๆ /dev/procedural-tree ตอน `npm run dev` เท่านั้น ไม่มีลิงก์จากเมนูไหน */
const ProceduralTreePage = import.meta.env.DEV
  ? lazy(() => import('./experiments/procedural-tree/ProceduralTreePage'))
  : null
// [ใหม่] เครื่องมือปักจุดเส้นทางเควสก้าว — เฉพาะตอน dev (ไม่ถูก bundle ใน build จริง)
const WaypointEditorPage = import.meta.env.DEV
  ? lazy(() => import('./experiments/waypoints/WaypointEditorPage'))
  : null
// [dev only] ตรวจแผนที่ 9 ที่วาดด้วยโค้ด (หลาย seed / โหมด debug / วัดเวลา) — ไม่ถูก bundle ใน build จริง
const GeneratedMapPage = import.meta.env.DEV
  ? lazy(() => import('./experiments/generated-map/GeneratedMapPage'))
  : null
// [dev only] แผ่นตัวอย่างต้นไม้ฉากประกอบ 2 สไตล์ (เลือกก่อนใช้กับทั้งป่า)
const TreeSheetPage = import.meta.env.DEV
  ? lazy(() => import('./experiments/tree-sheet/TreeSheetPage'))
  : null
// [dev only] โครงลำต้น+กิ่งจากข้อมูล 3 สายพันธุ์ (รออนุมัติ)
const SpeciesSheetPage = import.meta.env.DEV
  ? lazy(() => import('./experiments/species-sheet/SpeciesSheetPage'))
  : null
// [dev only] ฉากพื้นหลังหน้า Home ที่วาดด้วยโค้ด (ฉาก 3-5)
const HomeScenesPage = import.meta.env.DEV
  ? lazy(() => import('./experiments/home-scenes/HomeScenesPage'))
  : null
// [dev only] launch-run-5 J4: ต้นไม้ 1 สายพันธุ์ × ขั้น 1/3/5/8 สำหรับ screenshot
const GrowthSheetPage = import.meta.env.DEV
  ? lazy(() => import('./experiments/growth-sheet/GrowthSheetPage'))
  : null

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: false,
      // ไม่ลองใหม่กับ error ที่ลองกี่ครั้งก็ได้ผลเดิม (401/403/404) — เสียเวลาผู้ใช้เปล่าๆ
      retry: (failureCount, error) => {
        if (error instanceof ApiError && [401, 403, 404].includes(error.status)) return false
        // http.ts ลองใหม่ 3 ครั้งแล้วสำหรับเน็ตหลุด/timeout/เกตเวย์ล้ม — อย่าคูณซ้ำอีกชั้น
        if (error instanceof ApiError && isRetryable('GET', error.status)) return false
        return failureCount < 2
      },
    },
    mutations: { retry: 0 },
  },
})

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <LanguageProvider>
        <AppProvider>
          <AudioProvider>
            <LazyMotion features={domAnimation}>
              <ErrorBoundary scope={tr('แอปพลิเคชัน')}>
                <ServerWakeBanner />
                <DemoModeBanner />
                <RouteEffects />
                <Suspense fallback={<RouteFallback />}>
                  <Routes>
                    <Route path="/" element={<WelcomeModal />} />
                    <Route path="/login" element={<Login />} />
                    <Route path="/register" element={<Register />} />
                    <Route path="/forgot-password" element={<ForgotPassword />} />
                    <Route path="/reset-password" element={<ResetPassword />} />
                    <Route path="/mbti" element={<MBTISelect />} />
                    <Route
                      path="/dashboard"
                      element={
                        <ErrorBoundary scope={tr('หน้าหลัก')}>
                          <RequireSession>
                            <Dashboard />
                          </RequireSession>
                        </ErrorBoundary>
                      }
                    />
                    {ProceduralTreePage && <Route path="/dev/procedural-tree" element={<ProceduralTreePage />} />}
                    {WaypointEditorPage && <Route path="/dev/waypoints" element={<WaypointEditorPage />} />}
                    {GeneratedMapPage && <Route path="/dev/generated-map" element={<GeneratedMapPage />} />}
                    {TreeSheetPage && <Route path="/dev/tree-sheet" element={<TreeSheetPage />} />}
                    {SpeciesSheetPage && <Route path="/dev/species-sheet" element={<SpeciesSheetPage />} />}
                    {HomeScenesPage && <Route path="/dev/home-scenes" element={<HomeScenesPage />} />}
                    {GrowthSheetPage && <Route path="/dev/growth-sheet" element={<GrowthSheetPage />} />}
                    {/* [launch-run-2 งาน F5] URL ที่ไม่มีอยู่จริง → หน้า 404 ของแอป (เดิมเด้งกลับหน้าแรกเงียบๆ) */}
                    <Route path="*" element={<NotFound />} />
                  </Routes>
                </Suspense>
              </ErrorBoundary>
            </LazyMotion>
          </AudioProvider>
        </AppProvider>
      </LanguageProvider>
    </QueryClientProvider>
  )
}