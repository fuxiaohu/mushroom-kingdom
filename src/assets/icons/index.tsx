import React from 'react'

type P = { size?: number; className?: string }
const base = (size = 24) => ({ width: size, height: size, viewBox: '0 0 24 24', fill: 'none' })

export const CoinIcon = ({ size = 24, className }: P) => (
  <svg {...base(size)} className={className}>
    <circle cx="12" cy="12" r="9" fill="#FBD000" stroke="#caa000" strokeWidth="1.4" />
    <circle cx="12" cy="12" r="6" fill="#ffe76b" />
    <text x="12" y="15.6" fontSize="9" fontWeight="800" textAnchor="middle" fill="#caa000">$</text>
  </svg>
)

export const MushroomIcon = ({ size = 24, className }: P) => (
  <svg {...base(size)} className={className}>
    <path d="M3 12c0-5 4-8 9-8s9 3 9 8H3Z" fill="#E52521" />
    <circle cx="8" cy="9.5" r="2" fill="#fff" />
    <circle cx="14" cy="8" r="1.6" fill="#fff" />
    <circle cx="17" cy="10.5" r="1.4" fill="#fff" />
    <path d="M8 12h8l-1 9a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1L8 12Z" fill="#fff" stroke="#e3c9a8" strokeWidth="1" />
    <circle cx="12" cy="16" r="1.1" fill="#e3c9a8" />
  </svg>
)

export const StarIcon = ({ size = 24, className }: P) => (
  <svg {...base(size)} className={className}>
    <path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.1 6.5L12 18.1 6.2 20.5l1.1-6.5L2.5 9.4l6.6-.9L12 2.5Z" fill="#FBD000" stroke="#caa000" strokeWidth="1" />
  </svg>
)

export const BrickIcon = ({ size = 24, className }: P) => (
  <svg {...base(size)} className={className}>
    <rect x="2.5" y="6" width="19" height="12" rx="2" fill="#C8843C" stroke="#9c6326" strokeWidth="1.2" />
    <path d="M7 6v12M12 6v12M17 6v12M2.5 12h19" stroke="#9c6326" strokeWidth="1" />
    <path d="M4.7 9h4.6M9.7 9h4.6M14.7 9h4.6M2.5 15h4.6M7.5 15h4.6M12.5 15h4.6M17.5 15h2.5" stroke="#9c6326" strokeWidth=".7" />
  </svg>
)

export const PipeIcon = ({ size = 24, className }: P) => (
  <svg {...base(size)} className={className}>
    <rect x="7" y="10" width="10" height="11" fill="#43B047" />
    <rect x="4" y="5" width="16" height="6" rx="2" fill="#43B047" stroke="#2f8a33" strokeWidth="1" />
    <rect x="9" y="13" width="2" height="6" fill="#2f8a33" opacity=".5" />
  </svg>
)

export const HatIcon = ({ size = 24, className }: P) => (
  <svg {...base(size)} className={className}>
    <path d="M4 16c0-5 4-8 8-8s8 3 8 8H4Z" fill="#E52521" />
    <rect x="2.5" y="15.5" width="19" height="3.5" rx="1.6" fill="#E52521" />
    <path d="M15 9.5c1.5-1 2-3 .5-3.4-.6-.2-1.2.2-1.5 1" fill="#fff" />
  </svg>
)

export const HeartIcon = ({ size = 24, className }: P) => (
  <svg {...base(size)} className={className}>
    <path d="M12 20.5S3.5 14.7 3.5 8.9A4.4 4.4 0 0 1 12 6.6 4.4 4.4 0 0 1 20.5 8.9C20.5 14.7 12 20.5 12 20.5Z" fill="#E52521" />
  </svg>
)

export const ChatIcon = ({ size = 24, className }: P) => (
  <svg {...base(size)} className={className}>
    <path d="M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9l-4 4v-4H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z" fill="#fff" stroke="#E52521" strokeWidth="1.4" />
    <circle cx="9" cy="11" r="1.3" fill="#E52521" /><circle cx="12" cy="11" r="1.3" fill="#E52521" /><circle cx="15" cy="11" r="1.3" fill="#E52521" />
  </svg>
)

export const HealthIcon = ({ size = 24, className }: P) => (
  <svg {...base(size)} className={className}>
    <path d="M12 21s-7-4.6-9-9.3C1.6 8 3.7 4.5 7 4.5c2 0 3.3 1.2 5 3 1.7-1.8 3-3 5-3 3.3 0 5.4 3.5 4 7.2C19 16.4 12 21 12 21Z" fill="#43B047" />
  </svg>
)

export const BookIcon = ({ size = 24, className }: P) => (
  <svg {...base(size)} className={className}>
    <rect x="4" y="4" width="16" height="16" rx="2" fill="#049CD8" />
    <path d="M12 4v16M8 8h2M8 11h2M14 8h2M14 11h2" stroke="#fff" strokeWidth="1.3" />
  </svg>
)

export const CalendarIcon = ({ size = 24, className }: P) => (
  <svg {...base(size)} className={className}>
    <rect x="4" y="5" width="16" height="15" rx="2.5" fill="#fff" stroke="#E52521" strokeWidth="1.4" />
    <path d="M4 9h16M8 3v4M16 3v4" stroke="#E52521" strokeWidth="1.4" />
    <circle cx="12" cy="15" r="2.4" fill="#E52521" />
  </svg>
)

export const ShirtIcon = ({ size = 24, className }: P) => (
  <svg {...base(size)} className={className}>
    <path d="M8 4l-4 3 2 3 2-1v10h8V9l2 1 2-3-4-3-2 1a3 3 0 0 1-4 0L8 4Z" fill="#fff" stroke="#FBD000" strokeWidth="1.4" />
  </svg>
)

export const GameIcon = ({ size = 24, className }: P) => (
  <svg {...base(size)} className={className}>
    <rect x="3" y="8" width="18" height="9" rx="3" fill="#FBD000" stroke="#caa000" strokeWidth="1.2" />
    <circle cx="8" cy="12.5" r="1.4" fill="#caa000" /><circle cx="11" cy="12.5" r="1.4" fill="#caa000" />
    <path d="M15 11.5v2M14 12.5h2" stroke="#caa000" strokeWidth="1.4" />
  </svg>
)

export const AlbumIcon = ({ size = 24, className }: P) => (
  <svg {...base(size)} className={className}>
    <rect x="4" y="5" width="16" height="14" rx="2.5" fill="#fff" stroke="#049CD8" strokeWidth="1.4" />
    <circle cx="9" cy="10" r="1.8" fill="#049CD8" /><path d="M5 18l5-5 3 3 3-3 3 3" stroke="#049CD8" strokeWidth="1.4" fill="none" />
  </svg>
)

export const HomeIcon = ({ size = 24, className }: P) => (
  <svg {...base(size)} className={className}>
    <path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-5H9v5H5a1 1 0 0 1-1-1v-8Z" fill="#fff" stroke="#E52521" strokeWidth="1.4" />
  </svg>
)

export const BellIcon = ({ size = 24, className }: P) => (
  <svg {...base(size)} className={className}>
    <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2H4.5L6 16Z" fill="#fff" stroke="#E52521" strokeWidth="1.3" />
    <path d="M10 19a2 2 0 0 0 4 0" stroke="#E52521" strokeWidth="1.3" />
  </svg>
)

export const PlusIcon = ({ size = 24, className }: P) => (
  <svg {...base(size)} className={className}><path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg>
)
export const BackIcon = ({ size = 24, className }: P) => (
  <svg {...base(size)} className={className}><path d="M15 5l-7 7 7 7" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
)
export const SendIcon = ({ size = 24, className }: P) => (
  <svg {...base(size)} className={className}><path d="M4 12l16-7-7 16-3-6-6-3Z" fill="currentColor" /></svg>
)

export const WaterDrop = ({ size = 24, className }: P) => (
  <svg {...base(size)} className={className}><path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11Z" fill="#049CD8" /></svg>
)
export const PillIcon = ({ size = 24, className }: P) => (
  <svg {...base(size)} className={className}><rect x="3" y="8" width="18" height="8" rx="4" transform="rotate(45 12 12)" fill="#E52521" /><path d="M9 9l6 6" stroke="#fff" strokeWidth="2" /></svg>
)
export const MoonIcon = ({ size = 24, className }: P) => (
  <svg {...base(size)} className={className}><path d="M20 14a8 8 0 1 1-9-11 7 7 0 0 0 9 11Z" fill="#6a4fb0" /></svg>
)
export const FoodIcon = ({ size = 24, className }: P) => (
  <svg {...base(size)} className={className}><path d="M6 3v8a2 2 0 0 0 4 0V3M8 11v10M16 3c-2 0-3 2-3 5s1 4 3 4v9" stroke="#caa000" strokeWidth="1.6" fill="none" strokeLinecap="round" /></svg>
)

export const BombIcon = ({ size = 24, className }: P) => (
  <svg {...base(size)} className={className}>
    <circle cx="11" cy="14" r="7" fill="#3a3a3a" />
    <path d="M15 8l4-4" stroke="#9c6326" strokeWidth="1.6" strokeLinecap="round" />
    <circle cx="17.5" cy="3.5" r="1.6" fill="#E52521" />
    <circle cx="9" cy="12" r="2" fill="#fff" opacity=".5" />
  </svg>
)
export const ClockIcon = ({ size = 24, className }: P) => (
  <svg {...base(size)} className={className}>
    <circle cx="12" cy="12" r="9" fill="none" stroke="#049CD8" strokeWidth="1.8" />
    <path d="M12 7v5l3.5 2" stroke="#049CD8" strokeWidth="1.8" fill="none" strokeLinecap="round" />
  </svg>
)
export const TrophyIcon = ({ size = 24, className }: P) => (
  <svg {...base(size)} className={className}>
    <path d="M7 4h10v4a5 5 0 0 1-10 0V4Z" fill="#FBD000" stroke="#caa000" strokeWidth="1.2" />
    <path d="M7 5H4v2a3 3 0 0 0 3 3M17 5h3v2a3 3 0 0 1-3 3" stroke="#caa000" strokeWidth="1.4" fill="none" />
    <path d="M12 13v4M9 21h6M10 17h4v4h-4Z" fill="#caa000" />
  </svg>
)
export const RestartIcon = ({ size = 24, className }: P) => (
  <svg {...base(size)} className={className}>
    <path d="M19 12a7 7 0 1 1-2-4.9" stroke="#43B047" strokeWidth="1.8" fill="none" strokeLinecap="round" />
    <path d="M17 3v4h-4" stroke="#43B047" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)
export const BoltIcon = ({ size = 24, className }: P) => (
  <svg {...base(size)} className={className}><path d="M13 2L4 14h6l-1 8 9-12h-6l1-8Z" fill="#FBD000" stroke="#caa000" strokeWidth="1" /></svg>
)
