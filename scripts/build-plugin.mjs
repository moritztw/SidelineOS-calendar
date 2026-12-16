import fs from 'node:fs';
import path from 'node:path';
import { build as viteBuild } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { build as esbuild } from 'esbuild';

const rootDir = path.resolve(import.meta.dirname, '..');
const distDir = path.join(rootDir, 'dist');

async function buildClientBundle() {
  await viteBuild({
    configFile: false,
    root: rootDir,
    plugins: [react(), tailwindcss()],
    define: {
      'process.env.NODE_ENV': JSON.stringify('production'),
    },
    resolve: {
      alias: {
        '@': rootDir,
      },
    },
    build: {
      outDir: distDir,
      emptyOutDir: false,
      sourcemap: false,
      cssCodeSplit: false,
      lib: {
        entry: path.join(rootDir, 'src/client.tsx'),
        formats: ['es'],
        fileName: () => 'client.js',
        cssFileName: 'client',
      },
      rollupOptions: {
        external: [
          'react',
          'react-dom',
          'react-dom/client',
          'react/jsx-runtime',
          'react/jsx-dev-runtime',
          '@sidelineos/plugin-sdk',
          '@sidelineos/plugin-sdk/react',
        ],
        output: {
          assetFileNames: (assetInfo) => {
            if (assetInfo.names?.some((n) => n.endsWith('.css'))) {
              return 'client.css';
            }
            return 'assets/[name]-[hash][extname]';
          },
        },
      },
    },
  });

  // Fallback normalization if Vite emitted style.css instead of client.css
  const clientCssPath = path.join(distDir, 'client.css');
  const styleCssPath = path.join(distDir, 'style.css');
  if (!fs.existsSync(clientCssPath) && fs.existsSync(styleCssPath)) {
    fs.renameSync(styleCssPath, clientCssPath);
  }
}

async function buildServerBundle() {
  await esbuild({
    entryPoints: [path.join(rootDir, 'src/server.ts')],
    outfile: path.join(distDir, 'server.mjs'),
    bundle: true,
    platform: 'node',
    target: 'node22',
    format: 'esm',
    external: ['@sidelineos/plugin-sdk'],
    sourcemap: false,
    logLevel: 'info',
  });
}

async function main() {
  fs.mkdirSync(distDir, { recursive: true });
  await buildClientBundle();
  await buildServerBundle();

  const requiredOutputs = [
    path.join(distDir, 'client.js'),
    path.join(distDir, 'client.css'),
    path.join(distDir, 'server.mjs'),
    path.join(rootDir, 'plugin.json'),
    path.join(rootDir, 'LICENSE'),
  ];

  for (const file of requiredOutputs) {
    if (!fs.existsSync(file) || fs.statSync(file).size === 0) {
      throw new Error(`Missing or empty SidelineOS plugin artifact: ${file}`);
    }
  }

  console.log('[sidelineos-plugin-build] Verified dist/client.js, dist/client.css, dist/server.mjs');
}

main().catch((err) => {
  console.error('[sidelineos-plugin-build] Build failed:', err);
  process.exit(1);
});
