import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    target: ['es2020', 'chrome107', 'firefox104', 'safari15.4', 'ios15.4'],
    chunkSizeWarningLimit: 800,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'three-core',
              test: /node_modules[\\/]three[\\/]/,
              priority: 30,
            },
            {
              name: 'r3f-ecosystem',
              test: /node_modules[\\/](@react-three[\\/](fiber|drei)|three-stdlib)[\\/]/,
              priority: 20,
            },
            {
              name: 'ui-motion',
              test: /node_modules[\\/](framer-motion|motion-dom|motion-utils|gsap|lenis|lucide-react)[\\/]/,
              priority: 10,
            },
          ],
        },
      },
    },
  },
})
