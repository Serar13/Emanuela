// Scena prototipului (panoul din stânga + rama de telefon). Aplicația din
// telefon e build-ul separat din dist/app (bash build-app.sh).
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: { outDir: 'dist', emptyOutDir: false },
});
