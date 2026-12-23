import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { networkInterfaces } from 'node:os';

export default defineConfig({
  build: { emptyOutDir: true },
  plugins: [
    vue(),
    {
      name: 'waterprint-dev-share',
      apply: 'serve',
      transformIndexHtml(_html, ctx) {
        const urls = ctx.server?.resolvedUrls?.network ?? [];
        const wireless = new Set(
          Object.entries(networkInterfaces())
            .filter(([name]) => /^(wi-?fi|wlan|wl[ops]|无线)/i.test(name))
            .flatMap(([, entries]) => entries?.map((entry) => entry.address) ?? []),
        );
        const preferred = urls.filter((url) => wireless.has(new URL(url).hostname));
        return (preferred.length ? preferred : urls)
          .filter((url) => /^https?:\/\/(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(url))
          .map((content) => ({
            tag: 'meta',
            attrs: { name: 'waterprint-dev-url', content },
            injectTo: 'head' as const,
          }));
      },
    },
  ],
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:4173' },
  },
});
