/// <reference types="vitest/config" />
import { defineConfig } from 'vite';

// Two builds: an ES module for bundlers (npm), and one IIFE file a plain HTML
// page can load with <script src> (no bundler, no inline script).
export default defineConfig(({ mode }) =>
  mode === 'iife'
    ? {
        build: {
          emptyOutDir: false,
          lib: {
            entry: 'src/iife.ts',
            name: 'FindYourVoice',
            formats: ['iife'],
            fileName: () => 'find-your-voice.iife.js',
          },
        },
      }
    : {
        build: {
          lib: {
            entry: 'src/index.ts',
            formats: ['es'],
            fileName: () => 'find-your-voice.js',
          },
        },
        test: { environment: 'jsdom', include: ['test/**/*.test.ts'] },
      },
);
