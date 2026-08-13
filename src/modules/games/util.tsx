import { ReactNode, useState } from 'react'
import { TopBar } from '../../components/ui'
import { CoinIcon, RestartIcon } from '../../assets/icons'
import { useStore } from '../../state/store'

// 各游戏入场费（金币）。玩游戏=消耗金币，金币只能靠学习/每日任务获得。
export const GAME_COST: Record<string, number> = {
  memory: 5, coincatch: 5, merge2048: 5, couple: 10, kart: 8,
}

// 各游戏最高分本地持久化（按 key 区分）
export function useBest(key: string) {
  const k = 'mk-game-best-' + key
  const [best, setBest] = useState<number>(() => {
    try { return Number(localStorage.getItem(k)) || 0 } catch { return 0 }
  })
  const update = (v: number) => {
    if (v > best) { setBest(v); try { localStorage.setItem(k, String(v)) } catch { /* ignore */ } }
  }
  return [best, update] as const
}

// 轻提示（金币不足、操作失败等），2 秒自动消失
export function useToast() {
  const [msg, setMsg] = useState('')
  const show = (t: string) => { setMsg(t); window.setTimeout(() => setMsg(''), 2000) }
  return { msg, show }
}
export function Toast({ msg }: { msg?: string }) {
  if (!msg) return null
  return (
    <div style={{ position: 'fixed', top: 16, left: '50%', transform: 'translateX(-50%)', zIndex: 300,
      background: '#E52521', color: '#fff', padding: '10px 18px', borderRadius: 999, fontWeight: 800, fontSize: 14,
      boxShadow: '0 6px 22px rgba(0,0,0,.25)', maxWidth: '90vw', textAlign: 'center' }}>
      {msg}
    </div>
  )
}


// 金币余额小标
export function CoinBalance() {
  const { state } = useStore()
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: '#fff7d6', borderRadius: 999, padding: '4px 10px', fontWeight: 800, color: '#b8860b' }}>
      <CoinIcon size={16} /> {state.profile.coins}
    </div>
  )
}

// 游戏外壳：顶栏（带返回与金币）+ 内容区
export function GameShell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="page-nopad" style={{ display: 'flex', flexDirection: 'column' }}>
      <TopBar title={title} right={<CoinBalance />} />
      <div className="game-area">{children}</div>
    </div>
  )
}

// 通用结算弹层
export function ResultSheet({ open, title, children, actions, onClose, onExit }: {
  open: boolean; title: ReactNode; children?: ReactNode; actions?: ReactNode; onClose?: () => void; onExit?: () => void
}) {
  if (!open) return null
  return (
    <div className="overlay" onClick={e => { if (e.target === e.currentTarget) onClose?.() }}>
      <div className="sheet" style={{ textAlign: 'center' }}>
        <h3 style={{ margin: '4px 0 12px' }}>{title}</h3>
        {children}
        {actions && <div className="row gap8" style={{ marginTop: 16, justifyContent: 'center' }}>{actions}</div>}
        {onExit && <button className="btn ghost block" style={{ marginTop: 10 }} onClick={onExit}>返回大厅</button>}
      </div>
    </div>
  )
}

// 开始/重玩按钮
export function PlayButton({ onClick, label = '开始游戏' }: { onClick: () => void; label?: string }) {
  return (
    <button className="btn gold block" style={{ marginTop: 8 }} onClick={onClick}>
      <RestartIcon size={18} /> {label}
    </button>
  )
}
