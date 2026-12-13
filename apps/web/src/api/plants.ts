import { apiFailure, friendlyRateLimit } from '../security/api.ts'
import type { PlantSearchResult } from '../types/plant'

export async function searchPlants(query: string, limit = 3, signal?: AbortSignal, afterId?:number): Promise<PlantSearchResult> {
  const params = new URLSearchParams({ limit: String(limit) })
  if(afterId) params.set('afterId',String(afterId))
  if (query.trim()) params.set('query', query.trim())

  const response = await fetch(`/api/v1/plants?${params.toString()}`, {
    headers: { Accept: 'application/json' }, signal,
  })

  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null)
    const { status, code, retryAfter } = apiFailure(response.status, body, response.headers.get('Retry-After'))
    let message = `植物资料暂时无法读取（${status}）。`
    if (status === 429) message = friendlyRateLimit(retryAfter)
    if (code === 'BACKEND_NOT_CONFIGURED') message = '当前站点尚未配置植物查询服务。'
    if (code === 'BACKEND_UNAVAILABLE_OR_WAKING') message = '云端查询服务暂未响应，可能正在启动。请稍后再试。'
    throw Object.assign(new Error(message), { status, code })
  }
  if (response.headers.get('content-type')?.includes('text/html')) {
    throw new Error('植物查询后端尚未连接；当前静态站点无法查询真实数据库。')
  }
  return response.json() as Promise<PlantSearchResult>
}
