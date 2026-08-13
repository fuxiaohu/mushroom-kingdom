import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { useStore, dateKey } from '../state/store'
import { sfx } from '../sound/sfx'
import { TopBar, CoinBadge } from '../components/ui'
import { ShirtIcon, CoinIcon, StarIcon } from '../assets/icons'
import {
  CLOTHES, recommendOutfit, wmoToTag, bodyLabel, generateOutfitImage,
  type Cloth, type WeatherTag, type BodyTag, type UserProfile, type OutfitPick, type OccasionTag, type StyleTag,
} from '../data/clothes'

const OCCASIONS: OccasionTag[] = ['通勤', '约会', '运动', '正式', '居家', '旅行']
const BODIES: BodyTag[] = ['瘦', '标准', '微胖', '健壮']
const STYLES: StyleTag[] = ['简约', '复古', '潮流', '清新', '甜美', '通勤']
const HAIRS = ['短发', '长发', '卷发', '马尾', '寸头', '丸子头']

const WEATHER_EMOJI: Record<WeatherTag, string> = { 炎热: '☀️', 温暖: '⛅', 凉爽: '🌤️', 寒冷: '🧥', 雨天: '🌧️', 雪天: '❄️' }
function weatherLabel(tag: WeatherTag, temp: number) { return `${WEATHER_EMOJI[tag]} ${tag} ${temp}°C` }

type Flow = null | 'camera' | 'profile' | 'result' | 'closet' | 'quiz'

export default function Outfit() {
  const { state, addOutfit, consumeOutfit } = useStore()
  const coins = state.profile.coins
  const today = dateKey(0)
  const usedToday = state.outfitQuota.day === today ? state.outfitQuota.used : 0
  const freeLeft = Math.max(0, 3 - usedToday)

  const [flow, setFlow] = useState<Flow>(null)
  const [photo, setPhoto] = useState<string | null>(null)
  const [camErr, setCamErr] = useState('')
  const [weather, setWeather] = useState<{ tag: WeatherTag; temp: number; label: string }>({ tag: '温暖', temp: 24, label: '温暖 24°C' })
  const [weatherLoading, setWeatherLoading] = useState(false)
  const [manualWeather, setManualWeather] = useState(false)
  const [weatherNote, setWeatherNote] = useState('')

  const [gender, setGender] = useState<'女' | '男' | '其他'>('女')
  const [age, setAge] = useState(25)
  const [body, setBody] = useState<BodyTag>('标准')
  const [hair, setHair] = useState('长发')
  const [occ, setOcc] = useState<OccasionTag>('通勤')
  const [sty, setSty] = useState<StyleTag>('简约')
  const [result, setResult] = useState<OutfitPick | null>(null)
  const [genImg, setGenImg] = useState<string | null>(null)
  const [genLoading, setGenLoading] = useState(false)

  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)

  // —— 天气：尝试定位 + open-meteo（免密钥），失败回退手动 ——
  useEffect(() => {
    let alive = true
    const load = async () => {
      if (manualWeather) return
      setWeatherLoading(true)
      setWeatherNote('')
      try {
        if (!navigator.geolocation) throw new Error('no geo')
        const pos: GeolocationPosition = await new Promise((res, rej) => {
          navigator.geolocation.getCurrentPosition(res, rej, { timeout: 5000, maximumAge: 600000 })
        })
        const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${pos.coords.latitude}&longitude=${pos.coords.longitude}&current=temperature_2m,weather_code`)
        const j = await r.json()
        const temp = Math.round(j?.current?.temperature_2m ?? 24)
        const tag = wmoToTag(j?.current?.weather_code ?? 2, temp)
        if (alive) { setWeather({ tag, temp, label: weatherLabel(tag, temp) }); setWeatherNote('') }
      } catch {
        // 非安全环境（如局域网 http 链接）定位会被禁用：自动切手动，让用户选真实天气
        if (alive) { setManualWeather(true); setWeatherNote('未能自动定位（当前访问方式不支持定位）。已切到手动，请点选今天的真实天气。') }
      } finally { if (alive) setWeatherLoading(false) }
    }
    load()
    return () => { alive = false }
  }, [manualWeather])

  // —— 摄像头 ——
  const stopCam = () => { streamRef.current?.getTracks().forEach(t => t.stop()); streamRef.current = null }
  const startCam = async () => {
    setCamErr('')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false })
      streamRef.current = stream
      if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play() }
    } catch {
      setCamErr('无法访问摄像头：浏览器要求安全环境。电脑请用 http://localhost:5173 打开；手机请用 https://192.168.2.4:5174 打开；或直接用「上传照片」。')
    }
  }
  const capture = () => {
    const v = videoRef.current
    if (!v || !v.videoWidth) return
    const c = document.createElement('canvas')
    c.width = v.videoWidth; c.height = v.videoHeight
    c.getContext('2d')?.drawImage(v, 0, 0)
    setPhoto(c.toDataURL('image/jpeg', 0.85))
    stopCam()
    setFlow('profile')
  }
  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (!f) return
    const r = new FileReader()
    r.onload = () => { setPhoto(r.result as string); setFlow('profile') }
    r.readAsDataURL(f)
  }
  // 离开相机流程时关掉摄像头
  useEffect(() => { if (flow !== 'camera') stopCam() }, [flow])
  // 进入相机流程时自动启动摄像头（之前漏调用，导致一直黑屏）
  useEffect(() => { if (flow === 'camera') { void startCam() } }, [flow])

  const runAI = async () => {
    const r = consumeOutfit()
    if (!r.ok) { alert('今日 3 次免费已用完，且金币不足（每次 10🪙），去做任务赚金币吧～'); return }
    const profile: UserProfile = { gender, age, body, hair, occasion: occ, style: sty }
    const pick = recommendOutfit(profile, weather.tag)
    setResult(pick)
    setGenImg(null)
    setGenLoading(true)
    setFlow('result')
    const img = await generateOutfitImage(profile, pick)
    setGenImg(img)
    setGenLoading(false)
    sfx.ding()
  }

  const save = () => {
    if (!result) return
    const items: Cloth[] = [result.dress, result.top, result.bottom, result.outer, result.shoes, result.acc].filter(Boolean) as Cloth[]
    addOutfit({
      id: 'o' + Date.now(),
      date: new Date().toLocaleDateString('zh-CN'),
      occasion: occ,
      bodyType: bodyLabel(body),
      skinTone: hair,
      style: sty,
      plan: result.tip,
      products: items.map(i => ({ name: i.name, price: i.price, platform: i.platform })),
      photo: genImg || photo || undefined,
    })
    sfx.ding()
    alert('已保存到「我的衣橱」📖')
  }

  // —— 换装预览：把挑中的衣服以 emoji 叠在照片上（示意，非真实图像合成）——
  const overlayItems = (): { c: Cloth; top: string; size: number }[] => {
    if (!result) return []
    const out: { c: Cloth; top: string; size: number }[] = []
    if (result.outer) out.push({ c: result.outer, top: '26%', size: 64 })
    if (result.dress) out.push({ c: result.dress, top: '30%', size: 60 })
    else {
      if (result.top) out.push({ c: result.top, top: '28%', size: 56 })
      if (result.bottom) out.push({ c: result.bottom, top: '56%', size: 56 })
    }
    if (result.shoes) out.push({ c: result.shoes, top: '82%', size: 40 })
    if (result.acc) out.push({ c: result.acc, top: '10%', size: 34 })
    return out
  }

  const itemList = (): Cloth[] => {
    if (!result) return []
    return [result.dress, result.top, result.bottom, result.outer, result.shoes, result.acc].filter(Boolean) as Cloth[]
  }

  return (
    <div className="page-nopad">
      <TopBar title="奇诺比奥衣帽间" right={<CoinBadge />} />

      {/* 天气栏 */}
      <div className="row gap8" style={{ padding: '12px 16px', background: 'linear-gradient(90deg,#049CD8,#43B047)', color: '#fff' }}>
        <span style={{ fontSize: 22 }}>{weatherLoading ? '⏳' : WEATHER_EMOJI[weather.tag]}</span>
        <div className="col" style={{ flex: 1 }}>
          <strong>{weather.label}</strong>
          <span style={{ fontSize: 12, opacity: .9 }}>{weatherLoading ? '定位获取天气中…' : ''}</span>
        </div>
        <button className="chip" style={{ background: 'rgba(255,255,255,.3)', color: '#fff' }} onClick={() => setManualWeather(v => !v)}>{manualWeather ? '自动' : '手动'}</button>
      </div>
      {manualWeather && (
        <div className="row gap8" style={{ padding: '8px 16px', flexWrap: 'wrap', background: '#eef' }}>
          {(['炎热', '温暖', '凉爽', '寒冷', '雨天', '雪天'] as WeatherTag[]).map(w => (
            <button key={w} className={'chip' + (weather.tag === w ? ' on' : '')} onClick={() => setWeather({ tag: w, temp: weather.temp, label: weatherLabel(w, weather.temp) })}>{WEATHER_EMOJI[w]} {w}</button>
          ))}
          <input type="number" value={weather.temp} onChange={e => setWeather(s => ({ ...s, temp: +e.target.value, label: weatherLabel(s.tag, +e.target.value) }))}
            style={{ width: 56, borderRadius: 999, border: '1px solid #ccc', padding: '4px 8px' }} />°C
          {weatherNote && <span style={{ width: '100%', color: '#E52521', fontSize: 12 }}>{weatherNote}</span>}
        </div>
      )}

      <div className="page">
        {/* AI换衣主按钮 */}
        <div className="card" style={{ background: 'linear-gradient(135deg,#FBD000,#E52521)', color: '#fff', border: 'none' }}>
          <button className="btn block" style={{ background: '#fff', color: '#E52521' }} onClick={() => { sfx.tap(); setCamErr(''); setFlow('camera') }}>
            <ShirtIcon size={20} /> AI 换衣（拍照挑衣）
          </button>
          <div className="muted" style={{ marginTop: 8, color: '#fff', opacity: .9, fontSize: 12 }}>
            {freeLeft > 0 ? `今日免费 ${freeLeft}/3 次` : '免费已用完，每次需 10🪙'}
          </div>
        </div>

        {/* 功能入口 */}
        <div className="muted" style={{ margin: '16px 0 8px', fontWeight: 700 }}>功能</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 10 }}>
          {[['我的衣橱', '👕', 'closet'], ['换衣记录', '📖', 'closet'], ['风格测试', '🎨', 'quiz'], ['收藏夹', '❤️', 'closet']].map(([l, e, f]) => (
            <button key={l as string} className="card col" style={{ alignItems: 'center', gap: 4, padding: 12 }} onClick={() => { sfx.tap(); if (f === 'closet') setFlow('closet'); else setFlow('quiz') }}>
              <span style={{ fontSize: 22 }}>{e}</span><span style={{ fontSize: 11, fontWeight: 700 }}>{l}</span>
            </button>
          ))}
        </div>

        {/* 今日推荐（基于真实天气 + 服装库） */}
        <div className="muted" style={{ margin: '16px 0 8px', fontWeight: 700 }}>今日推荐 · {weather.tag}</div>
        {CLOTHES.filter(c => c.weather.includes(weather.tag)).slice(0, 3).map(c => (
          <div key={c.id} className="card row gap12" style={{ marginBottom: 10, padding: 12 }}>
            <div style={{ width: 64, height: 80, borderRadius: 12, background: c.color + '33', display: 'grid', placeItems: 'center', fontSize: 30 }}>{c.emoji}</div>
            <div className="col" style={{ flex: 1 }}>
              <strong style={{ fontSize: 14 }}>{c.name}</strong>
              <span className="muted">{c.price} · {c.platform}</span>
              <span className="muted" style={{ fontSize: 12 }}>{c.weather.join('/')}适用</span>
            </div>
          </div>
        ))}
      </div>

      {/* —— 摄像头 —— */}
      {flow === 'camera' && (
        <div className="overlay" onClick={() => setFlow(null)}>
          <div className="sheet" onClick={e => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>📷 拍照 / 上传</h3>
            <div style={{ borderRadius: 16, overflow: 'hidden', background: '#000', aspectRatio: '3/4', display: 'grid', placeItems: 'center' }}>
              {photo ? <img src={photo} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> :
                <video ref={videoRef} playsInline muted style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)' }} />}
            </div>
            {camErr && <p className="muted" style={{ color: '#E52521', fontSize: 12 }}>{camErr}</p>}
            <p className="muted" style={{ fontSize: 12 }}>提示：手机请用 https 链接打开才能用摄像头；桌面用 localhost 即可。</p>
            <div className="row gap8" style={{ marginTop: 10 }}>
              <button className="btn blue" style={{ flex: 1 }} onClick={capture} disabled={!!photo}>📸 拍照</button>
              <label className="btn ghost" style={{ flex: 1, textAlign: 'center', cursor: 'pointer' }}>
                🖼️ 上传照片
                <input type="file" accept="image/*" onChange={onFile} style={{ display: 'none' }} />
              </label>
            </div>
            {photo && <button className="btn green block" style={{ marginTop: 10 }} onClick={() => setFlow('profile')}>下一步：填资料 →</button>}
            <button className="btn ghost block" style={{ marginTop: 8 }} onClick={() => { stopCam(); setFlow(null) }}>取消</button>
          </div>
        </div>
      )}

      {/* —— 用户画像 —— */}
      {flow === 'profile' && (
        <div className="overlay" onClick={() => setFlow(null)}>
          <div className="sheet" onClick={e => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>👤 你的资料（AI 据此挑衣）</h3>
            {photo && <img src={photo} style={{ width: 72, height: 96, objectFit: 'cover', borderRadius: 12, float: 'right' }} />}
            <div className="row gap8" style={{ flexWrap: 'wrap', marginTop: 6 }}>
              {(['女', '男', '其他'] as const).map(g => <button key={g} className={'chip' + (gender === g ? ' on' : '')} onClick={() => setGender(g)}>{g === '其他' ? '中性' : g}</button>)}
            </div>
            <div className="row gap8" style={{ marginTop: 10, alignItems: 'center' }}>
              <span className="muted">年龄</span>
              <input type="number" min={1} max={100} value={age} onChange={e => setAge(Math.max(1, Math.min(100, +e.target.value || 1)))}
                style={{ width: 64, borderRadius: 999, border: '1px solid #ccc', padding: '6px 10px' }} />
              <span className="muted">岁</span>
            </div>
            <div className="muted" style={{ marginTop: 10, fontWeight: 700 }}>体型（胖瘦）</div>
            <div className="row gap8" style={{ flexWrap: 'wrap', marginTop: 6 }}>
              {BODIES.map(b => <button key={b} className={'chip' + (body === b ? ' on' : '')} onClick={() => setBody(b)}>{bodyLabel(b)}</button>)}
            </div>
            <div className="muted" style={{ marginTop: 10, fontWeight: 700 }}>发型</div>
            <div className="row gap8" style={{ flexWrap: 'wrap', marginTop: 6 }}>
              {HAIRS.map(h => <button key={h} className={'chip' + (hair === h ? ' on' : '')} onClick={() => setHair(h)}>{h}</button>)}
            </div>
            <div className="muted" style={{ marginTop: 10, fontWeight: 700 }}>场合</div>
            <div className="row gap8" style={{ flexWrap: 'wrap', marginTop: 6 }}>
              {OCCASIONS.map(o => <button key={o} className={'chip' + (occ === o ? ' on' : '')} onClick={() => setOcc(o)}>{o}</button>)}
            </div>
            <div className="muted" style={{ marginTop: 10, fontWeight: 700 }}>风格偏好</div>
            <div className="row gap8" style={{ flexWrap: 'wrap', marginTop: 6 }}>
              {STYLES.map(s => <button key={s} className={'chip' + (sty === s ? ' on' : '')} onClick={() => setSty(s)}>{s}</button>)}
            </div>
            <button className="btn gold block" style={{ marginTop: 16 }} onClick={runAI}>✨ AI 智能搭配（免费{Math.max(0, freeLeft)}次 / 10🪙）</button>
            <button className="btn ghost block" style={{ marginTop: 8 }} onClick={() => { setPhoto(null); setFlow('camera') }}>← 重拍 / 换照片</button>
            <button className="btn ghost block" style={{ marginTop: 6 }} onClick={() => setFlow(null)}>退出</button>
          </div>
        </div>
      )}

      {/* —— 结果 —— */}
      {flow === 'result' && result && (
        <div className="overlay" onClick={() => setFlow(null)}>
          <div className="sheet" onClick={e => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>🪄 换衣结果 · {occ}</h3>
            <div style={{ position: 'relative', borderRadius: 16, overflow: 'hidden', background: '#222', aspectRatio: '3/4', display: 'grid', placeItems: 'center' }}>
              {genLoading && <div style={{ color: '#fff', textAlign: 'center', padding: 20 }}><div style={{ fontSize: 34 }}>⏳</div><div style={{ fontSize: 13, marginTop: 8 }}>AI 生图中…（免费文生图，约 10–30 秒）</div></div>}
              {!genLoading && genImg && <img src={genImg} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
              {!genLoading && !genImg && photo && (
                <>
                  <img src={photo} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, background: 'linear-gradient(transparent,rgba(0,0,0,.6))', padding: '16px 12px 10px', textAlign: 'center', fontSize: 13, color: '#fff' }}>
                    查看下方推荐单品 👇
                  </div>
                </>
              )}
              {!genLoading && !genImg && !photo && (
                <div style={{ color: '#fff', textAlign: 'center' }}>
                  <div style={{ fontSize: 40 }}>🧍</div>
                  <div style={{ fontSize: 13, marginTop: 8, opacity: .7 }}>上传照片后可预览搭配效果</div>
                </div>
              )}
              {!genLoading && genImg && <div style={{ position: 'absolute', bottom: 6, left: 0, right: 0, textAlign: 'center', fontSize: 11, color: '#fff', textShadow: '0 1px 3px #000' }}>AI 生成效果参考（免费文生图·非本人实拍合成）</div>}
            </div>
            <div className="card" style={{ marginTop: 12 }}>
              <strong><StarIcon size={14} /> 搭配建议</strong>
              <p className="muted" style={{ margin: '6px 0', fontSize: 13 }}>{result.tip}</p>
            </div>
            <div className="muted" style={{ marginTop: 10, fontWeight: 700 }}>推荐单品</div>
            <div style={{ display: 'flex', gap: 10, overflowX: 'auto', marginTop: 8 }}>
              {itemList().map(c => (
                <div key={c.id} style={{ minWidth: 110 }} className="card">
                  <div style={{ height: 76, borderRadius: 12, background: c.color + '33', display: 'grid', placeItems: 'center', fontSize: 30 }}>{c.emoji}</div>
                  <div style={{ fontSize: 12, fontWeight: 700, marginTop: 6 }}>{c.name}</div>
                  <div className="row between" style={{ marginTop: 2 }}><span style={{ color: '#E52521', fontWeight: 800 }}>{c.price}</span><span style={{ fontSize: 11, color: c.color, fontWeight: 700 }}>{c.platform}</span></div>
                </div>
              ))}
            </div>
            <div className="row gap8" style={{ marginTop: 14 }}>
              <button className="btn green" style={{ flex: 1 }} onClick={save}>保存记录</button>
              <button className="btn gold" style={{ flex: 1 }} onClick={() => setFlow('profile')}>再挑一套</button>
              <button className="btn blue" style={{ flex: 1 }} onClick={() => { sfx.pop(); alert('已分享给 TA（演示）') }}>分享</button>
            </div>
            <button className="btn ghost block" style={{ marginTop: 8 }} onClick={() => setFlow(null)}>退出</button>
          </div>
        </div>
      )}

      {/* —— 我的衣橱 / 换衣记录 —— */}
      {flow === 'closet' && (
        <div className="overlay" onClick={() => setFlow(null)}>
          <div className="sheet" onClick={e => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>👕 我的衣橱 / 换衣记录</h3>
            {state.outfits.length === 0 && <p className="muted">还没有记录，去「AI 换衣」生成第一套吧～</p>}
            <div style={{ maxHeight: '60vh', overflowY: 'auto' }}>
              {state.outfits.map(o => (
                <div key={o.id} className="card row gap12" style={{ marginBottom: 10, padding: 10 }}>
                  {o.photo
                    ? <img src={o.photo} style={{ width: 56, height: 72, objectFit: 'cover', borderRadius: 10 }} />
                    : <div style={{ width: 56, height: 72, borderRadius: 10, background: '#eee', display: 'grid', placeItems: 'center', fontSize: 24 }}>👗</div>}
                  <div className="col" style={{ flex: 1 }}>
                    <strong style={{ fontSize: 13 }}>{o.date} · {o.occasion}</strong>
                    <span className="muted" style={{ fontSize: 12 }}>{o.bodyType} / {o.skinTone} / {o.style}</span>
                    <span className="muted" style={{ fontSize: 11 }}>{o.plan}</span>
                  </div>
                </div>
              ))}
            </div>
            <button className="btn ghost block" style={{ marginTop: 8 }} onClick={() => setFlow(null)}>关闭</button>
          </div>
        </div>
      )}

      {/* —— 风格测试 —— */}
      {flow === 'quiz' && <StyleQuiz onClose={() => setFlow(null)} onResult={s => setSty(s)} />}
    </div>
  )
}

function StyleQuiz({ onClose, onResult }: { onClose: () => void; onResult: (s: StyleTag) => void }) {
  const [step, setStep] = useState(0)
  const [ans, setAns] = useState<StyleTag[]>([])
  const Q = [
    { q: '你更偏好的感觉？', opts: [['简约', '简约'], ['潮流街头', '潮流'], ['甜美温柔', '甜美'], ['文艺复古', '复古']] as [string, StyleTag][] },
    { q: '常出现的场合？', opts: [['上班通勤', '通勤'], ['约会聚会', '甜美'], ['运动出街', '潮流'], ['旅行度假', '清新']] as [string, StyleTag][] },
    { q: '喜欢的颜色？', opts: [['黑白灰', '简约'], ['亮彩色', '潮流'], ['粉嫩系', '甜美'], ['自然色', '清新']] as [string, StyleTag][] },
  ]
  const pick = (s: StyleTag) => {
    const next = [...ans, s]
    if (step < Q.length - 1) setAns(next)
    else {
      const map: Record<StyleTag, number> = { 简约: 0, 潮流: 0, 甜美: 0, 复古: 0, 清新: 0, 通勤: 0 }
      next.forEach(x => map[x]++)
      const best = (Object.keys(map) as StyleTag[]).sort((a, b) => map[b] - map[a])[0]
      onResult(best)
      alert(`你的风格偏向：${best} ✨（已设为默认偏好）`)
      onClose()
    }
    setStep(step + 1)
  }
  const cur = Q[Math.min(step, Q.length - 1)]
  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet" onClick={e => e.stopPropagation()}>
        <h3 style={{ marginTop: 0 }}>🎨 风格测试（{step + 1}/{Q.length}）</h3>
        <p>{cur.q}</p>
        <div style={{ display: 'grid', gap: 10, marginTop: 8 }}>
          {cur.opts.map(([l, s]) => <button key={l} className="btn ghost block" onClick={() => pick(s)}>{l}</button>)}
        </div>
        <button className="btn ghost block" style={{ marginTop: 10 }} onClick={onClose}>关闭</button>
      </div>
    </div>
  )
}
