// Renders the title and end cards for the Fren demo video to PNG (1920x1080).
// Usage: node cards.mjs <outDir>
import { chromium } from 'playwright';
import path from 'node:path';

const outDir = process.argv[2] || '.';

const base = `
  *{margin:0;padding:0;box-sizing:border-box}
  html,body{width:1920px;height:1080px;background:#0b1430;overflow:hidden}
  body{font-family:'Lato','Roboto','DejaVu Sans',sans-serif;color:#f3f5fb;
       display:flex;flex-direction:column;align-items:center;justify-content:center;
       background:radial-gradient(ellipse at 50% 40%,#13204a 0%,#0b1430 60%,#070d22 100%)}
  .mark{width:120px;height:120px;border-radius:30px;border:6px solid #f5b62e;display:flex;
        align-items:center;justify-content:center;margin-bottom:36px}
  .mark i{display:block;width:56px;height:56px;border:6px solid #f5b62e;border-radius:50%;position:relative}
  .mark i:after{content:'';position:absolute;left:19px;top:-14px;width:6px;height:30px;background:#f5b62e;border-radius:3px;box-shadow:0 0 0 6px #0f1a3d}
  h1{font-weight:900;letter-spacing:-4px;line-height:1}
  .rule{width:120px;height:4px;background:#f5b62e;border-radius:2px;margin:40px 0}
  .muted{color:#9aa6c8}
`;

const title = `<!doctype html><html><head><meta charset="utf-8"><style>${base}
  h1{font-size:230px}
  .sub{font-size:58px;font-weight:400;margin-top:34px;color:#e8ecf7}
  .small{font-size:30px;letter-spacing:2px;margin-top:0}
</style></head><body>
  <div class="mark"><i></i></div>
  <h1>Fren</h1>
  <div class="sub">A timer between your wallet and a thief</div>
  <div class="rule"></div>
  <div class="small muted">Solana devnet &nbsp;·&nbsp; open source</div>
</body></html>`;

const end = `<!doctype html><html><head><meta charset="utf-8"><style>${base}
  h1{font-size:170px}
  .rows{margin-top:10px;display:flex;flex-direction:column;align-items:center;gap:22px}
  .row{font-size:46px}
  .row b{color:#f5b62e;font-weight:700}
  .mono{font-family:'DejaVu Sans Mono',monospace;font-size:38px}
  .small{font-size:30px;letter-spacing:2px;margin-top:46px}
</style></head><body>
  <div class="mark"><i></i></div>
  <h1>Fren</h1>
  <div class="rule"></div>
  <div class="rows">
    <div class="row">github.com/<b>Saylool/fren</b></div>
    <div class="row"><b>fren-eight.vercel.app</b></div>
    <div class="row muted">Program: <span class="mono">BjWn…Pa9s</span> (Solana devnet)</div>
  </div>
  <div class="small muted">Built at Dev3pack 2026</div>
</body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
for (const [name, html] of [['title', title], ['end', end]]) {
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(outDir, `${name}.png`) });
}
await browser.close();
console.log('cards written to', outDir);
