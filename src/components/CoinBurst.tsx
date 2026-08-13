import { useEffect, useRef } from 'react'
import { CoinIcon } from '../assets/icons'

// 金币飘动粒子层（挂在最外层）。调用 burst(x, y) 在屏幕坐标处喷射金币。
let layerEl: HTMLDivElement | null = null
export function burst(x: number, y: number, count = 8) {
  if (!layerEl) return
  for (let i = 0; i < count; i++) {
    const p = document.createElement('div')
    p.className = 'coin-particle'
    const dx = (Math.random() - 0.5) * 60
    p.style.left = x + dx + 'px'
    p.style.top = y + 'px'
    p.style.animationDelay = Math.random() * 0.15 + 's'
    p.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="#FBD000" stroke="#caa000" stroke-width="1.4"/><circle cx="12" cy="12" r="6" fill="#ffe76b"/></svg>'
    layerEl.appendChild(p)
    setTimeout(() => p.remove(), 1100)
  }
}

export function CoinBurstLayer() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { layerEl = ref.current; return () => { layerEl = null } }, [])
  return <div ref={ref} style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 9999 }} />
}
