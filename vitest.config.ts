import { defineConfig } from 'vitest/config';
import { sveltekit } from '@sveltejs/kit/vite';

export default defineConfig({
  plugins: [sveltekit()],
  test: {
    include: ['src/**/*.{test,spec}.{js,ts}', 'tests/unit/**/*.{test,spec}.{js,ts}'],
    environment: 'happy-dom',
    setupFiles: ['./tests/helpers/vitest-setup.ts'],
    globals: true,
    typecheck: {
      tsconfig: './tsconfig.json'
    },
    // Explicitly disable workspace mode to prevent Storybook addon from interfering
    workspace: undefined
  },
});