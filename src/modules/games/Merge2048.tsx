import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { GameShell, ResultSheet, PlayButton, useBest, useToast, Toast, GAME_COST } from './util'
import { sfx } from '../../sound/sfx'
import { useStore } from '../../state/store'

type Dir = 'left' | 'right' | 'up' | 'down'
const N = 4
type Board = number[][]

const COLORS: Record<number, string> = {
  0: '#eee', 2: '#FBD000', 4: '#FBC02D', 8: '#F9A825', 16: '#FB8C00', 32: '#F57C00',
  64: '#EF6C00', 128: '#E52521', 256: '#D81B60', 512: '#8E24AA', 1024: '#5E35B1', 2048: '#43B047'
}
const TXT: Record<number, string> = { 2: '🍄', 4: '🌱', 8: '🌿', 16: '🌸', 32: '🌟', 64: '⭐', 128: '🍄', 256: '🌈', 512: '🦄', 1024: '👑', 2048: '🏆' }

function empty(): Board { return Array.from({ length: N }, () => Array(N).fill(0)) }
function reverseRows(b: Board): Board { return b.map(r => [...r].reverse()) }
function transpose(b: Board): Board { return b[0].map((_, c) => b.map(r => r[c])) }
function slideRow(r: number[]): { row: number[]; gained: number } {
  const nums = r.filter(x => x)
  const res: number[] = []; let gained = 0
  for (let i = 0; i < nums.length; i++) {
    if (nums[i] === nums[i + 1]) { const v = nums[i] * 2; res.push(v); gained += v; i++ }
    else res.push(nums[i])
  }
  while (res.length < N) res.push(0)
  return { row: res, gained }
}
function spawn(b: Board): Board {
  const empties: [number, number][] = []
  b.forEach((row, i) => row.forEach((v, j) => { if (v === 0) empties.push([i, j]) }))
  if (!empties.length) return b
  const [i, j] = empties[Math.floor(Math.random() * empties.length)]
  const nb = b.map(r => [...r])
  nb[i][j] = Math.random() < 0.9 ? 2 : 4
  return nb
}
function canMove(b: Board): boolean {
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    if (b[i][j] === 0) return true
    if (j < N - 1 && b[i][j] === b[i][j + 1]) return true
    if (i < N - 1 && b[i][j] === b[i + 1][j]) return true
  }
  return false
}
function newBoard(): Board { return spawn(spawn(empty())) }

export default function Merge2048() {
  const nav = useNavigate()
  const { spendCoins } = useStore()
  const { msg, show } = useToast()
  const [best, setBest] = useBest('merge2048')
  const [board, setBoard] = useState<Board>(newBoard)
  const [score, setScore] = useState(0)
  const [over, setOver] = useState(false)
  const [won, setWon] = useState(false)
  const [awarded, setAwarded] = useState(0)
  const scoreRef = useRef(0)
  const paid = useRef(false)

  const move = (dir: Dir) => {
    if (over) return
    if (!paid.current) {
      if (!spendCoins(GAME_COST.merge2048)) { show('金币不足，去完成每日任务或学习赚金币🪙'); return }
      paid.current = true
    }
    let lines: Board, back: (b: Board) => Board
    if (dir === 'left') { lines = board; back = x => x }
    else if (dir === 'right') { lines = reverseRows(board); back = x => reverseRows(x) }
    else if (dir === 'up') { lines = transpose(board); back = x => transpose(x) }
    else { lines = transpose(reverseRows(board)); back = x => reverseRows(transpose(x)) }

    let gained = 0
    const out = lines.map(r => { const s = slideRow(r); gained += s.gained; return s.row })
    const nb = back(out)
    if (JSON.stringify(nb) === JSON.stringify(board)) return
    const withNew = spawn(nb)
    scoreRef.current += gained
    setScore(scoreRef.current)
    setBoard(withNew)
    if (!won && withNew.some(row => row.includes(2048))) { setWon(true); sfx.horn() }
    else sfx.tap()
    if (!canMove(withNew)) {
      setOver(true)
      setBest(scoreRef.current)
      setAwarded(Math.round(scoreRef.current / 20))
    }
  }

  // 键盘
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const map: Record<string, Dir> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }
      const d = map[e.key]; if (d) { e.preventDefault(); move(d) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // 触屏滑动
  let sx = 0, sy = 0
  const onStart = (e: React.TouchEvent) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY }
  const onEnd = (e: React.TouchEvent) => {
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return
    if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 'right' : 'left')
    else move(dy > 0 ? 'down' : 'up')
  }

  const restart = () => {
    sfx.tap(); scoreRef.current = 0; setScore(0); setBoard(newBoard()); setOver(false); setWon(false); setAwarded(0); paid.current = false
  }

  return (
    <GameShell title="🔢 蘑菇合并">
      <div className="row between" style={{ marginBottom: 10 }}>
        <div className="card-flat" style={{ padding: '8px 14px', textAlign: 'center' }}><div className="muted" style={{ fontSize: 11 }}>分数</div><strong style={{ fontSize: 18 }}>{score}</strong></div>
        <div className="card-flat" style={{ padding: '8px 14px', textAlign: 'center' }}><div className="muted" style={{ fontSize: 11 }}>最高</div><strong style={{ fontSize: 18 }}>{best}</strong></div>
        <button className="btn ghost sm" onClick={restart} style={{ alignSelf: 'center' }}>重开</button>
      </div>

      <div
        onTouchStart={onStart} onTouchEnd={onEnd}
        style={{ display: 'grid', gridTemplateColumns: `repeat(${N},1fr)`, gap: 8, background: '#caa000', padding: 8, borderRadius: 16, touchAction: 'none' }}
      >
        {board.map((row, i) => row.map((v, j) => (
          <div key={i + '-' + j}
            style={{
              aspectRatio: '1', display: 'grid', placeItems: 'center', borderRadius: 12,
              background: COLORS[v] || '#43B047', color: v <= 8 ? '#5a4500' : '#fff',
              fontWeight: 900, fontSize: 14, position: 'relative'
            }}>
            {v === 0 ? '' : <span className="pop-in" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1 }}>
              <span style={{ fontSize: 20 }}>{TXT[v] || '🍄'}</span>
              <span style={{ fontSize: 12 }}>{v}</span>
            </span>}
          </div>
        )))}
      </div>

      <p className="muted" style={{ textAlign: 'center', marginTop: 8 }}>方向键或滑动屏幕，相同蘑菇合并升级，凑出 🏆2048！</p>

      {over && (
        <ResultSheet open title="😵 无法移动了" onExit={() => nav('/games')}>
          <h2 style={{ margin: '4px 0' }}>{score} 分</h2>
          <p className="muted">本局消耗 {GAME_COST.merge2048}🪙 入场费</p>
          <button className="btn green block" style={{ marginTop: 12 }} onClick={restart}>再来一局（-{GAME_COST.merge2048}🪙）</button>
        </ResultSheet>
      )}
      {won && !over && (
        <ResultSheet open title="🏆 达成 2048！" onClose={() => setWon(false)}
          actions={<button className="btn green" onClick={() => setWon(false)}>继续挑战</button>}>
          <p className="muted">你可以继续刷更高分～</p>
        </ResultSheet>
      )}
      <Toast msg={msg} />
    </GameShell>
  )
}
