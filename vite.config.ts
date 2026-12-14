import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// 前端只经 Gateway 访问 /api/v1；网关负责注入 X-Internal-Token，
// 浏览器绝不持有内部服务令牌（安全基线）。
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    base: env.VITE_BASE || '/',
    plugins: [react()],
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: env.VITE_GATEWAY_URL || 'http://127.0.0.1:8080',
          changeOrigin: true,
        },
      },
    },
    build: {
      outDir: 'dist',
      sourcemap: false,
    },
  };
});
