// node tools/test/wgsl.mjs skin : compile one shader set and print errors
import { launch } from './browser.mjs';
import fs from 'node:fs';
const { browser, close } = await launch({ width: 300, height: 200 });
const page = (await browser.pages())[0];
await page.goto('http://localhost:5199/data/world.json');
for (const n of process.argv.slice(2)) {
  const code = n
    .split('+')
    .map(q => fs.readFileSync(new URL(`../../src/gfx/wgsl/${q}.wgsl`, import.meta.url), 'utf8'))
    .join('\n');
  const lines = code.split('\n');
  const r = await page.evaluate(async c => {
    const a = await navigator.gpu.requestAdapter(),
      d = await a.requestDevice();
    const m = d.createShaderModule({ code: c });
    return (await m.getCompilationInfo()).messages.filter(q => q.type === 'error').map(q => ({ l: q.lineNum, p: q.linePos, m: q.message }));
  }, code);
  console.log(n, r.length ? '' : 'ok');
  for (const e of r) console.log(`  line ${e.l}:${e.p} ${e.m}\n    ${lines[e.l - 1].slice(Math.max(0, e.p - 60), e.p + 80)}`);
}
await close();
process.exit(0);
