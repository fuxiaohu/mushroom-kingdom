import { useMemo, useState } from 'react'
import { useStore, dateKey } from '../state/store'
import { sfx } from '../sound/sfx'
import { TopBar } from '../components/ui'
import { MushroomIcon, CoinIcon, WaterDrop, PillIcon, MoonIcon, FoodIcon, PlusIcon } from '../assets/icons'
import { burst } from '../components/CoinBurst'

type RType = 'water' | 'medicine' | 'sleep' | 'meal' | 'custom'
const TYPES: { key: RType; label: string; ico: JSX.Element; color: string }[] = [
  { key: 'water', label: '喝水', ico: <WaterDrop size={20} />, color: '#049CD8' },
  { key: 'medicine', label: '吃药', ico: <PillIcon size={20} />, color: '#E52521' },
  { key: 'sleep', label: '睡觉', ico: <MoonIcon size={20} />, color: '#6a4fb0' },
  { key: 'meal', label: '吃饭', ico: <FoodIcon size={20} />, color: '#FBD000' },
  { key: 'custom', label: '自定义', ico: <PlusIcon size={20} />, color: '#43B047' },
]
const TYPE_MAP: Record<string, { ico: JSX.Element; color: string; label: string }> = Object.fromEntries(
  TYPES.map(t => [t.key, { ico: t.ico, color: t.color, label: t.label }])
)

function Ring({ pct }: { pct: number }) {
  const r = 34, c = 2 * Math.PI * r
  return (
    <div className="ring-wrap" style={{ width: 88, height: 88 }}>
      <svg width="88" height="88">
        <circle cx="44" cy="44" r={r} stroke="#eee" strokeWidth="8" fill="none" />
        <circle cx="44" cy="44" r={r} stroke="#43B047" strokeWidth="8" fill="none" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - pct)} transform="rotate(-90 44 44)" />
      </svg>
      <div className="ring-center"><strong style={{ fontSize: 18 }}>{Math.round(pct * 100)}%</strong><div className="muted" style={{ fontSize: 11 }}>当天完成</div></div>
    </div>
  )
}

export default function Health() {
  const { state, addReminder, completeReminder, removeReminder } = useStore()
  const me = state.me?.phone
  const partner = state.profile.partnerPhone
  const bound = !!partner

  const [dayOffset, setDayOffset] = useState(0)
  const [sheet, setSheet] = useState<null | string>(null) // 待完成提醒 id
  const [addOpen, setAddOpen] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [newR, setNewR] = useState<{ title: string; type: RType; time: string; forPartner: boolean }>({ title: '', type: 'custom', time: '12:00', forPartner: false })

  const isMine = (r: { to: string }) => !me ? r.to === 'me' : (r.to === me || r.to === 'me')
  const mine = useMemo(() => state.reminders.filter(r => isMine(r)).sort((a, b) => a.time.localeCompare(b.time)), [state.reminders, me])
  const forPartner = useMemo(() => state.reminders.filter(r => r.to === partner && r.by === me).sort((a, b) => a.time.localeCompare(b.time)), [state.reminders, partner, me])

  const sel = dateKey(dayOffset)  // 当前所查看日期（本地 YYYY-MM-DD），完成状态按此日期区分
  const dateStr = new Date(Date.now() + dayOffset * 864e5).toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'short' })

  const done = mine.filter(r => r.history?.[sel]).length
  const pct = mine.length ? done / mine.length : 0

  const finishFromSheet = () => {
    if (!sheet) return
    const id = sheet
    completeReminder(id, false, sel)
    const btn = document.getElementById('finish-btn')
    const rect = btn?.getBoundingClientRect()
    if (rect) burst(rect.left + rect.width / 2, rect.top, 8)
    setSheet(null)
  }

  const showToast = (m: string) => { setToast(m); setTimeout(() => setToast(null), 2200) }

  return (
    <div className="page-nopad">
      <TopBar title="蘑菇屋管家" right={<CoinIcon size={20} />} />

      {/* 日期栏 */}
      <div className="row between" style={{ padding: '12px 16px' }}>
        <button className="btn sm ghost" onClick={() => { sfx.tap(); setDayOffset(d => d - 1) }}>←</button>
        <strong>{dateStr}</strong>
        <button className="btn sm ghost" onClick={() => { sfx.tap(); setDayOffset(d => d + 1) }}>→</button>
      </div>

      <div className="page">
        {/* 进度环 */}
        <div className="card row gap16" style={{ alignItems: 'center' }}>
          <Ring pct={pct} />
          <div className="col gap8" style={{ flex: 1 }}>
            <strong>今天也要照顾好自己哦</strong>
            <div className="row gap8">
              <span className="badge" style={{ background: '#E8F6E9', color: '#43B047' }}>已完成 {done}/{mine.length}</span>
              <button className="chip" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => { sfx.tap(); setAddOpen(true) }}>＋ 添加提醒</button>
            </div>
            {bound && (
              <button className="chip" style={{ padding: '4px 10px', fontSize: 12, alignSelf: 'flex-start', background: '#FDE9EC', color: '#E52521' }}
                onClick={() => { sfx.tap(); setNewR(x => ({ ...x, forPartner: true })); setAddOpen(true) }}>＋ 提醒 {state.profile.partnerName || 'TA'}</button>
            )}
          </div>
        </div>

        {/* 我的任务 */}
        <div className="muted" style={{ margin: '16px 0 8px', fontWeight: 700 }}>我的任务</div>
        {mine.length === 0 && <div className="card muted" style={{ textAlign: 'center', padding: 20 }}>还没有提醒，点上面的「＋ 添加提醒」加一条吧</div>}
        {mine.map(r => {
          const meta = TYPE_MAP[r.type] ?? TYPE_MAP.custom
          const entry = r.history?.[sel]
          const isDone = !!entry && !entry.skipped
          const isSkipped = !!entry?.skipped
          const handled = !!entry
          return (
            <div key={r.id} className="card row between" style={{ marginBottom: 10, padding: 14, opacity: handled ? .6 : 1 }}>
              <div className="row gap12">
                <span style={{ width: 40, height: 40, borderRadius: 12, background: meta.color + '22', display: 'grid', placeItems: 'center' }}>{meta.ico}</span>
                <div className="col">
                  <strong>{r.title}</strong>
                  <span className="muted">{r.time} · {r.repeat}{r.note ? ' · ' + r.note : ''}</span>
                </div>
              </div>
              <div className="row gap6" style={{ alignItems: 'center' }}>
                {handled
                  ? <span style={{ color: isSkipped ? '#9aa0a6' : '#43B047', fontWeight: 800, fontSize: 18 }}>{isSkipped ? '✓ 已跳过' : '✓ 已完成'}</span>
                  : <div className="row gap8">
                      <button id={'c-' + r.id} className="btn green sm" onClick={() => { sfx.tap(); completeReminder(r.id, false, sel); const b = document.getElementById('c-' + r.id); const rc = b?.getBoundingClientRect(); if (rc) burst(rc.left + rc.width / 2, rc.top, 8) }}>完成</button>
                      <button className="btn ghost sm" onClick={() => { sfx.tap(); completeReminder(r.id, true, sel) }}>跳过</button>
                    </div>}
                <button className="btn ghost sm" style={{ padding: '6px 8px' }} title="删除提醒"
                  onClick={() => { sfx.tap(); removeReminder(r.id) }}>🗑</button>
              </div>
            </div>
          )
        })}

        {/* 我提醒 TA 的 */}
        {forPartner.length > 0 && (
          <>
            <div className="muted" style={{ margin: '16px 0 8px', fontWeight: 700 }}>我提醒 {state.profile.partnerName || 'TA'} 的</div>
            {forPartner.map(r => {
              const meta = TYPE_MAP[r.type] ?? TYPE_MAP.custom
              const entry = r.history?.[sel]
              const isDone = !!entry && !entry.skipped
              const isSkipped = !!entry?.skipped
              const handled = !!entry
              return (
                <div key={r.id} className="card row between" style={{ marginBottom: 10, padding: 14, opacity: handled ? .6 : 1 }}>
                  <div className="row gap12">
                    <span style={{ width: 40, height: 40, borderRadius: 12, background: meta.color + '22', display: 'grid', placeItems: 'center' }}>{meta.ico}</span>
                    <div className="col">
                      <strong>{r.title}</strong>
                      <span className="muted">{r.time} · {r.repeat}</span>
                    </div>
                  </div>
                  <div className="row gap6" style={{ alignItems: 'center' }}>
                    <span style={{ color: handled ? (isSkipped ? '#9aa0a6' : '#43B047') : '#bbb', fontWeight: 800, fontSize: 13 }}>
                      {handled ? (isSkipped ? 'TA 已跳过' : 'TA 已完成') : '待完成'}
                    </span>
                    <button className="btn ghost sm" style={{ padding: '6px 8px' }} title="删除提醒"
                      onClick={() => { sfx.tap(); removeReminder(r.id) }}>🗑</button>
                  </div>
                </div>
              )
            })}
          </>
        )}

        {/* 统计 */}
        <div className="muted" style={{ margin: '8px 0', fontWeight: 700 }}>本周概览</div>
        <div className="card row gap8" style={{ alignItems: 'flex-end', height: 120 }}>
          {[3, 5, 4, 5, 2, 4, 5].map((v, i) => (
            <div key={i} className="col" style={{ flex: 1, alignItems: 'center', gap: 4 }}>
              <div style={{ width: '60%', background: '#43B047', borderRadius: 6, height: v * 16 }} />
              <span className="muted" style={{ fontSize: 11 }}>{['一', '二', '三', '四', '五', '六', '日'][i]}</span>
            </div>
          ))}
        </div>

        <div className="card" style={{ marginTop: 12 }}>
          <div className="row gap8"><MushroomIcon size={22} /><strong>成就</strong></div>
          <div className="row gap8" style={{ marginTop: 10, flexWrap: 'wrap' }}>
            <span className="badge" style={{ background: '#E8F6E9', color: '#43B047' }}>💧 喝水达人</span>
            <span className="badge" style={{ background: '#E3F3FB', color: '#049CD8' }}>⏰ 作息规律</span>
            <span className="badge" style={{ background: '#FDE9EC', color: '#E52521' }}>🤝 贴心管家</span>
          </div>
        </div>
      </div>

      {/* 完成弹窗（Toad 风格） */}
      {sheet && (
        <div className="overlay" onClick={() => setSheet(null)}>
          <div className="sheet" onClick={e => e.stopPropagation()} style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 48 }}>🍄</div>
            <h3 style={{ margin: '8px 0' }}>蘑菇人提醒你～</h3>
            <p className="muted">完成可获得 10 金币！</p>
            <button id="finish-btn" className="btn green block" style={{ marginTop: 12 }} onClick={finishFromSheet}>完成 +10🪙</button>
            <div className="row gap8" style={{ marginTop: 8 }}>
              <button className="btn ghost" style={{ flex: 1 }} onClick={() => { sfx.tap(); setSheet(null) }}>10分钟后</button>
              <button className="btn ghost" style={{ flex: 1 }} onClick={() => { sfx.tap(); completeReminder(sheet, true, sel); setSheet(null) }}>跳过（无奖励）</button>
            </div>
          </div>
        </div>
      )}

      {/* 新增提醒 */}
      {addOpen && (
        <div className="overlay" onClick={() => setAddOpen(false)}>
          <div className="sheet" onClick={e => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 12px' }}>添加提醒</h3>
            <div className="row gap8" style={{ marginBottom: 10 }}>
              {TYPES.map(t => (
                <button key={t.key} className={'chip' + (newR.type === t.key ? ' on' : '')} onClick={() => { sfx.tap(); setNewR({ ...newR, type: t.key }) }}>{t.ico}{t.label}</button>
              ))}
            </div>
            <input value={newR.title} onChange={e => setNewR({ ...newR, title: e.target.value })} placeholder="提醒内容，例如：记得吃午饭"
              style={{ width: '100%', border: '2px solid #EDEDED', borderRadius: 12, padding: '10px 14px', fontSize: 15, outline: 'none', marginBottom: 10 }} />
            <input type="time" value={newR.time} onChange={e => setNewR({ ...newR, time: e.target.value })}
              style={{ width: '100%', border: '2px solid #EDEDED', borderRadius: 12, padding: '10px 14px', fontSize: 15, marginBottom: 10 }} />
            {bound && (
              <div className="row gap8" style={{ marginBottom: 12 }}>
                <button className={'chip' + (!newR.forPartner ? ' on' : '')} style={{ flex: 1 }} onClick={() => setNewR({ ...newR, forPartner: false })}>提醒我自己</button>
                <button className={'chip' + (newR.forPartner ? ' on' : '')} style={{ flex: 1 }} onClick={() => setNewR({ ...newR, forPartner: true })}>提醒 {state.profile.partnerName || 'TA'}</button>
              </div>
            )}
            <button className="btn block" onClick={() => {
              if (!newR.title.trim()) { showToast('请填写提醒内容'); return }
              const res = addReminder({ ...newR, repeat: '每天' })
              sfx.ding(); showToast(res.msg)
              if (res.ok) setAddOpen(false)
            }}>确认添加</button>
          </div>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}
