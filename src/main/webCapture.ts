// Real screenshots of a public page, in a hidden window: the phone view, one per screen, at 1080×1920.
// The page is someone else's code: its own throwaway session, no permissions, pop-ups or downloads.
import fs from 'node:fs';
import path from 'node:path';
import { shotOffsets, WEB_DIR, WEB_INFO, type WebPage, type WebShot } from '@shared/webPage';

const W = 432;
const H = 768;
const LOAD_MS = 30_000;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Runs in the page: scrolls it all (so lazy images load), hides cookie notices and measures it. */
const PREPARE = `(async () => {
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let y = 0, n = 0; y < document.documentElement.scrollHeight && n < 14; y += ${H}, n++) { scrollTo(0, y); await pause(200); }
  for (const el of document.querySelectorAll('body *')) {
    const p = getComputedStyle(el).position;
    if ((p === 'fixed' || p === 'sticky') && /cookie|consent|privacidad|rgpd|gdpr/i.test(el.id + ' ' + el.className + ' ' + (el.textContent || '').slice(0, 600))) el.style.setProperty('display', 'none', 'important');
  }
  scrollTo(0, 0);
  return { title: document.title, height: document.documentElement.scrollHeight };
})()`;

/** Runs in the page: scrolls to y; from the second screen on, bars stuck to the window no longer show. */
const goTo = (y: number) => `(async () => {
  if (${y} > 0) for (const el of document.querySelectorAll('body *')) if (getComputedStyle(el).position === 'fixed') el.style.setProperty('visibility', 'hidden', 'important');
  scrollTo({ top: ${y}, behavior: 'instant' });
  await new Promise((r) => setTimeout(r, 900));
  return [...document.querySelectorAll('h1,h2,h3')].filter((h) => { const r = h.getBoundingClientRect(); return r.height > 0 && r.top >= 0 && r.bottom <= innerHeight; })
    .map((h) => (h.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 120)).filter(Boolean).slice(0, 6);
})()`;

/** Captures the page into <episode>/web, replacing the captures it had only once the new ones are ready. */
export async function captureWeb(episodeDir: string, url: string): Promise<WebPage> {
  const { BrowserWindow, session } = await import('electron');
  const ses = session.fromPartition(`web-capture-${Date.now()}`);
  ses.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
  ses.on('will-download', (e) => e.preventDefault());
  const win = new BrowserWindow({ show: false, width: W, height: H, webPreferences: { session: ses, offscreen: true, sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  const wc = win.webContents;
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  wc.setAudioMuted(true);
  // A page may not send this window to a local file or another program.
  const onlyWeb = (e: { preventDefault: () => void }, to: string) => { if (!/^https?:/i.test(to)) e.preventDefault(); };
  wc.on('will-navigate', onlyWeb);
  wc.on('will-redirect', onlyWeb);
  const tmp = path.join(episodeDir, `${WEB_DIR}.nuevo`);
  let timer: NodeJS.Timeout | undefined;
  const work = async (): Promise<WebPage> => {
    // The debugger only answers once the window has a page.
    await wc.loadURL('about:blank');
    wc.debugger.attach('1.3');
    const cdp = <T>(method: string, params?: object) => wc.debugger.sendCommand(method, params) as Promise<T>;
    await cdp('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 2.5, mobile: true });
    let status = 0;
    wc.on('did-navigate', (_e, _u, code) => (status = code));
    // A page that keeps loading something (ads, chat) is captured with what it has after LOAD_MS.
    await Promise.race([wc.loadURL(url), wait(LOAD_MS)]);
    if (status >= 400) throw new Error(`La página respondió con un error (${status}).`);
    if (!status) throw new Error('La página no respondió.');
    await wait(1200);
    const page = (await wc.executeJavaScript(PREPARE)) as { title: string; height: number };
    fs.rmSync(tmp, { recursive: true, force: true });
    fs.mkdirSync(tmp, { recursive: true });
    const shots: WebShot[] = [];
    for (const [i, y] of shotOffsets(page.height, H).entries()) {
      const headings = (await wc.executeJavaScript(goTo(y))) as string[];
      const { data } = await cdp<{ data: string }>('Page.captureScreenshot', { format: 'png' });
      const name = `${String(i + 1).padStart(2, '0')}.png`;
      fs.writeFileSync(path.join(tmp, name), Buffer.from(data, 'base64'));
      shots.push({ file: `${WEB_DIR}/${name}`, headings });
    }
    const info: WebPage = { url, title: page.title.slice(0, 200), at: new Date().toISOString(), shots };
    fs.writeFileSync(path.join(tmp, WEB_INFO), JSON.stringify(info, null, 2), 'utf8');
    const dest = path.join(episodeDir, WEB_DIR);
    fs.rmSync(dest, { recursive: true, force: true });
    fs.renameSync(tmp, dest);
    return info;
  };
  try {
    const limit = new Promise<never>((_r, no) => (timer = setTimeout(() => no(new Error('La página tardó demasiado en responder.')), 90_000)));
    return await Promise.race([work(), limit]);
  } catch (err) {
    const m = String((err as Error)?.message ?? err);
    throw new Error(/ERR_(NAME_NOT_RESOLVED|CONNECTION|INTERNET|ADDRESS|CERT|SSL|TIMED_OUT)/.test(m) ? `No se pudo abrir la página: revisa la dirección (${/ERR_\w+/.exec(m)?.[0]}).` : m);
  } finally {
    clearTimeout(timer);
    fs.rmSync(tmp, { recursive: true, force: true });
    if (!win.isDestroyed()) win.destroy();
  }
}
