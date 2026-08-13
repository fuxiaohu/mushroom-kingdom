import React from 'react'
import { useNavigate } from 'react-router-dom'
import { sfx } from '../sound/sfx'
import { CoinIcon, HomeIcon, ChatIcon, HealthIcon, BookIcon, StarIcon, BackIcon, CalendarIcon, ShirtIcon, GameIcon, AlbumIcon, HeartIcon } from '../assets/icons'
import { useStore } from '../state/store'

export function TopBar({ title, right }: { title: React.ReactNode; right?: React.ReactNode }) {
  const nav = useNavigate()
  return (
    <div className="topbar">
      <button onClick={() => { sfx.tap(); nav(-1) }} aria-label="back" style={{ display: 'flex' }}><BackIcon size={22} /></button>
      <h1 style={{ flex: 1 }}>{title}</h1>
      {right}
    </div>
  )
}

export function CoinBadge() {
  const { state } = useStore()
  return (
    <div className="coin" style={{ background: '#fff7d6', borderRadius: 999, padding: '4px 10px' }}>
      <CoinIcon size={16} /> {state.profile.coins}
    </div>
  )
}

type Tab = { to: string; label: string; Icon: (p: any) => JSX.Element; locked?: boolean }
const tabs: Tab[] = [
  { to: '/', label: '首页', Icon: HomeIcon },
  { to: '/chat', label: '聊天', Icon: ChatIcon },
  { to: '/health', label: '健康', Icon: HealthIcon },
  { to: '/english', label: '学习', Icon: BookIcon },
  { to: '/more', label: '我的', Icon: StarIcon },
]

export function TabBar() {
  const nav = useNavigate()
  const path = location.hash.replace('#', '') || '/'
  return (
    <nav className="tabbar">
      {tabs.map(t => {
        const active = path === t.to || (t.to !== '/' && path.startsWith(t.to))
        return (
          <button key={t.to} className={'tab' + (active ? ' active' : '')} onClick={() => { sfx.tap(); nav(t.to) }}>
            <t.Icon size={26} className="tab-ico" />
            <span>{t.label}</span>
          </button>
        )
      })}
    </nav>
  )
}

// 模块入口大图标映射（用于首页/更多页网格）
export const MODULES = [
  { to: '/chat', label: '聊天管道', Icon: ChatIcon, color: '#E52521' },
  { to: '/health', label: '蘑菇屋管家', Icon: HealthIcon, color: '#43B047' },
  { to: '/english', label: '砖块单词库', Icon: BookIcon, color: '#049CD8' },
  { to: '/period', label: '桃花公主日历', Icon: CalendarIcon, color: '#E52521' },
  { to: '/outfit', label: '奇诺比奥衣帽间', Icon: ShirtIcon, color: '#FBD000' },
  { to: '/games', label: '小游戏世界', Icon: GameIcon, color: '#FBD000' },
  { to: '/album', label: '时光记忆', Icon: AlbumIcon, color: '#049CD8' },
]

export function ModuleGrid({ onOpen }: { onOpen: (to: string) => void }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
      {MODULES.map(m => (
        <button key={m.to} className="card col gap8" style={{ alignItems: 'center', padding: 14 }} onClick={() => { sfx.tap(); onOpen(m.to) }}>
          <span style={{ width: 44, height: 44, borderRadius: 14, display: 'grid', placeItems: 'center', background: m.color + '22' }}>
            <m.Icon size={26} />
          </span>
          <span style={{ fontSize: 11, fontWeight: 700, textAlign: 'center', lineHeight: 1.2 }}>{m.label}</span>
        </button>
      ))}
    </div>
  )
}
