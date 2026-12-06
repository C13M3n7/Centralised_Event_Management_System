import tailwindcss from '@tailwindcss/vite';
import { svelteTesting } from '@testing-library/svelte/vite';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { storybookTest } from '@storybook/experimental-addon-test/vitest-plugin';

const dirname = typeof __dirname !== 'undefined' ? __dirname : path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [tailwindcss(), sveltekit()],
  resolve: {
    alias: {
      '$lib': path.resolve('src/lib'),
      '$lib/*': path.resolve('src/lib/*'),
      '$features': path.resolve('src/features'),
      '$features/*': path.resolve('src/features/*')
    }
  },
  ssr: {
    // Critical fix: Tell Vite to treat firebase-admin as external
    noExternal: ['firebase-admin', '@google-cloud/storage'], // Add other Firebase dependencies if needed
    external: ['firebase-admin'] // Explicitly mark as external
  },
  optimizeDeps: {
    exclude: [
      'firebase-admin',
      '@google-cloud/storage',
      '@google-cloud/firestore'
    ],
    include: [
      'survey-core',
      'survey-creator-core',
      'survey-creator-js'
    ]
  },
  define: {
    'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV || 'development'),
    'process.env': {}
  },
  test: {
    workspace: [
      {
        extends: './vite.config.ts',
        plugins: [svelteTesting()],
        test: {
          name: 'client',
          environment: 'jsdom',
          clearMocks: true,
          include: [
            'src/**/*.svelte.{test,spec}.{js,ts}',
            'src/**/*enhanced.test.ts'
          ],
          exclude: ['src/lib/server/**'],
          setupFiles: ['./vitest-setup-client.ts']
        }
      },
      {
        extends: './vite.config.ts',
        test: {
          name: 'server',
          environment: 'node',
          include: ['src/**/*.{test,spec}.{js,ts}'],
          exclude: [
            'src/**/*.svelte.{test,spec}.{js,ts}',
            'src/**/*enhanced.test.ts'
          ]
        }
      },
      {
        extends: true,
        plugins: [
          storybookTest({
            configDir: path.join(dirname, '.storybook')
          })
        ],
        test: {
          name: 'storybook',
          browser: {
            enabled: true,
            headless: true,
            provider: 'playwright',
            instances: [
              {
                browser: 'chromium'
              }
            ]
          },
          setupFiles: ['.storybook/vitest.setup.ts']
        }
      }
    ]
  }
});