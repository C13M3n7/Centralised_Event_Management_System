// tailwind.config.ts
import type { Config } from 'tailwindcss';
import { sveltekit } from '@sveltejs/kit/vite';

const config: Config = {
  content: [
    './src/**/*.{html,js,svelte,ts}'
  ],
  darkMode: 'class',
  theme: {
    extend: {},
  },
  plugins: [],
};

export default config;
