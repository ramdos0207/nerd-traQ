import { DEV_SERVER } from '/@/lib/define'

export const STATUS_PAGE_URL = 'https://status.trap.jp'

const VERSION_PATH = '/api/v3/version'
const PROBE_TIMEOUT_MS = 5000

export type ProbeResult =
  /** 2xx が返ってきた */
  | { kind: 'ok' }
  /** 応答はあったがエラーステータスだった */
  | { kind: 'http-error'; status: number }
  /** no-cors で応答はあったが、ステータスは分からない */
  | { kind: 'reachable' }
  /** 接続できなかった (ネットワークエラー / タイムアウト) */
  | { kind: 'unreachable' }
  /** 確認対象がない */
  | { kind: 'skipped' }

export type Conclusion =
  /** 端末がインターネットに繋がっていない */
  | 'offline'
  /** traQ 本体に接続できない */
  | 'backend-down'
  /** traQ 本体は生きているが、このドメインの API (プロキシ) に接続できない */
  | 'host-down'
  /** API は応答しているが、ユーザー情報の取得に失敗した */
  | 'me-failed'

export interface Diagnosis {
  conclusion: Conclusion
  online: boolean
  backend: { origin: string | undefined; result: ProbeResult }
  host: { origin: string; result: ProbeResult }
}

const fetchWithTimeout = async (url: string, init: RequestInit) => {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS)
  try {
    return await fetch(url, {
      ...init,
      cache: 'no-store',
      signal: controller.signal
    })
  } finally {
    clearTimeout(timer)
  }
}

const isResponded = (r: ProbeResult) =>
  r.kind === 'ok' || r.kind === 'http-error' || r.kind === 'reachable'

/**
 * 同一オリジンの URL を確認する
 */
export const probeSameOrigin = async (url: string): Promise<ProbeResult> => {
  try {
    const res = await fetchWithTimeout(url, { credentials: 'omit' })
    return res.ok ? { kind: 'ok' } : { kind: 'http-error', status: res.status }
  } catch {
    return { kind: 'unreachable' }
  }
}

/**
 * 別オリジンの URL を確認する
 * CORS で失敗した場合は no-cors で到達性だけ確認する
 */
export const probeCrossOrigin = async (url: string): Promise<ProbeResult> => {
  const result = await probeSameOrigin(url)
  if (result.kind !== 'unreachable') return result

  try {
    await fetchWithTimeout(url, { mode: 'no-cors', credentials: 'omit' })
    return { kind: 'reachable' }
  } catch {
    return { kind: 'unreachable' }
  }
}

/**
 * traQ 本体 (バックエンド) のオリジン
 * このドメインと同じ場合や設定されていない場合は undefined
 */
export const resolveBackendOrigin = (): string | undefined => {
  const candidate =
    self.traQConfig.backendOrigin ||
    (import.meta.env.MODE === 'development' ? DEV_SERVER : '')
  if (!candidate) return undefined

  try {
    const origin = new URL(candidate).origin
    return origin === location.origin ? undefined : origin
  } catch {
    return undefined
  }
}

/**
 * GetMe に失敗したときに、どこに問題があるのかを切り分ける
 */
export const diagnoseConnection = async (): Promise<Diagnosis> => {
  const hostOrigin = location.origin
  const backendOrigin = resolveBackendOrigin()

  if (!navigator.onLine) {
    return {
      conclusion: 'offline',
      online: false,
      backend: { origin: backendOrigin, result: { kind: 'skipped' } },
      host: { origin: hostOrigin, result: { kind: 'skipped' } }
    }
  }

  const [backendResult, hostResult] = await Promise.all([
    backendOrigin
      ? probeCrossOrigin(`${backendOrigin}${VERSION_PATH}`)
      : Promise.resolve<ProbeResult>({ kind: 'skipped' }),
    probeSameOrigin(`${hostOrigin}${VERSION_PATH}`)
  ])

  const base = {
    online: true,
    backend: { origin: backendOrigin, result: backendResult },
    host: { origin: hostOrigin, result: hostResult }
  }

  if (hostResult.kind === 'ok') {
    return { ...base, conclusion: 'me-failed' }
  }
  if (backendResult.kind === 'ok' || backendResult.kind === 'reachable') {
    return { ...base, conclusion: 'host-down' }
  }

  // どちらにも全く繋がらない場合は、インターネット自体に繋がっているか確認する
  if (!isResponded(hostResult) && !isResponded(backendResult)) {
    const internet = await probeCrossOrigin(STATUS_PAGE_URL)
    if (!isResponded(internet)) {
      return { ...base, online: false, conclusion: 'offline' }
    }
  }

  return { ...base, conclusion: 'backend-down' }
}
