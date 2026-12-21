"""Filmează o pagină din prototip la 1920×1080, cadru cu cadru (CDP screencast), apoi
face un MP4 H.264 de 30 fps. Mai clar decât înregistrarea video implicită din Playwright.

  python record.py URL out.mp4 [--done "FILM DONE"] [--timeout 300]
  python record.py --scene NUME out.mp4          (scenele scrise de mână, din scenes.py)

Cere: playwright (pip), Google Chrome, ffmpeg. Prototipul servit local (vezi prototype/README).
"""
import argparse, asyncio, base64, os, shutil, subprocess, sys, tempfile, time

from playwright.async_api import async_playwright

CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
W, H = 1920, 1080


class Recorder:
    def __init__(self, page):
        self.page = page
        self.frames = []  # (timestamp, path)
        self.dir = tempfile.mkdtemp(prefix='film-')
        self.cdp = None
        self.t0 = None

    async def start(self):
        self.cdp = await self.page.context.new_cdp_session(self.page)
        self.cdp.on('Page.screencastFrame', lambda e: asyncio.ensure_future(self._frame(e)))
        await self.cdp.send('Page.startScreencast', {'format': 'jpeg', 'quality': 92, 'maxWidth': W, 'maxHeight': H, 'everyNthFrame': 1})
        self.t0 = time.time()

    async def _frame(self, e):
        n = len(self.frames)
        path = os.path.join(self.dir, f'{n:06d}.jpg')
        with open(path, 'wb') as f:
            f.write(base64.b64decode(e['data']))
        self.frames.append((e['metadata'].get('timestamp') or time.time(), path))
        try:
            await self.cdp.send('Page.screencastFrameAck', {'sessionId': e['sessionId']})
        except Exception:
            pass

    async def stop(self, out, trim_start=0.0):
        end = time.time()
        await self.cdp.send('Page.stopScreencast')
        await asyncio.sleep(0.3)
        frames = sorted(self.frames)
        if not frames:
            raise RuntimeError('niciun cadru filmat')
        lines = ['ffconcat version 1.0']
        start = frames[0][0] + trim_start
        for i, (ts, path) in enumerate(frames):
            nxt = frames[i + 1][0] if i + 1 < len(frames) else end
            if nxt <= start:
                continue
            dur = max(0.0, nxt - max(ts, start))
            if dur <= 0:
                continue
            lines.append(f"file '{path}'")
            lines.append(f'duration {dur:.4f}')
        lines.append(f"file '{frames[-1][1]}'")
        lst = os.path.join(self.dir, 'list.txt')
        with open(lst, 'w') as f:
            f.write('\n'.join(lines) + '\n')
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', lst,
                        '-vf', f'scale={W}:{H}:force_original_aspect_ratio=decrease,pad={W}:{H}:(ow-iw)/2:(oh-ih)/2:color=0xFFF8F2,fps=30,format=yuv420p',
                        '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-movflags', '+faststart', out], check=True)
        shutil.rmtree(self.dir, ignore_errors=True)


async def record_url(url, out, done='FILM DONE', timeout=300, settle=1.0):
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, headless=True, args=['--hide-scrollbars'])
        page = await b.new_page(viewport={'width': W, 'height': H}, device_scale_factor=1)
        logs = []
        page.on('console', lambda m: logs.append(m.text))
        await page.goto(url.split('#')[0])
        await page.goto(url)
        await page.reload()
        rec = Recorder(page)
        await rec.start()
        t = time.time()
        t_run = None
        while time.time() - t < timeout:
            if t_run is None and any('FILM RUN' in l for l in logs):
                t_run = time.time()
            if any(done in l for l in logs) or any('FILM FAIL' in l for l in logs):
                break
            await asyncio.sleep(0.25)
        await asyncio.sleep(settle)
        fail = [l for l in logs if 'FILM FAIL' in l]
        # Tăiem pornirea aplicației: clipul începe cu o clipă înainte de primul pas.
        trim = max(0.8, (t_run - rec.t0 - 0.6)) if t_run else 0.8
        await rec.stop(out, trim_start=trim)
        await b.close()
        if fail:
            raise RuntimeError(fail[0])
        if not any(done in l for l in logs):
            raise RuntimeError(f'timeout fără „{done}”')


async def record_scene(name, out):
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import scenes
    fn = getattr(scenes, name)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, headless=True, args=['--hide-scrollbars'])
        page = await b.new_page(viewport={'width': W, 'height': H}, device_scale_factor=1)
        rec = Recorder(page)
        await fn(page, rec)  # scena pornește singură rec.start() când e gata de filmat
        await rec.stop(out)
        await b.close()


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('url', nargs='?')
    ap.add_argument('out')
    ap.add_argument('--scene')
    ap.add_argument('--done', default='FILM DONE')
    ap.add_argument('--timeout', type=float, default=300)
    a = ap.parse_args()
    if a.scene:
        asyncio.run(record_scene(a.scene, a.out))
    else:
        asyncio.run(record_url(a.url, a.out, a.done, a.timeout))
    print('ok', a.out)
