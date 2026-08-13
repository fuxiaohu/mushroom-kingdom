// 以 HTTP + HTTPS 同时启动蘑菇王国开发服务器。
// - HTTP  :5173 用于桌面（http://localhost 被浏览器视为安全上下文，麦克风可用，无证书警告）
// - HTTPS :5174 用于手机（局域网 IP 不是安全上下文，必须 HTTPS 才能用麦克风）
// Vite 作为中间件(middlewareMode)，/api/soe 手动反向代理到本地 SOE 中转服务(8787)。
import { createServer as httpsCreate } from 'https'
import http from 'http'
import { readFileSync } from 'fs'
import { createServer as viteCreate } from 'vite'

const vite = await viteCreate({
  configFile: './vite.config.ts',
  server: { middlewareMode: true, host: true },
  appType: 'spa',
})

const key = readFileSync('./.certs/key.pem')
const cert = readFileSync('./.certs/cert.pem')
const SOE = { hostname: '127.0.0.1', port: 8787 }

function proxySoe(req, res) {
  const opts = {
    hostname: SOE.hostname,
    port: SOE.port,
    path: req.url,
    method: req.method,
    headers: { ...req.headers, host: `127.0.0.1:${SOE.port}` },
  }
  const p = http.request(opts, (pr) => {
    res.writeHead(pr.statusCode || 502, pr.headers)
    pr.pipe(res)
  })
  p.on('error', () => {
    if (!res.headersSent) res.writeHead(502, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ code: -1, message: 'SOE 中转服务未运行（请先 npm run soe）' }))
  })
  req.pipe(p)
}

function handler(req, res) {
  if (req.url && req.url.startsWith('/api/soe')) return proxySoe(req, res)
  vite.middlewares(req, res, () => {
    res.statusCode = 404
    res.end('Not found')
  })
}

const HTTP_PORT = 5173
const HTTPS_PORT = 5174

http.createServer(handler).listen(HTTP_PORT, '0.0.0.0', () => {
  console.log(`\n  🍄 HTTP  (桌面/localhost 安全上下文):  http://localhost:${HTTP_PORT}/`)
})

httpsCreate({ key, cert }, handler).listen(HTTPS_PORT, '0.0.0.0', () => {
  console.log(`  🔒 HTTPS (手机局域网 IP 用，需点「高级→继续前往」):  https://192.168.2.4:${HTTPS_PORT}/`)
  console.log(`  （自签名证书浏览器会提示「不安全」，属本地开发正常现象）\n`)
})
