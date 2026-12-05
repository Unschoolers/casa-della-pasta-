import { defineConfig } from 'vite';
import { version } from './package.json';
import { buildVersion } from './build-version.ts';

export default defineConfig({
  base: './',
  plugins: [{
    name: 'app-version',
    transformIndexHtml(html) {
      return html.replace('v__APP_VERSION__', buildVersion(version, process.env));
    },
  }],
});
