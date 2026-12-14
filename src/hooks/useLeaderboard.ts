import { useQuery } from '@tanstack/react-query'
import { queryKeys } from '../services/queryKeys'
import { isMockMode } from '../services/http'
import { getLeaderboard } from '../services/api/leaderboard.api'
import { MOCK_LEADERBOARD_PLAYERS, type LeaderboardPlayer, type RankCategory } from '../config/leaderboardData'

/** รายชื่อผู้เล่นในตารางจัดอันดับตามหมวด — ระหว่างโหลด/โหลดพลาดคืนรายการว่าง (โหมด mock ได้ทันที) */
export function useLeaderboard(category: RankCategory): LeaderboardPlayer[] {
  const { data } = useQuery({
    queryKey: [...queryKeys.leaderboard, category],
    queryFn: () => getLeaderboard(category),
    staleTime: 60_000,
    placeholderData: (prev) => prev,
  })
  return data ?? (!isMockMode() ? [] : MOCK_LEADERBOARD_PLAYERS)
}

/** [launch-run-2] ข้อมูลจริงของกระดานมาถึงแล้วหรือยัง — ระหว่างโหลด useLeaderboard คืน [] ซึ่งทำให้
 *  คำนวณอันดับตัวเองได้ #1 ชั่วคราว (เคยทำให้ป๊อปอัพ "เลื่อนอันดับ" เด้งผิดหลังรีเฟรช) */
export function useLeaderboardReady(category: RankCategory): boolean {
  const { data } = useQuery({
    queryKey: [...queryKeys.leaderboard, category],
    queryFn: () => getLeaderboard(category),
    staleTime: 60_000,
  })
  return data !== undefined || isMockMode()
}
