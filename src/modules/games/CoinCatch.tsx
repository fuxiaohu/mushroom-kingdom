import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { GameShell, ResultSheet, PlayButton, useBest, useToast, Toast, GAME_COST } from './util'
import { sfx } from '../../sound/sfx'
import { useStore } from '../../state/store'
import { CoinIcon, BombIcon } from '../../assets/icons'

const DURATION = 30
const BASKET_W = 24 // %
type Item = { id: number; x: number; y: number; type: 'coin' | 'bomb'; vy: number }

export default function CoinCatch() {
  const nav = useNavigate()
  const { spendCoins } = useStore()
  const { msg, show } = useToast()
  const [best, setBest] = useBest('coincatch')
  const [phase, setPhase] = useState<'idle' | 'playing' | 'over'>('idle')
  const [items, setItems] = useState<Item[]>([])
  const [basketX, setBasketX] = useState(50)
  const [score, setScore] = useState(0)
  const [lives, setLives] = useState(3)
  const [time, setTime] = useState(DURATION)
  const [awarded, setAwarded] = useState(0)

  const stageRef = useRef<HTMLDivElement>(null)
  const raf = useRef<number>()
  const last = useRef<number>(0)
  const idc = useRef(0)
  const spawnT = useRef(0)
  const basketRef = useRef(50)
  basketRef.current = basketX
  const itemsRef = useRef<Item[]>([])
  const scoreRef = useRef(0)
  const livesRef = useRef(3)

  useEffect(() => {
    if (phase !== 'playing') return
    const iv = window.setInterval(() => setTime(t => (t <= 1 ? 0 : t - 1)), 1000)
    return () => clearInterval(iv)
  }, [phase])

  useEffect(() => { if (phase === 'playing' && time === 0) setPhase('over') }, [phase, time])
  useEffect(() => { if (phase === 'playing' && livesRef.current <= 0) setPhase('over') }, [phase, lives])

  useEffect(() => {
    if (phase !== 'over') return
    setBest(scoreRef.current)
    setAwarded(scoreRef.current)
    sfx.horn()
  }, [phase, setBest])

  // 主循环（副作用都在循环内直接写 ref，最后统一 setState）
  useEffect(() => {
    if (phase !== 'playing') return
    last.current = performance.now()
    spawnT.current = 0
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last.current) / 1000)
      last.current = now
      const h = stageRef.current?.clientHeight || 360
      spawnT.current += dt
      const prev = itemsRef.current
      let next: Item[] = prev.map(it => ({ ...it, y: it.y + it.vy * dt }))
      if (spawnT.current > 0.62) {
        spawnT.current = 0
        const bomb = Math.random() < 0.28
        next = [...next, { id: idc.current++, x: 8 + Math.random() * 84, y: -30, type: bomb ? 'bomb' : 'coin', vy: 150 + Math.random() * 110 }]
      }
      const by = h - 46
      next = next.filter(it => {
        if (it.y >= by) {
          const dx = Math.abs(it.x - basketRef.current)
          if (dx < BASKET_W / 2 + 9) {
            if (it.type === 'coin') { scoreRef.current += 1; sfx.coin() }
            else { livesRef.current = Math.max(0, livesRef.current - 1); sfx.bonk() }
            return false
          }
          if (it.type === 'bomb' && it.y > h) return false
          if (it.y > h + 10) return false
        }
        return true
      })
      itemsRef.current = next
      setItems(next)
      setScore(scoreRef.current)
      setLives(livesRef.current)
      raf.current = requestAnimationFrame(loop)
    }
    raf.current = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf.current!)
  }, [phase])

  const move = (clientX: number) => {
    const r = stageRef.current?.getBoundingClientRect()
    if (!r) return
    const p = ((clientX - r.left) / r.width) * 100
    setBasketX(Math.max(BASKET_W / 2, Math.min(100 - BASKET_W / 2, p)))
  }

  const start = () => {
    if (!spendCoins(GAME_COST.coincatch)) { show('金币不足，去完成每日任务或学习赚金币🪙'); return }
    sfx.tap()
    itemsRef.current = []; scoreRef.current = 0; livesRef.current = 3
    setItems([]); setScore(0); setLives(3); setTime(DURATION); setBasketX(50); setAwarded(0); idc.current = 0
    setPhase('playing')
  }

  return (
    <GameShell title="⭐ 接金币">
      <div className="row between" style={{ marginBottom: 8 }}>
        <span className="badge">得分 {score}</span>
        <span className="badge" style={{ background: '#E5252122', color: '#E52521' }}>❤ {lives}</span>
        <span className="badge">⏱ {time}s</span>
      </div>
      <div
        ref={stageRef}
        className="game-stage"
        style={{ height: 360, background: 'linear-gradient(180deg,#bfe9ff,#eafaf0)', touchAction: 'none' }}
        onPointerMove={e => move(e.clientX)}
        onPointerDown={e => move(e.clientX)}
      >
        {items.map(it => (
          <div key={it.id} style={{ position: 'absolute', left: it.x + '%', top: it.y, transform: 'translate(-50%,0)', fontSize: 26 }}>
            {it.type === 'coin' ? <CoinIcon size={26} /> : <BombIcon size={26} />}
          </div>
        ))}
        <div style={{ position: 'absolute', bottom: 6, left: basketX + '%', width: BASKET_W + '%', transform: 'translateX(-50%)', textAlign: 'center', fontSize: 30, filter: 'drop-shadow(0 3px 2px rgba(0,0,0,.2))' }}>🧺</div>
        {phase === 'idle' && (
          <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
            <PlayButton onClick={start} label="开始接金币" />
          </div>
        )}
      </div>
      <p className="muted" style={{ textAlign: 'center', marginTop: 8 }}>拖动篮子接住金币 🪙，躲开炸弹 💣。最高分 <strong>{best}</strong></p>

      {phase === 'over' && (
        <ResultSheet open title={lives <= 0 ? '💥 生命耗尽' : '⏱ 时间到'} onExit={() => nav('/games')}>
          <h2 style={{ margin: '4px 0' }}>{score} 分</h2>
          <p className="muted">本局消耗 {GAME_COST.coincatch}🪙 入场费</p>
          <button className="btn green block" style={{ marginTop: 12 }} onClick={start}>再来一局（-{GAME_COST.coincatch}🪙）</button>
        </ResultSheet>
      )}
      <Toast msg={msg} />
    </GameShell>
  )
}
