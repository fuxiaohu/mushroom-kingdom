import { useEffect, useRef, useState } from 'react'
import { useStore } from '../state/store'
import { sfx } from '../sound/sfx'
import { speak as rawSpeak, createRecognizer, isMatch, normalizeWord, warmUpSpeech, isTTSAvailable, isRecognitionSupported, type Recognizer } from '../sound/speech'
import { isSoeSupported, startRecording, stopRecording, assess, soeErrorHint, type SoeResult } from '../sound/soe'
import { TopBar, CoinBadge } from '../components/ui'
import { BrickIcon, BookIcon, StarIcon, CoinIcon } from '../assets/icons'

type Word = { w: string; ph: string; mean: string; ex: string[]; root: string; cart: string; tag: string }
const WORDS: Word[] = [
  { w: 'adventure', ph: '/ədˈventʃər/', mean: '冒险；奇遇', ex: ['Life is a great adventure.', 'We went on an adventure.', 'The book tells an exciting adventure.'], root: 'ad- (朝向) + venture (冒险)', cart: '🗺️🍄⚔️', tag: '日常' },
  { w: 'kingdom', ph: '/ˈkɪŋdəm/', mean: '王国；领域', ex: ['The mushroom kingdom is peaceful.', 'He rules a small kingdom.', 'The animal kingdom is vast.'], root: 'king (国王) + -dom (领域)', cart: '👑🏰', tag: '日常' },
  { w: 'brave', ph: '/breɪv/', mean: '勇敢的', ex: ['Be brave and try again.', 'A brave hero saved the day.', 'She is brave.'], root: '来自拉丁 bravus (英勇)', cart: '🦁🛡️', tag: 'CET4' },
  { w: 'partner', ph: '/ˈpɑːrtnər/', mean: '伙伴；搭档', ex: ['She is my life partner.', 'Find a study partner.', 'They are business partners.'], root: 'part (部分) + -ner (人)', cart: '🤝💞', tag: '日常' },
  { w: 'remember', ph: '/rɪˈmembər/', mean: '记得；记住', ex: ['Remember to drink water.', 'I remember that day.', 'Please remember me.'], root: 're- (再) + member (记忆)', cart: '🧠📌', tag: 'CET4' },
  { w: 'courage', ph: '/ˈkɜːrɪdʒ/', mean: '勇气', ex: ['It takes courage to apologize.', 'She showed great courage.', 'Have the courage to speak up.'], root: 'cour (心) + -age (名词)', cart: '❤️🔥', tag: 'CET4' },
  { w: 'gentle', ph: '/ˈdʒentl/', mean: '温柔的；轻柔的', ex: ['A gentle breeze blew.', 'He is gentle and kind.', 'Speak in a gentle voice.'], root: 'genic- (出生) 引申为出身高贵', cart: '🍃🌸', tag: 'CET6' },
  { w: 'treasure', ph: '/ˈtreʒər/', mean: '珍宝；珍惜', ex: ['Friendship is a treasure.', 'They found hidden treasure.', 'I treasure our time.'], root: '来自希腊 thesauros (宝库)', cart: '💎🪙', tag: 'CET6' },
]
const REVIEW_DAYS = [1, 2, 4, 7, 15, 30] // 艾宾浩斯复习节点

export default function English() {
  const { addCoins, state } = useStore()
  const [open, setOpen] = useState<number | null>(null)
  const [known, setKnown] = useState<Set<number>>(new Set())
  const [xp, setXp] = useState(680)
  const [pk, setPk] = useState(false)
  const [dialog, setDialog] = useState(false)
  const [listen, setListen] = useState<number | null>(null)
  const [wrong, setWrong] = useState<string[]>([])
  const [toast, setToast] = useState<string | null>(null)

  // 情景对话：语音输入 + 单次提交
  const [ans, setAns] = useState('')
  const [dialogDone, setDialogDone] = useState(false)
  const [ansListening, setAnsListening] = useState(false)
  const ansRecRef = useRef<Recognizer | null>(null)

  // 情侣PK：本地拼写挑战（题库=每日单词，每词3次机会，答完结算）
  const [pkList, setPkList] = useState<number[]>([])
  const [pkIdx, setPkIdx] = useState(0)
  const [pkTry, setPkTry] = useState(0)
  const [pkAns, setPkAns] = useState('')
  const [pkScore, setPkScore] = useState(0)
  const [pkMsg, setPkMsg] = useState('')
  const [pkOver, setPkOver] = useState(false)

  // 跟读测评
  const [read, setRead] = useState<number | null>(null)
  const [recording, setRecording] = useState(false)
  const [recText, setRecText] = useState('')
  const [recStatus, setRecStatus] = useState('')
  const [recSupported, setRecSupported] = useState(false)
  const [soeOn, setSoeOn] = useState(false)   // 是否走腾讯云口语评测
  const [soeBest, setSoeBest] = useState<Record<number, number>>({})  // 各单词历史最高发音分
  const recRef = useRef<Recognizer | null>(null)

  useEffect(() => { warmUpSpeech() }, [])
  // 组件卸载时回收识别器，避免模块切换后识别器还在后台跑
  useEffect(() => () => {
    recRef.current?.abort(); recRef.current = null
    ansRecRef.current?.abort(); ansRecRef.current = null
    try { stopRecording() } catch { /* ignore */ }
  }, [])

  const showToast = (m: string) => { setToast(m); setTimeout(() => setToast(null), 2000) }
  // 朗读封装：浏览器无语音引擎时给出提示，而不是静默无反应
  const speak = (text: string) => {
    if (!isTTSAvailable()) { showToast('当前浏览器无法播放语音，请点「我会了」'); return }
    rawSpeak(text)
  }
  const learn = (i: number) => {
    if (known.has(i)) return
    sfx.ding(); addCoins(15); setXp(x => x + 15)
    setKnown(s => new Set(s).add(i)); showToast('学会 ' + WORDS[i].w + ' +15🪙')
  }

  const closeRead = () => {
    recRef.current?.abort(); recRef.current = null
    if (recording) { try { stopRecording() } catch { /* ignore */ } }
    setRecording(false); setRead(null); setRecText(''); setRecStatus('')
  }
  const openRead = (i: number) => {
    // 优先用腾讯云口语评测（更好的发音打分体验）；不支持则退回浏览器内置识别
    const soe = isSoeSupported()
    const supported = soe || isRecognitionSupported()
    setSoeOn(soe)
    setRecSupported(supported)
    setRead(i); setRecText('')
    setRecStatus(soe
      ? '点「开始跟读」朗读单词（云端发音评测）'
      : (supported ? '点「开始跟读」朗读单词' : '当前浏览器不支持语音识别，可听发音后点「我会了」'))
    setRecording(false)
  }
  // 识别错误码 → 用户可读提示。任何错误都必须有明确文字，绝不静默。
  const recErrorHint = (code: string): string => {
    switch (code) {
      case 'not-allowed': return '麦克风权限被拒绝，请在浏览器/系统设置中允许后重试'
      case 'audio-capture': return '找不到麦克风设备，请检查耳机/麦克风连接'
      case 'no-speech': return '没有听到声音，靠近麦克风大声一点再试'
      case 'network':
      case 'service-not-allowed': return '当前浏览器的语音识别服务不可用（识别需联网调用云端服务）。可点「我会了」手动过关'
      case 'timeout': return '语音识别服务没有响应，请再点一次重试；仍不行请用「我会了」'
      case 'start-failed': return '识别器启动失败，请再点一次重试'
      default: return '识别出错了（' + code + '），请再试一次'
    }
  }
  const toggleRec = async () => {
    if (read == null) return
    const target = WORDS[read].w
    const i = read

    // ===== 路径：腾讯云口语评测（新版）=====
    if (soeOn) {
      if (recording) {
        // 停止录音 → 调中转服务评测
        let audio: string
        try { audio = stopRecording().base64 } catch { audio = '' }
        setRecording(false)
        setRecStatus('云端评测中…')
        try {
          const r: SoeResult = await assess(target, audio)
          if (r.code && r.code !== 0) {
            setRecStatus(soeErrorHint(r.code, r.message))
            return
          }
          setRecText(r.word || '（未识别到）')
          // 记录历史最高分（无论是否及格）
          if (typeof r.accuracy === 'number') {
            setSoeBest(s => ({ ...s, [i]: Math.max(s[i] || 0, Math.round(r.accuracy)) }))
          }
          if (r.passed) {
            setRecStatus('🌟 读对了！发音准确度 ' + Math.round(r.accuracy) + '%  +15🪙')
            sfx.ding(); addCoins(15); setXp(x => x + 15)
            setKnown(s => new Set(s).add(i))
            showToast('读对了！' + target + ' +15🪙')
            // 延时关闭弹窗，让用户看到结果
            setTimeout(() => closeRead(), 1500)
          } else if (r.word && normalizeWord(r.word) !== normalizeWord(target)) {
            setRecStatus('读成了「' + r.word + '」，不对哦。按 🔊 听一遍再试，或点「我会了」')
          } else {
            setRecStatus('发音准确度 ' + Math.round(r.accuracy) + '%，再标准一点～ 按 🔊 听一遍再试')
          }
        } catch {
          setRecStatus('评测服务连不上，请确认本地 SOE 服务已启动（npm run soe）')
        }
        return
      }
      // 开始录音
      try {
        await startRecording()
        setRecText(''); setRecStatus('聆听中，请朗读…'); setRecording(true)
      } catch {
        setRecStatus('无法访问麦克风，请在浏览器/系统中允许麦克风权限后重试')
      }
      return
    }

    // ===== 兜底：浏览器内置识别（Web Speech API）=====
    if (!isRecognitionSupported()) {
      showToast('当前浏览器不支持语音识别（多数手机内置浏览器无此能力），请点「我会了」手动过关')
      setRecStatus('当前浏览器不支持语音识别，可听发音后点「我会了」')
      return
    }
    if (recording) { recRef.current?.stop(); return } // 状态在 onEnd 统一回收，这里不抢跑
    // 每次开始跟读都新建识别器实例：避免复用实例在部分平台上的二次 start 兼容性问题
    const rec = createRecognizer({
      lang: 'en-US',
      onResult: (text, isFinal) => {
        setRecText(text)
        if (!isFinal) { setRecStatus('识别中…'); return }
        setRecording(false)
        if (isMatch(text, target)) {
          setRecStatus('🌟 读对了！+15🪙')
          sfx.ding(); addCoins(15); setXp(x => x + 15)
          setKnown(s => new Set(s).add(i))
          showToast('读对了！' + target + ' +15🪙')
        } else {
          setRecStatus('读成了「' + text + '」，不对哦。按 🔊 听一遍再试，或点「我会了」')
        }
      },
      onError: (code) => {
        setRecording(false)
        setRecStatus(recErrorHint(code))
      },
      onEnd: (hadResult) => {
        setRecording(false)
        // 结束且没有任何识别结果：绝不能静默，明确告知
        if (!hadResult) setRecStatus(prev => prev === '聆听中，请朗读…' || prev === '识别中…' ? '没有听到你的朗读，请大声一点再试一次' : prev)
      },
    })
    if (!rec) {
      setRecStatus('当前浏览器不支持语音识别，可听发音后点「我会了」')
      return
    }
    recRef.current = rec
    setRecText(''); setRecStatus('聆听中，请朗读…'); setRecording(true)
    rec.start()
  }
  // —— 情景对话 ——
  const openDialog = () => { setAns(''); setDialog(true) }
  const toggleAnsRec = () => {
    if (ansListening) { ansRecRef.current?.stop(); setAnsListening(false); return }
    if (!ansRecRef.current) {
      ansRecRef.current = createRecognizer({
        lang: 'en-US',
        onResult: (text) => setAns(text),
        onError: () => setAnsListening(false),
        onEnd: () => setAnsListening(false),
      })
    }
    if (!ansRecRef.current) { showToast('当前浏览器不支持语音识别'); return }
    ansRecRef.current.start(); setAnsListening(true)
  }
  const submitDialog = () => {
    if (dialogDone) return
    if (!ans.trim()) { showToast('先说点什么再提交吧'); return }
    sfx.ding(); addCoins(15); setXp(x => x + 15)
    setDialogDone(true); setDialog(false); showToast('回答不错！+15🪙（今日已完成）')
  }

  // —— 情侣PK · 拼写挑战（本地题库）——
  const startPk = () => {
    // 题库优先用已学单词（每日复习），未学时用全部单词
    const pool = known.size ? Array.from(known) : WORDS.map((_, i) => i)
    const list = pool.sort(() => Math.random() - 0.5)
    setPkList(list); setPkIdx(0); setPkTry(0); setPkAns(''); setPkScore(0); setPkMsg(''); setPkOver(false)
    setPk(true)
    setTimeout(() => speak(WORDS[list[0]].w), 300)
  }
  const pkNext = (idx: number) => {
    setPkIdx(idx); setPkTry(0); setPkAns(''); setPkMsg('')
    if (idx >= pkList.length) { setPkOver(true); sfx.horn(); return }
    setTimeout(() => speak(WORDS[pkList[idx]].w), 300)
  }
  const submitPk = () => {
    const target = WORDS[pkList[pkIdx]]
    if (!pkAns.trim()) { setPkMsg('先输入拼写'); return }
    if (pkAns.trim().toLowerCase() === target.w.toLowerCase()) {
      sfx.ding(); addCoins(10); setXp(x => x + 10); setPkScore(s => s + 1)
      showToast('正确 +10🪙')
      pkNext(pkIdx + 1)
    } else {
      const t = pkTry + 1
      if (t >= 3) {
        setWrong(w => Array.from(new Set([...w, target.w])))
        setPkMsg(`3 次未答对，正确答案：${target.w}，已收入错题本`)
        sfx.bonk()
        setTimeout(() => pkNext(pkIdx + 1), 1500)
      } else {
        sfx.bonk(); setPkTry(t); setPkMsg(`拼写不对，还剩 ${3 - t} 次机会`)
      }
    }
  }

  return (
    <div className="page-nopad">
      <TopBar title="砖块单词库" right={<CoinBadge />} />

      <div className="page">
        {/* 等级 + 经验 */}
        <div className="card">
          <div className="row between"><strong>Lv.6 英语冒险家</strong><span className="badge" style={{ background: '#E3F3FB', color: '#049CD8' }}>连续打卡 12 天</span></div>
          <div style={{ height: 8, background: '#eee', borderRadius: 999, marginTop: 10, overflow: 'hidden' }}>
            <div style={{ width: Math.min(100, xp % 1000 / 10) + '%', height: '100%', background: 'linear-gradient(90deg,#049CD8,#43B047)', transition: 'width .3s' }} />
          </div>
          <div className="muted" style={{ marginTop: 6 }}>经验 {xp} / 1000 · 再学 {Math.max(0, Math.ceil((1000 - xp) / 15))} 个词升级</div>
        </div>

        {/* 三块问号砖 */}
        <div className="muted" style={{ margin: '16px 0 8px', fontWeight: 700 }}>今日挑战</div>
        <div className="row gap12">
          {(['每日单词', '情景对话', '听力挑战'] as const).map((t, i) => (
            <button key={t} className="card col" style={{ flex: 1, alignItems: 'center', gap: 6, padding: 14 }} onClick={() => {
              sfx.bonk()
              if (i === 0) { document.getElementById('daily')?.scrollIntoView({ behavior: 'smooth' }) }
              else if (i === 1) setDialog(true)
              else { const i2 = Math.floor(Math.random() * WORDS.length); speak(WORDS[i2].w); setListen(i2) }
            }}>
              <span className="block-hit" style={{ display: 'inline-block' }}><BrickIcon size={30} /></span>
              <span style={{ fontSize: 11, fontWeight: 700, textAlign: 'center' }}>{t}</span>
            </button>
          ))}
        </div>

        {/* 每日单词：单词+释义直接展示，默认收起，跟读成功即过关 */}
        <div id="daily" className="muted" style={{ margin: '16px 0 8px', fontWeight: 700 }}>每日单词（艾宾浩斯复习）</div>
        {WORDS.map((d, i) => (
          <div key={d.w} className="card" style={{ marginBottom: 10, opacity: known.has(i) ? .65 : 1 }}>
            <div className="row between">
              <div className="col">
                <strong style={{ fontSize: 17 }}>{d.w} <span className="muted" style={{ fontSize: 13 }}>{d.ph}</span></strong>
                <span style={{ fontSize: 14 }}>{d.mean}</span>
              </div>
              {soeBest[i] != null ? (
                <span style={{ textAlign: 'right' }}>
                  <div style={{ color: soeBest[i] >= 60 ? '#43B047' : '#FBD000', fontWeight: 800, fontSize: 18 }}>{soeBest[i]}分</div>
                  {known.has(i) && <div style={{ color: '#43B047', fontSize: 12 }}>✓ 已过关</div>}
                </span>
              ) : known.has(i) ? (
                <span style={{ color: '#43B047', fontWeight: 800, fontSize: 18 }}>✓</span>
              ) : null}
            </div>
            <div className="row gap8" style={{ marginTop: 8, flexWrap: 'wrap' }}>
              <button className="chip" style={{ fontSize: 13, padding: '10px 16px', touchAction: 'manipulation' }} onClick={() => speak(d.w)}>🔊 发音</button>
              <button className="chip" style={{ fontSize: 13, padding: '10px 16px', touchAction: 'manipulation' }} onClick={() => openRead(i)}>🎤 跟读{known.has(i) ? '（已过关）' : ''}</button>
              <button className="chip" style={{ fontSize: 13, padding: '10px 16px', touchAction: 'manipulation' }} onClick={() => setOpen(open === i ? null : i)}>{open === i ? '收起' : '详情'}</button>
            </div>
            {open === i && (
              <div style={{ marginTop: 8, padding: 10, background: '#F5F5F5', borderRadius: 12 }}>
                <ul style={{ marginTop: 0 }}>{d.ex.map((e, k) => <li key={k} className="muted" style={{ fontSize: 13, padding: '2px 0' }}>· {e}</li>)}</ul>
                <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>词根词缀：{d.root}</div>
                <div className="muted" style={{ fontSize: 12 }}>记忆漫画：{d.cart}</div>
                <button className="btn blue sm block" style={{ marginTop: 8 }} onClick={() => openRead(i)}>🎤 跟读测评</button>
              </div>
            )}
          </div>
        ))}

        {/* 艾宾浩斯复习计划 */}
        {known.size > 0 && (
          <div className="card" style={{ marginTop: 4 }}>
            <strong>📅 我的复习计划</strong>
            <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>已学 {known.size} 词，按遗忘曲线在以下天数复习：</div>
            <div className="row gap8" style={{ marginTop: 8, flexWrap: 'wrap' }}>
              {REVIEW_DAYS.map(d => <span key={d} className="badge" style={{ background: '#E3F3FB', color: '#049CD8' }}>+{d}天</span>)}
            </div>
          </div>
        )}

        {/* 功能网格 */}
        <div className="muted" style={{ margin: '8px 0', fontWeight: 700 }}>更多</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gap: 12 }}>
          {([['单词库', BookIcon], ['情景对话', StarIcon], ['情侣PK', CoinIcon], ['错题本', BrickIcon]] as [string, (p: any) => JSX.Element][]).map(([label, Ico]) => (
            <button key={label as string} className="card row gap8" style={{ alignItems: 'center' }} onClick={() => {
              sfx.tap()
              if (label === '情侣PK') startPk()
              else if (label === '情景对话') setDialog(true)
              else if (label === '错题本') showToast(wrong.length ? '错题本：' + wrong.join('、') : '还没有错题，太棒了！')
              else showToast('单词库：共 ' + WORDS.length + ' 词离线可用')
            }}>
              <span style={{ width: 36, height: 36, borderRadius: 10, background: '#049CD822', display: 'grid', placeItems: 'center' }}><Ico size={20} /></span>
              <span style={{ fontWeight: 700, fontSize: 13 }}>{label}</span>
            </button>
          ))}
        </div>

        {/* 排行榜 */}
        <div className="card" style={{ marginTop: 12 }}>
          <strong>本周时长 PK</strong>
          <div className="row between" style={{ marginTop: 8 }}><span>🍄 我</span><span className="badge" style={{ background: '#E52521', color: '#fff' }}>3.5h</span></div>
          <div className="row between" style={{ marginTop: 6 }}><span>👑 {state.profile.partnerName}</span><span className="badge" style={{ background: '#E3F3FB', color: '#049CD8' }}>2.8h</span></div>
        </div>
      </div>

      {/* 情景对话 */}
      {dialog && (
        <div className="overlay" onClick={() => setDialog(false)}>
          <div className="sheet" onClick={e => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>情景对话 · 餐厅</h3>
            <div className="card" style={{ background: '#F5F5F5', marginTop: 6 }}>
              <div className="muted" style={{ fontSize: 12 }}>AI 扮演服务员：</div>
              <div style={{ marginTop: 4 }}>「Welcome! What would you like to order?」</div>
              <button className="chip" style={{ fontSize: 12, marginTop: 6 }} onClick={() => speak('Welcome! What would you like to order?')}>🔊</button>
            </div>
            <p className="muted" style={{ fontSize: 13 }}>你扮演顾客，试着用英语点一份餐吧（演示）：</p>
            <input placeholder="如：I'd like a pizza, please." style={{ width: '100%', border: '2px solid #EDEDED', borderRadius: 12, padding: '10px 14px', fontSize: 15, outline: 'none' }} />
            <button className="btn block" style={{ marginTop: 10 }} onClick={() => { sfx.ding(); addCoins(15); setDialog(false); showToast('回答不错！+15🪙') }}>提交并评分 +15🪙</button>
          </div>
        </div>
      )}

      {/* 听力挑战 */}
      {listen != null && (
        <div className="overlay" onClick={() => setListen(null)}>
          <div className="sheet" onClick={e => e.stopPropagation()} style={{ textAlign: 'center' }}>
            <h3 style={{ marginTop: 0 }}>听力挑战</h3>
            <p className="muted">听到的单词是？</p>
            <button className="btn blue block" style={{ fontSize: 18 }} onClick={() => speak(WORDS[listen].w)}>🔊 再听一次</button>
            <div className="row gap8" style={{ marginTop: 12, flexWrap: 'wrap' }}>
              {WORDS.map((o, k) => (
                <button key={k} className="chip" onClick={() => {
                  sfx.tap()
                  if (o.w === WORDS[listen].w) { sfx.ding(); addCoins(15); setListen(null); showToast('答对啦！+15🪙') }
                  else { setWrong(w => Array.from(new Set([...w, WORDS[listen].w]))) ; showToast('答错了，已收入错题本') }
                }}>{o.w}</button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 跟读测评 */}
      {read != null && (
        <div className="overlay" onClick={closeRead}>
          <div className="sheet" onClick={e => e.stopPropagation()} style={{ textAlign: 'center' }}>
            <h3 style={{ marginTop: 0 }}>🎤 跟读测评</h3>
            <div style={{ fontSize: 30, fontWeight: 800, color: '#E52521' }}>{WORDS[read].w}</div>
            <div className="muted">{WORDS[read].ph} · {WORDS[read].mean}</div>
            {recText && <div style={{ marginTop: 12, fontSize: 15 }}>你读：<b>{recText}</b></div>}
            <div style={{
              marginTop: 6, minHeight: 22, fontWeight: 700,
              color: recStatus.includes('对') ? '#43B047' : (recStatus.includes('错') || recStatus.includes('再') || recStatus.includes('没')) ? '#E52521' : '#8A8A8A'
            }}>{recStatus}</div>
            {recSupported ? (
              <button className="btn block" style={{ marginTop: 10, background: recording ? '#E52521' : 'linear-gradient(135deg,#E52521,#FBD000)' }} onClick={toggleRec}>
                {recording ? '🔴 聆听中…（点此停止）' : '🎤 开始跟读'}
              </button>
            ) : (
              <button className="btn block" style={{ marginTop: 10, background: '#EDEDED', color: '#8A8A8A', cursor: 'not-allowed' }} disabled>
                🎤 语音识别不可用
              </button>
            )}
            <button className="btn blue block" style={{ marginTop: 8 }} onClick={() => speak(WORDS[read].w)}>🔊 听发音（一遍）</button>
            {!recSupported && <p className="muted" style={{ fontSize: 12, marginTop: 6 }}>当前浏览器不支持语音识别（多数手机内置浏览器无此能力），听发音后点下方「我会了」即可过关。</p>}
            <button className="btn ghost block" style={{ marginTop: 8, fontWeight: 800, color: '#43B047', border: '2px solid #43B047' }} onClick={() => { if (!known.has(read)) learn(read); closeRead() }}>我会了（手动标记 +15🪙）</button>
            <button className="btn ghost block" style={{ marginTop: 8 }} onClick={closeRead}>关闭</button>
          </div>
        </div>
      )}

      {/* 情侣PK：真实拼写挑战，拼对才得分 */}
      {pk && (
        <div className="overlay" onClick={() => setPk(false)}>
          <div className="sheet" onClick={e => e.stopPropagation()} style={{ textAlign: 'center' }}>
            <h3 style={{ marginTop: 0 }}>情侣 PK · 拼写挑战</h3>
            {pkOver ? (
              <>
                <div style={{ fontSize: 46, lineHeight: 1 }}>🏆</div>
                <p style={{ marginTop: 8 }}>本轮答对 <b style={{ color: '#43B047', fontSize: 18 }}>{pkScore}</b> / {pkList.length} 词</p>
                <button className="btn block" style={{ marginTop: 12 }} onClick={() => { sfx.ding(); setPk(false); showToast('PK 结束！') }}>完成</button>
              </>
            ) : pkList.length > 0 ? (
              <>
                <p className="muted">听发音，拼写出单词（第 {pkIdx + 1}/{pkList.length} 题 · 第 {pkTry + 1}/3 次机会）</p>
                <button className="btn blue block" onClick={() => speak(WORDS[pkList[pkIdx]].w)}>🔊 播放发音</button>
                <input
                  value={pkAns}
                  autoFocus
                  onChange={e => setPkAns(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') submitPk() }}
                  placeholder="输入英文拼写"
                  style={{ width: '100%', border: '2px solid #EDEDED', borderRadius: 12, padding: '10px 14px', fontSize: 16, textAlign: 'center', outline: 'none', margin: '10px 0' }}
                />
                {pkMsg && (
                  <div style={{ minHeight: 22, fontWeight: 700, color: pkMsg.includes('正确') ? '#43B047' : '#E52521', marginBottom: 8 }}>
                    {pkMsg}
                  </div>
                )}
                <button className="btn block" onClick={submitPk}>提交（拼写正确才得分）</button>
              </>
            ) : (
              <button className="btn block" onClick={startPk}>开始挑战</button>
            )}
          </div>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}
