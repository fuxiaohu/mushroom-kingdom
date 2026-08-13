// 后端 API 客户端
// 三种运行形态共用一套代码：
//   1) 浏览器 dev/生产同源  -> 基址为空，走相对 /api（由 vite 代理或同源 Nginx 转发）
//   2) APK（Capacitor）     -> 页面在 http://localhost 内，必须用绝对基址指向后端服务器
//   3) 用户手动改服务器地址 -> 运行期写入 localStorage，优先级最高
const TOKEN_KEY = 'mk-token'
const BASE_KEY = 'mk-api-base'

// 构建期注入（.env 里的 VITE_API_BASE），APK 打包时写入局域网/公网地址
const BUILD_BASE = ((import.meta as any).env?.VITE_API_BASE || '').replace(/\/$/, '')
// 原生壳标记：Capacitor 注入的全局对象
const isNative = typeof window !== 'undefined' && !!(window as any).Capacitor?.isNativePlatform?.()

function readBase(): string {
  try {
    const v = localStorage.getItem(BASE_KEY)
    if (v) return v.replace(/\/$/, '')
  } catch { /* ignore */ }
  return BUILD_BASE
}
let API_BASE = readBase()

export function getApiBase(): string { return API_BASE }
export function isNativeApp(): boolean { return isNative }
/** 运行期切换服务器地址（设置页用）。传空串恢复为构建期默认值 */
export function setApiBase(url: string) {
  const v = (url || '').trim().replace(/\/$/, '')
  try { v ? localStorage.setItem(BASE_KEY, v) : localStorage.removeItem(BASE_KEY) } catch { /* ignore */ }
  API_BASE = v || BUILD_BASE
}
/** 把后端返回的相对资源路径（/api/photos/file/xx.jpg）补成可直接访问的绝对地址 */
export function mediaUrl(u: string): string {
  if (!u) return u
  if (/^(https?:|data:|blob:)/.test(u)) return u
  return API_BASE + u
}

export function getToken(): string | null {
  try { return localStorage.getItem(TOKEN_KEY) } catch { return null }
}
export function setToken(t: string | null) {
  try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY) } catch { /* ignore */ }
}

async function req(method: string, path: string, body?: any, isForm = false) {
  const headers: Record<string, string> = {}
  const t = getToken()
  if (t) headers.Authorization = 'Bearer ' + t
  const opts: RequestInit = { method, headers }
  if (body !== undefined) {
    if (isForm) opts.body = body as FormData
    else { headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body) }
  }
  try {
    const res = await fetch(API_BASE + '/api' + path, opts)
    let data: any = {}
    try { data = await res.json() } catch { /* ignore */ }
    return data
  } catch {
    return { ok: false, msg: isNative ? '连不上服务器，请在「设置 → 服务器地址」检查' : '网络错误（后端未启动？）' }
  }
}

/** 探测某个后端地址是否可用，用于设置页「测试连接」 */
export async function pingBase(base: string): Promise<{ ok: boolean; msg: string }> {
  const b = (base || '').trim().replace(/\/$/, '')
  try {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 5000)
    const res = await fetch(b + '/api/time', { signal: ctrl.signal })
    clearTimeout(timer)
    const j = await res.json()
    return j?.ok ? { ok: true, msg: '连接成功 · 服务器时间 ' + j.date } : { ok: false, msg: '返回异常' }
  } catch {
    return { ok: false, msg: '连接失败，请检查地址、Wi-Fi 与后端是否已启动' }
  }
}

export const api = {
  register: (p: any) => req('POST', '/auth/register', p),
  login: (p: any) => req('POST', '/auth/login', p),
  sendCode: (phone: string) => req('POST', '/auth/code/send', { phone }),
  loginByCode: (p: any) => req('POST', '/auth/code/login', p),
  me: () => req('GET', '/me'),

  bindInvite: (partnerPhone: string) => req('POST', '/bind/invite', { partnerPhone }),
  bindInvites: () => req('GET', '/bind/invites'),
  bindSent: () => req('GET', '/bind/sent'),
  bindConfirm: (inviteId: string) => req('POST', '/bind/confirm', { inviteId }),
  bindReject: (inviteId: string) => req('POST', '/bind/reject', { inviteId }),
  bindCancel: (inviteId: string) => req('POST', '/bind/cancel', { inviteId }),
  unbind: () => req('POST', '/bind/unbind'),

  getTime: () => req('GET', '/time'),

  reminders: { get: () => req('GET', '/reminders'), put: (list: any[]) => req('PUT', '/reminders', { list }) },
  period: { get: () => req('GET', '/period'), put: (days: any) => req('PUT', '/period', { days }) },
  outfits: { get: () => req('GET', '/outfits'), put: (list: any[]) => req('PUT', '/outfits', { list }) },
  guard: { get: () => req('GET', '/guard'), put: (list: any[]) => req('PUT', '/guard', { list }) },
  pets: { get: () => req('GET', '/pets'), put: (pet: any) => req('PUT', '/pets', { pet }) },

  messages: {
    get: (after = 0) => req('GET', '/messages?after=' + after),
    post: (m: any) => req('POST', '/messages', m),
    recall: (id: string) => req('POST', '/messages/' + id + '/recall'),
  },

  /** 聊天媒体（图片/语音）上云：返回 { ok, url } */
  media: {
    upload: (file: Blob, kind: 'image' | 'voice', filename?: string) => {
      const fd = new FormData()
      fd.append('file', file, filename || (kind === 'image' ? 'img.jpg' : 'voice.webm'))
      fd.append('kind', kind)
      return req('POST', '/media', fd, true)
    },
  },

  photos: {
    get: () => req('GET', '/photos'),
    upload: (file: File, meta: any) => {
      const fd = new FormData()
      fd.append('file', file)
      fd.append('meta', JSON.stringify(meta))
      return req('POST', '/photos', fd, true)
    },
    del: (id: string) => req('DELETE', '/photos/' + id),
  },
}
