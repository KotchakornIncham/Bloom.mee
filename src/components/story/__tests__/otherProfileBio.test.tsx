// @vitest-environment jsdom
/*  [launch-run-4 H3] bio ที่เจ้าของโปรไฟล์เขียน ต้องแสดงในหน้าโปรไฟล์ของคนอื่น (GET /users/:id)
    และแสดงเป็นข้อความล้วน — HTML/สคริปต์ในข้อความต้องไม่กลายเป็น element */
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const getPublicProfile = vi.fn()
vi.mock('../../../services/api/user.api', () => ({ getPublicProfile: (id: string) => getPublicProfile(id) }))
vi.mock('../../../context/PostContext', () => ({ usePosts: () => ({ posts: [] }) }))
vi.mock('../../../context/SocialContext', () => ({ useSocial: () => ({ followStatus: () => 'none', toggleFollow: vi.fn() }) }))
vi.mock('../../../hooks/useSocialProfiles', () => ({
  useSocialProfiles: () => ({ resolve: (id: string) => ({ id, username: 'alice', avatarUrl: null, player: null }) }),
}))

import OtherProfileView from '../OtherProfileView'

function renderView() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <OtherProfileView userId="u-alice" username="alice" onBack={() => {}} onViewTree={() => {}} />
    </QueryClientProvider>,
  )
}

describe('OtherProfileView — bio (H3)', () => {
  beforeEach(() => getPublicProfile.mockReset())
  afterEach(cleanup)

  it('shows the bio another user wrote, fetched from GET /users/:id', async () => {
    getPublicProfile.mockResolvedValue({ id: 'u-alice', username: 'alice', avatarUrl: null, bio: 'ชอบปลูกต้นไม้ 🌱\nบรรทัดสอง' })
    renderView()
    const bio = await screen.findByTestId('other-profile-bio')
    expect(getPublicProfile).toHaveBeenCalledWith('u-alice')
    expect(bio.textContent).toBe('ชอบปลูกต้นไม้ 🌱\nบรรทัดสอง')
  })

  it('renders HTML in a bio as plain text (no XSS)', async () => {
    const html = '<img src=x onerror="alert(1)"><script>alert(2)</script>'
    getPublicProfile.mockResolvedValue({ id: 'u-alice', username: 'alice', avatarUrl: null, bio: html })
    const { container } = renderView()
    const bio = await screen.findByTestId('other-profile-bio')
    expect(bio.textContent).toBe(html)
    expect(bio.querySelector('img, script')).toBeNull()
    expect(container.querySelector('script')).toBeNull()
  })

  it('shows nothing when the profile is private/blocked (API gives null)', async () => {
    getPublicProfile.mockResolvedValue(null)
    renderView()
    await screen.findByText('alice')
    await new Promise((r) => setTimeout(r, 20))
    expect(screen.queryByTestId('other-profile-bio')).toBeNull()
  })
})
