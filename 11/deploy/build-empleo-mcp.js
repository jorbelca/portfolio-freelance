import { build } from 'esbuild';
import { writeFile } from 'node:fs/promises';

const { outputFiles } = await build({
  entryPoints: ['deploy/oauth-browser.js'],
  bundle: true,
  minify: true,
  write: false,
  platform: 'browser',
  format: 'esm'
});
await writeFile('deploy/oauth-browser.generated.js', `export default ${JSON.stringify(outputFiles[0].text)};\n`);
