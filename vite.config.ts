import { defineConfig } from 'vite';

export default defineConfig(({ mode }) => ({
  base: mode === 'pages' ? '/WorldConqueror/' : './',
  server: { port: 1930 },
  preview: { port: 1930 },
}));
