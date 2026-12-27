import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '')
  const apiTarget = env.TEAMFLOW_API_TARGET || 'http://127.0.0.1:8000'

  function proxy(adminPort) {
    return {
      '/api': { target: apiTarget, changeOrigin: true },
      '^/admin(?:/|\\?|$)': {
        target: env.TEAMFLOW_ADMIN_TARGET || `http://localhost:${adminPort}`,
        changeOrigin: true,
        ws: true,
        rewrite: (path) => path.replace(/^\/admin(?=\?|$)/, '/admin/'),
      },
    }
  }

  return {
    plugins: [react()],
    resolve: { dedupe: ['react', 'react-dom'] },
    server: { proxy: proxy(5174) },
    preview: { proxy: proxy(4174) },
  }
})
