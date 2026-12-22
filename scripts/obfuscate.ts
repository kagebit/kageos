// Production only: obfuscates our own chunks after the Vite build. Third-party code (vendor-*) stays as shipped.
// It raises the cost of copying; it cannot prevent it (the browser must be able to run the code).
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import JavaScriptObfuscator from 'javascript-obfuscator';
import type { Plugin } from 'vite';

const options = {
  seed: 1, // same source, same output: file names are content-hashed and cached as immutable
  target: 'browser-no-eval' as const, // the CSP has no 'unsafe-eval'
  identifierNamesGenerator: 'hexadecimal' as const,
  controlFlowFlattening: true,
  controlFlowFlatteningThreshold: 0.75,
  deadCodeInjection: true,
  deadCodeInjectionThreshold: 0.3,
  stringArray: true,
  stringArrayEncoding: ['base64', 'rc4'] as ('base64' | 'rc4')[],
  stringArrayThreshold: 0.75,
  splitStrings: true,
  transformObjectKeys: true,
  selfDefending: true,
  disableConsoleOutput: true,
  sourceMap: false,
};

export default function obfuscate(): Plugin {
  let outDir = 'dist';
  return {
    name: 'kageos-obfuscate',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir;
    },
    async closeBundle() {
      const assetsDir = join(outDir, 'assets');
      const files = await readdir(assetsDir);
      const ours = files.filter((f) => f.endsWith('.js') && !f.startsWith('vendor'));
      for (const file of ours) {
        const path = join(assetsDir, file);
        const code = await readFile(path, 'utf8');
        await writeFile(path, JavaScriptObfuscator.obfuscate(code, options).getObfuscatedCode());
      }
      console.log(`[obfuscate] obfuscated ${ours.length} script(s)`);
    },
  };
}
