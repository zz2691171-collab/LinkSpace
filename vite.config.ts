// vite.config.ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()], // 👈 必须确保有这个插件
  esbuild: {
    jsxInject: `import React from 'react'` // 👈 这一行是双保险：强制在每个 JSX 文件头部注入 React
  },
  server: {
    proxy: {
      // 智谱 AI 外部代理（保持不变）
      '/api/zhipu': {
        target: 'https://open.bigmodel.cn/api/paas/v4/chat/completions',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/zhipu/, ''),
      },
      // 通用 API 代理到本地 Flask 后端（覆盖 /api/gemini, /api/ingest 等所有路径）
      '/api': {
        target: 'http://127.0.0.1:5000',
        changeOrigin: true,
        secure: false,
      }
    }
  }
})