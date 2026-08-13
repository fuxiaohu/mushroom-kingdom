import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { GameShell, ResultSheet, PlayButton, useBest, useToast, Toast, GAME_COST } from './util'
import { sfx } from '../../sound/sfx'
import { useStore } from '../../state/store'

const FINISH = 1200   // 终点距离(m)
const BASE = 115      // 前进速度 m/s
const MOVE_X = 150    // 左右移动速度 %/s
const FALL = 0.62     // 障碍下落速度 (y/s)

type Item = { id: number; x: number; y: number; kind: 'barrier' | 'fuel'; dead?: boolean }
type Lane = { x: number; dist: number; stun: number; boost: number; items: Item[]; spawnT: number }
type View = { p1: Lane; p2: Lane; time: number }
type Phase = 'idle' | 'playing' | 'over'

const newLane = (): Lane => ({ x: 50, dist: 0, stun: 0, boost: 0, items: [], spawnT: 0 })

// 竖着的卡丁车（车头朝上）
function Kart({ color, stun }: { color: string; stun: number }) {
  return (
    <div style={{ width: 30, height: 44, position: 'relative', filter: stun > 0 ? 'grayscale(1) opacity(.55)' : 'drop-shadow(0 3px 2px rgba(0,0,0,.3))' }}>
      <div style={{ position: 'absolute', left: 4, top: 6, width: 22, height: 28, background: color, borderRadius: 9, boxShadow: 'inset 0 -5px 0 rgba(0,0,0,.18)' }} />
      <div style={{ position: 'absolute', left: 8, top: 9, width: 14, height: 10, background: '#cdeffd', borderRadius: 4 }} />
      <div style={{ position: 'absolute', left: 1, top: 11, width: 5, height: 12, background: '#222', borderRadius: 2 }} />
      <div style={{ position: 'absolute', right: 1, top: 11, width: 5, height: 12, background: '#222', borderRadius: 2 }} />
      <div style={{ position: 'absolute', left: 1, bottom: 1, width: 5, height: 12, background: '#222', borderRadius: 2 }} />
      <div style={{ position: 'absolute', right: 1, bottom: 1, width: 5, height: 12, background: '#222', borderRadius: 2 }} />
    </div>
  )
}

export default function KartRace() {
  const nav = useNavigate()
  const { spendCoins } = useStore()
  const { msg, show } = useToast()
  const [best, setBest] = useBest('kart')
  const [phase, setPhase] = useState<Phase>('idle')
  const [winner, setWinner] = useState<1 | 2 | null>(null)
  const [awarded, setAwarded] = useState(0)
  const [view, setView] = useState<View>({ p1: newLane(), p2: newLane(), time: 0 })

  const game = useRef({ p1: newLane(), p2: newLane(), idc: 0, last: 0, time: 0, running: false })
  const raf = useRef<number>()
  const p1dir = useRef(0)
  const p2dir = useRef(0)

  const endRace = (w: 1 | 2 | null) => {
    const g = game.current
    g.running = false
    if (raf.current) cancelAnimationFrame(raf.current)
    const maxDist = Math.max(g.p1.dist, g.p2.dist)
    setBest(Math.floor(maxDist))
    setWinner(w); setPhase('over')
    sfx.horn()
  }

  const loop = (t: number) => {
    const g = game.current
    if (!g.running) return
    const dt = Math.min(0.05, (t - g.last) / 1000) || 0
    g.last = t; g.time += dt
    for (const key of ['p1', 'p2'] as const) {
      const L = g[key]
      const dir = key === 'p1' ? p1dir.current : p2dir.current
      if (dir) L.x = Math.max(8, Math.min(92, L.x + dir * MOVE_X * dt))
      if (L.stun > 0) L.stun = Math.max(0, L.stun - dt)
      if (L.boost > 0) L.boost = Math.max(0, L.boost - dt)
      const spd = L.stun > 0 ? 0 : BASE * (L.boost > 0 ? 1.5 : 1)
      L.dist += spd * dt
      // 障碍从车头前方（画面顶部）出现，向下朝车（底部 84%）移动
      for (const it of L.items) {
        it.y += FALL * dt
        if (!it.dead && it.y >= 0.84 && Math.abs(it.x - L.x) < 9) {
          it.dead = true
          if (it.kind === 'fuel') { L.boost = 1.5; sfx.coin() }
          else { L.stun = 0.7; sfx.bonk() }
        }
      }
      L.items = L.items.filter(it => !it.dead && it.y < 1.15)
      L.spawnT += dt
      if (L.spawnT > 0.7) {
        L.spawnT = 0; g.idc++
        const x = 12 + Math.random() * 76
        // y=0 表示画面顶部（远端/车头前方）
        L.items.push({ id: g.idc, x, y: 0, kind: Math.random() < 0.4 ? 'fuel' : 'barrier' })
      }
      if (L.dist >= FINISH) { endRace(key === 'p1' ? 1 : 2); return }
    }
    if (g.time > 40) { endRace(g.p1.dist >= g.p2.dist ? 1 : 2); return }
    setView({ p1: { ...g.p1, items: [...g.p1.items] }, p2: { ...g.p2, items: [...g.p2.items] }, time: g.time })
    raf.current = requestAnimationFrame(loop)
  }

  const start = () => {
    if (!spendCoins(GAME_COST.kart)) { show('金币不足，去完成每日任务或学习赚金币🪙'); return }
    game.current = { p1: newLane(), p2: newLane(), idc: 0, last: performance.now(), time: 0, running: true }
    setWinner(null); setAwarded(0); setPhase('playing')
    raf.current = requestAnimationFrame(loop)
  }
  const restart = () => { sfx.tap(); start() }
  useEffect(() => () => { if (raf.current) cancelAnimationFrame(raf.current) }, [])

  const hold = (who: 1 | 2, d: number) => (e: React.PointerEvent) => { e.preventDefault(); if (who === 1) p1dir.current = d; else p2dir.current = d }
  const release = (who: 1 | 2) => () => { if (who === 1) p1dir.current = 0; else p2dir.current = 0 }

  const Lane = ({ L, color, label, who }: { L: Lane; color: string; label: string; who: 1 | 2 }) => (
    <div style={{ flex: 1 }}>
      <div className="row between" style={{ marginBottom: 4 }}>
        <span className="badge" style={{ background: color + '22', color }}>{label}</span>
        <span className="badge">{Math.floor(L.dist)}/{FINISH}m</span>
      </div>
      <div style={{ position: 'relative', height: 250, borderRadius: 16, overflow: 'hidden',
        background: 'linear-gradient(180deg,#6b6b78,#3c3c46)', boxShadow: 'inset 0 0 0 3px #fff' }}>
        {/* 终点旗 */}
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 16, background: 'repeating-linear-gradient(90deg,#fff 0 8px,#111 8px 16px)' }} />
        {/* 中线虚线（向下滚动，营造前进感） */}
        <div style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 4, transform: 'translateX(-50%)',
          background: 'repeating-linear-gradient(0deg,#ffffff88 0 14px,transparent 14px 28px)', animation: 'kartRoad .35s linear infinite' }} />
        {L.items.map(it => (
          <div key={it.id} style={{ position: 'absolute', left: `${it.x}%`, top: `${it.y * 100}%`, transform: 'translate(-50%,-50%)', fontSize: 24, opacity: it.dead ? 0 : 1 }}>
            {it.kind === 'fuel' ? '⛽' : '🚧'}
          </div>
        ))}
        <div style={{ position: 'absolute', left: `${L.x}%`, top: '84%', transform: 'translate(-50%,-50%)' }}>
          <Kart color={color} stun={L.stun} />
        </div>
        {L.boost > 0 && <div style={{ position: 'absolute', right: 8, top: 22, fontSize: 18 }}>⚡</div>}
      </div>
      <div style={{ height: 6, background: '#eee', borderRadius: 999, marginTop: 6, overflow: 'hidden' }}>
        <div style={{ width: `${Math.min(100, (L.dist / FINISH) * 100)}%`, height: '100%', background: color, transition: 'width .1s linear' }} />
      </div>
      <div className="row gap8" style={{ marginTop: 8 }}>
        <button className="btn ghost block" style={{ fontSize: 22 }} onPointerDown={hold(who, -1)} onPointerUp={release(who)} onPointerLeave={release(who)}>◀</button>
        <button className="btn ghost block" style={{ fontSize: 22 }} onPointerDown={hold(who, 1)} onPointerUp={release(who)} onPointerLeave={release(who)}>▶</button>
      </div>
    </div>
  )

  return (
    <GameShell title="🏎️ 马里奥赛车">
      <style>{`@keyframes kartRoad{from{background-position-y:0}to{background-position-y:28px}}`}</style>
      {phase === 'idle' && (
        <>
          <div className="card" style={{ background: 'linear-gradient(135deg,#E52521,#FBD000)', color: '#fff', border: 'none', textAlign: 'center' }}>
            <h3 style={{ margin: '0 0 6px' }}>竖屏同屏双人竞速</h3>
            <p style={{ opacity: .95, margin: 0, fontSize: 13 }}>一部手机，左右两条赛道各控一辆🏎️：左右移动躲 🚧 路障、吃 ⛽ 汽油加速，先跑完 {FINISH}m 的获胜！</p>
          </div>
          <div style={{ height: 12 }} />
          <div className="row gap10">
            <Lane L={view.p1} color="#049CD8" label="玩家1" who={1} />
            <Lane L={view.p2} color="#E52521" label="玩家2" who={2} />
          </div>
          <PlayButton onClick={start} label={`开始比赛（-${GAME_COST.kart}🪙）`} />
        </>
      )}

      {phase === 'playing' && (
        <div className="row gap10">
          <Lane L={view.p1} color="#049CD8" label="玩家1" who={1} />
          <Lane L={view.p2} color="#E52521" label="玩家2" who={2} />
        </div>
      )}

      <ResultSheet open={phase === 'over'} title={winner ? `🏁 玩家${winner} 获胜！` : '比赛结束'}
        onExit={() => nav('/games')}
        actions={<button className="btn green block" onClick={restart}>再来一局（-{GAME_COST.kart}🪙）</button>}>
        <p className="muted">玩家1 跑了 {Math.floor(view.p1.dist)}m · 玩家2 跑了 {Math.floor(view.p2.dist)}m</p>
        <div className="badge" style={{ background: '#FBD00022', color: '#b8860b', marginTop: 6 }}>本局消耗 {GAME_COST.kart}🪙（最远 {best}m）</div>
      </ResultSheet>
      <Toast msg={msg} />
    </GameShell>
  )
}
