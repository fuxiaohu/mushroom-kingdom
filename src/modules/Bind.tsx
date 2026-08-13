import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../state/store'
import { sfx } from '../sound/sfx'
import { TopBar } from '../components/ui'
import { getToken } from '../state/api'

export default function Bind() {
  const { state, sendBindInvite, confirmInvite, rejectInvite, unbindPartner, refreshMe, refreshInvites } = useStore()
  const nav = useNavigate()
  const me = state.me
  const [phone, setPhone] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  // 真实跨设备模式：登录且拿到后端 token
  const online = state.loggedIn && !!getToken()
  const bound = !!state.profile.partnerPhone

  // 进页面立刻同步一次，之后由 store 每 8 秒轮询
  useEffect(() => {
    if (online) { refreshMe(); refreshInvites() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online])

  const sent = state.invitations.filter(i => i.fromPhone === me?.phone)
  const received = state.invitations.filter(i => i.toPhone === me?.phone && i.status === 'pending')

  const doSend = async () => {
    if (busy) return
    setBusy(true)
    const r = await sendBindInvite(phone)
    setBusy(false)
    setNote(r.msg)
    if (r.ok) { sfx.coin(); setPhone('') } else alert(r.msg)
  }

  const doConfirm = async (id: string) => {
    if (busy) return
    setBusy(true)
    const r = await confirmInvite(id)
    setBusy(false)
    alert(r.msg || (r.ok ? '绑定成功！双人功能已解锁 🎉' : '操作失败'))
  }

  const doUnbind = async () => {
    if (!confirm('确定解除与 ' + state.profile.partnerName + ' 的绑定吗？解绑后双人数据将不再共享。')) return
    setBusy(true)
    const r = await unbindPartner()
    setBusy(false)
    alert(r.msg)
  }

  const statusText = (s: string) =>
    s === 'pending' ? '⏳ 等待对方确认' : s === 'accepted' ? '✅ 已绑定' : s === 'rejected' ? '❌ 对方已拒绝' : '⚪ 已失效'

  return (
    <div className="page-nopad">
      <TopBar title="情侣绑定" right={<span />} />
      <div className="page">
        {!me ? (
          <div className="card" style={{ textAlign: 'center', background: 'linear-gradient(135deg,#E52521,#FBD000)', color: '#fff', border: 'none' }}>
            <div style={{ fontSize: 46 }}>🔒</div>
            <h3 style={{ margin: '8px 0' }}>请先登录</h3>
            <p style={{ opacity: .92, fontSize: 13, margin: 0 }}>登录后才能向对方发送绑定邀请</p>
            <button className="btn block" style={{ marginTop: 14, background: '#fff', color: '#E52521' }} onClick={() => nav('/login')}>去登录</button>
          </div>
        ) : (
          <div className="card" style={{ textAlign: 'center', background: 'linear-gradient(135deg,#E52521,#FBD000)', color: '#fff', border: 'none' }}>
            <div style={{ fontSize: 50 }}>🍄👑</div>
            <h3 style={{ margin: '8px 0' }}>{bound ? `已与 ${state.profile.partnerName} 绑定` : '和 TA 绑定，开启双人冒险'}</h3>
            <p style={{ opacity: .92, fontSize: 13, margin: 0 }}>
              {bound
                ? (state.profile.bindDate
                    ? `相恋 ${Math.floor((Date.now() - new Date(state.profile.bindDate).getTime()) / 864e5) + 1} 天 · 双人数据已云端共享`
                    : '双人数据已云端共享')
                : '输入对方手机号，TA 在自己手机上确认后即可绑定'}
            </p>
            {bound && <button className="btn block" style={{ marginTop: 14, background: 'rgba(255,255,255,.22)' }} onClick={doUnbind}>解除绑定</button>}
          </div>
        )}

        {/* 连接状态提示 */}
        {me && (
          <div className="card row gap8" style={{ marginTop: 14, alignItems: 'center', fontSize: 12 }}>
            <span style={{ fontSize: 16 }}>{online ? '🛰️' : '📴'}</span>
            <span className="muted">
              {online
                ? '已连接云端服务器：绑定在两台手机之间真实生效，双方的提醒、聊天、相册自动同步。'
                : '未连接服务器（离线演示模式）：绑定仅在本机有效。请先登录，或到「设置 → 服务器地址」检查连接。'}
            </span>
          </div>
        )}

        {/* 发送邀请 */}
        {me && !bound && (
          <div className="card" style={{ marginTop: 14 }}>
            <div className="muted" style={{ fontWeight: 700, marginBottom: 8 }}>输入对方手机号发送邀请</div>
            <div className="row gap8">
              <input value={phone} onChange={e => setPhone(e.target.value.replace(/\D/g, ''))} placeholder="对方手机号" inputMode="numeric" maxLength={11}
                style={{ flex: 1, border: '2px solid #EDEDED', borderRadius: 12, padding: '12px 14px', fontSize: 16, outline: 'none' }} />
              <button className="btn" style={{ background: '#E52521', opacity: busy ? .6 : 1 }} onClick={doSend}>{busy ? '…' : '发送'}</button>
            </div>
            {note && <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>{note}</div>}
            {online && <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>提示：对方需要先用该手机号在 App 内注册过。</div>}
          </div>
        )}

        {/* 我收到的邀请：在对方的设备上真实弹出 */}
        {me && received.length > 0 && (
          <div className="card" style={{ marginTop: 14 }}>
            <div className="muted" style={{ fontWeight: 700, marginBottom: 8 }}>📨 我收到的绑定邀请</div>
            {received.map(i => (
              <div key={i.id} className="row between" style={{ alignItems: 'center', padding: '10px 0', borderTop: '1px solid #EDEDED' }}>
                <div className="row gap8">
                  <span style={{ fontSize: 26 }}>{i.fromAvatar}</span>
                  <div className="col">
                    <strong style={{ fontSize: 14 }}>{i.fromName}</strong>
                    <span className="muted" style={{ fontSize: 12 }}>{i.fromPhone}</span>
                  </div>
                </div>
                <div className="row gap8">
                  <button className="btn ghost" onClick={() => { sfx.tap(); rejectInvite(i.id) }}>拒绝</button>
                  <button className="btn" style={{ background: '#43B047' }} onClick={() => doConfirm(i.id)}>确认</button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 我发出的邀请 */}
        {me && sent.length > 0 && (
          <div className="card" style={{ marginTop: 14 }}>
            <div className="muted" style={{ fontWeight: 700, marginBottom: 8 }}>我发出的邀请</div>
            {sent.map(i => (
              <div key={i.id} className="row between" style={{ alignItems: 'center', padding: '10px 0', borderTop: '1px solid #EDEDED' }}>
                <div className="col">
                  <strong style={{ fontSize: 14 }}>→ {i.toName || i.toPhone}</strong>
                  <span className="muted" style={{ fontSize: 12 }}>{statusText(i.status)}</span>
                </div>
                {i.status === 'pending' && !online && (
                  <button className="btn ghost" style={{ fontSize: 11 }} title="离线演示：模拟对方在其手机上确认"
                    onClick={() => doConfirm(i.id)}>（演示）模拟对方确认</button>
                )}
                {i.status === 'pending' && online && <span className="badge">等待中</span>}
              </div>
            ))}
          </div>
        )}

        {/* 我的邀请码 */}
        {me && (
          <div className="card" style={{ marginTop: 14, textAlign: 'center' }}>
            <div className="muted" style={{ fontWeight: 700 }}>我的邀请码</div>
            <div style={{ fontSize: 26, fontWeight: 900, color: '#E52521', letterSpacing: 3, margin: '6px 0' }}>{state.profile.inviteCode || '—'}</div>
            <div className="muted" style={{ fontSize: 12 }}>把手机号告诉 TA，让 TA 在自己手机上收邀请更快</div>
          </div>
        )}
      </div>
    </div>
  )
}
