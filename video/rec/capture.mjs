import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';
import { chromium } from 'playwright';
import { Connection, Keypair, SystemProgram, VersionedTransaction } from '@solana/web3.js';
import bs58 from 'bs58';
import nacl from 'tweetnacl';
import { installWallet } from './wallet.mjs';

const rec = dirname(fileURLToPath(import.meta.url));
const video = resolve(rec, '..');
const work = join(rec, '.work');
const shots = join(video, 'shots');
const clips = join(video, 'clips');
for (const dir of [work, shots, clips]) mkdirSync(dir, { recursive: true });
const manifestPath = join(work, 'capture.json');
const origin = 'https://fren-eight.vercel.app';
const explorer = signature => `https://explorer.solana.com/tx/${signature}?cluster=devnet`;
const evidence = '3rNU1ZfRbz1sbmoRDDjNUA6KVkp15ZgEXkYmssy9VJTSCvMUpV4FXMStriYcMxL4UCMgEjHKBQzvR7N1dMXpxdpA';
const program = 'BjWnCnvk9Kr5fk7KRC58hCu34cEMqmHFPGHx7jxGPa9s';
const rpc = new Connection('https://api.devnet.solana.com', 'confirmed');
const desktop = { width: 1920, height: 1080 };
const mobile = { width: 375, height: 812 };
const iconSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" rx="8" fill="#f6b73c"/><path d="M10 23V9h13v3h-9v3h7v3h-7v5z" fill="#10203a"/></svg>';
const icon = 'data:image/svg+xml;base64,' + Buffer.from(iconSvg).toString('base64');
const keys = Object.fromEntries(['owner', 'guardian', 'recovery', 'attacker'].map(role =>
  [role, Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(join(rec, 'keys', `${role}-keypair.json`), 'utf8'))))],
));
const publicAddress = role => keys[role].publicKey.toBase58();
const funding = JSON.parse(readFileSync(join(rec, 'keys', 'funding.json'), 'utf8'));
const mode = process.argv[2] || 'run';
const previous = ['solana-explorer', 'landing'].includes(mode)
  ? JSON.parse(readFileSync(manifestPath, 'utf8'))
  : null;
const data = previous ?? {
  evidence,
  funding: funding.signature,
  addresses: Object.fromEntries(Object.keys(keys).map(role => [role, publicAddress(role)])),
  transactions: {},
  cuts: {},
  notes: [],
};
const save = () => writeFileSync(manifestPath, JSON.stringify(data, null, 2) + '\n');
const browser = await chromium.launch({ args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
const contexts = new Map();
let stage = null;

async function context(name, { role, phone = false } = {}) {
  const profile = phone
    ? { viewport: mobile, screen: mobile, deviceScaleFactor: 2, hasTouch: true, isMobile: true,
        userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Mobile Safari/537.36' }
    : { viewport: desktop };
  const ctx = await browser.newContext({
    ...profile,
    locale: 'en-US',
    colorScheme: 'dark',
    recordVideo: {
      dir: work,
      size: phone ? { width: 750, height: 1624 } : desktop,
      fps: 30,
      showActions: { cursor: phone ? 'none' : 'pointer', duration: 350,
        style: { title: 'display:none', point: 'width:14px;height:14px;margin:-7px;border:2px solid #f6b73c;border-radius:50%;box-sizing:border-box' } },
    },
  });
  const beginning = performance.now();
  const page = await ctx.newPage();
  if (role) await page.addInitScript(installWallet, {
    origin, address: publicAddress(role), publicKey: [...keys[role].publicKey.toBytes()], icon,
  });
  page.setDefaultTimeout(12000);
  const recording = page.video();
  const session = { ctx, page, name, recording, mark: () => (performance.now() - beginning) / 1000 };
  contexts.set(name, session);
  page.on('response', response => {
    if (response.status() === 429 && response.url().includes('devnet.solana.com')) console.log('Public devnet RPC returned 429');
  });
  if (role) await page.exposeFunction('frenDemoNodeSign', async (kind, bytes) => {
    if (new URL(page.url()).origin !== origin) throw new Error('Unexpected signing origin');
    if (!Array.isArray(bytes) || bytes.length > 1232 || bytes.some(value => !Number.isInteger(value) || value < 0 || value > 255)) {
      throw new Error('Invalid unsigned payload');
    }
    const wallet = keys[role];
    if (kind === 'message') return [...nacl.sign.detached(Uint8Array.from(bytes), wallet.secretKey)];
    if (kind !== 'transaction' || !stage) throw new Error('Unexpected signing request');
    const tx = VersionedTransaction.deserialize(Uint8Array.from(bytes));
    const accounts = tx.message.staticAccountKeys;
    const programs = tx.message.compiledInstructions.map(ix => accounts[ix.programIdIndex]?.toBase58());
    if (
      !accounts[0].equals(wallet.publicKey) || tx.message.header.numRequiredSignatures !== 1 ||
      !programs.includes(program) || programs.some(id => id !== program && id !== SystemProgram.programId.toBase58()) ||
      (stage === 'rescue' ? role !== 'guardian' : role !== 'owner')
    ) throw new Error('Unexpected transaction for this test signer');
    tx.sign([wallet]);
    const signature = bs58.encode(tx.signatures[0]);
    (data.transactions[stage] ??= []).push({ signature, status: 'signed' });
    save();
    console.log(role, stage, signature);
    return [...tx.serialize()];
  });
  return session;
}

async function finish(session, name = session.name) {
  await session.ctx.close();
  const path = await session.recording.path();
  if (name.startsWith('s1-') || name === 's4-explorer') cpSync(path, join(clips, `${name}.webm`));
  else cpSync(path, join(work, `${name}.webm`));
  contexts.delete(session.name);
}

async function shot(page, name, directory = shots) {
  await page.screenshot({ path: join(directory, `${name}.png`), animations: 'disabled' });
}
function visible(locator, timeout) {
  return locator.waitFor({ state: 'visible', timeout });
}
async function click(locator, phone = false) {
  if (phone) await locator.tap();
  else {
    await locator.hover();
    await wait(240);
    await locator.click();
  }
}
async function type(locator, value, delay = 37) {
  await click(locator);
  await locator.fill('');
  await locator.pressSequentially(value, { delay });
}
async function scrollTo(locator, block = 'center') {
  await locator.evaluate((element, block) => element.scrollIntoView({ behavior: 'smooth', block }), block);
  await wait(550);
}
async function connect(page, phone = false) {
  const select = page.getByRole('button', { name: 'Select Wallet' }).first();
  await click(select, phone);
  const wallet = page.getByRole('button', { name: /Fren Demo Wallet/ });
  if (!(await wallet.isVisible())) {
    const more = page.getByRole('button', { name: /more options/i });
    if (await more.isVisible()) await click(more, phone);
  }
  await visible(wallet);
  if (!phone) {
    await wait(800);
    await shot(page, 's2-wallet-modal');
  }
  await click(wallet, phone);
  await visible(page.getByRole('button', { name: /Select Wallet|Connecting/ }).first(), 500).then(
    () => select.waitFor({ state: 'hidden' }), () => {},
  );
}
async function sign(page, name, phone = false) {
  const approval = page.getByRole('button', { name: 'Sign transaction' });
  await visible(approval, 15000);
  await wait(700);
  await shot(page, name);
  await click(approval, phone);
}
function txLink(toast) {
  return toast.getByRole('link', { name: /View on Solana Explorer/ }).getAttribute('href');
}
async function confirmed(page, label, operation) {
  const toast = page.getByRole('status').filter({ hasText: label });
  await visible(toast, 19000);
  const link = await txLink(toast);
  const signature = new URL(link).pathname.split('/').at(-1);
  const signed = data.transactions[operation]?.find(tx => tx.signature === signature);
  if (!signed) throw new Error('App confirmation signature did not match wallet signature');
  signed.status = 'confirmed';
  save();
  return signature;
}
function enterVault(page, url) {
  return page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15000 });
}
async function landing() {
  const session = await context('s1-landing');
  const { page } = session;
  await page.goto(origin, { waitUntil: 'domcontentloaded' });
  await visible(page.getByRole('heading', { name: /Your wallet got drained/ }));
  await wait(850);
  await shot(page, 's1-landing');
  await wait(4000);
  await finish(session);
}
async function explorerPage(session, signature, isEvidence) {
  const { page } = session;
  const url = explorer(signature);
  const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15000 });
  if (!response?.ok()) throw new Error(`Explorer document HTTP ${response?.status()}`);
  await visible(page.getByText(signature, { exact: true }).first(), 22000);
  const overview = isEvidence
    ? page.getByText(/Instruction #1 Failed/).first()
    : page.locator('body').getByText('Success', { exact: true }).first();
  await visible(overview, 16000);
  await wait(1500);
  await shot(page, isEvidence ? 's4-explorer-failed' : 's6-explorer-rescue');
  const detail = isEvidence
    ? page.getByText(/Error Code: NotYetUnlocked/).first()
    : page.getByText(/Program logged:.*Instruction: Rescue|Program log: Instruction: Rescue/).first();
  await detail.waitFor({ state: 'attached', timeout: 14000 });
  await scrollTo(detail, 'center');
  await visible(detail);
  await wait(450);
  await shot(page, isEvidence ? 's4-explorer-not-yet-unlocked' : 's6-explorer-rescue-log');
  await wait(3000);
}
async function failedEvidence() {
  const session = await context('s4-explorer');
  await explorerPage(session, evidence, true);
  await finish(session);
}

async function recordLive() {
  const guardian = await context('guardian-full', { role: 'guardian', phone: true });
  const phone = guardian.page;
  await phone.goto(origin, { waitUntil: 'domcontentloaded' });
  await connect(phone, true);
  await visible(phone.getByRole('link', { name: 'Create vault', exact: true }));

  const owner = await context('owner-full', { role: 'owner' });
  const page = owner.page;
  await page.goto(origin + '/create', { waitUntil: 'domcontentloaded' });
  await visible(page.getByRole('heading', { name: 'Create a vault' }));
  data.cuts.s2Start = owner.mark() - 0.18;
  await wait(750);
  await connect(page);
  await wait(900);
  await type(page.getByPlaceholder('Paste the guardian wallet address'), publicAddress('guardian'));
  await wait(550);
  await type(page.getByPlaceholder(/Paste the recovery (wallet )?address/), publicAddress('recovery'));
  await wait(600);
  await click(page.getByRole('button', { name: '30 s (demo)' }));
  await wait(550);
  await type(page.locator('input[inputmode="decimal"]'), '0.1', 140);
  await wait(950);
  await click(page.getByRole('checkbox'));
  await shot(page, 's2-create-form');
  await wait(600);
  stage = 'create';
  await click(page.getByRole('button', { name: 'Create vault and deposit 0.1 SOL' }));
  await sign(page, 's2-create-sign');
  await confirmed(page, 'Vault creation confirmed', 'create');
  await page.waitForURL('**/vault/*');
  await visible(page.getByText('You: owner', { exact: true }));
  await visible(page.getByText('0.1 SOL', { exact: true }));
  data.vaultUrl = page.url();
  await shot(page, 's2-vault-created');
  await wait(1800);
  data.cuts.s3Start = owner.mark();
  save();
  await scrollTo(page.getByRole('heading', { name: 'Request withdrawal' }), 'center');
  await wait(380);
  await type(page.getByPlaceholder('Amount (SOL)'), '0.05', 120);
  await wait(450);
  await type(page.getByPlaceholder('Destination address'), publicAddress('attacker'));
  await shot(page, 's3-withdrawal-form');

  stage = 'request';
  await click(page.getByRole('button', { name: 'Request withdrawal', exact: true }));
  await sign(page, 's3-withdrawal-sign');
  const request = await confirmed(page, 'Withdrawal request confirmed', 'request');
  const pending = page.getByText('Pending withdrawal', { exact: true });
  const early = page.getByRole('button', { name: 'Try to execute now (simulation)' });
  await visible(early);
  await scrollTo(pending);
  await visible(page.getByText('Unlocks in', { exact: true }));
  await shot(page, 's3-withdrawal-pending');
  await wait(1550);

  data.cuts.s4Start = owner.mark();
  const blocked = page.getByText(/Blocked by Fren: still locked for/);
  await click(early);
  await visible(blocked, 6500);
  data.blockedAt = new Date().toISOString();
  data.blockedBeforeUnlock = true;
  await scrollTo(blocked);
  await shot(page, 's4-blocked');
  await wait(3350);
  data.cuts.s4End = owner.mark();
  save();

  await phone.bringToFront();
  data.cuts.s5Start = guardian.mark();
  await enterVault(phone, data.vaultUrl);
  await visible(phone.getByText('You: guardian', { exact: true }));
  const rescueButton = phone.getByRole('button', { name: 'Rescue all to recovery' });
  const demo = phone.getByText('Demo mode:', { exact: true });
  await scrollTo(demo, 'start');
  await shot(phone, 's5-guardian-pending');
  await wait(650);
  const dialog = phone.waitForEvent('dialog').then(async confirm => {
    if (!confirm.message().startsWith('Rescue 0.1 SOL')) return confirm.dismiss();
    await confirm.accept();
  });
  stage = 'rescue';
  await click(rescueButton, true);
  await dialog;
  await sign(phone, 's5-guardian-sign', true);
  const rescue = await confirmed(phone, 'Rescue confirmed', 'rescue');
  data.rescue = rescue;
  await shot(phone, 's5-guardian-rescue');
  await wait(2250);
  data.cuts.s5End = guardian.mark();
  await finish(guardian);

  await page.bringToFront();
  await visible(page.getByText('None. Funds are resting.', { exact: true }));
  await page.evaluate(() => window.scrollTo(0, 0));
  await visible(page.getByText('0 SOL', { exact: true }));
  await wait(500);
  data.cuts.s6VaultStart = owner.mark();
  await shot(page, 's6-vault-zero');
  await wait(4500);
  data.cuts.s6VaultEnd = owner.mark();
  await finish(owner);

  const requestTx = await rpc.getTransaction(request, { commitment: 'confirmed', maxSupportedTransactionVersion: 0 });
  const rescueTx = await rpc.getTransaction(rescue, { commitment: 'confirmed', maxSupportedTransactionVersion: 0 });
  const recoveryIndex = rescueTx?.transaction.message.staticAccountKeys.findIndex(key => key.equals(keys.recovery.publicKey)) ?? -1;
  if (recoveryIndex < 0 || !rescueTx.meta || rescueTx.meta.err) throw new Error('Cannot independently verify recovery transaction');
  data.recoveryBefore = rescueTx.meta.preBalances[recoveryIndex];
  data.recoveryAfter = rescueTx.meta.postBalances[recoveryIndex];
  data.rescueAfterRequestSeconds = rescueTx.blockTime - requestTx.blockTime;
  data.attackerAfter = await rpc.getBalance(keys.attacker.publicKey, 'confirmed');
  save();
  await recordRescueExplorer();
}

async function recordRescueExplorer() {
  const result = await context('rescue-explorer');
  await explorerPage(result, data.rescue, false);
  await finish(result);
}

try {
  if (mode === 'run') {
    save();
    await landing();
    await recordLive();
  } else if (mode === 'evidence') {
    await failedEvidence();
  } else if (mode === 'solana-explorer') {
    await recordRescueExplorer();
  } else if (mode === 'landing') {
    await landing();
  } else {
    throw new Error('Unknown capture mode');
  }
} finally {
  if (mode !== 'evidence') save();
  for (const session of [...contexts.values()]) {
    const failed = session.name + '-incomplete-' + Date.now();
    await shot(session.page, failed, work).catch(() => {});
    await finish(session, failed).catch(() => {});
  }
  await browser.close();
}
