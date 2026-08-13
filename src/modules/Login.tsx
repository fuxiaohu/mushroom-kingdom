import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../state/store'
import { sfx } from '../sound/sfx'
import { TopBar } from '../components/ui'

type Mode = 'pwd' | 'code' | 'register'

export default function Login() {
  const { login, loginByCode, register } = useStore()
  const nav = useNavigate()
  const [mode, setMode] = useState<Mode>('pwd')
  const [phone, setPhone] = useState('')
  const [pwd, setPwd] = useState('')
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [gender, setGender] = useState<'male' | 'female' | null>(null)
  const [codeSent, setCodeSent] = useState(false)
  const [err, setErr] = useState('')       // 页面内错误提示（替代 alert）
  const [info, setInfo] = useState('')     // 页面内提示

  const validPhone = /^\d{6,}$/.test(phone)

  const switchMode = (m: Mode) => { sfx.tap(); setMode(m); setErr(''); setInfo('') }

  const doLogin = () => {
    setErr(''); setInfo('')
    if (!validPhone) { setErr('请输入正确的手机号'); return }
    let ok = false
    if (mode === 'pwd') {
      if (!pwd) { setErr('请输入密码'); return }
      ok = login(phone, pwd)
      if (!ok) { setErr('手机号或密码错误'); return }
    } else {
      if (!code || code.length < 4) { setErr('请输入验证码（演示：任意 4 位以上数字）'); return }
      ok = loginByCode(phone, code)
      if (!ok) { setErr('验证码错误'); return }
    }
    sfx.horn()
    nav('/')
  }

  const doRegister = () => {
    setErr(''); setInfo('')
    if (!validPhone) { setErr('请输入正确的手机号'); return }
    if (mode === 'register' && !name.trim()) { setErr('请输入昵称'); return }
    if (!gender) { setErr('请选择你的性别（男生与女生的界面功能稍有区别）'); return }
    if (!pwd) { setErr('请设置密码'); return }
    const ok = register(phone, name.trim(), pwd, gender)
    if (!ok) { setErr('该手机号已注册，请直接登录'); return }
    sfx.horn()
    nav('/')
  }

  const sendCode = () => {
    setErr(''); setInfo('')
    if (!validPhone) { setErr('请先输入手机号'); return }
    setCodeSent(true)
    sfx.tap()
    setInfo('验证码已发送（演示环境：任意 4 位以上数字即可登录）')
  }

  const inputStyle = { width: '100%', border: '2px solid #EDEDED', borderRadius: 12, padding: '12px 14px', fontSize: 16, outline: 'none' }

  return (
    <div className="page-nopad">
      <TopBar title="登录 / 注册" right={<span />} />
      <div className="page">
        <div className="card" style={{ textAlign: 'center', background: 'linear-gradient(135deg,#049CD8,#43B047)', color: '#fff', border: 'none' }}>
          <div style={{ fontSize: 48 }}>🍄👑</div>
          <h3 style={{ margin: '8px 0 2px' }}>蘑菇王国·双人冒险</h3>
          <p style={{ opacity: .92, fontSize: 13, margin: 0 }}>登录后开启你们的专属世界</p>
        </div>

        {/* 方式切换 */}
        <div className="seg" style={{ marginTop: 14 }}>
          <button className={mode === 'pwd' ? 'on' : ''} onClick={() => switchMode('pwd')}>密码登录</button>
          <button className={mode === 'code' ? 'on' : ''} onClick={() => switchMode('code')}>验证码登录</button>
          <button className={mode === 'register' ? 'on' : ''} onClick={() => switchMode('register')}>注册</button>
        </div>

        <div className="card" style={{ marginTop: 14 }}>
          <input value={phone} onChange={e => { setPhone(e.target.value.replace(/\D/g, '')); setErr('') }} placeholder="手机号" inputMode="numeric" maxLength={11} style={inputStyle} />

          {mode === 'register' && (
            <input value={name} onChange={e => { setName(e.target.value); setErr('') }} placeholder="昵称（如：小明）" style={{ ...inputStyle, marginTop: 12 }} />
          )}

          {mode === 'register' && (
            <div className="row gap8" style={{ marginTop: 12 }}>
              <button className={'chip' + (gender === 'female' ? ' on' : '')} style={{ flex: 1, padding: '12px 0' }} onClick={() => { sfx.tap(); setGender('female'); setErr('') }}>👧 我是女生</button>
              <button className={'chip' + (gender === 'male' ? ' on' : '')} style={{ flex: 1, padding: '12px 0' }} onClick={() => { sfx.tap(); setGender('male'); setErr('') }}>👦 我是男生</button>
            </div>
          )}
          {mode === 'register' && (
            <div className="muted" style={{ fontSize: 11, marginTop: 6 }}>男生与女生的界面功能稍有区别，请按实际情况选择</div>
          )}

          {mode === 'pwd' ? (
            <input value={pwd} onChange={e => { setPwd(e.target.value); setErr('') }} type="password" placeholder="密码" style={{ ...inputStyle, marginTop: 12 }} />
          ) : mode === 'code' ? (
            <div className="row gap8" style={{ marginTop: 12 }}>
              <input value={code} onChange={e => { setCode(e.target.value.replace(/\D/g, '')); setErr('') }} placeholder="验证码" inputMode="numeric" style={{ ...inputStyle, flex: 1 }} />
              <button className="btn ghost" style={{ whiteSpace: 'nowrap' }} onClick={sendCode}>{codeSent ? '重新发送' : '获取验证码'}</button>
            </div>
          ) : (
            <input value={pwd} onChange={e => { setPwd(e.target.value); setErr('') }} type="password" placeholder="设置密码（至少 6 位）" style={{ ...inputStyle, marginTop: 12 }} />
          )}

          {/* 页面内提示：替代原生 alert（预览环境 alert 常被吞） */}
          {err && (
            <div style={{ marginTop: 12, padding: '10px 12px', borderRadius: 10, background: '#FDECEA', color: '#E52521', fontSize: 13, fontWeight: 700, lineHeight: 1.5 }}>
              ⚠️ {err}
            </div>
          )}
          {info && (
            <div style={{ marginTop: 12, padding: '10px 12px', borderRadius: 10, background: '#E3F2FD', color: '#049CD8', fontSize: 13, lineHeight: 1.5 }}>
              ℹ️ {info}
            </div>
          )}

          {mode === 'register'
            ? <button className="btn block" style={{ marginTop: 14 }} onClick={doRegister}>注册并登录</button>
            : <button className="btn block" style={{ marginTop: 14 }} onClick={doLogin}>{mode === 'pwd' ? '登录' : '验证码登录'}</button>}
        </div>

        <p className="muted" style={{ textAlign: 'center', fontSize: 12, marginTop: 14 }}>
          账号仅保存在本机浏览器，用于体验情侣双人功能（数据不会上传）
        </p>
      </div>
    </div>
  )
}
