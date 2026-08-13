import { useLayoutEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore, loveDays, dateKey } from '../state/store'
import { sfx } from '../sound/sfx'
import { CoinIcon, HomeIcon, ChatIcon, HealthIcon, BookIcon, CalendarIcon, ShirtIcon, GameIcon, AlbumIcon } from '../assets/icons'
import { IllHome, IllChat, IllHealth, IllEnglish, IllPeriod, IllOutfit, IllGames, IllAlbum } from '../assets/illustrations'

type Board = { key: string; label: string; to: string; Icon: any; Ill: any; color: string; name: string; desc: string }

const BOARDS: Board[] = [
  { key: 'home', label: '首页', to: '/', Icon: HomeIcon, Ill: IllHome, color: '#E52521', name: '蘑菇王国', desc: '我们的双人冒险世界' },
  { key: 'chat', label: '聊天管道', to: '/chat', Icon: ChatIcon, Ill: IllChat, color: '#E52521', name: '聊天管道', desc: '顶一下、送金币，和 TA 实时互动' },
  { key: 'health', label: '蘑菇屋管家', to: '/health', Icon: HealthIcon, Ill: IllHealth, color: '#43B047', name: '蘑菇屋管家', desc: '喝水吃药睡觉，蘑菇人提醒你' },
  { key: 'english', label: '砖块单词库', to: '/english', Icon: BookIcon, Ill: IllEnglish, color: '#049CD8', name: '砖块单词库', desc: '每天几个词，闯关学英语' },
  { key: 'period', label: '桃花公主日历', to: '/period', Icon: CalendarIcon, Ill: IllPeriod, color: '#E52521', name: '桃花公主日历', desc: '周期预测与守护任务' },
  { key: 'games', label: '小游戏世界', to: '/games', Icon: GameIcon, Ill: IllGames, color: '#FBD000', name: '小游戏世界', desc: '双人小游戏大集合' },
  { key: 'outfit', label: '奇诺比奥衣帽间', to: '/outfit', Icon: ShirtIcon, Ill: IllOutfit, color: '#FBD000', name: '奇诺比奥衣帽间', desc: 'AI 换衣，每天美美哒' },
  { key: 'album', label: '时光记忆', to: '/album', Icon: AlbumIcon, Ill: IllAlbum, color: '#049CD8', name: '时光记忆', desc: '云端相册，珍藏每一刻' },
]

export default function Home() {
  const { state, addCoins, logout } = useStore()
  const nav = useNavigate()
  const { profile, loggedIn, me } = state
  const days = loveDays(profile.bindDate)
  const pendingRecv = state.invitations.filter(i => i.toPhone === me?.phone && i.status === 'pending')
  const [active, setActive] = useState(0)
  const [panelH, setPanelH] = useState(0)
  const [signedDay, setSignedDay] = useState(() => { try { return localStorage.getItem('mk-signin-v1') || '' } catch { return '' } })
  const scrollRef = useRef<HTMLDivElement>(null)

  // 签到 +10🪙：每日仅一次（持久化日期，防重复刷）
  const doSignin = () => {
    const t = dateKey(0)
    if (signedDay === t) { sfx.tap(); return }
    setSignedDay(t)
    try { localStorage.setItem('mk-signin-v1', t) } catch { /* ignore */ }
    sfx.coin(); addCoins(10)
  }

  // 实测展示区高度，避免依赖百分比高度（华为浏览器不解析 flex 父级的百分比）
  useLayoutEffect(() => {
    const sc = scrollRef.current
    if (!sc) return
    const measure = () => setPanelH(sc.clientHeight)
    measure()
    window.addEventListener('resize', measure)
    window.addEventListener('orientationchange', measure)
    return () => {
      window.removeEventListener('resize', measure)
      window.removeEventListener('orientationchange', measure)
    }
  }, [])

  const goTo = (i: number) => {
    sfx.tap()
    setActive(i)
    if (panelH && scrollRef.current) {
      scrollRef.current.scrollTo({ top: i * panelH, behavior: 'smooth' })
    } else if (scrollRef.current) {
      const el = scrollRef.current
      el.scrollTo({ top: i * (el.clientHeight || 1), behavior: 'smooth' })
    }
  }

  const onScroll = () => {
    const el = scrollRef.current
    if (!el || !panelH) return
    const idx = Math.round(el.scrollTop / panelH)
    if (idx !== active && idx >= 0 && idx < BOARDS.length) setActive(idx)
  }

  return (
    <div className="home-wrap">
      {/* 顶栏 */}
      <header className="home-head">
        <div className="row gap8">
          <span style={{ fontSize: 26 }}>🍄</span>
          <strong style={{ fontSize: 16 }}>蘑菇王国·双人冒险</strong>
        </div>
        {loggedIn
          ? <div className="row gap8">
              <div className="coin" style={{ background: '#fff7d6', borderRadius: 999, padding: '4px 10px' }}><CoinIcon size={16} /> {profile.coins}</div>
              <button className="btn" style={{ background: '#fff', color: '#E52521', border: '1px solid #E52521', padding: '6px 12px', fontSize: 13 }} onClick={() => { sfx.tap(); logout() }}>退出登录</button>
            </div>
          : <button className="btn" style={{ background: '#E52521', padding: '6px 14px', fontSize: 13 }} onClick={() => { sfx.tap(); nav('/login') }}>登录</button>}
      </header>

      <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
        {/* 左侧导航 */}
        <nav className="rail">
          {BOARDS.map((b, i) => (
            <button key={b.key} className={'rail-item' + (active === i ? ' active' : '')} onClick={() => goTo(i)}>
              <span className="rail-ico" style={{ background: b.color + '22' }}><b.Icon size={24} /></span>
              <span className="rail-label">{b.label}</span>
            </button>
          ))}
          <div className="rail-fade" />
        </nav>

        {/* 中间插画展示 */}
        <main className="showcase" ref={scrollRef} onScroll={onScroll}>
          {BOARDS.map((b, i) => {
            const isHome = b.key === 'home'
            return (
              <section key={b.key} className="panel fade-up" style={{ height: panelH || '100%' }}>
                <div className="ill-card" style={{ background: `linear-gradient(160deg, ${b.color}18, ${b.color}30)` }}>
                  <b.Ill />
                </div>

                {isHome ? (
                  loggedIn ? (
                    <>
                      <div className="card" style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12 }}>
                        <span style={{ fontSize: 34 }}>{profile.avatar}</span>
                        <div className="col" style={{ flex: 1 }}>
                          <strong style={{ fontSize: 18 }}>{profile.nickname}</strong>
                          {profile.bindDate
                            ? <span className="muted" style={{ color: '#E52521', fontWeight: 700 }}>💞 相恋 {days} 天 · 和 {profile.partnerName}</span>
                            : <span className="muted">尚未绑定情侣 · 邀请码 {profile.inviteCode}</span>}
                        </div>
                      </div>

                      {pendingRecv.length > 0 && (
                        <div className="card" style={{ width: '100%', background: '#E5252110', border: '1px solid #E52521' }}>
                          <div className="muted" style={{ fontSize: 13 }}>📨 收到 {pendingRecv.length} 条绑定邀请</div>
                          <button className="btn block" style={{ marginTop: 8, background: '#E52521' }} onClick={() => { sfx.tap(); nav('/bind') }}>去确认</button>
                        </div>
                      )}

                      <div className="row gap8" style={{ width: '100%' }}>
                        <button className="btn gold" style={{ flex: 1, opacity: signedDay === dateKey(0) ? .6 : 1 }} onClick={doSignin}>{signedDay === dateKey(0) ? '今日已签到 ✓' : '签到 +10🪙'}</button>
                        <button className="btn" style={{ flex: 1 }} onClick={() => { sfx.tap(); nav('/bind') }}>{profile.bindDate ? '情侣主页' : '情侣绑定'}</button>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="card" style={{ width: '100%', textAlign: 'center', background: '#F5F5F5', border: '2px dashed #E52521' }}>
                        <div style={{ fontSize: 40 }}>🔒</div>
                        <strong style={{ fontSize: 17 }}>你还未登录</strong>
                        <p className="muted" style={{ margin: '6px 0 0', fontSize: 13 }}>登录后开启你们的双人冒险世界</p>
                      </div>
                      <button className="btn block" style={{ background: '#E52521' }} onClick={() => { sfx.tap(); nav('/login') }}>登录 / 注册</button>
                      <p className="muted" style={{ fontSize: 12, textAlign: 'center' }}>支持手机号+密码 或 手机号+验证码</p>
                    </>
                  )
                ) : (
                  <>
                    <h2 style={{ margin: 0 }}>{b.name}</h2>
                    <p className="muted" style={{ margin: 0 }}>{b.desc}</p>
                    <button className="btn block" style={{ background: b.color }} onClick={() => { sfx.tap(); nav(b.to) }}>进入 {b.label}</button>
                  </>
                )}
              </section>
            )
          })}
        </main>
      </div>

    </div>
  )
}
