import { build, context } from 'esbuild';
import { readFile } from 'node:fs/promises';

// Bundle the parser as a self-contained worker; no CDN or network is used at runtime.
const parser = await build({
  entryPoints: ['src/parser.worker.ts'], bundle: true, write: false,
  format: 'iife', platform: 'browser', target: 'es2020', minify: true,
  plugins: [{
    name: 'xlsx-relationship-prefix',
    setup(builder) {
      builder.onLoad({ filter: /[/\\]xlsx[/\\]xlsx\.mjs$/ }, async ({ path }) => {
        const source = await readFile(path, 'utf8');
        // SheetJS 0.20.3 skips valid prefixed Relationship tags, leaving worksheets empty.
        const original = "if (y[0] === '<Relationship')";
        if (!source.includes(original)) throw new Error('Recheck the SheetJS relationship-prefix fix after upgrading.');
        return { contents: source.replace(original, 'if (/^<(?:[\\w.-]+:)?Relationship$/.test(y[0]))'), loader: 'js' };
      });
    },
  }],
});
const options = {
  entryPoints: ['src/main.ts'], bundle: true, outfile: 'main.js',
  format: 'cjs', platform: 'browser', target: 'es2020', minify: true,
  external: ['obsidian'], define: { __PARSER_WORKER__: JSON.stringify(parser.outputFiles[0].text) },
  banner: { js: '/* Office Lite Viewer | MIT | Includes SheetJS CE (Apache-2.0), Papa Parse, fflate and xmlchars (MIT), saxes (ISC). See THIRD_PARTY_NOTICES.md. */' },
};
if (process.argv.includes('--watch')) {
  // Re-run npm run dev after changing parser.worker.ts.
  await (await context(options)).watch();
} else {
  await build(options);
}
