import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore, Message } from '../state/store'
import { sfx } from '../sound/sfx'
import { api, getToken, mediaUrl } from '../state/api'
import { compressToBlob } from '../state/media'
import { burst } from '../components/CoinBurst'
import { TopBar, CoinBadge } from '../components/ui'
import { BrickIcon, CoinIcon, HeartIcon, SendIcon } from '../assets/icons'

function dayLabel(ts: number) {
  const d = new Date(ts), now = new Date()
  const diff = Math.floor((now.setHours(0,0,0,0) - new Date(ts).setHours(0,0,0,0)) / 864e5)
  if (diff === 0) return '今天'
  if (diff === 1) return '昨天'
  return `${d.getMonth() + 1}月${d.getDate()}日`
}

export default function Chat() {
  const { state, pushMessage, recallMessage, clearMessages, addCoins, spendCoins, setSettings, setMessages, appendMessage } = useStore()
  const nav = useNavigate()
  const { profile, messages } = state
  const [text, setText] = useState('')
  const [nudgeAnim, setNudgeAnim] = useState(0)
  const [combo, setCombo] = useState(0)
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null)
  const [showSettings, setShowSettings] = useState(false)
  const [uploading, setUploading] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)
  const messagesRef = useRef(messages); messagesRef.current = messages
  const pressTimer = useRef<number>()

  // 语音录制
  const [recording, setRecording] = useState(false)
  const [recSec, setRecSec] = useState(0)
  const mrRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const recSecRef = useRef(0)
  const discardRef = useRef(false)
  const recTimer = useRef<number>()

  useEffect(() => { listRef.current?.scrollTo({ top: 1e9, behavior: 'smooth' }) }, [messages.length])

  // 已登录且持有后端 token：走真实后端（双方跨设备可见），否则本地模拟
  const realMode = state.loggedIn && !!getToken()
  const lastTsRef = useRef(0)
  useEffect(() => {
    if (!realMode) return
    let alive = true
    const tick = async () => {
      const r: any = await api.messages.get(lastTsRef.current)
      if (!alive || !r.ok) return
      const msgs: any[] = r.messages || []
      if (!msgs.length) return
      const known = new Set(messagesRef.current.map(m => m.id))
      const added = msgs.filter(m => !known.has(m.id))
      if (added.length) {
        lastTsRef.current = msgs.reduce((mx: number, m: any) => Math.max(mx, m.ts), lastTsRef.current)
        setMessages([...messagesRef.current, ...added].sort((a: Message, b: Message) => a.ts - b.ts))
      }
    }
    tick()
    const iv = setInterval(tick, 3000)
    return () => { alive = false; clearInterval(iv) }
  }, [realMode, state.profile.partnerPhone])

  const send = (m: Omit<Message, 'id' | 'ts'>) => {
    sfx.pop()
    if (realMode) {
      api.messages.post(m).then((r: any) => { if (r.ok && r.message) appendMessage(r.message) })
      return
    }
    pushMessage(m)
    // 对方随机回复（模拟）
    if (m.type === 'text' || m.type === 'miss') {
      setTimeout(() => {
        const replies = ['收到啦～', '哈哈好呀', '我也想你🥰', '么么哒', '在的呢']
        pushMessage({ sender: 'partner', type: 'text', content: replies[Math.floor(Math.random() * replies.length)] })
        sfx.pop()
      }, 1200)
    }
  }

  // 图片/语音统一上云：先传文件拿 url，再发一条消息（对方设备轮询即可收到）
  const sendMedia = async (blob: Blob, kind: 'image' | 'voice', filename: string, duration?: number) => {
    if (!realMode) {
      // 未登录/无后端：退回本机预览（仅自己可见）
      const reader = new FileReader()
      reader.onloadend = () => pushMessage({ sender: 'me', type: kind, content: reader.result as string, duration })
      reader.readAsDataURL(blob)
      sfx.pop()
      return
    }
    setUploading(true)
    try {
      const up: any = await api.media.upload(blob, kind, filename)
      if (!up.ok || !up.url) { alert(up.msg || '上传失败，请检查网络与服务器'); return }
      const r: any = await api.messages.post({ sender: 'me', type: kind, content: up.url, duration })
      if (r.ok && r.message) { appendMessage(r.message); sfx.pop() }
      else alert(r.msg || '发送失败')
    } finally {
      setUploading(false)
    }
  }

  const doNudge = () => {
    sfx.bonk()
    setNudgeAnim(Date.now())
    try { navigator.vibrate?.(120) } catch {}
    const c = combo + 1
    setCombo(c)
    if (realMode) api.messages.post({ sender: 'me', type: 'nudge', content: '' })
    else {
      pushMessage({ sender: 'me', type: 'nudge', content: '' })
      setTimeout(() => pushMessage({ sender: 'partner', type: 'nudge', content: '' }), 500)
    }
    if (c >= 3) {
      burst(window.innerWidth / 2, 120, 14)
      addCoins(15); setCombo(0)
      sfx.horn()
    }
  }

  const sendCoin = () => {
    if (spendCoins(10)) {
      if (realMode) api.messages.post({ sender: 'me', type: 'coin', content: '' })
      else pushMessage({ sender: 'me', type: 'coin', content: '' })
    }
  }
  const sendMiss = () => { send({ sender: 'me', type: 'miss', content: '' }) }

  // 语音：开始/停止/取消
  const startRec = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mr = new MediaRecorder(stream)
      chunksRef.current = []
      mr.ondataavailable = e => { if (e.data.size) chunksRef.current.push(e.data) }
      mr.onstop = () => {
        stream.getTracks().forEach(t => t.stop())
        if (discardRef.current) { discardRef.current = false; return }
        const mime = mr.mimeType || 'audio/webm'
        const blob = new Blob(chunksRef.current, { type: mime })
        const ext = mime.includes('mp4') ? '.m4a' : mime.includes('ogg') ? '.ogg' : '.webm'
        sendMedia(blob, 'voice', 'voice_' + Date.now() + ext, recSecRef.current)
      }
      mr.start()
      mrRef.current = mr
      setRecording(true); setRecSec(0); recSecRef.current = 0
      recTimer.current = window.setInterval(() => {
        setRecSec(s => { const n = s + 1; recSecRef.current = n; if (n >= 60) { stopRec(); return n }; return n })
      }, 1000)
    } catch {
      alert('无法录音，请检查麦克风权限')
    }
  }
  const stopRec = () => {
    if (recTimer.current) clearInterval(recTimer.current)
    try { mrRef.current?.stop() } catch { /* ignore */ }
    setRecording(false)
  }
  const cancelRec = () => {
    discardRef.current = true
    if (recTimer.current) clearInterval(recTimer.current)
    try { mrRef.current?.stop() } catch { /* ignore */ }
    setRecording(false); setRecSec(0)
  }

  const onImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = ''            // 允许连续选同一张
    if (!f) return
    const blob = await compressToBlob(f)
    await sendMedia(blob, 'image', 'img_' + Date.now() + '.jpg')
  }

  // 长按菜单
  const startPress = (id: string, e: React.TouchEvent | React.MouseEvent) => {
    const x = 'touches' in e ? e.touches[0].clientX : e.clientX
    const y = 'touches' in e ? e.touches[0].clientY : e.clientY
    pressTimer.current = window.setTimeout(() => setMenu({ id, x, y }), 550)
  }
  const endPress = () => { if (pressTimer.current) clearTimeout(pressTimer.current) }

  return (
    <div className="page-nopad" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <TopBar
        title={<span className="row gap8"><span className="avatar" style={{ width: 30, height: 30, display: 'grid', placeItems: 'center', background: '#eee' }}>{profile.partnerAvatar}</span><span>{profile.partnerName}<br /><small style={{ color: state.settings.dnd ? '#8A8A8A' : '#43B047', fontWeight: 600 }}>{state.settings.dnd ? '免打扰' : '在线'}</small></span></span>}
        right={<button onClick={() => { sfx.tap(); setShowSettings(true) }} style={{ fontSize: 22 }}>⚙️</button>}
      />

      {/* 顶砖块动画层 */}
      {nudgeAnim > 0 && (
        <div style={{ position: 'fixed', top: 64, left: '50%', transform: 'translateX(-50%)', zIndex: 70 }} className="block-hit" key={nudgeAnim}>
          <BrickIcon size={40} />
        </div>
      )}

      {/* 消息列表 */}
      <div ref={listRef} className="page" style={{ flex: 1, paddingTop: 12 }}>
        {groupMsgs(messages).map((g, i) => (
          <div key={i}>
            <div style={{ textAlign: 'center', margin: '10px 0' }}><span className="badge">{g.label}</span></div>
            {g.items.map(m => <Bubble key={m.id} m={m} onLong={(x, y) => setMenu({ id: m.id, x, y })} startPress={startPress} endPress={endPress} onRecall={() => recallMessage(m.id)} />)}
          </div>
        ))}
      </div>

      {/* 快捷互动栏 */}
      <div className="row gap8" style={{ padding: '8px 12px', background: '#fff', borderTop: '1px solid #EDEDED', overflowX: 'auto' }}>
        <Quick label="顶一下" onClick={doNudge} icon={<BrickIcon size={18} />} />
        <Quick label="送金币" onClick={sendCoin} icon={<CoinIcon size={18} />} />
        <Quick label="想你了" onClick={sendMiss} icon={<HeartIcon size={18} />} />
        <label className="chip" style={{ flex: '0 0 auto' }}>📷<input type="file" accept="image/*" hidden onChange={onImage} /></label>
        {uploading && <span className="chip" style={{ flex: '0 0 auto', background: '#FFF7D6' }}>⏳ 上传中…</span>}
      </div>

      {/* 输入区 / 录音中 */}
      {recording ? (
        <div className="row gap8" style={{ padding: '8px 12px', paddingBottom: 'calc(8px + env(safe-area-inset-bottom))', background: '#fff' }}>
          <button className="btn ghost" style={{ color: '#E52521', borderColor: '#E52521' }} onClick={cancelRec}>✕ 取消</button>
          <div className="row gap8" style={{ flex: 1, justifyContent: 'center', color: '#E52521', fontWeight: 700 }}>
            <span className="rec-dot" /> 录音中 {fmt(recSec)}
          </div>
          <button className="btn" style={{ background: '#43B047', borderRadius: 999, padding: '10px 16px' }} onClick={stopRec}>✓ 发送</button>
        </div>
      ) : (
        <div className="row gap8" style={{ padding: '8px 12px', paddingBottom: 'calc(8px + env(safe-area-inset-bottom))', background: '#fff' }}>
          <button className="btn ghost" style={{ borderRadius: 999, padding: '10px 12px', fontSize: 20 }} onClick={startRec} aria-label="语音">🎤</button>
          <input value={text} onChange={e => setText(e.target.value)} placeholder="和 TA 说点什么…"
            style={{ flex: 1, border: '2px solid #EDEDED', borderRadius: 999, padding: '10px 14px', fontSize: 15, outline: 'none' }}
            onFocus={() => sfx.tap()} />
          <button className="btn" style={{ borderRadius: 999, padding: '10px 16px' }} onClick={() => { if (text.trim()) { send({ sender: 'me', type: 'text', content: text.trim() }); setText('') } }}><SendIcon size={18} /></button>
        </div>
      )}

      {/* 长按菜单 */}
      {menu && (
        <div className="overlay" onClick={() => setMenu(null)} style={{ alignItems: 'flex-start' }}>
          <div className="sheet" style={{ position: 'fixed', top: Math.min(menu.y, window.innerHeight - 160), left: Math.min(menu.x, window.innerWidth - 180) }} onClick={e => e.stopPropagation()}>
            <button className="btn block" onClick={() => { const m = messages.find(x => x.id === menu.id); if (m) navigator.clipboard?.writeText(m.content); setMenu(null) }}>复制</button>
            <div style={{ height: 8 }} />
            <button className="btn ghost block" onClick={() => { recallMessage(menu.id); setMenu(null) }}>撤回（2分钟内）</button>
            <div style={{ height: 8 }} />
            <button className="btn ghost block" style={{ color: '#888', boxShadow: 'inset 0 0 0 2px #ccc' }} onClick={() => { setMenu(null) }}>删除</button>
          </div>
        </div>
      )}

      {/* 设置 */}
      {showSettings && (
        <div className="overlay" onClick={() => setShowSettings(false)}>
          <div className="sheet" onClick={e => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 12px' }}>聊天设置</h3>
            <div className="row between" style={{ padding: '10px 0' }}><span>消息免打扰</span>
              <button className={'chip' + (state.settings.dnd ? ' on' : '')} onClick={() => { sfx.tap(); setSettings({ dnd: !state.settings.dnd }) }}>{state.settings.dnd ? '已开启' : '关闭'}</button>
            </div>
            <div className="muted" style={{ marginTop: 8 }}>聊天背景</div>
            <div className="row gap8" style={{ marginTop: 8 }}>
              {['#fff', '#FDE9EC', '#E8F6E9', '#E3F3FB', '#FFF7D6'].map((c, i) => (
                <button key={i} onClick={() => { sfx.tap(); setSettings({ bgTheme: i }) }} style={{ width: 40, height: 40, borderRadius: 12, background: c, boxShadow: state.settings.bgTheme === i ? '0 0 0 3px #E52521' : 'var(--shadow)' }} />
              ))}
            </div>
            <div style={{ height: 14 }} />
            <button className="btn ghost block" onClick={() => { clearMessages(); setShowSettings(false) }}>清空聊天记录</button>
            <div style={{ height: 8 }} />
            <button className="btn ghost block" style={{ color: '#888', boxShadow: 'inset 0 0 0 2px #ccc' }} onClick={() => { exportPDF(messages, profile); setShowSettings(false) }}>导出纪念册（长图）</button>
          </div>
        </div>
      )}
    </div>
  )
}

function Quick({ label, onClick, icon }: { label: string; onClick: () => void; icon: React.ReactNode }) {
  return <button className="chip" style={{ flex: '0 0 auto', display: 'flex', alignItems: 'center', gap: 4 }} onClick={onClick}>{icon}{label}</button>
}

function groupMsgs(msgs: Message[]) {
  const groups: { label: string; items: Message[] }[] = []
  let cur: Message[] = [], curLabel = ''
  for (const m of msgs) {
    const l = dayLabel(m.ts)
    if (l !== curLabel) { if (cur.length) groups.push({ label: curLabel, items: cur }); cur = []; curLabel = l }
    cur.push(m)
  }
  if (cur.length) groups.push({ label: curLabel, items: cur })
  return groups
}

function fmt(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

function VoiceBubble({ m, me }: { m: Message; me: boolean }) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [cur, setCur] = useState(0)
  const [dur, setDur] = useState(m.duration || 0)

  const toggle = () => {
    const a = audioRef.current; if (!a) return
    if (playing) a.pause(); else a.play().catch(() => {})
  }
  const seek = (e: React.MouseEvent<HTMLDivElement>) => {
    const a = audioRef.current; if (!a || !a.duration) return
    const r = e.currentTarget.getBoundingClientRect()
    a.currentTime = ((e.clientX - r.left) / r.width) * a.duration
  }
  const pct = dur ? (cur / dur) * 100 : 0

  return (
    <div style={{ display: 'flex', justifyContent: me ? 'flex-end' : 'flex-start', margin: '6px 0' }}>
      <div style={{ maxWidth: '82%', background: me ? '#E52521' : '#fff', color: me ? '#fff' : '#2B2B2B', padding: '8px 12px', borderRadius: 16, boxShadow: 'var(--shadow)', display: 'flex', alignItems: 'center', gap: 10, minWidth: 150 }}>
        <button onClick={toggle} aria-label="播放" style={{ flex: '0 0 auto', width: 34, height: 34, borderRadius: '50%', border: 'none', background: me ? 'rgba(255,255,255,.25)' : '#E52521', color: me ? '#fff' : '#fff', fontSize: 15, display: 'grid', placeItems: 'center' }}>{playing ? '⏸' : '▶'}</button>
        <div className="voice-bar" onClick={seek} style={{ flex: 1, height: 6, background: me ? 'rgba(255,255,255,.3)' : 'rgba(0,0,0,.12)', borderRadius: 999, position: 'relative', cursor: 'pointer' }}>
          <div style={{ width: pct + '%', height: '100%', background: me ? '#fff' : '#E52521', borderRadius: 999 }} />
        </div>
        <span style={{ fontSize: 12, flex: '0 0 auto', opacity: .9 }}>{fmt(cur)}{dur ? '/' + fmt(dur) : ''}</span>
        <audio
          ref={audioRef}
          src={mediaUrl(m.content)}
          preload="metadata"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => { setPlaying(false); setCur(0) }}
          onTimeUpdate={() => setCur(audioRef.current?.currentTime || 0)}
          onLoadedMetadata={() => setDur(audioRef.current?.duration || m.duration || 0)}
        />
      </div>
    </div>
  )
}

function Bubble({ m, onLong, startPress, endPress, onRecall }: { m: Message; onLong: (x: number, y: number, y2?: number) => void; startPress: (id: string, e: any) => void; endPress: () => void; onRecall: () => void }) {
  const me = m.sender === 'me'
  if (m.recalled) return <div style={{ textAlign: 'center', color: '#aaa', fontSize: 12, margin: 6 }}>一条消息被撤回</div>
  if (m.type === 'nudge') return <div style={{ textAlign: 'center', margin: '6px 0' }}><span className="badge">{me ? '你' : 'TA'} 顶了一下 🧱</span></div>
  if (m.type === 'coin') return <div style={{ textAlign: 'center', margin: '6px 0' }}><span className="badge" style={{ background: '#fff7d6' }}>💰 {me ? '你' : 'TA'} 赠送了 10 金币</span></div>
  if (m.type === 'miss') return <div style={{ textAlign: 'center', margin: '6px 0' }}><span className="badge" style={{ background: '#FDE9EC', color: '#E52521' }}>💗 {me ? '你' : 'TA'} 想你了</span></div>
  if (m.type === 'voice') return <VoiceBubble m={m} me={me} />
  if (m.type === 'prop') return (
    <div style={{ display: 'flex', justifyContent: me ? 'flex-end' : 'flex-start', margin: '6px 0' }}>
      <div className="card" style={{ maxWidth: '80%', textAlign: 'center', background: 'linear-gradient(135deg,#FBD000,#E52521)', color: '#fff', border: 'none' }}>
        <div style={{ fontSize: 32 }}>{m.propName}</div>
        <div style={{ fontSize: 12, opacity: .9 }}>{me ? '你' : 'TA'} 送出了礼物</div>
      </div>
    </div>
  )
  // 文字/图片
  return (
    <div style={{ display: 'flex', justifyContent: me ? 'flex-end' : 'flex-start', margin: '6px 0' }}
      onContextMenu={e => { e.preventDefault(); const r = (e as any).currentTarget.getBoundingClientRect(); onLong(r.left, r.top) }}
      onTouchStart={e => startPress(m.id, e)} onTouchEnd={endPress} onMouseDown={e => startPress(m.id, e)} onMouseUp={endPress} onMouseLeave={endPress}>
      <div onDoubleClick={() => onRecall()} style={{ maxWidth: '78%', background: me ? '#E52521' : '#fff', color: me ? '#fff' : '#2B2B2B', padding: m.type === 'image' ? 4 : 10, borderRadius: 16, boxShadow: 'var(--shadow)', fontSize: 15, lineHeight: 1.4 }}>
        {m.type === 'image' ? <img src={mediaUrl(m.content)} style={{ width: 180, borderRadius: 12 }} alt="" /> : m.content}
      </div>
    </div>
  )
}

function exportPDF(msgs: Message[], profile: any) {
  const lines = msgs.map(m => {
    const who = m.sender === 'me' ? '我' : profile.partnerName
    const c = m.type === 'text' ? m.content : `[${m.type}]`
    return `${new Date(m.ts).toLocaleString()}  ${who}: ${c}`
  }).join('\n')
  const blob = new Blob([`蘑菇王国·双人冒险 聊天纪念册\n恋爱天数线索：${profile.inviteCode}\n\n` + lines], { type: 'text/plain' })
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = '聊天纪念册.txt'; a.click()
}
