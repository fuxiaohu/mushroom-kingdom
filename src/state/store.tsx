import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { sfx } from '../sound/sfx'
import { api as backend, getToken, setToken } from './api'

export type Message = {
  id: string; sender: 'me' | 'partner'; type: 'text' | 'image' | 'prop' | 'coin' | 'nudge' | 'miss' | 'voice'
  content: string; ts: number; recalled?: boolean; propName?: string; duration?: number
}
export type Reminder = {
  id: string; title: string; type: 'water' | 'medicine' | 'sleep' | 'meal' | 'custom'
  time: string; repeat: string; note?: string
  // 按日期记录完成历史：键为 YYYY-MM-DD（本地日期），存在即当天已完成；
  // skipped 为 true 表示当天是「跳过」而非「完成」。
  history?: Record<string, { skipped?: boolean }>
  by: string      // 创建者手机号（'me' 表示当前未登录用户）
  to: string      // 归属者手机号（'me' 表示当前用户；对方则为对方号码）
}
export type PeriodDay = { date: string; isPeriod: boolean; flow?: number; symptoms?: string[]; mood?: string; temp?: number; intimacy?: boolean; contraception?: boolean; excluded?: boolean }
export type OutfitRecord = {
  id: string; date: string; occasion: string; bodyType: string; skinTone: string
  style: string; plan: string; products: { name: string; price: string; platform: string }[]
  photo?: string   // 换装预览照片（dataURL）
}

export type Invitation = {
  id: string
  fromPhone: string; fromName: string; fromAvatar: string
  toPhone: string          // 被邀请方手机号
  toName?: string          // 服务端补的对方昵称（发出方视角）
  status: 'pending' | 'accepted' | 'rejected' | 'cancelled'
  ts: number
}

export type Account = {
  phone: string; password: string; nickname: string; avatar: string; inviteCode: string
  gender?: 'male' | 'female'
}

// 守护任务：女生发起设奖励 → 男生接受/拒绝 → 完成后女生确认 → 男生得金币
export type GuardTask = {
  id: string; title: string; coins: number; ts: number
  status: 'proposed' | 'accepted' | 'rejected' | 'pendingConfirm' | 'confirmed'
}

export type PetState = {
  name: string; level: number; xp: number
  hunger: number; happy: number; clean: number; energy: number
  born: number; lastTick: number
  egg: number   // 0..3 选中的蛋；-1 表示尚未孵化（需要选蛋）
  dead: boolean // 任意一项状态归零即死亡，只能重置
}
function clamp100(n: number) { return Math.max(0, Math.min(100, Math.round(n))) }
export function newPet(egg = -1): PetState {
  return { name: '小恐龙', level: 1, xp: 0, hunger: 85, happy: 85, clean: 85, energy: 85, born: Date.now(), lastTick: Date.now(), egg, dead: false }
}
// 任意一项属性归零即判定死亡
function petDead(p: PetState): boolean {
  return p.hunger <= 0 || p.happy <= 0 || p.clean <= 0 || p.energy <= 0
}
export function decayPet(p: PetState): PetState {
  const now = Date.now()
  const mins = Math.min((now - (p.lastTick || now)) / 60000, 60 * 24)
  if (mins <= 0) return p
  const np = { ...p, lastTick: now }
  // 衰减速率调慢：从 85 掉到 0 需要约 3 天（最快的“饱食”≈ 3.1 天）才会归零死亡，
  // 避免被冷落一两天就死掉。
  np.hunger = clamp100(p.hunger - mins * 0.019)
  np.happy = clamp100(p.happy - mins * 0.016)
  np.clean = clamp100(p.clean - mins * 0.012)
  np.energy = clamp100(p.energy - mins * 0.014)
  return np
}
type Me = { phone: string; nickname: string; avatar: string; gender?: 'male' | 'female' }

type State = {
  loggedIn: boolean
  me: Me | null
  profile: {
    nickname: string; avatar: string; phone: string
    partnerName: string; partnerAvatar: string; partnerPhone: string
    inviteCode: string; bindDate: string | null; coins: number
  }
  settings: { sound: boolean; dnd: boolean; bgTheme: number }
  messages: Message[]
  reminders: Reminder[]
  period: PeriodDay[]
  guardTasks: GuardTask[]
  outfits: OutfitRecord[]
  invitations: Invitation[]
  pet: PetState
  // 衣帽间「每日免费次数」配额：day 为本地日期，used 为该日已用免费次数
  outfitQuota: { day: string; used: number }
}

const KEY = 'mushroom-kingdom-state-v1'
const ACCOUNTS_KEY = 'mk-accounts-v1'
const AVATARS = ['🍄', '👑', '⭐', '🌸', '🐢', '🍎', '🌟', '🦄']

function genCode(n = 6): string {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let s = ''
  for (let i = 0; i < n; i++) s += A[Math.floor(Math.random() * A.length)]
  return s
}

function loadAccounts(): Record<string, Account> {
  try {
    const r = localStorage.getItem(ACCOUNTS_KEY)
    if (r) return JSON.parse(r)
  } catch { /* ignore */ }
  return {}
}
function saveAccounts(a: Record<string, Account>) {
  try { localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(a)) } catch { /* ignore */ }
}
export function getAccount(phone: string): Account | undefined {
  return loadAccounts()[phone]
}

// ---- 提醒：情侣共享存储 ----
// 绑定后，双方的提醒放在以「两位手机号排序」为键的共享区，
// 这样在同一台设备切换账号（或未来接后端）都能读到彼此的提醒。
const REM_KEY = 'mk-reminders-v1'      // { [coupleKey]: Reminder[] }
const LOCAL_REM_KEY = 'mk-reminders-local-v1' // { [phone]: Reminder[] } 未绑定时各自保存
function todayStr() { return dateKey(0) }
// 两个 YYYY-MM-DD 相差的自然天数（a 减 b，正=未来）。用于拦截篡改系统时间刷每日奖励。
function dayDiffDays(a: string, b: string): number {
  const da = new Date(a + 'T00:00:00').getTime()
  const db = new Date(b + 'T00:00:00').getTime()
  return Math.round((da - db) / 864e5)
}
// 本地日期 YYYY-MM-DD（offset 天数偏移），用于按日期记录完成状态
export function dateKey(offset = 0): string {
  const d = new Date(Date.now() + offset * 864e5)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}
function coupleKeyOf(me?: string, partner?: string): string | null {
  if (!me || !partner) return null
  return [me, partner].sort().join('__')
}
function defaultReminders(): Reminder[] {
  const t = todayStr()
  return [
    { id: 'r1', title: '喝水 200ml', type: 'water', time: '09:00', repeat: '每天', by: 'me', to: 'me', history: { [t]: {} } },
    { id: 'r2', title: '吃午饭', type: 'meal', time: '12:00', repeat: '每天', by: 'me', to: 'me', history: {} },
    { id: 'r3', title: '睡觉觉', type: 'sleep', time: '23:00', repeat: '每天', by: 'me', to: 'me', history: {} },
    { id: 'r4', title: '维生素C', type: 'medicine', time: '08:00', repeat: '每天', note: '饭后', by: 'me', to: 'me', history: {} },
  ]
}
// 旧数据迁移 + 清理：把旧版 completedToday/dayStamp 迁移为按日期 history，
// 并裁剪 60 天前的历史，避免无限增长。
function refreshReminders(list: Reminder[]): Reminder[] {
  const t = todayStr()
  const cutoff = dateKey(-60)
  let changed = false
  const out = list.map(r => {
    const next: Reminder = { ...r }
    // 迁移旧字段
    if ((r as any).completedToday !== undefined && !next.history) {
      next.history = (r as any).completedToday ? { [t]: { skipped: !!(r as any).skipped } } : {}
      changed = true
    }
    // 裁剪旧历史
    if (next.history) {
      const keys = Object.keys(next.history).filter(k => k >= cutoff)
      if (keys.length !== Object.keys(next.history).length) { next.history = Object.fromEntries(keys.map(k => [k, next.history![k]])); changed = true }
    }
    return next
  })
  return changed ? out : list
}
function readReminders(me?: string, partner?: string): Reminder[] {
  const ck = coupleKeyOf(me, partner)
  if (ck) {
    try { const all = JSON.parse(localStorage.getItem(REM_KEY) || '{}'); if (Array.isArray(all[ck])) return refreshReminders(all[ck]) } catch { /* ignore */ }
    return refreshReminders(defaultReminders())
  }
  const key = me || 'guest'
  try { const all = JSON.parse(localStorage.getItem(LOCAL_REM_KEY) || '{}'); if (Array.isArray(all[key])) return refreshReminders(all[key]) } catch { /* ignore */ }
  return refreshRememindersSafe()
}
function refreshRememindersSafe(): Reminder[] { return refreshReminders(defaultReminders()) }
function writeReminders(me: string | undefined, partner: string | undefined, list: Reminder[]) {
  const ck = coupleKeyOf(me, partner)
  if (ck) {
    let all: Record<string, Reminder[]> = {}
    try { all = JSON.parse(localStorage.getItem(REM_KEY) || '{}') } catch { /* ignore */ }
    all[ck] = list
    try { localStorage.setItem(REM_KEY, JSON.stringify(all)) } catch { /* ignore */ }
  } else {
    const key = me || 'guest'
    let all: Record<string, Reminder[]> = {}
    try { all = JSON.parse(localStorage.getItem(LOCAL_REM_KEY) || '{}') } catch { /* ignore */ }
    all[key] = list
    try { localStorage.setItem(LOCAL_REM_KEY, JSON.stringify(all)) } catch { /* ignore */ }
  }
}

const defaultState: State = {
  loggedIn: false,
  me: null,
  profile: {
    nickname: '游客', avatar: '🍄', phone: '',
    partnerName: '小桃', partnerAvatar: '👑', partnerPhone: '',
    inviteCode: '', bindDate: null, coins: 0
  },
  settings: { sound: true, dnd: false, bgTheme: 0 },
  messages: [
    { id: 'm1', sender: 'partner', type: 'text', content: '今天也要一起加油鸭🍄', ts: Date.now() - 3600e3 },
    { id: 'm2', sender: 'me', type: 'text', content: '收到！记得多喝水哦', ts: Date.now() - 3500e3 },
    { id: 'm3', sender: 'partner', type: 'nudge', content: '', ts: Date.now() - 1200e3 },
  ],
  reminders: [
    { id: 'r1', title: '喝水 200ml', type: 'water', time: '09:00', repeat: '每天', by: 'me', to: 'me', history: { [todayStr()]: {} } },
    { id: 'r2', title: '吃午饭', type: 'meal', time: '12:00', repeat: '每天', by: 'me', to: 'me', history: {} },
    { id: 'r3', title: '睡觉觉', type: 'sleep', time: '23:00', repeat: '每天', by: 'me', to: 'me', history: {} },
    { id: 'r4', title: '维生素C', type: 'medicine', time: '08:00', repeat: '每天', note: '饭后', by: 'me', to: 'me', history: {} },
  ],
  period: [],
  guardTasks: [],
  outfits: [],
  invitations: [],
  pet: newPet(),
  outfitQuota: { day: '', used: 0 }
}

function load(): State {
  let s: State = defaultState
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) s = { ...defaultState, ...JSON.parse(raw) }
  } catch { /* ignore */ }
  if (!s.pet || typeof s.pet !== 'object') s = { ...s, pet: newPet() }
  else {
    const p = s.pet as PetState
    // 兼容旧数据：没有 egg / dead 字段的宠物补齐默认值，避免丢失进度
    const egg = typeof p.egg === 'number' ? p.egg : 0
    const decayed = decayPet({ ...p, egg })
    // 打开 App 时即结算：被冷落导致某属性归零的宠物直接判定死亡
    const dead = typeof p.dead === 'boolean' ? p.dead : petDead(decayed)
    s = { ...s, pet: { ...decayed, dead } }
  }
  s = { ...s, reminders: readReminders(s.me?.phone, s.profile.partnerPhone) }
  return s
}

type Ctx = {
  state: State
  setProfile: (p: Partial<State['profile']>) => void
  setSettings: (s: Partial<State['settings']>) => void
  addCoins: (n: number) => void
  spendCoins: (n: number) => boolean
  // 账户
  login: (phone: string, password: string) => boolean
  loginByCode: (phone: string, code: string) => boolean
  register: (phone: string, nickname: string, password: string, gender?: 'male' | 'female') => boolean
  logout: () => void
  // 情侣绑定邀请（已登录后端时为真实跨设备，否则本地演示）
  sendBindInvite: (partnerPhone: string) => Promise<{ ok: boolean; msg: string }>
  confirmInvite: (id: string) => Promise<{ ok: boolean; msg: string }>
  rejectInvite: (id: string) => Promise<{ ok: boolean; msg: string }>
  unbindPartner: () => Promise<{ ok: boolean; msg: string }>
  /** 从服务端刷新自己与伴侣信息（绑定状态跨设备同步的关键） */
  refreshMe: () => Promise<void>
  /** 拉取待我确认的邀请，写入 state.invitations */
  refreshInvites: () => Promise<void>
  // 通用
  pushMessage: (m: Omit<Message, 'id' | 'ts'> & { ts?: number }) => void
  recallMessage: (id: string) => void
  clearMessages: () => void
  setMessages: (list: Message[]) => void
  appendMessage: (m: Message) => void
  addReminder: (r: { title: string; type: Reminder['type']; time: string; repeat: string; note?: string; forPartner?: boolean }) => { ok: boolean; msg: string }
  completeReminder: (id: string, skip?: boolean, date?: string) => void
  removeReminder: (id: string) => void
  updatePeriodDay: (date: string, patch: Partial<PeriodDay>) => void
  clearPeriodDay: (date: string, force?: boolean) => void
  proposeGuardTask: (title: string, coins: number) => void
  respondGuardTask: (id: string, accept: boolean) => void
  finishGuardTask: (id: string) => void
  confirmGuardTask: (id: string) => void
  addOutfit: (o: OutfitRecord) => void
  petFeed: () => void
  petPlay: () => void
  petClean: () => void
  petSleep: () => void
  petRename: (name: string) => void
  petHatch: (egg: number) => void
  petReset: () => void
  petRevive: () => boolean   // 金币复活，保留等级/经验
  consumeOutfit: () => { ok: boolean; free: boolean }  // 衣帽间：每日3次免费，超出扣10金币
}

const StoreCtx = createContext<Ctx | null>(null)

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<State>(load)

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(state))
  }, [state])

  useEffect(() => { sfx.setEnabled(state.settings.sound) }, [state.settings.sound])

  // 宠物升级提示音
  const prevPetLevel = useRef(state.pet.level)
  useEffect(() => {
    if (state.pet.level > prevPetLevel.current) sfx.horn()
    prevPetLevel.current = state.pet.level
  }, [state.pet.level])

  // 每天 24:00 后刷新提醒完成状态（跨天重置）
  useEffect(() => {
    const tick = () => {
      const me = state.me?.phone
      const partner = state.profile.partnerPhone
      const refreshed = refreshReminders(state.reminders)
      const decayed = decayPet(state.pet)
      // 时间成长：状态健康时缓慢累积经验，被冷落则经验倒退（电子宠物机制）
      const avg = (decayed.hunger + decayed.happy + decayed.clean + decayed.energy) / 4
      const dead = petDead(decayed)
      let lvl = decayed.level, xp = decayed.xp
      if (!dead) {
        if (avg >= 45) xp += 1
        else if (avg < 15) xp = Math.max(0, xp - 1)
        while (lvl < 10 && xp >= lvl * 20) { xp -= lvl * 20; lvl++ }
      }
      let changed = false
      const patch: Partial<State> = {}
      if (refreshed !== state.reminders) { patch.reminders = refreshed; changed = true }
      if (dead !== !!decayed.dead || xp !== decayed.xp || lvl !== decayed.level) { patch.pet = { ...decayed, dead, xp, level: lvl }; changed = true }
      else if (decayed !== state.pet) { patch.pet = decayed; changed = true }
      if (changed) {
        if (patch.reminders) writeReminders(me, partner, patch.reminders)
        setState(s => ({ ...s, ...patch }))
      }
    }
    tick()
    const iv = setInterval(tick, 60_000)
    return () => clearInterval(iv)
  }, [state.reminders, state.me?.phone, state.profile.partnerPhone])

  const carePet = (mut: (p: PetState) => PetState) => {
    setState(s => {
      const decayed = decayPet(s.pet)
      if (decayed.dead) return s   // 已死亡，照顾无效，只能重置
      const np = mut({ ...decayed, lastTick: Date.now() })
      let lvl = s.pet.level, xp = np.xp
      while (lvl < 10 && xp >= lvl * 20) { xp -= lvl * 20; lvl++ }
      return { ...s, pet: { ...np, level: lvl, xp, dead: petDead(np) } }
    })
  }

  // 后端：登录成功后用服务端数据覆盖本地（情侣共享数据以服务端为准）
  const applyBackendUser = (u: any) => {
    setState(s => ({
      ...s,
      loggedIn: true,
      me: { phone: u.phone, nickname: u.nickname, avatar: u.avatar, gender: u.gender },
      profile: {
        ...s.profile,
        nickname: u.nickname, avatar: u.avatar, phone: u.phone, inviteCode: u.inviteCode,
        partnerName: u.partnerName || s.profile.partnerName,
        partnerAvatar: u.partnerAvatar || s.profile.partnerAvatar,
        partnerPhone: u.partnerPhone || s.profile.partnerPhone
      }
    }))
  }
  // 从服务端拉取自己的账号与绑定关系（跨设备绑定同步的核心）
  const refreshMe = async () => {
    if (!getToken()) return
    const r: any = await backend.me()
    if (!r.ok || !r.user) return
    const u = r.user
    setState(s => {
      const bound = !!u.partnerPhone
      const phoneChanged = s.profile.partnerPhone !== (u.partnerPhone || '')
      const nameChanged = bound && s.profile.partnerName !== (u.partnerName || s.profile.partnerName)
      if (!phoneChanged && !nameChanged) return s
      // 只在「刚刚被对方确认」这一刻响一次
      if (phoneChanged && bound) sfx.horn()
      return {
        ...s,
        profile: {
          ...s.profile,
          nickname: u.nickname || s.profile.nickname,
          avatar: u.avatar || s.profile.avatar,
          inviteCode: u.inviteCode || s.profile.inviteCode,
          partnerPhone: u.partnerPhone || '',
          partnerName: bound ? (u.partnerName || 'TA') : '小桃',
          partnerAvatar: bound ? (u.partnerAvatar || '👑') : '👑',
          bindDate: bound ? (u.bindDate || s.profile.bindDate) : null
        }
      }
    })
  }

  // 拉取「待我确认」+「我发出的」邀请，统一写入 state.invitations
  const refreshInvites = async () => {
    if (!getToken()) return
    const [recv, sent]: any[] = await Promise.all([backend.bindInvites(), backend.bindSent()])
    const list: Invitation[] = []
    if (recv?.ok) list.push(...(recv.invites || []))
    if (sent?.ok) list.push(...(sent.invites || []))
    const uniq = Array.from(new Map(list.map((i: Invitation) => [i.id, i])).values())
      .sort((a, b) => b.ts - a.ts)
    setState(s => JSON.stringify(s.invitations) === JSON.stringify(uniq) ? s : ({ ...s, invitations: uniq }))
  }
  const refreshSentInvites = refreshInvites

  const syncFromBackend = () => {
    Promise.all([backend.reminders.get(), backend.period.get(), backend.outfits.get(), backend.guard.get(), backend.pets.get()])
      .then(([rem, per, out, grd, pet]: any[]) => {
        setState(s => ({
          ...s,
          reminders: rem.ok ? rem.list : s.reminders,
          period: per.ok ? Object.values(per.days || {}) : s.period,
          outfits: out.ok ? out.list : s.outfits,
          guardTasks: grd.ok ? grd.list : s.guardTasks,
          pet: pet.ok && pet.list ? pet.list : s.pet
        }))
      })
  }

  // 已登录：定时同步绑定关系与邀请，实现「对方在自己手机上确认 → 我这边自动变成已绑定」
  useEffect(() => {
    if (!state.loggedIn || !getToken()) return
    let alive = true
    const tick = () => { if (alive) { refreshMe(); refreshInvites() } }
    tick()
    const iv = setInterval(tick, 8000)
    return () => { alive = false; clearInterval(iv) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.loggedIn])

  const api: Ctx = useMemo(() => ({
    state,
    setProfile: (p) => setState(s => ({ ...s, profile: { ...s.profile, ...p } })),
    setSettings: (s) => setState(prev => ({ ...prev, settings: { ...prev.settings, ...s } })),
    addCoins: (n) => { sfx.coin(); setState(s => ({ ...s, profile: { ...s.profile, coins: s.profile.coins + n } })) },
    spendCoins: (n) => {
      // 直接基于当前 state 同步判断，避免依赖 setState 函数更新器的执行时机
      if (state.profile.coins < n) return false
      setState(s => ({ ...s, profile: { ...s.profile, coins: s.profile.coins - n } }))
      return true
    },

    login: (phone, password) => {
      const acc = getAccount(phone)
      const localOk = !!acc && acc.password === password
      if (localOk) setState(s => ({
        ...s, loggedIn: true,
        me: { phone: acc!.phone, nickname: acc!.nickname, avatar: acc!.avatar, gender: acc!.gender },
        profile: { ...s.profile, nickname: acc!.nickname, avatar: acc!.avatar, phone: acc!.phone, inviteCode: acc!.inviteCode }
      }))
      backend.login({ phone, password }).then((r: any) => { if (r.ok && r.user) { setToken(r.token); applyBackendUser(r.user); syncFromBackend() } })
      return localOk
    },

    loginByCode: (phone, code) => {
      if (!code || code.length < 4) return false
      let acc = getAccount(phone)
      if (!acc) {
        // 验证码登录：号码未注册则自动注册
        acc = { phone, password: '', nickname: '用户' + phone.slice(-4), avatar: AVATARS[phone.length % AVATARS.length], inviteCode: genCode() }
        const all = loadAccounts(); all[phone] = acc; saveAccounts(all)
      }
      setState(s => ({
        ...s,
        loggedIn: true,
        me: { phone: acc!.phone, nickname: acc!.nickname, avatar: acc!.avatar, gender: acc!.gender },
        profile: { ...s.profile, nickname: acc!.nickname, avatar: acc!.avatar, phone: acc!.phone, inviteCode: acc!.inviteCode }
      }))
      backend.loginByCode({ phone, code }).then((r: any) => { if (r.ok && r.user) { setToken(r.token); applyBackendUser(r.user); syncFromBackend() } })
      return true
    },

    register: (phone, nickname, password, gender) => {
      const all = loadAccounts()
      if (all[phone]) return false
      const acc: Account = { phone, password, nickname: nickname || '用户' + phone.slice(-4), avatar: AVATARS[phone.length % AVATARS.length], inviteCode: genCode(), gender }
      all[phone] = acc; saveAccounts(all)
      setState(s => ({
        ...s,
        loggedIn: true,
        me: { phone: acc.phone, nickname: acc.nickname, avatar: acc.avatar, gender: acc.gender },
        profile: { ...s.profile, nickname: acc.nickname, avatar: acc.avatar, phone: acc.phone, inviteCode: acc.inviteCode, coins: 50 }
      }))
      backend.register({ phone, password, nickname, gender }).then((r: any) => { if (r.ok && r.user) { setToken(r.token); applyBackendUser(r.user); syncFromBackend() } })
      return true
    },

    logout: () => { setToken(null); setState(s => ({ ...s, loggedIn: false, me: null })) },

    refreshMe,
    refreshInvites,

    sendBindInvite: async (partnerPhone) => {
      const me = state.me
      if (!me) return { ok: false, msg: '请先登录' }
      const p = partnerPhone.trim()
      if (!/^\d{6,}$/.test(p)) return { ok: false, msg: '请输入有效的对方手机号' }
      if (p === me.phone) return { ok: false, msg: '不能绑定自己的号码' }

      // 真实跨设备：邀请写在服务端，对方在自己手机上登录即可看到
      if (getToken()) {
        const r: any = await backend.bindInvite(p)
        if (r.ok) await refreshSentInvites()
        return { ok: !!r.ok, msg: r.msg || (r.ok ? '邀请已发送' : '发送失败') }
      }

      // 未连后端时的本地演示
      const pending = state.invitations.find(i => i.status === 'pending' && (i.fromPhone === me.phone || i.toPhone === me.phone))
      if (pending) return { ok: false, msg: '已有进行中的邀请，请等待对方确认' }
      const inv: Invitation = {
        id: 'inv' + Date.now() + Math.random().toString(36).slice(2, 6),
        fromPhone: me.phone, fromName: me.nickname, fromAvatar: me.avatar,
        toPhone: p, status: 'pending', ts: Date.now()
      }
      setState(s => ({ ...s, invitations: [inv, ...s.invitations] }))
      return { ok: true, msg: '邀请已发送给 ' + p + '（本地演示：未连接服务器）' }
    },

    confirmInvite: async (id) => {
      if (getToken()) {
        const r: any = await backend.bindConfirm(id)
        if (r.ok) {
          await refreshMe()
          await refreshInvites()
          syncFromBackend()
          setState(s => ({ ...s, profile: { ...s.profile, coins: s.profile.coins + 50 } }))
          sfx.horn()
        }
        return { ok: !!r.ok, msg: r.msg || (r.ok ? '绑定成功' : '操作失败') }
      }

      const inv = state.invitations.find(i => i.id === id)
      if (!inv || inv.status !== 'pending' || !state.me) return { ok: false, msg: '邀请不存在' }
      const meIsReceiver = inv.toPhone === state.me.phone
      const partner = meIsReceiver
        ? { phone: inv.fromPhone, name: inv.fromName, avatar: inv.fromAvatar }
        : (() => {
            const a = getAccount(inv.toPhone)
            return { phone: inv.toPhone, name: a?.nickname || 'TA' + inv.toPhone.slice(-4), avatar: a?.avatar || '💞' }
          })()
      const me = state.me.phone
      // 绑定后双方共享同一份提醒列表
      const shared = readReminders(me, partner.phone)
      setState(s => ({
        ...s,
        invitations: s.invitations.map(i => i.id === id ? { ...i, status: 'accepted' } : i),
        profile: { ...s.profile, partnerName: partner.name, partnerAvatar: partner.avatar, partnerPhone: partner.phone, bindDate: new Date().toISOString().slice(0, 10), coins: s.profile.coins + 50 },
        reminders: shared
      }))
      writeReminders(me, partner.phone, shared)
      sfx.horn()
      return { ok: true, msg: '绑定成功' }
    },

    rejectInvite: async (id) => {
      if (getToken()) {
        const r: any = await backend.bindReject(id)
        if (r.ok) await refreshInvites()
        return { ok: !!r.ok, msg: r.msg || '已拒绝' }
      }
      setState(s => ({ ...s, invitations: s.invitations.map(i => i.id === id ? { ...i, status: 'rejected' } : i) }))
      return { ok: true, msg: '已拒绝' }
    },

    unbindPartner: async () => {
      if (!getToken()) {
        setState(s => ({ ...s, profile: { ...s.profile, partnerPhone: '', partnerName: '小桃', partnerAvatar: '👑', bindDate: null } }))
        return { ok: true, msg: '已解除绑定（本地）' }
      }
      const r: any = await backend.unbind()
      if (r.ok) await refreshMe()
      return { ok: !!r.ok, msg: r.msg || '操作失败' }
    },

    pushMessage: (m) => setState(s => ({
      ...s, messages: [...s.messages, { ...m, id: 'm' + Date.now() + Math.random().toString(36).slice(2, 6), ts: m.ts ?? Date.now() }].slice(-200)
    })),
    recallMessage: (id) => {
      setState(s => ({ ...s, messages: s.messages.map(m => m.id === id ? { ...m, recalled: true } : m) }))
      if (getToken()) backend.messages.recall(id)
    },
    clearMessages: () => setState(s => ({ ...s, messages: [] })),
    setMessages: (list) => setState(s => ({ ...s, messages: list })),
    appendMessage: (m) => setState(s => s.messages.some(x => x.id === m.id) ? s : ({ ...s, messages: [...s.messages, m].slice(-300) })),
    addReminder: (input) => {
      const me = state.me
      const partner = state.profile.partnerPhone
      if (!me) return { ok: false, msg: '请先登录' }
      const toPhone = input.forPartner ? partner : me.phone
      const byPhone = me.phone
      if (input.forPartner && !partner) return { ok: false, msg: '请先绑定情侣后再提醒对方' }
      // 去重：若对方手机里已经有同一条（对方创建的），以对方为准，不再添加
      let existed = false
      setState(s => {
        const cur = s.reminders
        const dup = cur.some(r =>
          r.title === input.title && r.time === input.time &&
          (input.forPartner
            ? (r.to === partner && r.by === partner)   // 对方已有的 → 对方为准
            : (r.to === me.phone && r.by === me.phone)) // 自己已有的 → 不重复
        )
        if (dup) { existed = true; return s }
        const rem: Reminder = {
          id: 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
          title: input.title, type: input.type, time: input.time, repeat: input.repeat, note: input.note,
          by: byPhone, to: toPhone, history: {}
        }
        const next = [...cur, rem]
        writeReminders(me.phone, partner, next)
        return { ...s, reminders: next }
      })
      if (existed) return { ok: false, msg: input.forPartner ? '对方手机里已有这条提醒，以对方的为准' : '你已添加过这条提醒' }
      return { ok: true, msg: input.forPartner ? '已发送给 TA，TA 的手机将收到该提醒' : '提醒已添加' }
    },

    completeReminder: (id, skip = false, date = todayStr()) => {
      const me = state.me?.phone
      const partner = state.profile.partnerPhone
      const isToday = date === todayStr()
      setState(s => {
        const next = s.reminders.map(r => {
          if (r.id !== id) return r
          const history = { ...(r.history || {}) }
          if (skip) {
            history[date] = { skipped: true }
          } else {
            history[date] = {}
          }
          return { ...r, history }
        })
        writeReminders(me || 'guest', partner, next)
        // 防刷：每日任务奖励（10 币）只「今天」领一次；并拦截篡改系统时间 / 切日期刷金币
        const t = todayStr()
        // 所有提醒中真实领取过（非跳过）的最晚日期 = 时间锚点
        let maxClaimed = ''
        s.reminders.forEach(r => {
          const h = r.history || {}
          Object.keys(h).forEach(k => {
            const e = h[k] as { skipped?: boolean } | undefined
            if (e && !e.skipped && k > maxClaimed) maxClaimed = k
          })
        })
        const already = isToday && !!s.reminders.find(r => r.id === id)?.history?.[date] && !s.reminders.find(r => r.id === id)?.history?.[date]?.skipped
        const backInTime = maxClaimed !== '' && t < maxClaimed                                   // 系统时间被回拨到已领过之前 → 拒绝
        const jumpFar = maxClaimed !== '' && t > maxClaimed && dayDiffDays(t, maxClaimed) > 1    // 一次跳到 >1 天的未来 → 拒绝（防批量领）
        const allow = isToday && !skip && !already && !backInTime && !jumpFar
        const reward = allow ? 10 : 0
        return { ...s, reminders: next, profile: { ...s.profile, coins: s.profile.coins + reward } }
      })
      sfx.ding()
    },

    removeReminder: (id) => {
      const me = state.me?.phone
      const partner = state.profile.partnerPhone
      setState(s => {
        const next = s.reminders.filter(r => r.id !== id)
        writeReminders(me, partner, next)
        return { ...s, reminders: next }
      })
    },
    updatePeriodDay: (date, patch) => setState(s => {
      const others = s.period.filter(p => p.date !== date)
      const existing = s.period.find(p => p.date === date)
      const next = { ...existing, date, isPeriod: existing?.isPeriod ?? false, ...patch } as PeriodDay
      if (next.isPeriod) next.excluded = undefined  // 标为经期时清除"已排除"标记
      return { ...s, period: [...others, next] }
    }),
    clearPeriodDay: (date, force) => setState(s => {
      const existing = s.period.find(p => p.date === date)
      // 批量清除模式：直接删除记录，不做中间/端点判断
      if (force) return { ...s, period: s.period.filter(p => p.date !== date) }
      if (existing?.isPeriod) {
        // 清除实际经期：判断该天在经期段中的位置
        const d = new Date(date + 'T00:00:00')
        const fmtD = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
        const prevIsPeriod = s.period.some(p => p.date === fmtD(new Date(d.getTime() - 864e5)) && p.isPeriod)
        const nextIsPeriod = s.period.some(p => p.date === fmtD(new Date(d.getTime() + 864e5)) && p.isPeriod)
        if (prevIsPeriod && nextIsPeriod) {
          // 段中间：变空白格（excluded），不再被预测占领，由用户手动重选
          return { ...s, period: [...s.period.filter(p => p.date !== date), { date, isPeriod: false, excluded: true } as PeriodDay] }
        }
        // 段首/段尾/孤立：删除记录，预估经期自动补回
        return { ...s, period: s.period.filter(p => p.date !== date) }
      }
      if (existing) {
        // 有其他记录（爱爱/经量等）：清空为空白格
        return { ...s, period: [...s.period.filter(p => p.date !== date), { date, isPeriod: false, excluded: true } as PeriodDay] }
      }
      // 清除"预测经期"：写入 excluded 标记 → 变空白格且不再被预测
      return { ...s, period: [...s.period, { date, isPeriod: false, excluded: true } as PeriodDay] }
    }),
    proposeGuardTask: (title, coins) => setState(s => ({
      ...s,
      guardTasks: [{ id: 'g' + Date.now(), title, coins, ts: Date.now(), status: 'proposed' as const }, ...s.guardTasks]
    })),
    respondGuardTask: (id, accept) => setState(s => ({
      ...s,
      guardTasks: s.guardTasks.map(t => t.id === id && t.status === 'proposed' ? { ...t, status: accept ? 'accepted' as const : 'rejected' as const } : t)
    })),
    finishGuardTask: (id) => setState(s => ({
      ...s,
      guardTasks: s.guardTasks.map(t => t.id === id && t.status === 'accepted' ? { ...t, status: 'pendingConfirm' as const } : t)
    })),
    confirmGuardTask: (id) => setState(s => {
      const t = s.guardTasks.find(x => x.id === id)
      if (!t || t.status !== 'pendingConfirm') return s
      return {
        ...s,
        guardTasks: s.guardTasks.map(x => x.id === id ? { ...x, status: 'confirmed' as const } : x),
        profile: { ...s.profile, coins: s.profile.coins + t.coins }
      }
    }),
    addOutfit: (o) => setState(s => ({ ...s, outfits: [o, ...s.outfits] })),

    petFeed: () => carePet(p => ({ ...p, hunger: clamp100(p.hunger + 30), happy: clamp100(p.happy + 6), xp: p.xp + 4 })),
    petPlay: () => carePet(p => ({ ...p, happy: clamp100(p.happy + 22), energy: clamp100(p.energy - 8), xp: p.xp + 4 })),
    petClean: () => carePet(p => ({ ...p, clean: clamp100(p.clean + 34), happy: clamp100(p.happy + 4), xp: p.xp + 3 })),
    petSleep: () => carePet(p => ({ ...p, energy: clamp100(p.energy + 34), happy: clamp100(p.happy + 2), xp: p.xp + 3 })),
    petRename: (name) => setState(s => ({ ...s, pet: { ...s.pet, name } })),
    petHatch: (egg) => setState(s => ({ ...s, pet: newPet(egg) })),
    petReset: () => setState(s => ({ ...s, pet: newPet(-1) })),
    petRevive: () => {
      const COST = 30
      if (state.profile.coins < COST || !state.pet.dead) return false
      const rev: PetState = { ...state.pet, dead: false, hunger: 85, happy: 85, clean: 85, energy: 85, lastTick: Date.now() }
      setState(s => ({ ...s, pet: rev, profile: { ...s.profile, coins: s.profile.coins - COST } }))
      sfx.horn()
      return true
    },
    consumeOutfit: () => {
      const today = todayStr()
      const FREE = 3
      const COST = 10
      // 直接基于当前 state 同步计算，避免 setState updater 异步执行导致返回值失真
      const q = state.outfitQuota.day === today ? { ...state.outfitQuota } : { day: today, used: 0 }
      if (q.used < FREE) {
        q.used += 1
        setState(s => ({ ...s, outfitQuota: q }))
        return { ok: true, free: true }
      }
      if (state.profile.coins < COST) return { ok: false, free: false }
      setState(s => ({ ...s, profile: { ...s.profile, coins: s.profile.coins - COST }, outfitQuota: q }))
      return { ok: true, free: false }
    },
  }), [state])

  return <StoreCtx.Provider value={api}>{children}</StoreCtx.Provider>
}

export function useStore() {
  const c = useContext(StoreCtx)
  if (!c) throw new Error('useStore must be used within StoreProvider')
  return c
}

export function loveDays(bindDate: string | null): number {
  if (!bindDate) return 0
  const d = Math.floor((Date.now() - new Date(bindDate).getTime()) / 864e5)
  return d + 1
}
