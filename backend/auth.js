// 鉴权工具：密码哈希 + JWT
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'

const SECRET = process.env.JWT_SECRET || 'mushroom-dev-secret-change-me'

export function hashPW(p) { return bcrypt.hashSync(p, 8) }
export function checkPW(p, h) { try { return bcrypt.compareSync(p, h || '') } catch { return false } }
export function sign(phone) { return jwt.sign({ phone }, SECRET, { expiresIn: '365d' }) }
export function verifyToken(t) { try { return jwt.verify(t, SECRET).phone } catch { return null } }
