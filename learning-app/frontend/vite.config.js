import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/auth': 'http://localhost:5000',
      '/student': 'http://localhost:5000',
      '/quiz': 'http://localhost:5000',
      '/puzzle': 'http://localhost:5000',
      '/teacher': 'http://localhost:5000',
      '/leaderboard': 'http://localhost:5000',
      '/ai-chat': 'http://localhost:5000',
      '/feedback': 'http://localhost:5000',
      '/api': 'http://localhost:5000',
      '/socket.io': {
        target: 'http://localhost:5000',
        ws: true,
      },
    },
  },
})
