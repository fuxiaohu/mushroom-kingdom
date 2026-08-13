import { useNavigate } from 'react-router-dom'
import { TopBar, CoinBadge } from '../components/ui'
import { sfx } from '../sound/sfx'
import { CoinIcon, MushroomIcon, GameIcon, HeartIcon, StarIcon, TrophyIcon } from '../assets/icons'
import { useBest, GAME_COST } from './games/util'

type G = { to: string; name: string; desc: string; ico: JSX.Element; color: string; key: string; tag?: string }
const GAMES: G[] = [
  { to: '/game/memory', name: '蘑菇翻翻乐', desc: '记忆配对挑战', ico: <MushroomIcon size={26} />, color: '#43B047', key: 'memory', tag: '记忆' },
  { to: '/game/coincatch', name: '接金币', desc: '接金币躲炸弹', ico: <CoinIcon size={26} />, color: '#FBD000', key: 'coincatch', tag: '手速' },
  { to: '/game/kart', name: '马里奥赛车', desc: '同屏双人竞速', ico: <span style={{ fontSize: 22 }}>🏎️</span>, color: '#E52521', key: 'kart', tag: '双人' },
  { to: '/game/merge2048', name: '蘑菇合并', desc: '凑出 2048', ico: <span style={{ fontSize: 22 }}>🔢</span>, color: '#E52521', key: 'merge2048', tag: '策略' },
  { to: '/game/couple', name: '默契大考验', desc: '两人轮流答·测默契', ico: <HeartIcon size={26} />, color: '#E52521', key: 'couple', tag: '情侣' },
  { to: '/pet', name: '恐龙怪兽', desc: '两人共同抚养', ico: <span style={{ fontSize: 22 }}>🦖</span>, color: '#43B047', key: 'pet', tag: '养成' },
]

export default function Games() {
  const nav = useNavigate()
  const open = (to: string) => { sfx.tap(); nav(to) }

  return (
    <div className="page-nopad">
      <TopBar title="小游戏世界" right={<CoinBadge />} />
      <div className="page">
        <div className="card" style={{ background: 'linear-gradient(135deg,#FBD000,#E52521)', color: '#fff', border: 'none', textAlign: 'center', marginBottom: 16 }}>
          <h2 style={{ margin: '2px 0 4px' }}>🍄 蘑菇王国游乐场</h2>
          <p style={{ opacity: .95, margin: 0, fontSize: 13 }}>玩游戏需要金币入场费，金币靠学习跟读 / 每日任务赚取～</p>
        </div>

        <div className="muted" style={{ marginBottom: 8, fontWeight: 700 }}>可玩内容</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gap: 12 }}>
          {GAMES.map(g => <GameCard key={g.to} g={g} onOpen={open} />)}
        </div>

        <p className="muted" style={{ textAlign: 'center', marginTop: 14 }}>
          <StarIcon size={14} /> 金币不够？去「单词库」跟读赚 +15🪙，或完成「蘑菇屋管家」每日任务赚 +10🪙
        </p>
      </div>
    </div>
  )
}

function GameCard({ g, onOpen }: { g: G; onOpen: (to: string) => void }) {
  const [best] = useBest(g.key)
  const cost = GAME_COST[g.key]
  return (
    <button className="card col gap8" style={{ alignItems: 'stretch', padding: 14, textAlign: 'left' }}
      onClick={() => onOpen(g.to)}>
      <div className="row between">
        <span style={{ width: 46, height: 46, borderRadius: 14, display: 'grid', placeItems: 'center', background: g.color + '22', color: g.color }}>
          {g.ico}
        </span>
        <span className="badge" style={{ background: g.color + '22', color: g.color }}>{g.tag}</span>
      </div>
      <strong style={{ fontSize: 15, marginTop: 2 }}>{g.name}</strong>
      <span className="muted" style={{ fontSize: 12 }}>{g.desc}</span>
      <div className="row between" style={{ marginTop: 2 }}>
        <span className="muted" style={{ fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
          {g.key === 'pet' ? '🐣 随时照看' : <><TrophyIcon size={13} /> 最高 {best}</>}
        </span>
        <span style={{ fontSize: 12, fontWeight: 800, color: g.color }}>
          {g.key === 'pet' ? '进入 ›' : `${cost}🪙/局 ›`}
        </span>
      </div>
    </button>
  )
}
