import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { getExperienceYearsPlus } from './src/data/employmentTenures';

function injectExperienceYears(): Plugin {
  return {
    name: 'inject-experience-years',
    transformIndexHtml(html) {
      return html.replaceAll('__EXPERIENCE_YEARS__', getExperienceYearsPlus());
    },
  };
}

/** Mermaid adds each diagram's styles as a `<style>` element, which `CSP_STRICT_STYLES` refuses. See src/utils/diagramStyles.ts. */
function mermaidStylesWithoutStyleTags(): Plugin {
  const add = /const (\w+) = document\.createElement\("style"\);\s*\1\.innerHTML = (\w+);\s*(\w+)\.insertBefore\(\1, \w+\);/g;
  return {
    name: 'mermaid-styles-without-style-tags',
    apply: 'build',
    transform(code, id) {
      if (!/\/mermaid\/dist\/mermaid\.core\.mjs$/.test(id)) return null;
      let found = 0;
      const helper = JSON.stringify(path.resolve(import.meta.dirname, 'src/utils/diagramStyles.ts'));
      const next = code.replace(add, (_all, _style, rules, svg) => {
        found += 1;
        return `adoptDiagramStyles(${svg}.id, ${rules});`;
      });
      if (found !== 1 || next.includes('createElement("style")')) {
        this.error('Mermaid changed how it adds diagram styles: update mermaidStylesWithoutStyleTags in vite.config.ts.');
      }
      return { code: `import { adoptDiagramStyles } from ${helper};\n${next}`, map: null };
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      injectExperienceYears(),
      mermaidStylesWithoutStyleTags(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'favicon.ico',
          'favicon-32.png',
          'favicon-32-amber.png',
          'apple-touch-icon.png',
          'icon.svg',
          'icon-amber.svg',
          'pwa-192x192-amber.png',
          'og-social-banner.jpg',
        ],
        manifest: {
          id: '/',
          name: 'Mohammed Sufyan — Software Engineer',
          short_name: 'M. Sufyan',
          description: 'Software Engineer at Cisco Systems Inc. STO — security data platforms, multi-cloud systems, and enterprise credentials.',
          theme_color: '#06080d',
          background_color: '#06080d',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          // Site-language dictionaries and the Arabic-script font are cached when a visitor picks one (below), not for everyone.
          globIgnores: ['**/assets/aistudio/image_*', '**/assets/[a-z][a-z]-[A-Z][A-Z]-*.js', '**/assets/keepEnglish-*.js', '**/assets/noto-sans-arabic-*.woff2'],
          navigateFallbackDenylist: [/^\/api\//, /^\/__\//],
          runtimeCaching: [
            {
              urlPattern: /\/assets\/(?:[a-z]{2}-[A-Z]{2}-[\w-]+\.js|noto-sans-arabic-[\w-]+\.woff2)$/,
              handler: 'CacheFirst',
              options: {
                cacheName: 'site-languages',
                expiration: { maxEntries: 9 },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            // Font files are left to the browser: a request from here counts as a connection, which the security policy blocks.
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    // Keep browser bundles opaque to casual scrapers; never ship source maps publicly.
    build: {
      sourcemap: false,
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
