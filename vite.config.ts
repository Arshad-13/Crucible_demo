import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// A relative base makes the built site work at any address, including
// https://<user>.github.io/<any-repository-name>/, without editing this file.
export default defineConfig({
  base: './',
  plugins: [react()],
  test: { include: ['tests/**/*.test.ts'] },
})
