import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cacheDir = path.join(root, '.puppeteer');
const systemChrome = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].some((item) => existsSync(item));

if (systemChrome && process.env.RENDER !== 'true') {
  console.log('System Chrome found, skipping the bundled browser download');
  process.exit(0);
}

execSync('npx puppeteer browsers install chrome', {
  cwd: root,
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, PUPPETEER_CACHE_DIR: cacheDir },
});
