import tailwindcss from '@tailwindcss/vite'
import secure from '@vitejs/plugin-basic-ssl'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), mode === 'phone' && secure()],
  server: { watch: { ignored: ['**/data/osm-raw/**', '**/public/map/**', '**/dist/**'] } },
  build: { chunkSizeWarningLimit: 1500 },
}))
