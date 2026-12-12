import { resolve } from 'node:path'
import { defineConfig } from 'vite'

// Two static pages: the M0 fjord view and the M1 character lab at /lab/.
export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        fjord: resolve(import.meta.dirname, 'index.html'),
        lab: resolve(import.meta.dirname, 'lab/index.html'),
      },
    },
  },
})
