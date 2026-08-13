import { useNavigate } from 'react-router-dom'
import { useStore, loveDays } from '../state/store'
import { sfx } from '../sound/sfx'
import { ModuleGrid, CoinBadge } from '../components/ui'

export default function More() {
  const { state, logout } = useStore()
  const nav = useNavigate()
  const { profile, loggedIn } = state
  const days = loveDays(profile.bindDate)

  if (!loggedIn) {
    return (
      <div className="page-nopad">
        <div style={{ background: 'linear-gradient(135deg,#E52521,#FBD000)', padding: '28px 16px', color: '#fff', paddingTop: 'max(28px,env(safe-area-inset-top))', textAlign: 'center' }}>
          <div style={{ fontSize: 52 }}>🍄</div>
          <strong style={{ fontSize: 18, display: 'block', marginTop: 6 }}>未登录</strong>
          <span style={{ fontSize: 13, opacity: .92 }}>登录后开启双人冒险</span>
          <button className="btn block" style={{ marginTop: 16, background: '#fff', color: '#E52521' }} onClick={() => { sfx.tap(); nav('/login') }}>登录 / 注册</button>
        </div>
      </div>
    )
  }

  const items: [string, string, () => void][] = [
    ['情侣绑定', '🔗', () => nav('/bind')],
    ['设置', '⚙️', () => nav('/settings')],
    ['我的衣橱', '👕', () => nav('/outfit')],
    ['小游戏', '🎮', () => nav('/games')],
    ['时光记忆', '📷', () => nav('/album')],
    ['帮助反馈', '💡', () => alert('帮助：演示版，欢迎提建议～')],
  ]

  return (
    <div className="page-nopad">
      {/* 个人卡 */}
      <div style={{ background: 'linear-gradient(135deg,#E52521,#FBD000)', padding: '20px 16px', color: '#fff', paddingTop: 'max(20px,env(safe-area-inset-top))' }}>
        <div className="row gap12">
          <span style={{ fontSize: 44, width: 56, height: 56, borderRadius: 18, background: '#fff3', display: 'grid', placeItems: 'center' }}>{profile.avatar}</span>
          <div className="col">
            <strong style={{ fontSize: 18 }}>{profile.nickname}</strong>
            <span style={{ fontSize: 13, opacity: .92 }}>📱 {profile.phone}</span>
            <span className="row gap8" style={{ fontSize: 13, opacity: .92, marginTop: 2 }}>
              <span className="avatar" style={{ width: 18, height: 18, fontSize: 11, display: 'grid', placeItems: 'center', background: '#fff' }}>{profile.partnerAvatar}</span>
              {profile.partnerName} · 相恋 {days} 天
            </span>
          </div>
        </div>
      </div>

      <div className="page">
        <div className="card row between" style={{ marginBottom: 14 }}>
          <div className="col" style={{ alignItems: 'center', flex: 1 }}><strong style={{ fontSize: 20, color: '#E52521' }}>{days}</strong><span className="muted" style={{ fontSize: 12 }}>恋爱天数</span></div>
          <div className="col" style={{ alignItems: 'center', flex: 1 }}><strong style={{ fontSize: 20 }}><CoinBadge /></strong><span className="muted" style={{ fontSize: 12 }}>金币余额</span></div>
          <div className="col" style={{ alignItems: 'center', flex: 1 }}><strong style={{ fontSize: 20 }}>Lv.5</strong><span className="muted" style={{ fontSize: 12 }}>默契等级</span></div>
        </div>

        <div className="muted" style={{ margin: '4px 0 8px', fontWeight: 700 }}>全部模块</div>
        <ModuleGrid onOpen={(to) => nav(to)} />

        <div className="muted" style={{ margin: '16px 0 8px', fontWeight: 700 }}>更多</div>
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          {items.map(([label, ico, fn], i) => (
            <button key={label} className="row between" style={{ width: '100%', padding: '14px 16px', borderTop: i ? '1px solid #EDEDED' : 'none' }} onClick={() => { sfx.tap(); fn() }}>
              <span className="row gap12"><span style={{ fontSize: 20 }}>{ico}</span><strong style={{ fontSize: 14 }}>{label}</strong></span>
              <span className="muted">›</span>
            </button>
          ))}
        </div>
        <p className="muted" style={{ textAlign: 'center', marginTop: 16, fontSize: 12 }}>蘑菇王国·双人冒险 v0.1 · 演示版</p>
        <button className="btn ghost block" style={{ margin: '14px 0 24px', color: '#E52521', borderColor: '#E52521' }}
          onClick={() => { if (confirm('确定退出登录？')) { sfx.tap(); logout() } }}>退出登录</button>
      </div>
    </div>
  )
}
