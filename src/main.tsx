import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App'
import { StoreProvider } from './state/store'
import './styles/theme.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <HashRouter>
      <StoreProvider>
        <App />
      </StoreProvider>
    </HashRouter>
  </React.StrictMode>
)

// 注册 Service Worker（PWA 离线 + 可安装到主屏幕）
// APK（Capacitor）内资源本就在本地，再套一层 SW 只会带来缓存陈旧风险，故跳过
const isNativeShell = !!(window as any).Capacitor?.isNativePlatform?.()
if ('serviceWorker' in navigator && !isNativeShell) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}))
}
