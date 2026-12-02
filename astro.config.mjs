// @ts-check
import { defineConfig } from 'astro/config';

import svelte from '@astrojs/svelte';

// https://astro.build/config
// https://docs.astro.build/en/guides/deploy/github/
export default defineConfig({
  site: 'https://linalopes.github.io',
  base: '/betakit-instrucional',
  output: 'static',
  integrations: [svelte()],
  // The dev toolbar floats over the map and the laser bed controls; it never ships, so it is simply turned off.
  devToolbar: { enabled: false },
});