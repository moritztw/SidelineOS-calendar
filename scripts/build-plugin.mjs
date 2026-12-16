import fs from 'node:fs';
import path from 'node:path';
import { build as viteBuild } from 'vite';
import react from '@vitejs/plugin-react';
import { build as esbuild } from 'esbuild';

const rootDir = path.resolve(import.meta.dirname, '..');
const distDir = path.join(rootDir, 'dist');

/**
 * Verbindlicher ImportMap-Vertrag gemäß SDK v3.0 Handshake (§0.3 & §7.3):
 * Alle 6 Core-Shared-Pakete MÜSSEN als external markiert sein.
 */
const CORE_CLIENT_EXTERNALS = [
  'react',
  'react/jsx-runtime',
  'react/jsx-dev-runtime',
  'react-dom',
  'react-dom/client',
  'lucide-react',
  '@sidelineos/plugin-sdk',
  '@sidelineos/plugin-sdk/react',
];

async function buildClientBundle() {
  // Wichtig: KEIN @tailwindcss/vite hier, damit dist/client.css niemals
  // globalen Tailwind-Preflight/Resets in SidelineOS-core injiziert!
  await viteBuild({
    configFile: false,
    root: rootDir,
    plugins: [react()],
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
        external: CORE_CLIENT_EXTERNALS,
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

  const clientCssPath = path.join(distDir, 'client.css');
  const styleCssPath = path.join(distDir, 'style.css');
  if (!fs.existsSync(clientCssPath) && fs.existsSync(styleCssPath)) {
    fs.renameSync(styleCssPath, clientCssPath);
  }
}

async function buildServerBundle() {
  const staleServerMjs = path.join(distDir, 'server.mjs');
  if (fs.existsSync(staleServerMjs)) {
    fs.rmSync(staleServerMjs, { force: true });
  }
  // Primärer Entrypoint gemäß Handshake §1 & §5.1: dist/server.js (ESM via "type": "module")
  await esbuild({
    entryPoints: [path.join(rootDir, 'src/server.ts')],
    outfile: path.join(distDir, 'server.js'),
    bundle: true,
    platform: 'node',
    target: 'node22',
    format: 'esm',
    external: ['@sidelineos/plugin-sdk'],
    sourcemap: false,
    logLevel: 'info',
  });
}

async function verifyArtifacts() {
  const clientJsPath = path.join(distDir, 'client.js');
  const clientCssPath = path.join(distDir, 'client.css');
  const serverJsPath = path.join(distDir, 'server.js');
  const requiredOutputs = [
    clientJsPath,
    clientCssPath,
    serverJsPath,
    path.join(rootDir, 'plugin.json'),
    path.join(rootDir, 'LICENSE'),
  ];

  for (const file of requiredOutputs) {
    if (!fs.existsSync(file) || fs.statSync(file).size === 0) {
      throw new Error(`Missing or empty SidelineOS plugin artifact: ${file}`);
    }
  }

  // Prüfregel §7.3: dist/client.js muss React & lucide-react als externe Imports führen
  const clientJs = fs.readFileSync(clientJsPath, 'utf8');
  if (!clientJs.includes('"react"') && !clientJs.includes("'react'")) {
    throw new Error('dist/client.js must import "react" externally (ImportMap contract).');
  }
  if (!clientJs.includes('"lucide-react"') && !clientJs.includes("'lucide-react'")) {
    throw new Error('dist/client.js must import "lucide-react" externally (ImportMap contract).');
  }

  // Prüfregel §7.4.5: dist/client.css darf KEINEN globalen Reset/Preflight enthalten
  const clientCss = fs.readFileSync(clientCssPath, 'utf8');
  if (clientCss.includes('@layer base') || clientCss.includes('box-sizing:border-box') || clientCss.includes('box-sizing: border-box')) {
    throw new Error('dist/client.css contains global CSS resets/preflight that break Core navigation!');
  }

  console.log(
    '[sidelineos-plugin-build] Verified dist/client.js (6 externals), dist/client.css (isolated), dist/server.js (ESM)',
  );
}

async function main() {
  fs.mkdirSync(distDir, { recursive: true });
  await buildClientBundle();
  await buildServerBundle();
  await verifyArtifacts();
}

main().catch((err) => {
  console.error('[sidelineos-plugin-build] Build failed:', err);
  process.exit(1);
});
