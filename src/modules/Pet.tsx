import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { TopBar, CoinBadge } from '../components/ui'
import { sfx } from '../sound/sfx'
import { useStore } from '../state/store'
import { CoinIcon } from '../assets/icons'
import { useToast, Toast } from './games/util'

// 4 种不同颜色的蛋 → 4 个独立的恐龙家族
const EGGS = [
  { color: '#43B047', name: '翠绿蛋', blurb: '温顺的叶食龙系，长大后化身守护森林的青龙' },
  { color: '#E52521', name: '烈焰蛋', blurb: '骁勇的暴龙系，成年后掌控炎狱之火' },
  { color: '#049CD8', name: '碧海蛋', blurb: '深海的龙裔，最终成为统御沧海的龙王' },
  { color: '#FBD000', name: '黄金蛋', blurb: '传说中的神龙之卵，进化为黄金神龙' },
]

// 每个家族 10 个成长阶段：从蛋 → 幼体 → … → 神龙，保持同族、不跑题（不会变花）
const FAMILIES: { e: string; n: string }[][] = [
  // 0 翠绿龙
  [
    { e: '🥚', n: '龙蛋' }, { e: '🐣', n: '破壳雏' }, { e: '🦎', n: '幼蜥龙' }, { e: '🐍', n: '青鳞龙' },
    { e: '🐊', n: '沼鳄龙' }, { e: '🦕', n: '长颈幼龙' }, { e: '🐉', n: '翠鳞龙' }, { e: '🐲', n: '青龙使' },
    { e: '🐉', n: '碧鳞龙王' }, { e: '🐲', n: '圣翠龙神' },
  ],
  // 1 烈焰龙
  [
    { e: '🥚', n: '龙蛋' }, { e: '🐣', n: '破壳雏' }, { e: '🦴', n: '骨甲龙' }, { e: '🦎', n: '疾行龙' },
    { e: '🐊', n: '烈齿龙' }, { e: '🦖', n: '暴君幼体' }, { e: '🐉', n: '赤焰龙' }, { e: '🐲', n: '炎翼龙' },
    { e: '🦖', n: '成年暴君' }, { e: '🐲', n: '炎狱龙王' },
  ],
  // 2 碧海龙
  [
    { e: '🥚', n: '龙蛋' }, { e: '🐣', n: '破壳雏' }, { e: '🐍', n: '海蛇龙' }, { e: '🦎', n: '水蜥龙' },
    { e: '🐊', n: '潮汐龙' }, { e: '🦕', n: '远古海龙' }, { e: '🐉', n: '碧波龙' }, { e: '🐲', n: '沧海龙' },
    { e: '🦕', n: '深渊长颈龙' }, { e: '🐲', n: '沧海龙王' },
  ],
  // 3 黄金龙
  [
    { e: '🥚', n: '龙蛋' }, { e: '🐣', n: '破壳雏' }, { e: '🦴', n: '金甲龙' }, { e: '🦕', n: '黄金长颈龙' },
    { e: '🦖', n: '黄金暴龙' }, { e: '🐉', n: '金鳞龙' }, { e: '🐲', n: '黄金龙' }, { e: '🐉', n: '圣金龙' },
    { e: '🦖', n: '黄金战神' }, { e: '🐲', n: '黄金神龙' },
  ],
]
function familyOf(egg: number) { return FAMILIES[egg] || FAMILIES[0] }
function stageOf(egg: number, level: number) { return familyOf(egg)[Math.min(level, familyOf(egg).length) - 1] }

// 照顾消耗的金币
const COST = { feed: 3, play: 3, bath: 2, sleep: 2 }

export default function Pet() {
  const nav = useNavigate()
  const { state, spendCoins, petFeed, petPlay, petClean, petSleep, petRename, petHatch, petReset, petRevive } = useStore()
  const { msg, show } = useToast()
  const pet = state.pet
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(pet.name)

  const doReset = () => {
    if (window.confirm('确定要重置宠物吗？将回到选蛋界面，当前恐龙的进度会清空。')) { sfx.tap(); petReset() }
  }
  // 死亡界面的“重新孵化（选蛋”：直接重置跳回选蛋界面，不走 confirm——WebView/移动端
  // 环境常拦截 window.confirm，导致点了没反应，宠物永远卡在死亡界面。
  const doRehatch = () => { sfx.tap(); petReset() }

  // 尚未选蛋 → 展示选蛋界面
  if (pet.egg < 0) {
    return (
      <div className="page-nopad">
        <TopBar title="🥚 孵化恐龙" right={<CoinBadge />} />
        <div className="page">
          <div className="card" style={{ textAlign: 'center', border: 'none', background: 'linear-gradient(135deg,#fff7d6,#e7fbe9)' }}>
            <div style={{ fontSize: 46 }}>🥚✨</div>
            <h3 style={{ margin: '6px 0 2px' }}>选择一颗蛋孵化</h3>
            <p className="muted" style={{ fontSize: 13, margin: 0 }}>不同颜色的蛋会孵出不同家族的恐龙，进化路线也各不相同</p>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gap: 14, marginTop: 4 }}>
            {EGGS.map((eg, i) => (
              <button key={i} onClick={() => { sfx.tap(); petHatch(i) }}
                style={{ border: 'none', borderRadius: 18, padding: 16, textAlign: 'center', cursor: 'pointer',
                  background: `radial-gradient(120% 100% at 50% 0%,${eg.color}33,#fff)`, boxShadow: `0 6px 18px ${eg.color}33`, color: '#222' }}>
                <div style={{ fontSize: 56, lineHeight: 1, filter: `drop-shadow(0 6px 6px ${eg.color}66)` }}>🥚</div>
                <div style={{ fontWeight: 800, marginTop: 6, color: eg.color }}>{eg.name}</div>
                <div style={{ fontSize: 11, color: '#555', marginTop: 2, minHeight: 32 }}>{eg.blurb}</div>
              </button>
            ))}
          </div>
        </div>
        <Toast msg={msg} />
      </div>
    )
  }

  // 已死亡 → 只能重置（重新孵化）
  if (pet.dead) {
    return (
      <div className="page-nopad">
        <TopBar title="💀 宠物离世" right={<CoinBadge />} />
        <div className="page">
          <div className="card" style={{ textAlign: 'center', border: 'none', background: 'linear-gradient(135deg,#eee,#ddd)' }}>
            <div style={{ fontSize: 72, filter: 'grayscale(1) opacity(.65)' }}>💀</div>
            <h3 style={{ margin: '6px 0' }}>{pet.name} 离开了…</h3>
            <p className="muted" style={{ fontSize: 13, margin: 0 }}>有一项状态归零，它没能撑过来。可用金币复活保留等级，或重新孵化一颗蛋（进度清零）。</p>
            <button className="btn green block" style={{ marginTop: 14, fontSize: 14 }} onClick={() => { if (!petRevive()) show('金币不足，无法复活（需要 30🪙）') }}>💖 复活（保留等级 · 30🪙）</button>
            <button className="btn ghost block" style={{ marginTop: 10, fontSize: 14 }} onClick={doRehatch}>🔄 重新孵化（选蛋）</button>
          </div>
        </div>
        <Toast msg={msg} />
      </div>
    )
  }

  const egg = EGGS[pet.egg]
  const fam = familyOf(pet.egg)
  const stage = stageOf(pet.egg, pet.level)
  const isMax = pet.level >= fam.length
  const nextStage = isMax ? null : fam[pet.level]
  const xpNeed = pet.level * 20
  const xpPct = Math.min(100, (pet.xp / xpNeed) * 100)

  const bars = [
    { k: 'hunger', label: '🍎 饱食', v: pet.hunger, color: '#FBD000' },
    { k: 'happy', label: '😊 心情', v: pet.happy, color: '#E52521' },
    { k: 'clean', label: '🛁 清洁', v: pet.clean, color: '#049CD8' },
    { k: 'energy', label: '⚡ 精力', v: pet.energy, color: '#43B047' },
  ]
  const avg = (pet.hunger + pet.happy + pet.clean + pet.energy) / 4
  const mood = avg < 25 ? '🥺' : avg < 50 ? '😐' : avg < 75 ? '🙂' : '😄'
  const lowStat = bars.some(b => b.v < 25)

  const pay = (cost: number, fn: () => void) => {
    if (!spendCoins(cost)) { show('金币不足，去完成每日任务或学习赚金币🪙'); return }
    fn()
  }
  const saveName = () => { sfx.tap(); petRename(name.trim() || pet.name); setEditing(false) }

  // 孵化年龄
  const ageH = Math.max(0, (Date.now() - pet.born) / 3600000)
  const ageTxt = ageH >= 24 ? `${Math.floor(ageH / 24)} 天 ${Math.floor(ageH % 24)} 小时` : `${ageH.toFixed(1)} 小时`

  return (
    <div className="page-nopad">
      <style>{`@keyframes petFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-10px)}}`}</style>
      <TopBar title="🦖 恐龙怪兽" right={<CoinBadge />} />
      <div className="page">
        {/* 宠物展示台 */}
        <div className="card" style={{ textAlign: 'center', position: 'relative', overflow: 'hidden', border: 'none',
          background: `radial-gradient(120% 90% at 50% 0%,${egg.color}22,#e7fbe9 55%,#fff7d6 100%)` }}>
          {/* 重置按钮：放在展示台右上角，低调、带确认，避免误触 */}
          <button onClick={doReset}
            style={{ position: 'absolute', top: 8, right: 8, fontSize: 11, padding: '3px 9px', borderRadius: 999,
              border: '1px solid #ccc', background: 'rgba(255,255,255,.7)', color: '#888', opacity: .6, cursor: 'pointer' }}>
            重置
          </button>
          <div style={{ position: 'absolute', top: 10, left: 12, fontSize: 18, opacity: .7 }}>☁️</div>
          <div style={{ position: 'absolute', top: 22, right: 16, fontSize: 16, opacity: .7 }}>🌿</div>
          <div style={{ fontSize: 88, lineHeight: 1, animation: 'petFloat 2.6s ease-in-out infinite', filter: `drop-shadow(0 8px 6px ${egg.color}55)` }}>{stage.e}</div>
          {editing ? (
            <div className="row gap8" style={{ justifyContent: 'center', marginTop: 8 }}>
              <input value={name} onChange={e => setName(e.target.value)} placeholder="宠物名"
                style={{ width: 130, textAlign: 'center', padding: '8px 10px', borderRadius: 12, border: '1px solid #ccc', fontSize: 15 }} maxLength={8} />
              <button className="btn green" onClick={saveName}>保存</button>
            </div>
          ) : (
            <button onClick={() => { setName(pet.name); setEditing(true) }}
              style={{ border: 'none', background: 'none', fontSize: 19, fontWeight: 800, color: '#222', marginTop: 4 }}>
              {pet.name} {mood} ✎
            </button>
          )}
          <div style={{ marginTop: 6 }}>
            <span className="badge" style={{ background: `${egg.color}22`, color: egg.color }}>Lv.{pet.level} · {stage.n}</span>
            <span className="badge" style={{ background: '#f0f0f0', color: '#666', marginLeft: 6 }}>{egg.name}</span>
            {nextStage && <span className="badge" style={{ background: '#FBD00022', color: '#b8860b', marginLeft: 6 }}>升 1 级 → {nextStage.e}{nextStage.n}</span>}
          </div>
          {/* 经验条 */}
          <div style={{ height: 8, background: '#fff', borderRadius: 999, marginTop: 8, overflow: 'hidden', boxShadow: 'inset 0 0 0 1px #eee' }}>
            <div style={{ width: `${xpPct}%`, height: '100%', background: `linear-gradient(90deg,${egg.color},#FBD000)`, transition: 'width .3s' }} />
          </div>
          <div className="muted" style={{ fontSize: 11, marginTop: 3 }}>经验 {pet.xp}/{xpNeed}（健康会随时间缓慢成长 🌱）</div>
          <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>已孵化 {ageTxt}</div>

          {/* 进化路线（一层层变化预览） */}
          <div style={{ display: 'flex', gap: 4, justifyContent: 'center', flexWrap: 'wrap', marginTop: 10 }}>
            {fam.map((s, i) => {
              const reached = i < pet.level
              const cur = i === pet.level - 1
              return (
                <div key={i} title={s.n} style={{ fontSize: 18, opacity: reached ? 1 : .28,
                  transform: cur ? 'scale(1.35)' : 'scale(1)', transition: 'transform .2s',
                  filter: cur ? `drop-shadow(0 2px 3px ${egg.color})` : 'none' }}>{s.e}</div>
              )
            })}
          </div>
        </div>

        {lowStat && (
          <div className="card" style={{ background: '#FFF4E0', border: '1px solid #FBD000', textAlign: 'center', fontSize: 13 }}>
            🥺 {pet.name} 有点不舒服了，快照顾它一下吧～
          </div>
        )}

        {/* 状态条 */}
        <div className="card">
          {bars.map(b => (
            <div key={b.k} style={{ marginBottom: 10 }}>
              <div className="row between" style={{ fontSize: 13, marginBottom: 4 }}>
                <span>{b.label}</span><span className="muted">{Math.round(b.v)}%</span>
              </div>
              <div style={{ height: 10, background: '#eee', borderRadius: 999, overflow: 'hidden' }}>
                <div style={{ width: `${b.v}%`, height: '100%', background: b.color, transition: 'width .3s' }} />
              </div>
            </div>
          ))}
        </div>

        <p className="muted" style={{ textAlign: 'center', fontSize: 12 }}>和 TA 一起照顾它吧～ 每次照顾都会消耗金币🪙（无限点击可不行哦）</p>

        {/* 照顾按钮（带费用） */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gap: 12 }}>
          <button className="btn gold block" onClick={() => pay(COST.feed, petFeed)}>🍎 喂食 <CoinIcon size={13} />{COST.feed}</button>
          <button className="btn ghost block" onClick={() => pay(COST.play, petPlay)}>🎾 玩耍 <CoinIcon size={13} />{COST.play}</button>
          <button className="btn blue block" onClick={() => pay(COST.bath, petClean)}>🛁 洗澡 <CoinIcon size={13} />{COST.bath}</button>
          <button className="btn green block" onClick={() => pay(COST.sleep, petSleep)}>💤 睡觉 <CoinIcon size={13} />{COST.sleep}</button>
        </div>
      </div>
      <Toast msg={msg} />
    </div>
  )
}
