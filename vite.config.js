import path from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// На GitHub Pages проект живёт по адресу /FocusPlaner/, поэтому base
// задаётся снаружи. Локально и в preview по умолчанию остаётся корень.
const base = process.env.BASE_PATH || '/'

// CSP добавляется только в собранный index.html: dev-сервер Vite вставляет
// inline-скрипты React Refresh, которые строгая политика заблокировала бы.
// connect-src с *.supabase.co покрывает auth и REST; project-ref в статике
// неизвестен, поэтому домен именно wildcard.
const SECURITY_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
  "base-uri 'none'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ')

function securityMeta() {
  return {
    name: 'focus-planner-security-meta',
    apply: 'build',
    transformIndexHtml() {
      return [
        {
          tag: 'meta',
          attrs: {
            'http-equiv': 'Content-Security-Policy',
            content: SECURITY_CSP,
          },
          injectTo: 'head-prepend',
        },
        {
          tag: 'meta',
          attrs: {
            name: 'referrer',
            content: 'strict-origin-when-cross-origin',
          },
          injectTo: 'head-prepend',
        },
      ]
    },
  }
}

export default defineConfig({
  base,
  plugins: [react(), tailwindcss(), securityMeta()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
    strictPort: true,
  },
})
