import { defineConfig, mergeConfig } from 'vitest/config'
import viteConfig from './vite.config.ts'

// vite.config.ts roots Vite at web/; run tests from the repo root so shared/ and server/ tests are found.
export default mergeConfig(viteConfig, defineConfig({ test: { root: '.' } }))
