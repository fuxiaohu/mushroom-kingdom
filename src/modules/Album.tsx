import { useRef, useState, useEffect } from 'react'
import { sfx } from '../sound/sfx'
import { TopBar } from '../components/ui'
import { AlbumIcon } from '../assets/icons'
import { useStore } from '../state/store'
import { api, getToken, mediaUrl } from '../state/api'

const KEY = 'mk-album-v1'
const MAX_W = 1280          // 压缩后最大边长
const QUALITY = 0.82        // JPEG 质量
const QUOTA_BYTES = 4 * 1024 * 1024   // 软阈值：超过则提示清理

export type Photo = {
  id: string
  dataUrl?: string         // 本地压缩图（未登录时）
  url?: string             // 后端图片地址（已登录时）
  ts: number               // 添加时间戳（毫秒）
  by: string               // 归属：'我' / 对方昵称
  album: string            // 相册名；'' = 未归类
  caption?: string
}
type Persist = { photos: Photo[]; albums: string[] }

function load(): Persist {
  try {
    const r = localStorage.getItem(KEY)
    if (r) {
      const p = JSON.parse(r) as Persist
      if (Array.isArray(p.photos)) return p
    }
  } catch { /* ignore */ }
  // 首次进入：放一张示例照片，让板块不至于空荡荡
  return {
    photos: [{
      id: 'demo1',
      dataUrl: '',
      ts: Date.now() - 86400000 * 3,
      by: '我',
      album: '',
      caption: '点下方「上传」把你们的真实照片存进来吧 ✨'
    }],
    albums: []
  }
}

function bytesOf(photos: Photo[]): number {
  return photos.reduce((n, p) => n + (p.dataUrl ? p.dataUrl.length * 0.75 : 0), 0)
}

// 把用户选中的图片压缩成 dataURL，控制本地存储体积
function compressImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('读取失败'))
    reader.onload = () => {
      const img = new Image()
      img.onload = () => {
        let { width, height } = img
        if (width > MAX_W || height > MAX_W) {
          const r = Math.min(MAX_W / width, MAX_W / height)
          width = Math.round(width * r); height = Math.round(height * r)
        }
        const canvas = document.createElement('canvas')
        canvas.width = width; canvas.height = height
        canvas.getContext('2d')!.drawImage(img, 0, 0, width, height)
        resolve(canvas.toDataURL('image/jpeg', QUALITY))
      }
      img.onerror = () => reject(new Error('图片解析失败'))
      img.src = reader.result as string
    }
    reader.readAsDataURL(file)
  })
}

function monthKey(ts: number) {
  const d = new Date(ts)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
function fmtDate(ts: number) {
  const d = new Date(ts)
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`
}

export default function Album() {
  const { state } = useStore()
  const partner = state.profile.partnerName || '小桃'

  const [data, setData] = useState<Persist>(load)
  const [filter, setFilter] = useState<string>('全部')          // 当前筛选相册
  const [byWho, setByWho] = useState<string>('我')             // 上传归属
  const [view, setView] = useState<Photo | null>(null)         // 大图查看
  const [sheet, setSheet] = useState<null | 'create'>(null)    // 创建相册
  const [newName, setNewName] = useState('')
  const [toast, setToast] = useState('')
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const token = getToken()

  // 已登录：启动时用后端照片覆盖本地（情侣共享相册以服务端为准）
  useEffect(() => {
    if (!token) return
    api.photos.get().then((r: any) => { if (r.ok) setData(d => ({ ...d, photos: r.photos || [] })) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const photos = data.photos
  const albums = data.albums
  const usedMB = (bytesOf(photos) / 1048576).toFixed(1)

  // 持久化：任何改动写回 localStorage
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(data))
    } catch (e: any) {
      if (e && (e.name === 'QuotaExceededError' || e.code === 22)) showToast('本地空间已满，请删除一些旧照片')
      else showToast('保存失败')
    }
  }, [data])

  // 软阈值提醒
  useEffect(() => {
    if (photos.some(p => p.dataUrl) && bytesOf(photos) > QUOTA_BYTES) showToast('本地空间快满了，建议清理旧照片')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photos.length])

  let toastTimer: number | undefined
  function showToast(t: string) {
    setToast(t)
    window.clearTimeout(toastTimer)
    toastTimer = window.setTimeout(() => setToast(''), 2200)
  }

  // 按筛选条件取照片，并按真实日期降序分组
  const filtered = filter === '全部' ? photos : photos.filter(p => (p.album || '') === filter)
  const sorted = filtered.slice().sort((a, b) => b.ts - a.ts)
  const groups: [string, Photo[]][] = []
  const map: Record<string, Photo[]> = {}
  for (const p of sorted) (map[monthKey(p.ts)] ||= []).push(p)
  for (const k in map) groups.push([k, map[k]])

  // 那年今日
  const now = new Date()
  const md = `${now.getMonth() + 1}-${now.getDate()}`
  const onThisDay = photos.filter(p => { const d = new Date(p.ts); return `${d.getMonth() + 1}-${d.getDate()}` === md && p.dataUrl })
  const yearsAgo = onThisDay.length ? now.getFullYear() - Math.min(...onThisDay.map(p => new Date(p.ts).getFullYear())) : 0

  const earliest = photos.filter(p => p.dataUrl).length ? Math.min(...photos.filter(p => p.dataUrl).map(p => p.ts)) : 0

  // 上传
  async function onUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files
    if (!files || !files.length) return
    e.target.value = ''           // 允许重复选同一文件
    setBusy(true)
    const added: Photo[] = []
    const album = filter === '全部' ? '' : filter
    for (const f of Array.from(files)) {
      if (token) {
        const r: any = await api.photos.upload(f, { by: byWho, album })
        if (r.ok && r.photo) added.push(r.photo as Photo)
      } else {
        try {
          const dataUrl = await compressImage(f)
          added.push({ id: 'p' + Date.now() + Math.random().toString(36).slice(2, 7), dataUrl, ts: Date.now(), by: byWho, album })
        } catch { /* 跳过无法解析的文件 */ }
      }
    }
    if (added.length) {
      setData(d => ({ ...d, photos: [...added, ...d.photos] }))
      sfx.ding(); showToast(`已存入 ${added.length} 张`)
    } else showToast('没有可添加的图片')
    setBusy(false)
  }

  function updatePhoto(id: string, patch: Partial<Photo>) {
    setData(d => ({ ...d, photos: d.photos.map(p => p.id === id ? { ...p, ...patch } : p) }))
    if (view && view.id === id) setView(v => (v ? { ...v, ...patch } : v))
  }
  function removePhoto(id: string) {
    const p = data.photos.find(x => x.id === id)
    if (token && p && p.url) api.photos.del(id)
    setData(d => ({ ...d, photos: d.photos.filter(p => p.id !== id) }))
    setView(null); sfx.tap()
  }

  function createAlbum() {
    const name = newName.trim()
    if (!name) return
    if (albums.includes(name)) { showToast('相册已存在'); return }
    setData(d => ({ ...d, albums: [...d.albums, name] }))
    setNewName(''); setSheet(null); sfx.ding(); showToast(`已创建「${name}」`)
  }
  function delAlbum(name: string) {
    setData(d => ({
      albums: d.albums.filter(a => a !== name),
      photos: d.photos.map(p => p.album === name ? { ...p, album: '' } : p)
    }))
    if (filter === name) setFilter('全部')
    sfx.tap()
  }

  return (
    <div className="page-nopad">
      <TopBar title="时光记忆" right={<AlbumIcon size={22} />} />

      {/* 那年今日 · 回忆亮点 */}
      {onThisDay.length > 0 && (
        <div className="card col gap8" style={{ margin: '12px 16px 0', background: 'linear-gradient(135deg,#fff,#fff7e6)', borderRadius: 18 }}>
          <span style={{ fontSize: 12, color: '#b8860b', fontWeight: 800 }}>📌 那年今日</span>
          <strong style={{ fontSize: 15 }}>{yearsAgo > 0 ? `${yearsAgo} 年前的今天` : '今天'}，你们留下了 {onThisDay.length} 张回忆</strong>
        </div>
      )}

      {/* 概览 */}
      <div className="row gap12" style={{ padding: '12px 16px' }}>
        <div className="card col" style={{ flex: 1, alignItems: 'center' }}><strong>{photos.length}</strong><span className="muted" style={{ fontSize: 12 }}>张回忆</span></div>
        <div className="card col" style={{ flex: 1, alignItems: 'center' }}><strong>{albums.length}</strong><span className="muted" style={{ fontSize: 12 }}>个相册</span></div>
        <div className="card col" style={{ flex: 1, alignItems: 'center' }}>
          <strong style={{ fontSize: 13 }}>{earliest ? fmtDate(earliest).replace('年', '/').replace('月', '/').replace('日', '') : '—'}</strong>
          <span className="muted" style={{ fontSize: 12 }}>最早记忆</span>
        </div>
        <div className="card col" style={{ flex: 1, alignItems: 'center' }}><strong style={{ fontSize: 13 }}>{usedMB}MB</strong><span className="muted" style={{ fontSize: 12 }}>已用</span></div>
      </div>

      {/* 相册筛选 */}
      <div style={{ padding: '0 16px 6px', overflowX: 'auto', scrollbarWidth: 'none' }}>
        <div className="seg" style={{ display: 'inline-flex', minWidth: 'max-content' }}>
          <button className={filter === '全部' ? 'on' : ''} onClick={() => { sfx.tap(); setFilter('全部') }}>全部</button>
          {albums.map(a => (
            <button key={a} className={filter === a ? 'on' : ''} onClick={() => { sfx.tap(); setFilter(a) }}>{a}</button>
          ))}
        </div>
      </div>

      {/* 时间线 */}
      <div className="page" style={{ paddingTop: 4 }}>
        {groups.length === 0 && (
          <div className="col" style={{ alignItems: 'center', gap: 10, padding: '48px 16px', textAlign: 'center', color: 'var(--text-soft)' }}>
            <span style={{ fontSize: 44 }}>🖼️</span>
            <strong>这里还没有照片</strong>
            <span className="muted">点下方「上传」，把你们的时光存进来</span>
          </div>
        )}
        {groups.map(([month, items]) => (
          <div key={month} style={{ marginBottom: 14 }}>
            <div className="row between" style={{ padding: '6px 0' }}>
              <strong>{month}</strong>
              <span className="muted">{items.length} 张</span>
            </div>
            <div style={{ columnCount: 2, columnGap: 8 }}>
              {items.map(p => (
                <div key={p.id} style={{ breakInside: 'avoid', marginBottom: 8 }}>
                  {p.dataUrl || p.url
                    ? <img src={p.dataUrl || mediaUrl(p.url || '')} alt="" style={{ width: '100%', borderRadius: 12, cursor: 'pointer', boxShadow: 'var(--shadow)' }} onClick={() => { sfx.tap(); setView(p) }} />
                    : <div className="card col gap8" style={{ borderRadius: 12, padding: 12, minHeight: 80 }} onClick={() => { sfx.tap(); setView(p) }}>
                        <span style={{ fontSize: 22 }}>💡</span>
                        <span style={{ fontSize: 12 }}>{p.caption || '示例'}</span>
                      </div>}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* 底部操作栏 */}
      <div className="row gap8" style={{ position: 'sticky', bottom: 0, padding: '10px 16px', paddingBottom: 'calc(10px + env(safe-area-inset-bottom))', background: '#fff', borderTop: '1px solid var(--line)' }}>
        <div className="seg" style={{ flex: 1, minWidth: 0 }}>
          <button className={byWho === '我' ? 'on' : ''} onClick={() => setByWho('我')}>我</button>
          <button className={byWho === partner ? 'on' : ''} onClick={() => setByWho(partner)}>{partner}</button>
        </div>
        <label className="btn green" style={{ flex: 1.2, borderRadius: 999, opacity: busy ? .6 : 1 }}>
          {busy ? '处理中…' : '📤 上传'}
          <input ref={fileRef} type="file" accept="image/*" multiple hidden disabled={busy} onChange={onUpload} />
        </label>
        <button className="btn blue" style={{ flex: 1, borderRadius: 999 }} onClick={() => { sfx.tap(); setSheet('create') }}>📁 相册</button>
      </div>

      {/* 创建 / 管理相册 */}
      {sheet === 'create' && (
        <div className="overlay" onClick={() => setSheet(null)}>
          <div className="sheet" onClick={e => e.stopPropagation()}>
            <div className="row between" style={{ marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>相册</h3>
              <button className="chip" onClick={() => setSheet(null)}>✕ 关闭</button>
            </div>
            <div className="row gap8" style={{ marginBottom: 14 }}>
              <input
                value={newName} onChange={e => setNewName(e.target.value)}
                placeholder="相册名称，如「旅行」「纪念日」"
                style={{ flex: 1, border: '2px solid var(--line)', borderRadius: 12, padding: '10px 14px', fontSize: 15, outline: 'none' }}
              />
              <button className="btn gold" onClick={createAlbum}>创建</button>
            </div>
            {albums.length === 0 && <p className="muted">还没有相册，新建后上传或在大图里把照片归入相册。</p>}
            {albums.map(a => (
              <div key={a} className="row between" style={{ padding: '10px 0', borderTop: '1px solid var(--line)' }}>
                <button className="btn ghost sm" style={{ boxShadow: 'none' }} onClick={() => { setFilter(a); setSheet(null) }}>📂 {a}</button>
                <button className="chip" onClick={() => delAlbum(a)}>删除</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 大图查看 / 编辑 */}
      {view && (
        <div className="overlay" onClick={() => setView(null)}>
          <div className="sheet" onClick={e => e.stopPropagation()}>
            <div className="row between" style={{ marginBottom: 10 }}>
              <strong>查看照片</strong>
              <button className="chip" onClick={() => setView(null)}>✕ 关闭</button>
            </div>

            {view.dataUrl || view.url
              ? <img src={view.dataUrl || mediaUrl(view.url || '')} alt="" style={{ width: '100%', borderRadius: 12 }} />
              : <div className="card col gap8" style={{ borderRadius: 12, padding: 14 }}><span style={{ fontSize: 22 }}>💡</span><span>{view.caption || '示例'}</span></div>}

            <textarea
              value={view.caption || ''}
              placeholder="写句话记录这一刻…"
              onChange={e => updatePhoto(view.id, { caption: e.target.value })}
              style={{ width: '100%', marginTop: 12, border: '2px solid var(--line)', borderRadius: 12, padding: '10px 14px', fontSize: 14, outline: 'none', minHeight: 64, resize: 'vertical', fontFamily: 'inherit' }}
            />

            <div className="row between" style={{ padding: '10px 0' }}>
              <span>归属</span>
              <div className="seg" style={{ width: 180 }}>
                <button className={view.by === '我' ? 'on' : ''} onClick={() => updatePhoto(view.id, { by: '我' })}>我</button>
                <button className={view.by === partner ? 'on' : ''} onClick={() => updatePhoto(view.id, { by: partner })}>{partner}</button>
              </div>
            </div>

            <div className="row between" style={{ padding: '6px 0' }}>
              <span>相册</span>
              <select value={view.album} onChange={e => updatePhoto(view.id, { album: e.target.value })} style={{ border: '2px solid var(--line)', borderRadius: 10, padding: '8px 10px', fontSize: 14, outline: 'none', maxWidth: 180 }}>
                <option value="">未归类</option>
                {albums.map(a => <option key={a} value={a}>{a}</option>)}
              </select>
            </div>

            <button className="btn red block" style={{ marginTop: 14 }} onClick={() => removePhoto(view.id)}>🗑 删除这张照片</button>
          </div>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}
