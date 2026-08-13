// 轻量 Service Worker：网络优先，保证重新部署后立刻看到最新版本（兼顾离线兜底）
const CACHE = 'mushroom-v9'
const SHELL = ['./', './index.html', './icon.svg', './favicon.svg', './manifest.webmanifest']

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()))
})
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()))
})
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return
  // 接口与媒体文件不进缓存，避免把聊天/相册数据存成陈旧副本
  if (e.request.url.includes('/api/')) return
  // 网络优先：先请求最新资源，成功则写入缓存；失败才回退到缓存（离线可用）
  e.respondWith(
    fetch(e.request).then(res => {
      const copy = res.clone()
      caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {})
      return res
    }).catch(() => caches.match(e.request).then(hit => hit || caches.match('./index.html')))
  )
})
