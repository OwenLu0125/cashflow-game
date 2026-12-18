import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  // GitHub Pages serves the site under /cashflow-game/; local dev and tests stay at /.
  base: process.env.PAGES_BASE ?? '/',
  plugins: [react(), tailwindcss()],
  // The route can also ship by itself without replacing the existing Pages homepage.
  build: {
    assetsDir: mode === 'revenge' ? 'revenge/assets' : 'assets',
    rolldownOptions: {
      input: mode === 'revenge' ? ['revenge/index.html'] : ['index.html', 'revenge/index.html', 'dawn/index.html', 'relay/index.html', 'echo/index.html'],
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.{test,spec}.ts'],
  },
}))
