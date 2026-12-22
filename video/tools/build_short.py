"""Varianta scurtă (~2 min) din aceleași clipuri: cele mai bune momente, puțin accelerate.

  python build_short.py   → out/Laborator-Emanuela-2-minute.mp4

Fiecare fereastră: (clip, început în secunde, cât din clip, viteză). Cardurile vin din build.py.
"""
import asyncio, os, subprocess, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build as B

WINDOWS = [
    ('@s_intro', 4.5),
    ('11_ridicare', 3.0, 12.0, 1.6),       # alege prăjiturile, coșul
    ('11_ridicare', 24.0, 15.0, 1.4),      # codul QR + „Comanda ta în curs”
    ('31_split', 3.0, 44.0, 1.6),          # 4 ecrane live
    ('23_predare-lista', 6.0, 14.0, 1.4),  # cod greșit refuzat, cod corect
    ('41_site', 24.0, 22.0, 1.6),          # 21:00 refuzat, comanda pleacă, comenzile mele
    ('51_admin', 0.0, 30.0, 2.0),          # dashboard, comenzi, produse, promoții
    ('61_craciun-start', 4.0, 23.0, 1.5),  # pornește Crăciunul → ninge
    ('91_paste-start', 17.0, 14.0, 1.3),   # trece la Paște → ouă
    ('@s_test', 7.0),
    ('@s_end', 7.0),
]


def card(kind):
    css = B.CSS
    logo = f'<img class="logo" src="{B.LOGO}" />'
    if kind == 's_intro':
        body = f"""<div class="wrap">{logo}<div class="eyebrow">În 2 minute</div><h1>Laborator Emanuela,<br/>digital.</h1>
        <div class="lead">Aplicație, site și webadmin, legate între ele și actualizate live. Pe date de probă.</div><div class="bar"></div></div>"""
    elif kind == 's_test':
        body = """<div class="wrap"><div class="eyebrow">Testat serios</div><h2>Pus la încercare înainte de oameni</h2>
        <div class="stats" style="grid-template-columns:1fr 1fr 1fr">
          <div class="stat"><div class="big">10.000</div><div class="txt">clienți simulați, 11.600 de comenzi</div></div>
          <div class="stat"><div class="big">0</div><div class="txt">greșeli la ștampile și puncte</div></div>
          <div class="stat"><div class="big">27 / 27</div><div class="txt">încercări de fraudă blocate</div></div>
        </div></div>"""
    else:
        body = f"""<div class="wrap center">{logo}<h1>Vă mulțumim!</h1>
        <div class="lead">Video-ul complet (17 minute) arată fiecare flux pas cu pas.<br/>Prototipul: <b style="color:#E92D79">{B.PROTOTYPE_URL}</b></div><div class="bar"></div></div>"""
    return f'<!doctype html><html><head><meta charset="utf-8"><style>{css}</style></head><body>{body}</body></html>'


async def render(names):
    from playwright.async_api import async_playwright
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=B.CHROME, headless=True)
        page = await b.new_page(viewport={'width': 1920, 'height': 1080})
        for n in names:
            await page.set_content(card(n), wait_until='networkidle')
            await page.wait_for_timeout(400)
            await page.screenshot(path=os.path.join(B.WORK, f'{n}.png'))
        await b.close()


def excerpt(src, start, length, speed, out):
    d = length / speed
    f = B.FADE
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-ss', f'{start}', '-t', f'{length}', '-i', src,
                    '-vf', f'setpts=PTS/{speed},fps=30,fade=t=in:st=0:d={f}:color={B.BG},fade=t=out:st={d - f}:d={f}:color={B.BG},format=yuv420p',
                    '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-an', out], check=True)


def main():
    os.makedirs(B.WORK, exist_ok=True)
    asyncio.run(render([w[0][1:] for w in WINDOWS if w[0].startswith('@')]))
    segs = []
    for i, w in enumerate(WINDOWS):
        seg = os.path.join(B.WORK, f's{i:02d}.mp4')
        if w[0].startswith('@'):
            B.still_to_mp4(os.path.join(B.WORK, f'{w[0][1:]}.png'), seg, w[1])
        else:
            excerpt(os.path.join(B.CLIPS, f'{w[0]}.mp4'), w[1], w[2], w[3], seg)
        segs.append(seg)
    lst = os.path.join(B.WORK, 'short.txt')
    with open(lst, 'w') as fh:
        fh.write(''.join(f"file '{s}'\n" for s in segs))
    out = os.path.join(B.OUT, 'Laborator-Emanuela-2-minute.mp4')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', lst,
                    '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], check=True)
    print('gata', out, B.mmss(B.dur(out)))


if __name__ == '__main__':
    main()
