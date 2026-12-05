import { defineConfig } from 'vite';
import { version } from './package.json';

export default defineConfig({
  base: './',
  plugins: [{
    name: 'app-version',
    transformIndexHtml(html) {
      return html.replace('__APP_VERSION__', version);
    },
  }],
});
