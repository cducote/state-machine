import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Watch for changes in all files
    watch: {
      usePolling: true, // Needed for some systems (Docker, network drives, etc.)
    },
    // Force full reload on non-React file changes
    hmr: {
      overlay: true, // Show errors in browser overlay
    },
  },
})
