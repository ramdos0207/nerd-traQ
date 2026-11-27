import {
  STATUS_PAGE_URL,
  diagnoseConnection,
  probeCrossOrigin,
  resolveBackendOrigin
} from '/@/lib/serviceStatus'

const BACKEND = 'https://backend.example.com'
const HOST_VERSION = `${location.origin}/api/v3/version`
const BACKEND_VERSION = `${BACKEND}/api/v3/version`

type Behavior = 'ok' | 'cors-error' | number | 'down'

/**
 * URL ごとの振る舞いを指定して fetch をモックする
 * - cors-error: cors では失敗するが no-cors では応答がある
 * - down: どちらでも失敗する
 */
const mockFetch = (behaviors: Record<string, Behavior>) =>
  vi.fn(async (url: string, init?: RequestInit) => {
    const behavior = behaviors[url] ?? 'down'
    if (behavior === 'down') throw new TypeError('Failed to fetch')
    if (behavior === 'cors-error') {
      if (init?.mode === 'no-cors') return new Response(null, { status: 200 })
      throw new TypeError('Failed to fetch')
    }
    if (behavior === 'ok') return new Response('{}', { status: 200 })
    return new Response(null, { status: behavior })
  })

const stubOnline = (online: boolean) => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(online)
}

describe('serviceStatus', () => {
  beforeEach(() => {
    vi.stubGlobal('traQConfig', {
      isRootChannelSelectableAsParentChannel: false,
      backendOrigin: BACKEND
    })
    stubOnline(true)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  describe('resolveBackendOrigin', () => {
    it('returns configured backendOrigin', () => {
      expect(resolveBackendOrigin()).toBe(BACKEND)
    })

    it('returns undefined when backendOrigin is the same as location', () => {
      vi.stubGlobal('traQConfig', {
        isRootChannelSelectableAsParentChannel: false,
        backendOrigin: location.origin
      })
      expect(resolveBackendOrigin()).toBeUndefined()
    })

    it('returns undefined when backendOrigin is invalid', () => {
      vi.stubGlobal('traQConfig', {
        isRootChannelSelectableAsParentChannel: false,
        backendOrigin: 'not a url'
      })
      expect(resolveBackendOrigin()).toBeUndefined()
    })
  })

  describe('probeCrossOrigin', () => {
    it('falls back to no-cors when cors fails', async () => {
      vi.stubGlobal('fetch', mockFetch({ [BACKEND_VERSION]: 'cors-error' }))
      expect(await probeCrossOrigin(BACKEND_VERSION)).toEqual({
        kind: 'reachable'
      })
    })

    it('returns http-error with status', async () => {
      vi.stubGlobal('fetch', mockFetch({ [BACKEND_VERSION]: 503 }))
      expect(await probeCrossOrigin(BACKEND_VERSION)).toEqual({
        kind: 'http-error',
        status: 503
      })
    })
  })

  describe('diagnoseConnection', () => {
    it('is offline when navigator is offline', async () => {
      stubOnline(false)
      const fetch = mockFetch({})
      vi.stubGlobal('fetch', fetch)

      const d = await diagnoseConnection()
      expect(d.conclusion).toBe('offline')
      expect(fetch).not.toHaveBeenCalled()
    })

    it('is offline when nothing is reachable', async () => {
      vi.stubGlobal('fetch', mockFetch({}))

      const d = await diagnoseConnection()
      expect(d.conclusion).toBe('offline')
      expect(d.online).toBe(false)
    })

    it('is backend-down when only the status page is reachable', async () => {
      vi.stubGlobal('fetch', mockFetch({ [STATUS_PAGE_URL]: 'cors-error' }))

      const d = await diagnoseConnection()
      expect(d.conclusion).toBe('backend-down')
      expect(d.online).toBe(true)
    })

    it('is backend-down when both return errors', async () => {
      vi.stubGlobal(
        'fetch',
        mockFetch({ [BACKEND_VERSION]: 502, [HOST_VERSION]: 502 })
      )

      const d = await diagnoseConnection()
      expect(d.conclusion).toBe('backend-down')
      expect(d.backend.result).toEqual({ kind: 'http-error', status: 502 })
    })

    it('is host-down when only the backend is alive', async () => {
      vi.stubGlobal(
        'fetch',
        mockFetch({ [BACKEND_VERSION]: 'ok', [HOST_VERSION]: 404 })
      )

      const d = await diagnoseConnection()
      expect(d.conclusion).toBe('host-down')
    })

    it('is me-failed when the host API is alive', async () => {
      vi.stubGlobal(
        'fetch',
        mockFetch({ [BACKEND_VERSION]: 'ok', [HOST_VERSION]: 'ok' })
      )

      const d = await diagnoseConnection()
      expect(d.conclusion).toBe('me-failed')
    })

    it('skips the backend probe when backendOrigin is not configured', async () => {
      vi.stubGlobal('traQConfig', {
        isRootChannelSelectableAsParentChannel: false
      })
      vi.stubGlobal('fetch', mockFetch({ [HOST_VERSION]: 'ok' }))

      const d = await diagnoseConnection()
      expect(d.backend.result).toEqual({ kind: 'skipped' })
      expect(d.conclusion).toBe('me-failed')
    })
  })
})
