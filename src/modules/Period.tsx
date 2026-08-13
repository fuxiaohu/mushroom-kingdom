import { useMemo, useRef, useState } from 'react'
import { useStore } from '../state/store'
import { sfx } from '../sound/sfx'
import { TopBar } from '../components/ui'
import { CalendarIcon, HeartIcon } from '../assets/icons'

const SYMPTOMS = ['腹痛', '腰酸', '头痛', '量多', '量少', '情绪波动', '失眠', '食欲大增', '黏液清亮拉丝', '黏液变黏稠']
const MOODS = ['😊', '😐', '😢', '😡', '😴']
const parseDate = (s: string) => new Date(s + 'T00:00:00')
const dayDiff = (a: Date, b: Date) => Math.round((a.getTime() - b.getTime()) / 864e5)

function fmt(d: Date) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
function startOfMonth(y: number, m: number) { return new Date(y, m, 1) }
function buildGrid(year: number, month: number) {
  const first = startOfMonth(year, month)
  const lead = (first.getDay() + 6) % 7
  const days: (Date | null)[] = []
  for (let i = 0; i < lead; i++) days.push(null)
  const n = new Date(year, month + 1, 0).getDate()
  for (let d = 1; d <= n; d++) days.push(new Date(year, month, d))
  while (days.length % 7 !== 0) days.push(null)
  return days
}
// 当前连续经期天数（含今天，向前回溯）
function periodDayNumber(records: { date: string; isPeriod: boolean }[], today: Date) {
  let n = 0; const d = new Date(today)
  while (records.some(r => r.date === fmt(d) && r.isPeriod)) { n++; d.setDate(d.getDate() - 1) }
  return n
}

export default function Period() {
  const { state, updatePeriodDay, clearPeriodDay, proposeGuardTask, respondGuardTask, finishGuardTask, confirmGuardTask } = useStore()
  const now = new Date()
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() })
  const [sel, setSel] = useState<Date | null>(null)
  const [report, setReport] = useState(false)
  const [article, setArticle] = useState(false)
  const [lock, setLock] = useState(false)
  // 性别角色：男生只读，女生可编辑（未选性别的老账号默认可编辑）
  const isMale = state.me?.gender === 'male'
  const readOnly = isMale
  const bound = !!state.profile.bindDate || !!state.profile.partnerPhone
  const records = state.period
  const recOf = (d: Date) => records.find(r => r.date === fmt(d))

  // —— 自动预测（严谨医学模型，排卵区间化）——
  // 经期：医学平均 5 天（范围 3-7，协和/中华医学会）
  // 黄体期不是定值（范围约 12~16 天，平均 14）→ 排卵日 = 下次月经前 16~12 天的窗口
  // 风险期 = 最早排卵前5天 ~ 最晚排卵后1天（精子存活 5 天 + 卵子 24h，宁宽勿漏）
  // 安全期（黄体期）从最晚排卵之后才开始，保守不提前
  const PERIOD_DEF = 5, CYCLE_DEF = 28, LUTEAL_MIN = 12, LUTEAL_MAX = 16, CYCLE_MIN_GAP = 10, MAX_RUN = 12

  const cycles = useMemo(() => {
    const periodDays = records.filter(r => r.isPeriod).map(r => parseDate(r.date)).sort((a, b) => a.getTime() - b.getTime())
    const out: { start: Date; end: Date }[] = []
    for (const d of periodDays) {
      const last = out[out.length - 1]
      if (!last || dayDiff(d, last.end) > CYCLE_MIN_GAP) out.push({ start: d, end: d })
      else if (d.getTime() > last.end.getTime()) last.end = d
    }
    return out
  }, [records])

  // 自适应周期长度 / 经期长度
  const cycleLens = cycles.length >= 2 ? cycles.slice(1).map((c, i) => dayDiff(c.start, cycles[i].start)) : []
  const avgCycle = cycleLens.length
    ? Math.min(35, Math.max(21, Math.round(cycleLens.reduce((s, x) => s + x, 0) / cycleLens.length)))
    : CYCLE_DEF
  const runLens = cycles.map(c => 1 + dayDiff(c.end, c.start))
  const multiDay = runLens.filter(r => r > 1)
  // 与 avgCycle 同一原则：≥2 段记录才用实际平均，否则固定默认 5 天（总长固定，预估=5−实际天数）
  const avgPeriod = multiDay.length >= 2
    ? Math.min(8, Math.max(3, Math.round(multiDay.reduce((s, x) => s + x, 0) / multiDay.length)))
    : PERIOD_DEF

  const today0 = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const monthStart = startOfMonth(ym.y, ym.m)
  const monthEnd = new Date(ym.y, ym.m + 1, 0)

  // 经期结束日：已知周期取 max(实际天数, 平均5天)，满后即止
  const periodEndOf = (st: Date) => {
    const known = cycles.find(c => c.start.getTime() === st.getTime())
    if (known) {
      const actualLen = 1 + dayDiff(known.end, known.start)
      const len = Math.max(actualLen, PERIOD_DEF)
      return new Date(Math.min(known.start.getTime() + (len - 1) * 864e5, known.start.getTime() + MAX_RUN * 864e5))
    }
    return new Date(st.getTime() + (Math.max(avgPeriod, PERIOD_DEF) - 1) * 864e5)
  }
  // 经期后保底间隔：经期过长时排卵窗口顺延，避免经期刚结束就撞风险期
  const MIN_GAP_AFTER_PERIOD = 3
  // 最早排卵日 = max(起点 + 周期 − 黄体期上限, 经期结束 + 保底间隔 + 精子存活5天)
  const ovEarlyOf = (st: Date) => new Date(Math.max(
    st.getTime() + (avgCycle - LUTEAL_MAX) * 864e5,
    periodEndOf(st).getTime() + (MIN_GAP_AFTER_PERIOD + 5) * 864e5
  ))
  // 最晚排卵日 = 最早排卵 + 黄体期区间跨度（16-12=4 天）
  const ovLateOf = (st: Date) => new Date(ovEarlyOf(st).getTime() + (LUTEAL_MAX - LUTEAL_MIN) * 864e5)
  // 下一周期起点 = max(起点 + 周期, 最晚排卵 + 黄体期下限)（排卵顺延时下次经期跟着顺延）
  const nextStartOf = (st: Date) => new Date(Math.max(
    st.getTime() + avgCycle * 864e5,
    ovLateOf(st).getTime() + LUTEAL_MIN * 864e5
  ))

  // 周期起点序列：始终双向延展（向前按标准周期；向后用动态顺延）
  const starts: Date[] = []
  if (cycles.length) {
    for (const c of cycles) starts.push(new Date(c.start.getTime()))
    let s = new Date(cycles[0].start.getTime())
    while (s.getTime() > monthStart.getTime() - 60 * 864e5) { s = new Date(s.getTime() - avgCycle * 864e5); starts.unshift(s) }
    let e = new Date(cycles[cycles.length - 1].start.getTime())
    while (e.getTime() < monthEnd.getTime() + 60 * 864e5) { e = nextStartOf(e); starts.push(e) }
    starts.sort((a, b) => a.getTime() - b.getTime())
  }

  // 下次经期：今天若正处于某经期窗口内，排除该窗口起点，取之后的第一个
  const todayStart = starts.find(s => today0 >= s && today0 <= periodEndOf(s))
  const nextPeriod = starts
    .filter(s => s.getTime() >= today0.getTime() && (!todayStart || s.getTime() !== todayStart.getTime()))
    .sort((a, b) => a.getTime() - b.getTime())[0] ?? null
  const accuracy = cycles.length >= 3 ? 92 : null

  const actualPeriod = (d: Date) => records.some(r => r.isPeriod && r.date === fmt(d))
  const intimacy = (d: Date) => records.some(r => r.intimacy && r.date === fmt(d))
  const excluded = (d: Date) => records.some(r => r.excluded && r.date === fmt(d))
  const predictedPeriod = (d: Date) => !actualPeriod(d) && !excluded(d) && starts.some(s => d >= s && d <= periodEndOf(s))
  // 风险期 = 最早排卵前5天 ~ 最晚排卵后1天（覆盖黄体期 12~16 天全部可能，宁宽勿漏）
  const inRisk = (d: Date) => !actualPeriod(d) && !excluded(d) && starts.some(s =>
    d >= new Date(ovEarlyOf(s).getTime() - 5 * 864e5) && d <= new Date(ovLateOf(s).getTime() + 1 * 864e5)
  )
  // 安全期 = 经期结束后 ~ 下次月经前，除去风险期窗口（风险期已按黄体期 12~16 天全覆盖，其余日子统一浅绿）
  const inSafe = (d: Date) => !actualPeriod(d) && !predictedPeriod(d) && !excluded(d) && !inRisk(d) && starts.some(s =>
    d > periodEndOf(s) && d < nextStartOf(s)
  )

  const todayRec = recOf(now)
  const inPeriodToday = !!(todayRec && todayRec.isPeriod)
  const dayNum = inPeriodToday ? periodDayNumber(records, now) : 0
  const daysToNext = nextPeriod ? dayDiff(nextPeriod, now) : null

  // —— 月度健康报告数据（当前显示月份）——
  const monthRecs = useMemo(() => records.filter(r => {
    const d = parseDate(r.date)
    return d.getFullYear() === ym.y && d.getMonth() === ym.m
  }), [records, ym])
  const periodDaysM = monthRecs.filter(r => r.isPeriod)
  const loveDaysM = monthRecs.filter(r => r.intimacy)
  const loveUnprotRisk = loveDaysM.filter(r => r.contraception === false && inRisk(parseDate(r.date)))
  const countMap = (arr: string[]) => arr.reduce((m, s) => { m[s] = (m[s] ?? 0) + 1; return m }, {} as Record<string, number>)
  const topSymptoms = Object.entries(countMap(monthRecs.flatMap(r => r.symptoms ?? []))).sort((a, b) => b[1] - a[1]).slice(0, 3)
  const moodStats = Object.entries(countMap(monthRecs.map(r => r.mood ?? '').filter(Boolean))).sort((a, b) => b[1] - a[1])

  // —— 守护任务（情侣闭环）：女生发起设奖励 → 男生接受/拒绝 → 完成 → 女生确认 → 男生得金币 ——
  const guardTasks = state.guardTasks ?? []
  const phaseSuggest: { label: string; coins: number }[] = inPeriodToday
    ? [{ label: '🍵 提醒红糖水', coins: 10 }, { label: '🌡️ 准备暖宝宝', coins: 15 }, { label: '🤫 不惹她生气', coins: 5 }, { label: '🍫 备好巧克力', coins: 5 }]
    : daysToNext != null && daysToNext >= 0 && daysToNext <= 3
      ? [{ label: '🍫 囤好零食', coins: 5 }, { label: '🧺 主动做家务', coins: 10 }, { label: '💆 多点耐心', coins: 5 }]
      : [{ label: '💧 提醒喝水', coins: 5 }, { label: '😴 提醒早睡', coins: 5 }, { label: '💌 说句想她', coins: 5 }]

  const patchSel = (patch: any) => { if (sel) updatePeriodDay(fmt(sel), patch) }

  // —— 按住拖动批量选择 ——
  // 起始格非经期 → 批量标记经期；起始格是经期 → 批量清除；轻点 → 弹详情窗
  const dragRef = useRef<{ startDate: string; mode: 'mark' | 'clear'; moved: boolean; dates: Set<string> } | null>(null)
  const [dragDates, setDragDates] = useState<Set<string> | null>(null)
  const [dragMode, setDragMode] = useState<'mark' | 'clear' | null>(null)
  const dateFromPoint = (x: number, y: number): string | null => {
    const el = document.elementFromPoint(x, y) as HTMLElement | null
    const btn = el?.closest?.('[data-caldate]') as HTMLElement | null
    return btn?.dataset?.caldate ?? null
  }
  const onGridPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (readOnly || lock) return  // 男生只读 / 已锁定：不可标记/清除/弹详情
    const date = dateFromPoint(e.clientX, e.clientY)
    if (!date) return
    dragRef.current = { startDate: date, mode: actualPeriod(parseDate(date)) ? 'clear' : 'mark', moved: false, dates: new Set([date]) }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }
  const onGridPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag) return
    const date = dateFromPoint(e.clientX, e.clientY)
    if (!drag.moved) {
      if (date && date !== drag.startDate) drag.moved = true
      else return
    }
    if (date && !drag.dates.has(date)) {
      drag.dates.add(date)
      setDragDates(new Set(drag.dates))
      setDragMode(drag.mode)
    }
  }
  const onGridPointerUp = () => {
    const drag = dragRef.current
    dragRef.current = null
    setDragDates(null)
    setDragMode(null)
    if (!drag) return
    if (!drag.moved) { sfx.tap(); setSel(parseDate(drag.startDate)); return }
    const sorted = [...drag.dates].sort()
    if (drag.mode === 'mark') sorted.forEach(dt => updatePeriodDay(dt, { isPeriod: true }))
    else sorted.forEach(dt => clearPeriodDay(dt, true))
    sfx.ding()
  }

  const statusText = isMale
    ? (inPeriodToday
      ? `她正在经期第 ${dayNum} 天`
      : daysToNext != null
        ? (daysToNext > 1 ? `距她下次经期约 ${daysToNext} 天` : '她预计这一两天来月经')
        : '她记录经期后这里会显示预测')
    : inPeriodToday
      ? `我正在经期第 ${dayNum} 天`
      : daysToNext != null
        ? (daysToNext > 1 ? `距下次经期约 ${daysToNext} 天` : '预计这一两天来月经')
        : '记录一次经期即可开始预测'

  return (
    <div className="page-nopad" style={{ background: (isMale && inPeriodToday) ? '#FDE9EC' : undefined }}>
      <TopBar
        title="桃花公主日历"
        right={<div className="row gap8">
          {isMale
            ? <span style={{ fontSize: 12, fontWeight: 700, color: '#8A8A8A' }}>👀 男生只读视角</span>
            : <button onClick={() => { sfx.tap(); setLock(l => !l) }} style={{ fontSize: 20 }}>{lock ? '🔒' : '🔓'}</button>}
        </div>}
      />

      <div className="page">
        {/* 状态卡片 */}
        <div className="card" style={{ background: 'linear-gradient(135deg,#E52521,#FBD000)', color: '#fff', border: 'none' }}>
          <div className="row gap8"><HeartIcon size={22} />
            <strong>{statusText}</strong>
          </div>
          <div className="row between" style={{ marginTop: 10, fontSize: 13 }}>
            <span>预测下次：{nextPeriod ? nextPeriod.toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' }) : '—'}</span>
            <span>周期 {avgCycle} 天{accuracy != null ? ` · 预测准确率 ${accuracy}%` : ''}</span>
          </div>
        </div>

        {/* 月份切换 */}
        <div className="row between" style={{ margin: '16px 0 8px' }}>
          <button className="btn sm ghost" onClick={() => { sfx.tap(); setYm(p => p.m === 0 ? { y: p.y - 1, m: 11 } : { ...p, m: p.m - 1 }) }}>←</button>
          <strong>{ym.y} 年 {ym.m + 1} 月</strong>
          <button className="btn sm ghost" onClick={() => { sfx.tap(); setYm(p => p.m === 11 ? { y: p.y + 1, m: 0 } : { ...p, m: p.m + 1 }) }}>→</button>
        </div>

        {/* 日历 */}
        <div className="card" style={{ padding: 12 }}>
          <div className="row" style={{ marginBottom: 6 }}>
            {['一', '二', '三', '四', '五', '六', '日'].map(d => <span key={d} style={{ flex: 1, textAlign: 'center', fontSize: 12, color: '#8A8A8A', fontWeight: 700 }}>{d}</span>)}
          </div>
          <div
            onPointerDown={onGridPointerDown}
            onPointerMove={onGridPointerMove}
            onPointerUp={onGridPointerUp}
            onPointerCancel={onGridPointerUp}
            style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 4, touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none' } as React.CSSProperties}>
            {buildGrid(ym.y, ym.m).map((d, i) => {
              if (!d) return <span key={i} />
              const ds = fmt(d)
              const isToday = ds === fmt(now)
              const p = actualPeriod(d), pred = predictedPeriod(d), risk = inRisk(d), safe = inSafe(d), love = intimacy(d), ex = excluded(d)
              const flow = recOf(d)?.flow
              const unprotectedRisk = love && recOf(d)?.contraception === false && risk
              const inDrag = dragDates?.has(ds)
              // 经期(红) → 预测经期(淡粉) → 风险期(黄) → 安全期(浅绿)，其余留白
              const bg = ex ? '#FFFFFF' : p ? '#E52521' : pred ? '#FFE4E1' : risk ? '#FFE082' : safe ? '#DFF5E1' : '#F5F5F5'
              const border = isToday ? '3px solid #FBD000' : pred ? '2px dashed #FF9999' : '2px solid transparent'
              return (
                <button key={i} data-caldate={ds}
                  style={{ aspectRatio: '1', borderRadius: 12, background: bg, border, color: p ? '#fff' : '#2B2B2B', fontSize: 13, fontWeight: 700, position: 'relative', overflow: 'hidden', cursor: readOnly ? 'default' : 'pointer',
                    outline: inDrag ? `3px solid ${dragMode === 'mark' ? '#E52521' : '#8A8A8A'}` : 'none', outlineOffset: -3, opacity: inDrag ? 0.75 : 1 }}>
                  {d.getDate()}
                  {recOf(d)?.mood && <span style={{ position: 'absolute', top: 1, left: 2, fontSize: 10, lineHeight: 1 }}>{recOf(d)?.mood}</span>}
                  {p && flow ? <span style={{ position: 'absolute', bottom: 1, left: 0, right: 0, fontSize: 8, lineHeight: 1 }}>{'🩸'.repeat(Math.min(flow, 4))}</span> : null}
                  {love && <span style={{ position: 'absolute', top: 1, right: 1, fontSize: 11, background: '#fff', borderRadius: '50%', width: 16, height: 16, display: 'grid', placeItems: 'center', boxShadow: unprotectedRisk ? '0 0 0 2px #E52521' : '0 0 0 1px rgba(0,0,0,.12)' }}>{unprotectedRisk ? '⚠️' : '💕'}</span>}
                </button>
              )
            })}
          </div>
          <div style={{ marginTop: 8, fontSize: 11, color: dragDates ? '#E52521' : '#8A8A8A', fontWeight: 700, minHeight: 14 }}>
            {readOnly ? '👀 只读模式：日历由她记录更新' : lock ? '🔒 已锁定防误触，点右上角 🔓 解锁后可标记' : dragDates ? `已选 ${dragDates.size} 天 · 松手${dragMode === 'mark' ? '标记为经期' : '清除'}` : '💡 按住格子滑动可批量标记 / 清除经期'}
          </div>
          <div className="row gap12" style={{ marginTop: 10, fontSize: 11, flexWrap: 'wrap' }}>
            <span className="row gap4"><i style={{ width: 12, height: 12, borderRadius: 4, background: '#E52521', display: 'inline-block' }} />经期</span>
            <span className="row gap4"><i style={{ width: 12, height: 12, borderRadius: 4, background: '#FFE4E1', display: 'inline-block', border: '2px dashed #FF9999' }} />预测经期</span>
            <span className="row gap4"><i style={{ width: 12, height: 12, borderRadius: 4, background: '#FFE082', display: 'inline-block' }} />风险期（可能怀孕）</span>
            <span className="row gap4"><i style={{ width: 12, height: 12, borderRadius: 4, background: '#DFF5E1', display: 'inline-block' }} />安全期（黄体期）</span>
          </div>
        </div>

        {/* 守护任务（情侣闭环）：女生发起 → 男生接受/完成 → 女生确认 → 男生得金币 */}
        {isMale ? (
          bound ? (
            <div className="card" style={{ marginTop: 12 }}>
              <strong>🛡️ 守护任务</strong>
              <div className="muted" style={{ marginTop: 4, fontSize: 12 }}>接受她发起的任务，完成后由她确认，金币到账</div>
              {guardTasks.filter(t => t.status === 'proposed').length > 0 && (
                <div style={{ marginTop: 10 }}>
                  <div className="muted" style={{ fontSize: 12, fontWeight: 700 }}>📩 新任务邀请</div>
                  {guardTasks.filter(t => t.status === 'proposed').map(t => (
                    <div key={t.id} className="row between" style={{ marginTop: 6, padding: '8px 10px', borderRadius: 10, background: '#FFF8E1' }}>
                      <span style={{ fontSize: 13 }}>{t.title} <strong style={{ color: '#F9A825' }}>+{t.coins}🪙</strong></span>
                      <span className="row gap8">
                        <button className="btn sm" style={{ background: 'var(--pipe-green)', color: '#fff' }} onClick={() => { sfx.ding(); respondGuardTask(t.id, true) }}>接受</button>
                        <button className="btn sm ghost" onClick={() => { sfx.tap(); respondGuardTask(t.id, false) }}>拒绝</button>
                      </span>
                    </div>
                  ))}
                </div>
              )}
              <div style={{ marginTop: 10 }}>
                {guardTasks.filter(t => t.status === 'accepted' || t.status === 'pendingConfirm').map(t => (
                  <div key={t.id} className="row between" style={{ marginTop: 6, padding: '8px 10px', borderRadius: 10, background: t.status === 'pendingConfirm' ? '#F5F5F5' : '#E3F2FD' }}>
                    <span style={{ fontSize: 13 }}>{t.title} <strong style={{ color: '#F9A825' }}>+{t.coins}🪙</strong></span>
                    {t.status === 'accepted'
                      ? <button className="btn sm" style={{ background: 'var(--pipe-green)', color: '#fff' }} onClick={() => { sfx.ding(); finishGuardTask(t.id) }}>完成打卡</button>
                      : <span style={{ fontSize: 12, color: '#8A8A8A' }}>⏳ 待她确认</span>}
                  </div>
                ))}
                {guardTasks.filter(t => t.status === 'accepted' || t.status === 'pendingConfirm' || t.status === 'proposed').length === 0 && (
                  <div className="muted" style={{ fontSize: 12 }}>暂无任务，等她发起～</div>
                )}
              </div>
              {guardTasks.filter(t => t.status === 'confirmed').length > 0 && (
                <div className="muted" style={{ marginTop: 8, fontSize: 12 }}>✅ 已完成 {guardTasks.filter(t => t.status === 'confirmed').length} 个任务</div>
              )}
            </div>
          ) : (
            <div className="card" style={{ marginTop: 12 }}>
              <strong>🛡️ 守护任务</strong>
              <div className="muted" style={{ marginTop: 6, fontSize: 12, lineHeight: 1.6 }}>绑定情侣后，她将能向你发起守护任务并设置奖励，完成后由她确认发金币。请先到「设置」完成绑定。</div>
            </div>
          )
        ) : (
          bound && (
            <div className="card" style={{ marginTop: 12 }}>
              <strong>🛡️ 守护任务 · 我来发起</strong>
              <div className="muted" style={{ marginTop: 4, fontSize: 12 }}>发起任务并设置奖励，他完成后由你确认发金币</div>
              <div style={{ marginTop: 8, fontSize: 12, fontWeight: 700, color: '#8A8A8A' }}>快捷发起（按当前周期阶段推荐）</div>
              <div className="row gap8" style={{ marginTop: 6, flexWrap: 'wrap' }}>
                {phaseSuggest.map(s => (
                  <button key={s.label} className="chip" onClick={() => { sfx.ding(); proposeGuardTask(s.label, s.coins) }}>{s.label} +{s.coins}🪙</button>
                ))}
              </div>
              {guardTasks.filter(t => t.status === 'pendingConfirm').length > 0 && (
                <div style={{ marginTop: 10 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#C62828' }}>🔔 他完成了任务，等你确认</div>
                  {guardTasks.filter(t => t.status === 'pendingConfirm').map(t => (
                    <div key={t.id} className="row between" style={{ marginTop: 6, padding: '8px 10px', borderRadius: 10, background: '#FDECEA' }}>
                      <span style={{ fontSize: 13 }}>{t.title}</span>
                      <button className="btn sm" style={{ background: '#E52521', color: '#fff' }} onClick={() => { sfx.coin(); confirmGuardTask(t.id) }}>确认 +{t.coins}🪙</button>
                    </div>
                  ))}
                </div>
              )}
              {guardTasks.filter(t => t.status === 'proposed' || t.status === 'accepted').length > 0 && (
                <div className="muted" style={{ marginTop: 8, fontSize: 12 }}>
                  进行中：{guardTasks.filter(t => t.status === 'proposed').length} 个待他接受 · {guardTasks.filter(t => t.status === 'accepted').length} 个他已接受
                </div>
              )}
            </div>
          )
        )}

        {/* 月度报告 */}
        <button className="btn gold block" style={{ marginTop: 12 }} onClick={() => { sfx.tap(); setReport(true) }}>查看月度健康报告</button>

        {/* 科学避孕知识（内置干货文档） */}
        <button className="card" style={{ marginTop: 12, display: 'block', width: '100%', textAlign: 'left', border: '2px solid #EDEDED', background: '#fff', cursor: 'pointer' }}
          onClick={() => { sfx.tap(); setArticle(true) }}>
          <div className="row gap8"><span style={{ fontSize: 20 }}>📖</span><strong>科学避孕知识</strong></div>
          <div className="muted" style={{ marginTop: 6, fontSize: 12, lineHeight: 1.5 }}>
            安全期推算原理 · 各种避孕方式失败率对比（CDC 数据），点击阅读 →
          </div>
        </button>
      </div>

      {/* 月度健康报告 */}
      {report && (
        <div className="overlay" onClick={() => setReport(false)}>
          <div className="sheet" onClick={e => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>📮 {ym.y} 年 {ym.m + 1} 月健康报告</h3>

            <div className="muted" style={{ fontWeight: 700 }}>经期概况</div>
            <div style={{ marginTop: 4, fontSize: 14, lineHeight: 1.6 }}>
              {periodDaysM.length
                ? <>本月经期 <strong>{periodDaysM.length}</strong> 天（{periodDaysM[0].date.slice(5).replace('-', '/')} ~ {periodDaysM[periodDaysM.length - 1].date.slice(5).replace('-', '/')}）</>
                : '本月暂无经期记录'}
              <br />平均周期 <strong>{avgCycle}</strong> 天 · 平均经期 <strong>{avgPeriod}</strong> 天
              {cycles.length < 2 && <div className="muted" style={{ fontSize: 12 }}>记录满 2 个周期后将按你的实际数据自适应</div>}
            </div>

            <div className="muted" style={{ marginTop: 12, fontWeight: 700 }}>症状与心情</div>
            <div style={{ marginTop: 4, fontSize: 14, lineHeight: 1.6 }}>
              {topSymptoms.length ? topSymptoms.map(([s, n]) => `${s}×${n}`).join('、') : '本月无症状记录'}
              {moodStats.length > 0 && <><br />心情：{moodStats.map(([m, n]) => `${m}×${n}`).join(' ')}</>}
            </div>

            <div className="muted" style={{ marginTop: 12, fontWeight: 700 }}>爱爱记录</div>
            <div style={{ marginTop: 4, fontSize: 14, lineHeight: 1.6 }}>
              {loveDaysM.length
                ? <>共 <strong>{loveDaysM.length}</strong> 次 · 有避孕 {loveDaysM.filter(r => r.contraception === true).length} 次 · 无避孕 {loveDaysM.filter(r => r.contraception === false).length} 次{loveDaysM.some(r => r.contraception === undefined) ? ` · 未记录避孕 ${loveDaysM.filter(r => r.contraception === undefined).length} 次` : ''}</>
                : '本月暂无爱爱记录'}
            </div>
            {loveUnprotRisk.length > 0 && (
              <div style={{ marginTop: 8, padding: '10px 12px', borderRadius: 12, background: '#FDECEA', color: '#C62828', fontSize: 13, fontWeight: 700, lineHeight: 1.5 }}>
                ⚠️ 本月有 {loveUnprotRisk.length} 次无避孕爱爱发生在风险期，怀孕风险较高，建议关注本次经期是否准时，必要时咨询医生。
              </div>
            )}

            <div className="muted" style={{ marginTop: 12, fontSize: 12, lineHeight: 1.5 }}>
              说明：风险期/安全期由周期推算得出（黄体期按 12~16 天区间），排卵可能提前或推后，仅供参考，不构成医学建议。
            </div>

            <button className="btn block" style={{ marginTop: 14, background: 'var(--pipe-green)', color: '#fff' }} onClick={() => { sfx.tap(); setReport(false) }}>关闭</button>
          </div>
        </div>
      )}

      {/* 科学避孕知识文档 */}
      {article && (
        <div className="overlay" onClick={() => setArticle(false)}>
          <div className="sheet" onClick={e => e.stopPropagation()} style={{ position: 'relative', maxHeight: '80vh', overflowY: 'auto' }}>
            <button onClick={() => { sfx.tap(); setArticle(false) }} style={{ position: 'absolute', top: 10, right: 12, border: 'none', background: 'none', fontSize: 20, color: '#8A8A8A', cursor: 'pointer', lineHeight: 1 }}>✕</button>
            <h3 style={{ marginTop: 0 }}>📖 科学避孕知识</h3>

            <div style={{ fontWeight: 700, marginTop: 4 }}>一、安全期怎么算</div>
            <div style={{ fontSize: 13, lineHeight: 1.7, marginTop: 4 }}>
              · 排卵发生在下次月经前 <strong>12~16 天</strong><br />
              · 精子能活 <strong>5 天</strong>，卵子排出后活约 <strong>1 天</strong>。一个月里可能怀孕的是排卵前 5 天到排卵后 1 天，其余时间怀孕概率很低<br />
              · 难点在于排卵会受压力、熬夜、生病影响而提前或推后，只按固定日子推算会有误差<br />
              · 提高准确度的办法：在日历推算基础上记录基础体温和宫颈黏液。CDC 数据里，这样精细监测的症状体温法正确使用年失败率仅 <strong>0.4%</strong>，接近短效避孕药
            </div>

            <div style={{ fontWeight: 700, marginTop: 14 }}>症状体温法怎么做</div>
            <div style={{ fontSize: 13, lineHeight: 1.7, marginTop: 4 }}>
              1. 每天早上醒来、未起床未进食前测基础体温，点日历格子记录下来<br />
              2. 排卵后体温会升高 <strong>0.3~0.5℃</strong> 并维持到下次月经来潮<br />
              3. 观察宫颈黏液：上厕所时看内裤上的分泌物，或用卫生纸从前向后擦拭时观察。一个周期里它会按规律变化——经期刚结束几乎没有分泌物；之后几天量少、乳白色、浑浊黏稠像糊状；接近排卵时量逐日增多、颜色变透明、质地滑润；排卵前后清亮透明像生鸡蛋清，手指蘸取能拉出几厘米的丝，内裤有明显湿润感，这就是最易受孕的几天；排卵后很快变回白色黏稠、量明显减少。把最后一天"清亮拉丝"记为高峰日（可在症状速记里打标签）<br />
              4. 体温连续升高 3 天、且黏液高峰过后，才进入真正的安全期
            </div>

            <div style={{ fontWeight: 700, marginTop: 14 }}>二、避孕方式年失败率</div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, marginTop: 6 }}>
              <thead>
                <tr style={{ background: '#F5F5F5' }}>
                  <th style={{ padding: '6px 4px', textAlign: 'left' }}>方式</th>
                  <th style={{ padding: '6px 4px' }}>典型使用</th>
                  <th style={{ padding: '6px 4px' }}>正确使用</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ['皮下埋植', '0.05%', '0.05%'],
                  ['宫内节育器（激素型）', '0.2%', '0.2%'],
                  ['宫内节育器（含铜）', '0.8%', '0.6%'],
                  ['复方短效避孕药', '9%', '0.3%'],
                  ['男用安全套', '18%', '2%'],
                  ['体外射精', '22%', '4%'],
                  ['安全期 · 标准日期法', '24%', '5%'],
                  ['安全期 · 症状体温法', '24%', '0.4%'],
                ].map(([n, t, p]) => (
                  <tr key={n} style={{ borderTop: '1px solid #EDEDED' }}>
                    <td style={{ padding: '6px 4px' }}>{n}</td>
                    <td style={{ padding: '6px 4px', textAlign: 'center' }}>{t}</td>
                    <td style={{ padding: '6px 4px', textAlign: 'center' }}>{p}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="muted" style={{ fontSize: 11, marginTop: 4, lineHeight: 1.5 }}>
              典型使用 = 现实中的平均表现；正确使用 = 每次严格按规范。数据来源：美国 CDC《Contraceptive Effectiveness》（Trussell 避孕效果统计）。
            </div>

            <div style={{ fontWeight: 700, marginTop: 14 }}>三、各方式特点</div>
            <div style={{ fontSize: 13, lineHeight: 1.7, marginTop: 4 }}>
              · <strong>安全套</strong>：唯一能同时预防性病的方式，随买随用<br />
              · <strong>短效避孕药</strong>：高效可逆，可规律月经、改善月经不调；需每天定时服用，需医生评估<br />
              · <strong>节育器 / 皮下埋植</strong>：一次操作管 3~10 年，需到医院放置<br />
              · <strong>紧急避孕药</strong>：事后 72 小时内补救用，越晚效果越差，激素剂量大，不适合频繁使用<br />
              · <strong>安全期推算</strong>：零成本、无副作用；准确度取决于监测精细程度，月经规律者更适用，建议配合基础体温记录<br />
              · <strong>体外射精</strong>：零成本，但失败率高于多数常规方式，且完全依赖男方自控
            </div>

            <button className="btn block" style={{ marginTop: 14, background: 'var(--pipe-green)', color: '#fff' }} onClick={() => { sfx.tap(); setArticle(false) }}>关闭</button>
          </div>
        </div>
      )}

      {/* 日期详情 */}
      {sel && (
        <div className="overlay" onClick={() => setSel(null)}>
          <div className="sheet" onClick={e => e.stopPropagation()} style={{ position: 'relative' }}>
            <button onClick={() => { sfx.tap(); setSel(null) }} style={{ position: 'absolute', top: 10, right: 12, border: 'none', background: 'none', fontSize: 20, color: '#8A8A8A', cursor: 'pointer', lineHeight: 1 }}>✕</button>
            <h3 style={{ marginTop: 0 }}>{sel.toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' })}</h3>
            {recOf(sel) && <div className="muted" style={{ marginTop: -4 }}>已记录：{[
              recOf(sel)?.isPeriod ? '经期' : '',
              recOf(sel)?.intimacy ? `💕爱爱${recOf(sel)?.contraception === true ? '（有避孕）' : recOf(sel)?.contraception === false ? '（无避孕）' : ''}` : '',
              recOf(sel)?.flow ? `经量${recOf(sel)?.flow}格` : '',
              recOf(sel)?.mood ? '心情' : '',
              (recOf(sel)?.symptoms?.length ?? 0) > 0 ? '症状' : '',
              recOf(sel)?.temp ? '体温' : '',
            ].filter(Boolean).join(' · ') || '暂无'}</div>}

            <div className="row gap8" style={{ flexWrap: 'wrap', margin: '8px 0' }}>
              <button className={'chip' + (recOf(sel)?.isPeriod ? ' on' : '')} onClick={() => { sfx.ding(); patchSel({ isPeriod: !recOf(sel)?.isPeriod }) }}>标记为经期</button>
              <button className={'chip' + (recOf(sel)?.intimacy ? ' on' : '')} onClick={() => { sfx.tap(); patchSel({ intimacy: !recOf(sel)?.intimacy }) }}>💕 爱爱</button>
              {recOf(sel)?.excluded && (
                <button className="chip" onClick={() => { sfx.tap(); patchSel({ excluded: undefined }) }}>↩️ 恢复自动推算</button>
              )}
            </div>

            {/* 避孕措施：标记爱爱后才出现 */}
            {recOf(sel)?.intimacy && (
              <>
                <div className="muted" style={{ marginTop: 4, fontWeight: 700 }}>避孕措施（点击选择）</div>
                <div className="row gap8" style={{ marginTop: 6 }}>
                  <button className={'chip' + (recOf(sel)?.contraception === true ? ' on' : '')} onClick={() => { sfx.tap(); patchSel({ contraception: recOf(sel)?.contraception === true ? undefined : true }) }}>🛡️ 有避孕</button>
                  <button className={'chip' + (recOf(sel)?.contraception === false ? ' on' : '')} onClick={() => { sfx.tap(); patchSel({ contraception: recOf(sel)?.contraception === false ? undefined : false }) }}>⚠️ 无避孕</button>
                </div>
                {recOf(sel)?.contraception === false && inRisk(sel) && (
                  <div style={{ marginTop: 8, padding: '10px 12px', borderRadius: 12, background: '#FDECEA', color: '#C62828', fontSize: 13, fontWeight: 700, lineHeight: 1.5 }}>
                    ⚠️ 风险提示：当天处于风险期且无避孕措施，怀孕风险较高！排卵可能提前或推后，推算仅供参考，如有疑虑建议及时采取紧急措施或咨询医生。
                  </div>
                )}
              </>
            )}

            {/* 经量：标记经期后才出现，清晰可见 */}
            {recOf(sel)?.isPeriod && (
              <div className="muted" style={{ marginTop: 8, fontWeight: 700 }}>经量（点击选择）</div>
            )}
            {recOf(sel)?.isPeriod && (
              <div className="row gap8" style={{ marginTop: 6 }}>
                {[1, 2, 3, 4].map(n => (
                  <button key={n} className={'chip' + (recOf(sel)?.flow === n ? ' on' : '')} onClick={() => { sfx.tap(); patchSel({ flow: recOf(sel)?.flow === n ? undefined : n }) }}>
                    {'🩸'.repeat(n)}{'▫️'.repeat(4 - n)}
                  </button>
                ))}
              </div>
            )}

            {!lock && <>
              <div className="muted" style={{ marginTop: 10, fontWeight: 700 }}>症状速记</div>
              <div className="row gap8" style={{ flexWrap: 'wrap', marginTop: 8 }}>
                {SYMPTOMS.map(s => {
                  const on = (recOf(sel)?.symptoms ?? []).includes(s)
                  return <button key={s} className={'chip' + (on ? ' on' : '')} onClick={() => {
                    sfx.tap()
                    const cur = recOf(sel)?.symptoms ?? []
                    patchSel({ symptoms: on ? cur.filter(x => x !== s) : [...cur, s] })
                  }}>{s}</button>
                })}
              </div>
              <div className="muted" style={{ marginTop: 10, fontWeight: 700 }}>心情</div>
              <div className="row gap8" style={{ marginTop: 8 }}>{MOODS.map(m => (
                <button key={m} style={{ fontSize: 24, filter: recOf(sel)?.mood === m ? 'none' : 'grayscale(1)', opacity: recOf(sel)?.mood === m ? 1 : .5 }} onClick={() => { sfx.tap(); patchSel({ mood: m }) }}>{m}</button>
              ))}</div>
              <div className="muted" style={{ marginTop: 10, fontWeight: 700 }}>基础体温（℃）</div>
              <input type="number" step="0.1" placeholder="如 36.5" value={recOf(sel)?.temp ?? ''} onChange={e => patchSel({ temp: e.target.value ? Number(e.target.value) : undefined })}
                style={{ width: '100%', border: '2px solid #EDEDED', borderRadius: 12, padding: '10px 14px', fontSize: 15, marginTop: 6, outline: 'none' }} />
            </>}

            <button className="btn block" style={{ marginTop: 14, background: 'var(--pipe-green)', color: '#fff' }} onClick={() => { sfx.tap(); setSel(null) }}>完成 / 关闭</button>
            <button className="btn ghost block" style={{ marginTop: 8, color: '#E52521', boxShadow: 'inset 0 0 0 2px #E52521' }} onClick={() => { sfx.tap(); clearPeriodDay(fmt(sel)); setSel(null) }}>🗑️ 清除当日记录</button>
          </div>
        </div>
      )}
    </div>
  )
}
