import { build } from 'esbuild';
import { readFile, mkdir, writeFile, copyFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = path.join(root, 'public/vendor/scene.js');
await mkdir(path.dirname(output), { recursive: true });
await copyFile(path.join(root,'node_modules/three/LICENSE'),path.join(root,'public/vendor/THREE-LICENSE.txt'));
const result = await build({
  entryPoints: [path.join(root, 'public/explorer-scene.js')],
  outfile: output, bundle: true, minify: true, treeShaking: true,
  format: 'esm', platform: 'browser', target: 'es2022', legalComments: 'eof', metafile: true,
});
const bytes = await readFile(output);
const report = { path: 'public/vendor/scene.js', bytes: bytes.length, gzipBytes: gzipSync(bytes).length,
  budgetGzipBytes: 250 * 1024, inputs: Object.keys(result.metafile.inputs),
  externalImports: result.metafile.outputs[Object.keys(result.metafile.outputs)[0]].imports.filter(i => i.external),
};
await mkdir(path.join(root, '.recovery-work'), { recursive: true });
await writeFile(path.join(root, '.recovery-work/scene-bundle.json'), JSON.stringify(report, null, 2));
console.log(`Local 3D module: ${report.bytes} bytes; ${report.gzipBytes} bytes gzip (budget ${report.budgetGzipBytes}).`);
if (report.externalImports.length) throw Error('3D module must contain all runtime dependencies locally.');
if (report.gzipBytes > report.budgetGzipBytes) throw Error('3D gzip budget exceeded. Reduce the module before shipping.');
