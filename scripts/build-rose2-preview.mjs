import { build } from 'esbuild';
await build({ entryPoints: ['source/workground-preview.mjs'], bundle: true, format: 'esm', target: 'es2022', minify: true, outfile: 'workground/rose2-preview.js' });
console.log('Built the Rose 2.0 Workground account preview.');
