// A page rendered to a JPEG of an exact size, in a hidden offscreen window (the minimalist miniaturas).
// The page sets `window.__layout` to a promise of { ok, error? } once everything is in place.
import fs from 'node:fs';
import path from 'node:path';

export async function htmlToJpeg(html: string, htmlFile: string, out: string, width: number, height: number): Promise<{ ok: boolean; error?: string }> {
  const { BrowserWindow } = await import('electron');
  fs.mkdirSync(path.dirname(htmlFile), { recursive: true });
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(htmlFile, html, 'utf8');
  const win = new BrowserWindow({
    show: false,
    width,
    height,
    useContentSize: true,
    frame: false,
    enableLargerThanScreen: true,
    webPreferences: { offscreen: true, sandbox: true, contextIsolation: true, backgroundThrottling: false },
  });
  try {
    win.setContentSize(width, height);
    await win.loadFile(htmlFile);
    const r = (await win.webContents.executeJavaScript('window.__layout')) as { ok: boolean; error?: string } | undefined;
    if (!r?.ok) return { ok: false, error: r?.error ?? 'No se pudo componer la miniatura.' };
    // One more frame so what was just placed is painted.
    await new Promise((res) => setTimeout(res, 250));
    let img = await win.webContents.capturePage();
    if (img.isEmpty()) return { ok: false, error: 'La captura de la miniatura salió vacía.' };
    const size = img.getSize();
    if (size.width !== width || size.height !== height) img = img.resize({ width, height, quality: 'best' });
    fs.writeFileSync(out, img.toJPEG(92));
    return { ok: true };
  } catch (err) {
    return { ok: false, error: String((err as Error)?.message ?? err) };
  } finally {
    win.destroy();
  }
}
