// 端到端冒烟：模拟两台设备（A/B）完成注册 → 绑定 → 图片/语音上云 → 对方收到
const B = process.env.BASE || 'http://127.0.0.1:8788'
const j = async (m, p, body, token) => {
  const h = { 'Content-Type': 'application/json' }
  if (token) h.Authorization = 'Bearer ' + token
  const r = await fetch(B + p, { method: m, headers: h, body: body ? JSON.stringify(body) : undefined })
  return r.json()
}
const form = async (p, token, fd) => {
  const r = await fetch(B + p, { method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: fd })
  return r.json()
}
const ok = (c, m) => console.log((c ? '  PASS ' : '  FAIL ') + m)

const t = Date.now().toString().slice(-8)
const pa = '19' + t, pb = '18' + t

const A = await j('POST', '/api/auth/register', { phone: pa, password: '1234', nickname: '设备A', gender: 'male' })
const Bu = await j('POST', '/api/auth/register', { phone: pb, password: '1234', nickname: '设备B', gender: 'female' })
ok(A.ok && Bu.ok, '两台设备各自注册账号')
const ta = A.token, tb = Bu.token

// 1. A 发邀请 → B 的设备上能查到
const inv = await j('POST', '/api/bind/invite', { partnerPhone: pb }, ta)
ok(inv.ok, 'A 发送绑定邀请: ' + inv.msg)
const list = await j('GET', '/api/bind/invites', null, tb)
ok(list.ok && list.invites.length === 1, 'B 的设备上收到邀请（跨设备可见）')
const sentList = await j('GET', '/api/bind/sent', null, ta)
ok(sentList.ok && sentList.invites[0].status === 'pending', 'A 能看到邀请状态=等待确认')

// 2. B 确认 → A 侧 /api/me 自动变为已绑定
const cf = await j('POST', '/api/bind/confirm', { inviteId: list.invites[0].id }, tb)
ok(cf.ok, 'B 确认绑定: ' + cf.msg)
const meA = await j('GET', '/api/me', null, ta)
ok(meA.user.partnerPhone === pb && !!meA.user.bindDate, 'A 的设备轮询到已绑定 B（' + meA.user.partnerName + '，绑定日 ' + meA.user.bindDate + '）')

// 3. 图片上云 → B 侧能拉到并访问
const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c636000000200010005fe02fa0000000049454e44ae426082', 'hex')
const fd = new FormData()
fd.append('file', new Blob([png], { type: 'image/png' }), 'test.png')
fd.append('kind', 'image')
const up = await form('/api/media', ta, fd)
ok(up.ok && up.url, '图片上传到服务器: ' + up.url)
const mi = await j('POST', '/api/messages', { type: 'image', content: up.url }, ta)
ok(mi.ok, 'A 发出图片消息')

// 4. 语音上云
const fd2 = new FormData()
fd2.append('file', new Blob([Buffer.from('fake-audio-bytes')], { type: 'audio/webm' }), 'v.webm')
fd2.append('kind', 'voice')
const up2 = await form('/api/media', ta, fd2)
ok(up2.ok && up2.url.endsWith('.webm'), '语音上传到服务器: ' + up2.url)
const mv = await j('POST', '/api/messages', { type: 'voice', content: up2.url, duration: 3 }, ta)
ok(mv.ok, 'A 发出语音消息')

// 5. B 拉取消息，且媒体文件可直接下载
const msgs = await j('GET', '/api/messages?after=0', null, tb)
const img = msgs.messages.find(m => m.type === 'image')
const voi = msgs.messages.find(m => m.type === 'voice')
ok(img && voi && img.sender === 'partner', 'B 的设备收到图片+语音消息（标记为对方发送）')
const f1 = await fetch(B + img.content)
const f2 = await fetch(B + voi.content)
ok(f1.ok && f2.ok, '图片/语音文件均可从服务器下载（' + f1.status + '/' + f2.status + '）')

// 6. 解绑
const ub = await j('POST', '/api/bind/unbind', null, ta)
const meB = await j('GET', '/api/me', null, tb)
ok(ub.ok && !meB.user.partnerPhone, 'A 解绑后，B 侧同步变为未绑定')

console.log('\n冒烟结束')
