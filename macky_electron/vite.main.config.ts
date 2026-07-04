import { defineConfig } from 'vite';
import path from 'path';

export default defineConfig({
  build: {
    outDir: 'dist-main',
    emptyOutDir: true,
    lib: {
      entry: {
        index: path.resolve(__dirname, 'src/main/index.ts'),
        preload: path.resolve(__dirname, 'src/preload/index.ts'),
        'ipc-channels': path.resolve(__dirname, 'src/shared/ipc-channels.ts'),
      },
      formats: ['cjs'],
    },
    rollupOptions: {
      external: ['electron', 'node-pty', '@roamhq/wrtc', 'ws', 'electron-store', 'electron-auto-launch', 'path', 'os', 'fs', 'crypto', 'child_process', 'events', 'stream', 'buffer', 'util'],
      output: {
        entryFileNames: '[name].js',
        chunkFileNames: '[name].js',
        assetFileNames: '[name].[ext]',
      },
    },
    target: 'node18',
    minify: false,
    sourcemap: true,
  },
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, 'src/shared'),
    },
  },
});
