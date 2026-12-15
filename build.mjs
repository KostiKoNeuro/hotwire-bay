/*! Hotwire Bay © 2026 Ботанутый Костя · rating.kostya.app | All rights reserved. See LICENSE for terms and third-party exceptions. */
// Build: bundles src/main.js into ONE classic script (works on file://). Owner: Opus (shared).
import * as esbuild from 'esbuild';
const watch = process.argv.includes('--watch');
const opts = {
  entryPoints: ['src/main.js'],
  bundle: true,
  format: 'iife',
  target: 'chrome110',
  minify: true,
  legalComments: 'eof', // Keep the game notice and the three.js attribution in the offline script.
  sourcemap: 'external',
  outfile: 'assets/game.js',
  loader: { '.glsl': 'text', '.txt': 'text', '.png': 'dataurl', '.jpg': 'dataurl', '.webp': 'dataurl', '.glb': 'binary', '.bin': 'binary' },
  define: { __BUILD_TIME__: JSON.stringify(new Date().toISOString()) },
  logLevel: 'info',
};
if (watch) { const ctx = await esbuild.context(opts); await ctx.watch(); console.log('watching…'); }
else { await esbuild.build(opts); }
