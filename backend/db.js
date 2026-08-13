// 文件型 JSON 数据层（无原生依赖，保证开箱即跑）。
// 生产环境可平滑替换为 Postgres / SQLite：只需替换本文件的读写实现。
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
// 部署到 Railway / Render 等云平台时，用环境变量把数据指到挂载的持久卷（如 /data），
// 否则容器重启后本地文件会被清空。本地未设置则回退到仓库内目录。
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data')
const DB_FILE = path.join(DATA_DIR, 'db.json')
export const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, 'uploads')

function ensureDir(d) { if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true }) }
ensureDir(DATA_DIR)
ensureDir(UPLOAD_DIR)

function defaults() {
  return {
    users: {},        // phone -> user
    couples: [],      // { a, b }
    reminders: {},    // coupleKey -> Reminder[]
    messages: {},     // coupleKey -> Message[]
    period: {},       // coupleKey -> { date: PeriodDay }
    outfits: {},      // scopeKey -> OutfitRecord[]
    guard: {},        // coupleKey -> GuardTask[]
    invitations: [],  // BindInvitation[]
    pets: {},         // scopeKey -> PetState
    photos: {},       // scopeKey -> Photo[]
  }
}

let cache = null
function load() {
  if (cache) return cache
  try { cache = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) } catch { cache = defaults() }
  cache = { ...defaults(), ...cache }
  return cache
}
export function persist() {
  ensureDir(DATA_DIR)
  fs.writeFileSync(DB_FILE, JSON.stringify(cache, null, 2))
}
export const data = load()

export function coupleKey(a, b) {
  return [a, b].sort().join('__')
}
// 已绑定则用情侣键，否则用本人手机号作为隔离键（单人模式）
export function scopeKey(req) {
  const u = data.users[req.phone]
  if (u && u.partnerPhone) return coupleKey(req.phone, u.partnerPhone)
  return req.phone
}
export function getUser(phone) { return data.users[phone] || null }
export function genCode(n = 6) {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let s = ''
  for (let i = 0; i < n; i++) s += A[Math.floor(Math.random() * A.length)]
  return s
}
export function rid(prefix = 'id') {
  return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
}
