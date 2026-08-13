import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// HTTPS 由 npm run dev 的 --https --cert --key 参数开启（见 package.json）。
// 证书由 openssl 生成，含 localhost 与局域网 IP 的 SAN，见 .certs/。
export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    // 把口语评测中转代理到本地 SOE 服务，使前端以同源(https)方式调用，
    // 避免 https 页面 fetch http://localhost:8787 被浏览器当作「混合内容」拦截。
    proxy: {
      // 业务后端（账号/聊天/相册等）
      '/api': {
        target: 'http://localhost:8788',
        changeOrigin: true,
      },
      // 语音评测中转（腾讯云智聆），保持原 8787
      '/api/soe': {
        target: 'http://localhost:8787',
        changeOrigin: true,
      },
    },
  },
})
