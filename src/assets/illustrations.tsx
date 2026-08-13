import React from 'react'
const S = (size = 240) => ({ width: '100%', maxWidth: size, viewBox: '0 0 240 200', fill: 'none' as const })

// 公共：地面 + 云
function Ground({ color = '#43B047' }: { color?: string }) {
  return <path d="M0 168 Q60 150 120 168 T240 168 V200 H0 Z" fill={color} opacity={0.18} />
}
function Cloud({ x, y }: { x: number; y: number }) {
  return <g transform={`translate(${x},${y})`} fill="#fff"><ellipse cx="0" cy="0" rx="16" ry="9" /><ellipse cx="14" cy="3" rx="13" ry="8" /><ellipse cx="-13" cy="3" rx="11" ry="7" /></g>
}

export const IllHome = () => (
  <svg {...S()} viewBox="0 0 240 200">
    <Cloud x={40} y={36} /><Cloud x={190} y={30} />
    <Ground />
    <g transform="translate(96,70)">
      <circle cx="24" cy="24" r="26" fill="#E52521" />
      <circle cx="14" cy="20" r="5" fill="#fff" /><circle cx="34" cy="20" r="5" fill="#fff" />
      <path d="M14 34 q10 9 20 0" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d="M2 24h44M24 -2v12" stroke="#FBD000" strokeWidth="4" strokeLinecap="round" />
      <circle cx="24" cy="-8" r="5" fill="#FBD000" />
    </g>
    <g transform="translate(150,96)"><path d="M0 0c0-14 9-22 22-22s22 8 22 22H0Z" fill="#049CD8" /><circle cx="14" cy="-4" r="4" fill="#fff" /><circle cx="28" cy="-4" r="4" fill="#fff" /></g>
    <Star x={40} y={120} />
  </svg>
)

export const IllChat = () => (
  <svg {...S()}>
    <Cloud x={190} y={28} /><Ground />
    {/* 管道 */}
    <g transform="translate(176,90)"><rect x="0" y="20" width="34" height="60" fill="#43B047" /><rect x="-6" y="6" width="46" height="18" rx="4" fill="#43B047" stroke="#2f8a33" strokeWidth="2" /></g>
    {/* 气泡 */}
    <g transform="translate(24,60)"><rect width="96" height="56" rx="16" fill="#fff" stroke="#E52521" strokeWidth="3" /><circle cx="24" cy="28" r="5" fill="#E52521" /><circle cx="44" cy="28" r="5" fill="#E52521" /><circle cx="64" cy="28" r="5" fill="#E52521" /></g>
    <g transform="translate(96,112)"><rect width="96" height="48" rx="16" fill="#E52521" /><circle cx="24" cy="24" r="5" fill="#fff" /><circle cx="44" cy="24" r="5" fill="#fff" /><circle cx="64" cy="24" r="5" fill="#fff" /></g>
    <Heart x={150} y={56} />
    <Brick x={60} y={150} />
  </svg>
)

export const IllHealth = () => (
  <svg {...S()}>
    <Cloud x={44} y={30} /><Ground />
    {/* Toad 蘑菇人 */}
    <g transform="translate(40,60)">
      <path d="M0 40c0-26 18-40 40-40s40 14 40 40H0Z" fill="#E52521" />
      <circle cx="22" cy="20" r="9" fill="#fff" /><circle cx="58" cy="20" r="9" fill="#fff" /><circle cx="40" cy="16" r="7" fill="#fff" />
      <rect x="10" y="40" width="60" height="50" rx="14" fill="#fff" stroke="#e3c9a8" strokeWidth="2" />
      <circle cx="28" cy="62" r="4" fill="#2B2B2B" /><circle cx="52" cy="62" r="4" fill="#2B2B2B" /><path d="M30 78 q10 8 20 0" stroke="#E52521" strokeWidth="3" fill="none" strokeLinecap="round" />
    </g>
    {/* 水滴 + 药丸 + 月亮 */}
    <Drop x={168} y={70} /><Pill x={186} y={120} /><Moon x={150} y={140} />
  </svg>
)

export const IllEnglish = () => (
  <svg {...S()}>
    <Cloud x={40} y={28} /><Ground color="#049CD8" />
    {/* 砖墙 + ? 块 */}
    <g transform="translate(40,56)">
      <rect x="0" y="0" width="46" height="46" rx="6" fill="#C8843C" stroke="#9c6326" strokeWidth="3" /><text x="23" y="31" fontSize="24" fontWeight="900" textAnchor="middle" fill="#fff">?</text></g>
    <g transform="translate(96,56)"><rect x="0" y="0" width="46" height="46" rx="6" fill="#C8843C" stroke="#9c6326" strokeWidth="3" /><text x="23" y="31" fontSize="24" fontWeight="900" textAnchor="middle" fill="#fff">?</text></g>
    <g transform="translate(152,56)"><rect x="0" y="0" width="46" height="46" rx="6" fill="#FBD000" stroke="#caa000" strokeWidth="3" /><text x="23" y="31" fontSize="20" fontWeight="900" textAnchor="middle" fill="#caa000">A</text></g>
    {/* 书 */}
    <g transform="translate(70,124)"><rect width="100" height="56" rx="8" fill="#049CD8" /><path d="M50 124v56M22 138h18M22 150h18M60 138h18M60 150h18" stroke="#fff" strokeWidth="3" /></g>
  </svg>
)

export const IllPeriod = () => (
  <svg {...S()}>
    <Cloud x={186} y={28} /><Ground color="#E52521" />
    {/* 日历 */}
    <g transform="translate(36,52)"><rect width="92" height="96" rx="12" fill="#fff" stroke="#E52521" strokeWidth="4" /><rect x="14" y="-8" width="18" height="22" rx="5" fill="#E52521" /><rect x="60" y="-8" width="18" height="22" rx="5" fill="#E52521" /><circle cx="46" cy="58" r="16" fill="#E52521" /></g>
    {/* 皇冠 + 桃 */}
    <g transform="translate(150,70)"><path d="M0 30 L10 6 L24 22 L38 4 L52 22 L46 30 Z" fill="#FBD000" stroke="#caa000" strokeWidth="2" /><circle cx="10" cy="6" r="4" fill="#E52521" /><circle cx="38" cy="4" r="4" fill="#E52521" /></g>
    <Heart x={150} y={120} />
  </svg>
)

export const IllOutfit = () => (
  <svg {...S()}>
    <Cloud x={42} y={28} /><Ground color="#FBD000" />
    {/* 衣架 + 衣服 */}
    <g transform="translate(54,52)"><path d="M40 0a12 12 0 0 0-12 12c0 6 4 9 5 14" stroke="#8A8A8A" strokeWidth="3" fill="none" /><path d="M0 30 l40 -10 40 10 -8 70 H8 Z" fill="#fff" stroke="#E52521" strokeWidth="3" /><path d="M40 30 v70" stroke="#E52521" strokeWidth="2" /></g>
    {/* 镜子 */}
    <g transform="translate(150,60)"><ellipse cx="30" cy="34" rx="28" ry="34" fill="#049CD8" opacity="0.25" stroke="#049CD8" strokeWidth="4" /><rect x="22" y="66" width="16" height="22" fill="#8A8A8A" /></g>
    <Star x={40} y={140} />
  </svg>
)

export const IllGames = () => (
  <svg {...S()}>
    <Cloud x={186} y={28} /><Ground color="#FBD000" />
    {/* 砖块 + 星 */}
    <g transform="translate(34,70)"><rect width="50" height="50" rx="8" fill="#C8843C" stroke="#9c6326" strokeWidth="3" /><path d="M16 70v50M34 70v50M0 90h50" stroke="#9c6326" strokeWidth="2" /></g>
    <Star x={120} y={56} />
    {/* 手柄 */}
    <g transform="translate(120,108)"><rect width="86" height="40" rx="20" fill="#E52521" /><circle cx="22" cy="20" r="8" fill="#fff" /><circle cx="64" cy="20" r="8" fill="#FBD000" /></g>
  </svg>
)

export const IllAlbum = () => (
  <svg {...S()}>
    <Cloud x={40} y={28} /><Ground color="#049CD8" />
    {/* 相框 */}
    <g transform="translate(40,54)"><rect width="92" height="80" rx="12" fill="#fff" stroke="#049CD8" strokeWidth="4" /><rect x="12" y="12" width="68" height="44" rx="6" fill="#049CD8" opacity="0.3" /><circle cx="46" cy="34" r="12" fill="#049CD8" /><path d="M12 56 l20 -18 14 12 12 -10 22 18" stroke="#049CD8" strokeWidth="3" fill="none" /></g>
    {/* 云盘 */}
    <g transform="translate(150,72)"><path d="M0 30 a18 18 0 0 1 16 -28 a22 22 0 0 1 40 6 a16 16 0 0 1 4 22 Z" fill="#049CD8" opacity="0.85" /><Spark x={30} y={6} /></g>
    <Star x={40} y={148} />
  </svg>
)

/* 小元素 */
function Star({ x, y }: { x: number; y: number }) {
  return <g transform={`translate(${x},${y})`}><path d="M0 -10 L3 -3 L10 -3 L4 2 L6 9 L0 5 L-6 9 L-4 2 L-10 -3 L-3 -3 Z" fill="#FBD000" stroke="#caa000" strokeWidth="1" /></g>
}
function Heart({ x, y }: { x: number; y: number }) {
  return <g transform={`translate(${x},${y})`}><path d="M0 8 C-8 -2 -8 -10 0 -6 C8 -10 8 -2 0 8 Z" fill="#E52521" transform="scale(1.4)" /></g>
}
function Brick({ x, y }: { x: number; y: number }) {
  return <g transform={`translate(${x},${y})`}><rect width="34" height="34" rx="6" fill="#C8843C" stroke="#9c6326" strokeWidth="3" /><path d="M0 17h34M17 0v34" stroke="#9c6326" strokeWidth="2" /></g>
}
function Drop({ x, y }: { x: number; y: number }) {
  return <g transform={`translate(${x},${y})`}><path d="M0 -12 C10 2 12 10 0 12 C-12 10 -10 2 0 -12 Z" fill="#049CD8" /></g>
}
function Pill({ x, y }: { x: number; y: number }) {
  return <g transform={`translate(${x},${y}) rotate(45)`}><rect width="40" height="16" rx="8" fill="#E52521" /><path d="M20 0v16" stroke="#fff" strokeWidth="3" /></g>
}
function Moon({ x, y }: { x: number; y: number }) {
  return <g transform={`translate(${x},${y})`}><path d="M10 -10 A12 12 0 1 0 10 14 A9 9 0 1 1 10 -10 Z" fill="#6a4fb0" /></g>
}
function Spark({ x, y }: { x: number; y: number }) {
  return <g transform={`translate(${x},${y})`}><path d="M0 -6 L1.5 -1.5 L6 0 L1.5 1.5 L0 6 L-1.5 1.5 L-6 0 L-1.5 -1.5 Z" fill="#FBD000" /></g>
}
