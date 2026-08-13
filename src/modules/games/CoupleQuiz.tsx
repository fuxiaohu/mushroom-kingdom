import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { GameShell, ResultSheet, useBest, useToast, Toast, GAME_COST } from './util'
import { sfx } from '../../sound/sfx'
import { useStore } from '../../state/store'
import { HeartIcon } from '../../assets/icons'

type Q = { q: string; opts: string[] }
const QUESTIONS: Q[] = [
  { q: '周末最想和对方一起做的事？', opts: ['窝家看电影', '出门逛吃', '打游戏开黑', '去户外散步'] },
  { q: '对方生气时，你第一反应通常是？', opts: ['主动哄', '先冷战一会', '讲道理', '等对方消气'] },
  { q: '纪念日你更希望收到？', opts: ['惊喜礼物', '大额红包', '手写情书', '好好陪伴'] },
  { q: '两个人吵架，一般谁先低头？', opts: ['我', '对方', '看情况', '谁错谁认'] },
  { q: '理想的二人旅行目的地？', opts: ['海边', '游乐园', '山野露营', '宅酒店'] },
  { q: '对方在你心里像哪种蘑菇？', opts: ['红伞毒蝇伞(可爱)', '小蘑菇(呆萌)', '大香菇(可靠)', '蓝蘑菇(神秘)'] },
]

type Step = 'p1' | 'handoff' | 'p2' | 'result'
export default function CoupleQuiz() {
  const nav = useNavigate()
  const { spendCoins } = useStore()
  const { msg, show } = useToast()
  const [best, setBest] = useBest('couple')
  const [step, setStep] = useState<Step>('p1')
  const [qi, setQi] = useState(0)
  const [p1, setP1] = useState<number[]>([])
  const [p2, setP2] = useState<number[]>([])
  const [awarded, setAwarded] = useState(0)
  const [rate, setRate] = useState(0)
  const paid = useRef(false)

  const total = QUESTIONS.length
  const cur = QUESTIONS[qi]
  const sel = step === 'p1' ? p1[qi] : p2[qi]

  const choose = (i: number) => {
    if (!paid.current) {
      if (!spendCoins(GAME_COST.couple)) { show('金币不足，去完成每日任务或学习赚金币🪙'); return }
      paid.current = true
    }
    sfx.tap()
    if (step === 'p1') {
      const n = [...p1]; n[qi] = i; setP1(n)
    } else {
      const n = [...p2]; n[qi] = i; setP2(n)
    }
  }
  const next = () => {
    if (sel === undefined) return
    sfx.ding()
    if (qi < total - 1) { setQi(qi + 1); return }
    if (step === 'p1') { setStep('handoff'); setQi(0) }
    else finish()
  }
  const finish = () => {
    let m = 0
    for (let i = 0; i < total; i++) if (p1[i] === p2[i]) m++
    const r = Math.round((m / total) * 100)
    setRate(r); setBest(r); setStep('result'); sfx.horn()
  }
  const restart = () => { sfx.tap(); setP1([]); setP2([]); setQi(0); setAwarded(0); setStep('p1'); paid.current = false }

  return (
    <GameShell title="💞 默契大考验">
      {step === 'p1' && (
        <div className="card" style={{ background: 'linear-gradient(135deg,#E52521,#FBD000)', color: '#fff', border: 'none', textAlign: 'center' }}>
          <h3 style={{ margin: '0 0 6px' }}>第 1 棒 · 你来答</h3>
          <p style={{ opacity: .95, margin: 0 }}>凭直觉回答，答完把手机会交给 TA 作答～</p>
        </div>
      )}
      {step === 'handoff' && (
        <ResultSheet open title="🔄 换 TA 上场" onClose={() => setStep('p2')}
          actions={<button className="btn green block" onClick={() => setStep('p2')}>交给 TA，开始</button>}>
          <p className="muted">请把手机交给对方，TA 要回答同样的问题。<br />答案越一致，默契度越高！</p>
        </ResultSheet>
      )}
      {step === 'p2' && (
        <div className="card" style={{ background: 'linear-gradient(135deg,#049CD8,#43B047)', color: '#fff', border: 'none', textAlign: 'center' }}>
          <h3 style={{ margin: '0 0 6px' }}>第 2 棒 · TA 来答</h3>
          <p style={{ opacity: .95, margin: 0 }}>凭直觉选，别偷看上一个人的答案哦～</p>
        </div>
      )}

      {(step === 'p1' || step === 'p2') && (
        <>
          <div className="row between" style={{ margin: '12px 2px 6px' }}>
            <span className="badge">{step === 'p1' ? '你的回答' : 'TA 的回答'}</span>
            <span className="badge">{qi + 1} / {total}</span>
          </div>
          <h3 style={{ margin: '6px 2px 12px', lineHeight: 1.4 }}>{cur.q}</h3>
          <div className="col gap10">
            {cur.opts.map((o, i) => (
              <button key={i} className="card row gap12"
                style={{ width: '100%', textAlign: 'left', padding: '14px 16px', boxShadow: sel === i ? '0 0 0 2.5px var(--mario-red)' : 'var(--shadow)' }}
                onClick={() => choose(i)}>
                <span style={{ width: 26, height: 26, borderRadius: '50%', background: sel === i ? 'var(--mario-red)' : '#eee', color: sel === i ? '#fff' : '#999', display: 'grid', placeItems: 'center', fontWeight: 900, flex: 'none' }}>{String.fromCharCode(65 + i)}</span>
                <strong>{o}</strong>
              </button>
            ))}
          </div>
          <button className="btn block" style={{ marginTop: 16 }} disabled={sel === undefined}
            onClick={next}>{qi < total - 1 ? '下一题' : (step === 'p1' ? '交给 TA →' : '查看默契度 💞')}</button>
        </>
      )}

      {step === 'result' && (
        <div className="fade-up">
          <div className="card" style={{ textAlign: 'center', background: 'linear-gradient(135deg,#FDE9EC,#fff7d6)', border: 'none' }}>
            <div style={{ fontSize: 18, fontWeight: 800, color: '#E52521' }}><HeartIcon size={20} /> 默契度</div>
            <div style={{ fontSize: 52, fontWeight: 900, color: '#E52521', lineHeight: 1.1 }}>{rate}%</div>
            <p className="muted" style={{ margin: '2px 0 0' }}>{rate >= 80 ? '天生一对 💞' : rate >= 60 ? '很有默契～' : rate >= 40 ? '还需磨合' : '各有各的想法 😆'}</p>
            <div className="badge" style={{ background: '#FBD00022', color: '#b8860b', marginTop: 6 }}>本局消耗 {GAME_COST.couple}🪙 入场费（历史最高 {best}%）</div>
          </div>

          <div className="muted" style={{ margin: '14px 2px 6px', fontWeight: 700 }}>逐题回顾</div>
          {QUESTIONS.map((q, i) => {
            const hit = p1[i] === p2[i]
            return (
              <div key={i} className="card" style={{ marginBottom: 8, padding: 12, opacity: hit ? 1 : .75 }}>
                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>{i + 1}. {q.q}</div>
                <div className="row between" style={{ fontSize: 12 }}>
                  <span className="badge" style={{ background: '#FDE9EC', color: '#E52521' }}>你：{q.opts[p1[i]]}</span>
                  <span>{hit ? '✅' : '❌'}</span>
                  <span className="badge" style={{ background: '#E3F3FB', color: '#049CD8' }}>TA：{q.opts[p2[i]]}</span>
                </div>
              </div>
            )
          })}
          <div className="row gap8" style={{ marginTop: 12 }}>
            <button className="btn green block" onClick={restart}>再测一次</button>
            <button className="btn ghost block" onClick={() => nav('/games')}>返回大厅</button>
          </div>
        </div>
      )}
      <Toast msg={msg} />
    </GameShell>
  )
}
