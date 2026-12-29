import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import { defineConfig, type PluginOption } from 'vite'

/**
 * The React and Tailwind plugins that the app and its tests share. The React Compiler memoizes
 * components and hooks at build time.
 */
export const reactPlugins = (): PluginOption[] => [
  react(),
  babel({ presets: [reactCompilerPreset()] }),
  tailwindcss(),
]

export default defineConfig({
  plugins: reactPlugins(),
  resolve: { tsconfigPaths: true },
})
