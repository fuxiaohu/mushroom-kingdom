import { useState } from 'react'
import { useStore } from '../state/store'
import { sfx } from '../sound/sfx'
import { TopBar } from '../components/ui'
import { CoinIcon } from '../assets/icons'
import { getApiBase, setApiBase, pingBase, isNativeApp } from '../state/api'

export default function Settings() {
  const { state, setSettings } = useStore()
  const s = state.settings
  const [showServer, setShowServer] = useState(false)
  const [base, setBase] = useState(getApiBase())
  const [testing, setTesting] = useState(false)
  const [result, setResult] = useState('')

  const doTest = async () => {
    setTesting(true); setResult('')
    const r = await pingBase(base || location.origin)
    setTesting(false)
    setResult((r.ok ? '✅ ' : '❌ ') + r.msg)
  }
  const doSave = () => {
    setApiBase(base)
    alert('已保存，重新进入页面后生效')
    setShowServer(false)
  }

  return (
    <div className="page-nopad">
      <TopBar title="设置" />
      <div className="page">
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div className="row between" style={{ padding: '14px 16px', borderBottom: '1px solid #EDEDED' }}>
            <span className="row gap12">🔊 音效</span>
            <button className={'chip' + (s.sound ? ' on' : '')} onClick={() => { sfx.tap(); setSettings({ sound: !s.sound }) }}>{s.sound ? '开' : '关'}</button>
          </div>
          <div className="row between" style={{ padding: '14px 16px', borderBottom: '1px solid #EDEDED' }}>
            <span className="row gap12">🔕 消息免打扰</span>
            <button className={'chip' + (s.dnd ? ' on' : '')} onClick={() => { sfx.tap(); setSettings({ dnd: !s.dnd }) }}>{s.dnd ? '开' : '关'}</button>
          </div>
          <div className="row between" style={{ padding: '14px 16px' }}>
            <span className="row gap12">🎨 主题背景</span>
            <span className="badge">马里奥红</span>
          </div>
        </div>

        <div className="card" style={{ marginTop: 14, padding: 0, overflow: 'hidden' }}>
          <button className="row between" style={{ width: '100%', padding: '14px 16px', borderBottom: '1px solid #EDEDED' }} onClick={() => { sfx.tap(); setBase(getApiBase()); setResult(''); setShowServer(true) }}>
            <span className="row gap12">🛰️ 服务器地址</span>
            <span className="muted" style={{ fontSize: 12, maxWidth: 170, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{getApiBase() || '同源（网页版）'} ›</span>
          </button>
          <button className="row between" style={{ width: '100%', padding: '14px 16px', borderBottom: '1px solid #EDEDED' }} onClick={() => sfx.tap()}><span className="row gap12">🔔 推送管理</span><span className="muted">›</span></button>
          <button className="row between" style={{ width: '100%', padding: '14px 16px', borderBottom: '1px solid #EDEDED' }} onClick={() => alert('隐私：本地数据 AES-256 加密（演示）')}><span className="row gap12">🔒 隐私与加密</span><span className="muted">›</span></button>
          <button className="row between" style={{ width: '100%', padding: '14px 16px', borderBottom: '1px solid #EDEDED' }} onClick={() => sfx.tap()}><span className="row gap12">📴 清除缓存</span><span className="muted">›</span></button>
          <button className="row between" style={{ width: '100%', padding: '14px 16px' }} onClick={() => alert('关于蘑菇王国 v0.1')}><span className="row gap12">ℹ️ 关于</span><span className="muted">›</span></button>
        </div>

        <div className="card row gap8" style={{ marginTop: 14, justifyContent: 'center' }}>
          <CoinIcon size={18} /><span className="muted">金币用于兑换虚拟道具与愿望券</span>
        </div>
      </div>

      {/* 服务器地址：App 版必须指向后端所在电脑/服务器，网页版留空即可 */}
      {showServer && (
        <div className="overlay" onClick={() => setShowServer(false)}>
          <div className="sheet" onClick={e => e.stopPropagation()}>
            <div className="row between" style={{ alignItems: 'center' }}>
              <h3 style={{ margin: 0 }}>服务器地址</h3>
              <button className="chip" onClick={() => setShowServer(false)}>✕ 关闭</button>
            </div>
            <p className="muted" style={{ fontSize: 12, marginTop: 8 }}>
              {isNativeApp()
                ? '手机 App 需要连接到运行后端的电脑。确保手机与电脑在同一 Wi-Fi，填写形如 http://192.168.2.4:8788'
                : '网页版通常留空（与页面同源）。如需连接其它服务器再填写。'}
            </p>
            <input value={base} onChange={e => setBase(e.target.value.trim())} placeholder="http://192.168.2.4:8788"
              autoCapitalize="off" autoCorrect="off" spellCheck={false}
              style={{ width: '100%', border: '2px solid #EDEDED', borderRadius: 12, padding: '12px 14px', fontSize: 15, outline: 'none', marginTop: 6 }} />
            <div className="row gap8" style={{ marginTop: 10 }}>
              {['http://192.168.2.4:8788', 'http://10.0.2.2:8788'].map(p => (
                <button key={p} className="chip" style={{ fontSize: 11 }} onClick={() => setBase(p)}>{p}</button>
              ))}
            </div>
            {result && <div className="muted" style={{ fontSize: 12, marginTop: 10 }}>{result}</div>}
            <div className="row gap8" style={{ marginTop: 14 }}>
              <button className="btn ghost" style={{ flex: 1 }} onClick={doTest}>{testing ? '测试中…' : '测试连接'}</button>
              <button className="btn" style={{ flex: 1 }} onClick={doSave}>保存</button>
            </div>
            <button className="btn ghost block" style={{ marginTop: 8, color: '#888', boxShadow: 'inset 0 0 0 2px #ccc' }}
              onClick={() => { setApiBase(''); setBase(getApiBase()); setResult('已恢复默认'); }}>恢复默认</button>
          </div>
        </div>
      )}
    </div>
  )
}
