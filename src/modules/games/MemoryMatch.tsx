import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { GameShell, ResultSheet, PlayButton, useBest, useToast, Toast, GAME_COST } from './util'
import { sfx } from '../../sound/sfx'
import { useStore } from '../../state/store'
import { ClockIcon } from '../../assets/icons'

const EMOJI = ['🍄', '🌸', '⭐', '🍎', '🌟', '🦄', '🐢', '🍩']
type Card = { id: number; val: string; flip: boolean; matched: boolean }

function shuffle<T>(a: T[]): T[] {
  const r = [...a]
  for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[r[i], r[j]] = [r[j], r[i]] }
  return r
}
function newDeck(): Card[] {
  const vals = shuffle(EMOJI).slice(0, 8)
  const pair = shuffle([...vals, ...vals].map((v, i) => ({ id: i, val: v, flip: false, matched: false })))
  return pair
}

export default function MemoryMatch() {
  const nav = useNavigate()
  const { spendCoins } = useStore()
  const { msg, show } = useToast()
  const [best, setBest] = useBest('memory')
  const [deck, setDeck] = useState<Card[]>(newDeck)
  const [phase, setPhase] = useState<'idle' | 'playing' | 'over'>('idle')
  const [moves, setMoves] = useState(0)
  const [time, setTime] = useState(0)
  const [awarded, setAwarded] = useState(0)
  const [score, setScore] = useState(0)
  const first = useRef<number | null>(null)
  const lock = useRef(false)
  const timer = useRef<number>()

  useEffect(() => {
    if (phase !== 'playing') return
    timer.current = window.setInterval(() => setTime(t => t + 1), 1000)
    return () => clearInterval(timer.current)
  }, [phase])

  useEffect(() => {
    if (deck.every(c => c.matched) && phase === 'playing') setPhase('over')
  }, [deck, phase])

  useEffect(() => {
    if (phase !== 'over') return
    const s = Math.max(0, 200 - moves * 4 - time * 2)
    setScore(s); setBest(s)
    setAwarded(Math.round(s / 10))
    sfx.horn()
  }, [phase, moves, time, setBest])

  const click = (i: number) => {
    if (phase !== 'playing' || lock.current) return
    const c = deck[i]
    if (c.flip || c.matched) return
    sfx.tap()
    const nd = deck.map((x, k) => k === i ? { ...x, flip: true } : x)
    setDeck(nd)
    if (first.current === null) { first.current = i; return }
    // 第二张
    setMoves(m => m + 1)
    const f = first.current
    if (nd[f].val === nd[i].val) {
      setTimeout(() => {
        setDeck(d => d.map(x => (x.id === nd[f].id || x.id === nd[i].id) ? { ...x, matched: true } : x))
        sfx.ding()
      }, 320)
      first.current = null
    } else {
      lock.current = true
      setTimeout(() => {
        setDeck(d => d.map(x => (x.id === nd[f].id || x.id === nd[i].id) ? { ...x, flip: false } : x))
        first.current = null; lock.current = false
      }, 720)
    }
  }

  const start = () => {
    if (!spendCoins(GAME_COST.memory)) { show('金币不足，去完成每日任务或学习赚金币🪙'); return }
    sfx.tap(); first.current = null; lock.current = false; setDeck(newDeck()); setMoves(0); setTime(0); setAwarded(0); setScore(0); setPhase('playing')
  }

  const mm = String(Math.floor(time / 60)).padStart(2, '0')
  const ss = String(time % 60).padStart(2, '0')

  return (
    <GameShell title="🍄 蘑菇翻翻乐">
      <div className="row between" style={{ marginBottom: 10 }}>
        <span className="badge">步数 {moves}</span>
        <span className="badge" style={{ background: '#049CD822', color: '#049CD8' }}><ClockIcon size={14} /> {mm}:{ss}</span>
        <span className="badge">最高 {best}</span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 10 }}>
        {deck.map((c, i) => (
          <button key={c.id} className={'card-flip' + (c.flip || c.matched ? ' on' : '')}
            style={{ aspectRatio: '1', padding: 0, background: 'none' }}
            onClick={() => click(i)} disabled={phase !== 'playing'}>
            <div className="inner">
              <div className="card-face card-back" />
              <div className="card-face card-front" style={{ fontSize: 30 }}>{c.val}</div>
            </div>
          </button>
        ))}
      </div>

      {phase === 'idle' && (
        <div className="card" style={{ marginTop: 14, textAlign: 'center' }}>
          <p className="muted">翻开所有蘑菇配对即可通关！步数越少、用时越短，得分越高。</p>
          <PlayButton onClick={start} label="开始游戏" />
        </div>
      )}
      {phase === 'over' && (
        <ResultSheet open title="🎉 全部配对成功！" onExit={() => nav('/games')}>
          <p className="muted">用了 {moves} 步 · {mm}:{ss}</p>
          <h2 style={{ margin: '4px 0' }}>{score} 分</h2>
          <p className="muted">本局消耗 {GAME_COST.memory}🪙 入场费</p>
          <button className="btn green block" style={{ marginTop: 12 }} onClick={start}>再来一局（-{GAME_COST.memory}🪙）</button>
        </ResultSheet>
      )}
      <Toast msg={msg} />
    </GameShell>
  )
}
