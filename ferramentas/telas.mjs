/*
  Tira as fotos dos quatro sistemas que aparecem nos cartões da central.
  Rodar com: node ferramentas/telas.mjs <endereço onde os sistemas estão abertos>
*/
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';

const { chromium } = createRequire(process.env.PLAYWRIGHT_HOME ?? import.meta.url)('playwright');
const base = process.argv[2] ?? 'http://localhost:8200/';
const SCENES = {
  rental: ['garagem-locadora', async (page) => page.waitForSelector('.car')],
  workshop: ['garagem-oficina', async (page) => page.waitForSelector('app-drawers button')],
  store: ['garagem-loja', async (page) => { await page.getByRole('button', { name: 'Montar o carro inteiro' }).click(); await page.waitForTimeout(3500); }],
  meets: ['garagem-encontros', async (page) => page.waitForSelector('.gates button')],
};
const browser = await chromium.launch();
for (const [name, [folder, prepare]] of Object.entries(SCENES)) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 961 } });
  await page.goto(`${base}${folder}/index.html`);
  await prepare(page);
  await page.waitForTimeout(2600);
  const picture = `/tmp/tela-${name}.png`;
  await page.screenshot({ path: picture, clip: { x: 0, y: 61, width: 1440, height: 900 } });
  execFileSync('python3', ['-c', `from PIL import Image; Image.open('${picture}').convert('RGB').resize((640, 400), Image.LANCZOS).save('${new URL(`../painel/telas/${name}.webp`, import.meta.url).pathname}', quality=78, method=6)`]);
  await page.close();
}
await browser.close();
