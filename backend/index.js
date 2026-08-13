// 蘑菇王国 · 业务后端（Node + Express，文件型 JSON 存储）
// 能力：账号/验证码登录、情侣绑定、共享提醒、聊天(轮询)、周期日历、
//       换衣记录、守护任务、宠物、相册照片(磁盘)、服务器可信时间。
import express from 'express'
import cors from 'cors'
import multer from 'multer'
import path from 'path'
import fs from 'fs'
import { fileURLToPath } from 'url'
import { data, persist, coupleKey, scopeKey, getUser, genCode, rid, UPLOAD_DIR } from './db.js'
import { hashPW, checkPW, sign, verifyToken } from './auth.js'

const app = express()
const PORT = process.env.PORT || 8788
app.use(cors())
app.use(express.json({ limit: '8mb' }))
app.use(express.urlencoded({ extended: true }))
app.use('/api/photos/file', express.static(UPLOAD_DIR))

// 鉴权中间件
function auth(req, res, next) {
  const h = req.headers.authorization || ''
  const t = h.startsWith('Bearer ') ? h.slice(7) : null
  const phone = verifyToken(t)
  if (!phone || !data.users[phone]) return res.status(401).json({ ok: false, msg: '请先登录' })
  req.phone = phone
  next()
}

// ---------- 账号 ----------
function publicUser(u) {
  return { phone: u.phone, nickname: u.nickname, avatar: u.avatar, gender: u.gender, inviteCode: u.inviteCode, partnerPhone: u.partnerPhone || '', partnerName: u.partnerName || '', partnerAvatar: u.partnerAvatar || '', bindDate: u.bindDate || '' }
}
function issueToken(phone) { return { token: sign(phone), user: publicUser(data.users[phone]) } }

app.post('/api/auth/register', (req, res) => {
  const { phone, password, nickname, gender } = req.body || {}
  if (!/^\d{6,}$/.test(phone || '')) return res.json({ ok: false, msg: '请输入有效手机号' })
  if (!password || password.length < 4) return res.json({ ok: false, msg: '密码至少 4 位' })
  if (data.users[phone]) return res.json({ ok: false, msg: '该手机号已注册，请直接登录' })
  data.users[phone] = {
    phone, password: hashPW(password),
    nickname: nickname || phone.slice(-4), avatar: gender === 'female' ? '👑' : '🍄',
    gender, inviteCode: genCode(), partnerPhone: '', partnerName: '', partnerAvatar: ''
  }
  persist()
  res.json({ ok: true, ...issueToken(phone) })
})

app.post('/api/auth/login', (req, res) => {
  const { phone, password } = req.body || {}
  const u = data.users[phone]
  if (!u || !checkPW(password, u.password)) return res.json({ ok: false, msg: '手机号或密码错误' })
  res.json({ ok: true, ...issueToken(phone) })
})

// 验证码（演示：直接返回 code，真实环境改为短信下发）
app.post('/api/auth/code/send', (req, res) => {
  const { phone } = req.body || {}
  if (!/^\d{6,}$/.test(phone || '')) return res.json({ ok: false, msg: '请输入有效手机号' })
  const code = String(Math.floor(1000 + Math.random() * 9000))
  const u = data.users[phone] || { phone, password: '', nickname: phone.slice(-4), avatar: '🍄', gender: undefined, inviteCode: genCode(), partnerPhone: '', partnerName: '', partnerAvatar: '' }
  u.code = { code, exp: Date.now() + 5 * 60_000 }
  data.users[phone] = u
  persist()
  res.json({ ok: true, code, msg: '演示环境：验证码已返回' })
})
app.post('/api/auth/code/login', (req, res) => {
  const { phone, code } = req.body || {}
  const u = data.users[phone]
  if (!u || !u.code || u.code.code !== code || u.code.exp < Date.now()) return res.json({ ok: false, msg: '验证码无效或已过期' })
  delete u.code
  persist()
  res.json({ ok: true, ...issueToken(phone) })
})

app.get('/api/me', auth, (req, res) => {
  const u = data.users[req.phone]
  const partner = u.partnerPhone ? data.users[u.partnerPhone] : null
  res.json({
    ok: true,
    user: publicUser(u),
    me: { phone: u.phone, nickname: u.nickname, avatar: u.avatar, gender: u.gender, inviteCode: u.inviteCode },
    partner: partner ? { phone: partner.phone, name: partner.nickname, avatar: partner.avatar } : null,
    bindDate: u.bindDate || ''
  })
})

// ---------- 情侣绑定 ----------
app.post('/api/bind/invite', auth, (req, res) => {
  const { partnerPhone } = req.body || {}
  if (!partnerPhone || partnerPhone === req.phone) return res.json({ ok: false, msg: '请填写对方手机号' })
  if (!data.users[partnerPhone]) return res.json({ ok: false, msg: '对方尚未注册，请先邀请 TA 注册' })
  const me = data.users[req.phone]
  if (me.partnerPhone) return res.json({ ok: false, msg: '你已绑定情侣，请先解绑' })
  const inv = { id: rid('inv'), fromPhone: req.phone, fromName: me.nickname, fromAvatar: me.avatar, toPhone: partnerPhone, status: 'pending', ts: Date.now() }
  data.invitations.push(inv)
  persist()
  res.json({ ok: true, msg: `已向 ${partnerPhone} 发送绑定邀请` })
})
app.get('/api/bind/invites', auth, (req, res) => {
  const list = data.invitations.filter(i => i.toPhone === req.phone && i.status === 'pending')
  res.json({ ok: true, invites: list })
})
app.post('/api/bind/confirm', auth, (req, res) => {
  const { inviteId } = req.body || {}
  const inv = data.invitations.find(i => i.id === inviteId && i.toPhone === req.phone && i.status === 'pending')
  if (!inv) return res.json({ ok: false, msg: '邀请不存在或已处理' })
  const a = data.users[inv.fromPhone], b = data.users[req.phone]
  if (!a || !b) return res.json({ ok: false, msg: '账号异常' })
  if (a.partnerPhone) return res.json({ ok: false, msg: '对方已绑定其他人' })
  if (b.partnerPhone) return res.json({ ok: false, msg: '你已绑定情侣，请先解绑' })
  const today = new Date().toISOString().slice(0, 10)
  a.partnerPhone = b.phone; a.partnerName = b.nickname; a.partnerAvatar = b.avatar; a.bindDate = today
  b.partnerPhone = a.phone; b.partnerName = a.nickname; b.partnerAvatar = a.avatar; b.bindDate = today
  inv.status = 'accepted'
  // 其余待处理邀请一并作废，避免多头绑定
  data.invitations.forEach(i => {
    if (i.status === 'pending' && [a.phone, b.phone].some(p => p === i.fromPhone || p === i.toPhone)) i.status = 'cancelled'
  })
  persist()
  res.json({ ok: true, msg: '绑定成功，你们是官方 CP 啦🍄' })
})
app.post('/api/bind/reject', auth, (req, res) => {
  const { inviteId } = req.body || {}
  const inv = data.invitations.find(i => i.id === inviteId && i.toPhone === req.phone && i.status === 'pending')
  if (!inv) return res.json({ ok: false, msg: '邀请不存在' })
  inv.status = 'rejected'; persist()
  res.json({ ok: true, msg: '已拒绝' })
})
// 我发出的邀请（含对方处理结果，供发起方轮询看到「已同意/已拒绝」）
app.get('/api/bind/sent', auth, (req, res) => {
  const list = data.invitations
    .filter(i => i.fromPhone === req.phone)
    .sort((a, b) => b.ts - a.ts)
    .slice(0, 20)
    .map(i => ({ ...i, toName: data.users[i.toPhone]?.nickname || '' }))
  res.json({ ok: true, invites: list })
})
// 撤回自己发出的邀请
app.post('/api/bind/cancel', auth, (req, res) => {
  const { inviteId } = req.body || {}
  const inv = data.invitations.find(i => i.id === inviteId && i.fromPhone === req.phone && i.status === 'pending')
  if (!inv) return res.json({ ok: false, msg: '邀请不存在或已处理' })
  inv.status = 'cancelled'; persist()
  res.json({ ok: true, msg: '已撤回邀请' })
})
// 解绑（双方同时解除）
app.post('/api/bind/unbind', auth, (req, res) => {
  const me = data.users[req.phone]
  if (!me || !me.partnerPhone) return res.json({ ok: false, msg: '当前未绑定' })
  const other = data.users[me.partnerPhone]
  me.partnerPhone = ''; me.partnerName = ''; me.partnerAvatar = ''
  if (other) { other.partnerPhone = ''; other.partnerName = ''; other.partnerAvatar = '' }
  persist()
  res.json({ ok: true, msg: '已解除绑定' })
})

// ---------- 共享集合（提醒/周期/换衣/守护/宠物）：整存整取，按 scope 隔离 ----------
function collRoutes(pathBase, bucket, scopeFn = scopeKey) {
  app.get('/api/' + pathBase, auth, (req, res) => {
    const k = scopeFn(req); res.json({ ok: true, list: data[bucket][k] || (Array.isArray(data[bucket]) ? [] : {}) })
  })
  app.put('/api/' + pathBase, auth, (req, res) => {
    const k = scopeFn(req); data[bucket][k] = req.body.list; persist(); res.json({ ok: true })
  })
}
collRoutes('reminders', 'reminders')
collRoutes('guard', 'guard')
collRoutes('outfits', 'outfits')
collRoutes('pets', 'pets') // 注意：字段名 pets
// 周期日历按天对象存储
app.get('/api/period', auth, (req, res) => { const k = scopeKey(req); res.json({ ok: true, days: data.period[k] || {} }) })
app.put('/api/period', auth, (req, res) => { const k = scopeKey(req); data.period[k] = { ...(data.period[k] || {}), ...(req.body.days || {}) }; persist(); res.json({ ok: true }) })

// ---------- 聊天（轮询） ----------
function mapMsg(m, me) {
  return { ...m, sender: m.senderPhone === me ? 'me' : 'partner' }
}
app.get('/api/messages', auth, (req, res) => {
  const k = scopeKey(req)
  const after = Number(req.query.after) || 0
  const list = (data.messages[k] || []).filter(m => m.ts > after).map(m => mapMsg(m, req.phone))
  res.json({ ok: true, messages: list })
})
app.post('/api/messages', auth, (req, res) => {
  const k = scopeKey(req)
  const { type, content, duration, propName } = req.body || {}
  if (!type) return res.json({ ok: false, msg: '缺少类型' })
  const m = { id: rid('m'), senderPhone: req.phone, type, content: content || '', ts: Date.now(), recalled: false, duration, propName }
  data.messages[k] = data.messages[k] || []
  data.messages[k].push(m)
  persist()
  res.json({ ok: true, message: mapMsg(m, req.phone) })
})
app.post('/api/messages/:id/recall', auth, (req, res) => {
  const k = scopeKey(req)
  const m = (data.messages[k] || []).find(x => x.id === req.params.id)
  if (!m) return res.json({ ok: false, msg: '消息不存在' })
  if (m.senderPhone !== req.phone) return res.json({ ok: false, msg: '只能撤回自己的消息' })
  m.recalled = true; persist()
  res.json({ ok: true })
})

// ---------- 相册照片（磁盘存储） ----------
const storage = multer.diskStorage({
  destination: (_, __, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => cb(null, `${req.phone}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${path.extname(file.originalname) || '.jpg'}`)
})
const upload = multer({ storage, limits: { fileSize: 20 * 1024 * 1024 } })
app.post('/api/photos', auth, upload.single('file'), (req, res) => {
  if (!req.file) return res.json({ ok: false, msg: '未收到文件' })
  const meta = safeJSON(req.body.meta)
  const k = scopeKey(req)
  const p = { id: rid('ph'), url: '/api/photos/file/' + req.file.filename, ts: Date.now(), by: meta.by || '我', album: meta.album || '', caption: meta.caption || '' }
  data.photos[k] = data.photos[k] || []
  data.photos[k].unshift(p)
  persist()
  res.json({ ok: true, photo: p })
})
app.get('/api/photos', auth, (req, res) => { const k = scopeKey(req); res.json({ ok: true, photos: data.photos[k] || [] }) })
app.delete('/api/photos/:id', auth, (req, res) => {
  const k = scopeKey(req)
  const list = data.photos[k] || []
  const p = list.find(x => x.id === req.params.id)
  if (!p) return res.json({ ok: false, msg: '照片不存在' })
  data.photos[k] = list.filter(x => x.id !== req.params.id)
  // 删除磁盘文件
  try { const f = path.join(UPLOAD_DIR, path.basename(p.url)) ; if (fs.existsSync(f)) fs.unlinkSync(f) } catch { /* ignore */ }
  persist()
  res.json({ ok: true })
})

// ---------- 聊天媒体（图片/语音）上云 ----------
// 与相册共用 uploads 目录与静态托管路径，前端拿到 url 后用 mediaUrl() 补基址即可跨设备播放/查看
const mediaUpload = multer({ storage, limits: { fileSize: 25 * 1024 * 1024 } })
app.post('/api/media', auth, mediaUpload.single('file'), (req, res) => {
  if (!req.file) return res.json({ ok: false, msg: '未收到文件' })
  const kind = req.body.kind === 'voice' ? 'voice' : 'image'
  res.json({ ok: true, kind, url: '/api/photos/file/' + req.file.filename, size: req.file.size })
})

// ---------- 服务器可信时间（防刷金币/每日任务的锚点） ----------
app.get('/api/time', (req, res) => {
  const d = new Date()
  const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  res.json({ ok: true, now: d.getTime(), date })
})

// ---------- 提供 APK 直接下载（手机浏览器打开即可安装成应用，无需应用商店） ----------
const APK_PATH = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk')
if (fs.existsSync(APK_PATH)) {
  app.get('/apk', (_, res) => {
    res.download(APK_PATH, 'mushroom-kingdom.apk', (err) => { if (err) res.status(404).end() })
  })
}

// ---------- 同时托管网页版（与 APK 共用同一份构建产物、同一个后端） ----------
// 这样只有「一套系统」：APK 是把 dist-app 打进安装包，网页版是从这里在线取同样的文件。
const WEB_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist-app')
if (fs.existsSync(WEB_DIR)) {
  app.use(express.static(WEB_DIR))
  app.get(/^\/(?!api\/).*/, (_, res) => res.sendFile(path.join(WEB_DIR, 'index.html')))
} else {
  app.get('/', (_, res) => res.json({ ok: true, svc: 'mushroom-backend', time: Date.now() }))
}

function safeJSON(s) { try { return JSON.parse(s || '{}') } catch { return {} } }

app.listen(PORT, () => console.log(`[mushroom-backend] listening on http://localhost:${PORT}`))
