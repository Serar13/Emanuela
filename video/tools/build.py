"""Montează video-ul de prezentare din clips/ + carduri generate (culorile Emanuela).

  python build.py            → out/Laborator-Emanuela-prezentare.mp4

Ordinea, textele cardurilor și duratele sunt mai jos (ușor de schimbat după feedback).
"""
import asyncio, json, os, subprocess, sys

from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
CLIPS = os.path.join(ROOT, 'clips')
WORK = os.path.join(ROOT, 'build')
OUT = os.path.join(ROOT, 'out')
CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
LOGO = 'http://localhost:4610/images/logo-emanuela.webp'
PROTOTYPE_URL = 'laborator-emanuela--prototip-7ttqatij.web.app'
FADE = 0.35
BG = '0xFFF8F2'

CHAPTERS = [
    ('1', 'Clientul', 'Comandă din telefon, ridică fără coadă, strânge ștampile.',
     ['11_ridicare', '12_fara-cont', '13_cadou', '14_promo', '15_fidelitate']),
    ('2', 'În laborator și la vitrină', 'Bucătarul, casiera și curierul, fiecare cu ecranul lui.',
     ['21_kds', '22_predare', '23_predare-lista', '24_livrare', '25_roluri']),
    ('3', 'O comandă, patru oameni', 'Aceeași comandă, văzută în același timp de client, bucătar, vitrină și admin.',
     ['31_split', '32_traseu']),
    ('4', 'Site-ul', 'Același catalog și aceleași comenzi, în browser.', ['41_site']),
    ('5', 'Webadmin', 'Tot ce face echipa, dintr-un singur panou.', ['51_admin']),
    ('6', 'Crăciun 🎄', 'O campanie pornită dintr-un buton.',
     ['61_craciun-start', '62_craciun-comanda', '63_craciun-cluj', '64_craciun-bucatarie', '65_craciun-inchis']),
    ('7', 'Golden Ticket ✨', 'Tichetul câștigător, de la client la validare.', ['71_golden-client', '72_golden-staff', '73_golden-admin']),
    ('8', 'Evenimente și firme', 'Candy Bar pentru nunți și coduri pentru firme partenere.', ['81_candy-bar', '82_corporate']),
    ('9', 'Paște 🐣', 'Aceeași aplicație, altă sărbătoare: tot dintr-un buton.',
     ['91_paste-start', '92_paste-pornire', '93_paste-happy', '94_paste-comanda', '95_paste-inchis']),
    ('10', 'Testat serios', 'Înainte să-l dăm oamenilor, l-am pus la încercare.', ['@test1', '@test2', '@test3']),
    ('11', 'Ce urmează', 'Ce avem nevoie de la voi, ca să pornim.', ['@next', '@questions', '@thanks']),
]

CSS = """
@import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700&family=Playfair+Display:wght@400;600;700&display=swap');
* { box-sizing: border-box; }
html, body { margin: 0; width: 1920px; height: 1080px; overflow: hidden; font-family: 'Outfit', sans-serif; color: #241A1C;
  background: radial-gradient(70% 60% at 85% 10%, rgba(233,45,121,.10), rgba(233,45,121,0) 60%),
              radial-gradient(60% 60% at 0% 100%, rgba(242,191,120,.22), rgba(242,191,120,0) 60%), #FFF8F2; }
.wrap { position: absolute; inset: 0; padding: 110px 150px; display: flex; flex-direction: column; justify-content: center; }
.logo { height: 96px; width: auto; align-self: flex-start; margin-bottom: 40px; }
.eyebrow { color: #E92D79; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; font-size: 24px; }
h1 { font: 600 92px/1.05 'Playfair Display', Georgia, serif; margin: 18px 0 0; letter-spacing: -.01em; }
h2 { font: 600 64px/1.1 'Playfair Display', Georgia, serif; margin: 14px 0 0; }
.lead { font-size: 34px; line-height: 1.45; color: #6b5458; margin-top: 30px; max-width: 1350px; }
.bar { width: 140px; height: 8px; border-radius: 8px; background: linear-gradient(90deg, #E92D79, #862875); margin-top: 44px; }
.num { font: 700 230px/1 'Playfair Display', Georgia, serif; color: #E92D79; opacity: .9; }
.chap { display: flex; align-items: center; gap: 80px; }
.toc { columns: 2; column-gap: 90px; margin-top: 50px; font-size: 31px; line-height: 1.25; }
.toc div { break-inside: avoid; display: flex; gap: 20px; padding: 13px 0; border-bottom: 1px solid #efdfe4; }
.toc b { color: #E92D79; width: 50px; flex: none; }
.toc span.t { flex: 1; }
.toc span.m { color: #8a7378; font-variant-numeric: tabular-nums; }
.stats { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 50px; }
.stat { background: #fff; border: 1px solid #f0dde4; border-radius: 30px; padding: 40px 46px; box-shadow: 0 20px 50px rgba(80,20,45,.07); }
.stat .big { font: 700 84px/1 'Playfair Display', Georgia, serif; color: #E92D79; }
.stat .txt { font-size: 30px; line-height: 1.4; margin-top: 14px; color: #4b3a3e; }
.list { margin-top: 46px; display: grid; gap: 26px; }
.item { display: flex; gap: 30px; align-items: flex-start; background: #fff; border: 1px solid #f0dde4; border-radius: 26px; padding: 30px 40px; }
.item .k { flex: none; width: 64px; height: 64px; border-radius: 50%; background: #E92D79; color: #fff; display: grid; place-items: center; font-weight: 700; font-size: 32px; }
.item .t { font-size: 34px; font-weight: 600; }
.item .d { font-size: 27px; color: #6b5458; margin-top: 6px; line-height: 1.4; }
.note { font-size: 24px; color: #8a7378; margin-top: 40px; }
.center { align-items: center; text-align: center; }
.center .logo { align-self: center; }
.center .bar { align-self: center; }
"""


def card_html(kind, **k):
    logo = f'<img class="logo" src="{LOGO}" />'
    if kind == 'intro':
        body = f"""<div class="wrap">{logo}<div class="eyebrow">Prezentare pentru echipa Emanuela</div>
        <h1>Laborator Emanuela,<br/>digital.</h1>
        <div class="lead">De la vitrină la telefon: aplicație, site și panou de administrare, legate între ele și actualizate live.</div><div class="bar"></div></div>"""
    elif kind == 'real':
        body = f"""<div class="wrap"><div class="eyebrow">Înainte să începem</div><h2>Ce vezi aici e aplicația reală.</h2>
        <div class="lead">Aceeași aplicație, același site și același panou care sunt publicate — doar pe date de probă:
        nimic nu se trimite și nu se plătește. Fiecare flux e arătat de la cap la coadă; în stânga scrie ce se întâmplă la fiecare pas.</div><div class="bar"></div></div>"""
    elif kind == 'toc':
        rows = ''.join(f'<div><b>{n}</b><span class="t">{t}</span><span class="m">{m}</span></div>' for n, t, m in k['rows'])
        body = f"""<div class="wrap"><div class="eyebrow">Cuprins</div><h2>Ce urmează în următoarele {k['total']} minute</h2><div class="toc">{rows}</div></div>"""
    elif kind == 'chapter':
        body = f"""<div class="wrap"><div class="chap"><div class="num">{k['n']}</div><div>
        <div class="eyebrow">Capitolul {k['n']}</div><h1 style="font-size:84px">{k['title']}</h1><div class="lead" style="margin-top:22px">{k['sub']}</div></div></div></div>"""
    elif kind == 'test1':
        body = """<div class="wrap"><div class="eyebrow">Test de încărcare</div><h2>10.000 de clienți simulați, în același timp</h2>
        <div class="stats">
          <div class="stat"><div class="big">10.000</div><div class="txt">clienți din Târgu Mureș, Cluj-Napoca, Câmpia Turzii și localități cu livrare: cont, catalog, comenzi</div></div>
          <div class="stat"><div class="big">11.600</div><div class="txt">comenzi procesate de bucătării, vitrine și curieri, până la „predată” sau „livrată”</div></div>
        </div><div class="note">Pe un mediu de test identic cu cel real (aceleași reguli, aceleași funcții), nu pe serverele din producție.</div></div>"""
    elif kind == 'test2':
        body = """<div class="wrap"><div class="eyebrow">Corect</div><h2>Fără ștampile pierdute, fără reduceri peste limită</h2>
        <div class="stats">
          <div class="stat"><div class="big">0 greșeli</div><div class="txt">la ștampile, puncte VIP și Pașaportul Dulce, inclusiv pentru clienții cu 2–3 comenzi închise în aceeași secundă</div></div>
          <div class="stat"><div class="big">300 / 300</div><div class="txt">promoțiile limitate se opresc exact la limită; cine vine după vede „Reducerea s-a epuizat”</div></div>
        </div><div class="note">Testul a găsit și 4 probleme reale, toate reparate înainte de video.</div></div>"""
    elif kind == 'test3':
        body = """<div class="wrap"><div class="eyebrow">Sigur</div><h2>27 din 27 de încercări de fraudă blocate</h2>
        <div class="list">
          <div class="item"><div class="k">✓</div><div><div class="t">Un client nu-și poate da singur rol de admin sau ștampile</div></div></div>
          <div class="item"><div class="k">✓</div><div><div class="t">Nu vede comenzile și datele altor clienți</div></div></div>
          <div class="item"><div class="k">✓</div><div><div class="t">Nu-și poate marca o comandă „plătită” sau „gata”</div></div></div>
          <div class="item"><div class="k">✓</div><div><div class="t">Casierul nu poate schimba prețuri, roluri sau solduri</div></div></div>
        </div></div>"""
    elif kind == 'next':
        body = """<div class="wrap"><div class="eyebrow">Ce urmează</div><h2>Ce avem nevoie de la voi</h2>
        <div class="list">
          <div class="item"><div class="k">1</div><div><div class="t">3–5 oameni din echipă care testează o săptămână</div><div class="d">Aplicația pe telefon, webadmin-ul la casă și în laborator. Orice observație ne ajută.</div></div></div>
          <div class="item"><div class="k">2</div><div><div class="t">Datele reale</div><div class="d">Programul exact al fiecărei locații, prețurile și pozele de Paște.</div></div></div>
          <div class="item"><div class="k">3</div><div><div class="t">Accesul pentru publicare</div><div class="d">Contul Apple / Google al firmei și domeniul laboratoremanuela.ro.</div></div></div>
        </div></div>"""
    elif kind == 'questions':
        body = f"""<div class="wrap center">{logo}<h1>Întrebări?</h1><div class="lead">Scrieți-mi oricând — orice întrebare sau idee e binevenită.</div><div class="bar"></div></div>"""
    elif kind == 'thanks':
        body = f"""<div class="wrap center">{logo}<h1>Vă mulțumim<br/>pentru atenție!</h1>
        <div class="lead">Încercați singuri prototipul:<br/><b style="color:#E92D79">{PROTOTYPE_URL}</b></div><div class="bar"></div></div>"""
    return f'<!doctype html><html><head><meta charset="utf-8"><style>{CSS}</style></head><body>{body}</body></html>'


CARD_SECONDS = {'intro': 6, 'real': 8, 'toc': 11, 'chapter': 4.5, 'test1': 9, 'test2': 9, 'test3': 8, 'next': 14, 'questions': 6, 'thanks': 8}


def dur(path):
    return float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path]).decode())


def mmss(s):
    return f'{int(s // 60)}:{int(s % 60):02d}'


async def render_cards(cards):
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, headless=True)
        page = await b.new_page(viewport={'width': 1920, 'height': 1080})
        for name, kind, kw in cards:
            await page.set_content(card_html(kind, **kw), wait_until='networkidle')
            await page.wait_for_timeout(400)
            await page.screenshot(path=os.path.join(WORK, f'{name}.png'))
        await b.close()


def still_to_mp4(png, out, seconds):
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-loop', '1', '-i', png, '-t', f'{seconds}', '-r', '30',
                    '-vf', f'fade=t=in:st=0:d={FADE}:color={BG},fade=t=out:st={seconds - FADE}:d={FADE}:color={BG},format=yuv420p',
                    '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', out], check=True)


def clip_to_segment(src, out):
    d = dur(src)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', src, '-r', '30',
                    '-vf', f'fade=t=in:st=0:d={FADE}:color={BG},fade=t=out:st={d - FADE}:d={FADE}:color={BG},format=yuv420p',
                    '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-an', out], check=True)


def main():
    os.makedirs(WORK, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)
    # 1. Planul: ce segmente și cât durează (pentru cuprins).
    plan = [('c_intro', 'intro', {}), ('c_real', 'real', {}), ('c_toc', 'toc', {})]
    for n, title, sub, items in CHAPTERS:
        plan.append((f'c_ch{n}', 'chapter', {'n': n, 'title': title, 'sub': sub}))
        for it in items:
            plan.append((f'c_{it[1:]}', it[1:], {}) if it.startswith('@') else (it, 'clip', {}))
    t = 0.0
    starts = {}
    for name, kind, kw in plan:
        if kind == 'chapter':
            starts[kw['n']] = t
        t += dur(os.path.join(CLIPS, f'{name}.mp4')) if kind == 'clip' else CARD_SECONDS[kind]
    total = t
    rows = [(n, title, mmss(starts[n])) for n, title, _, _ in CHAPTERS]
    for i, (name, kind, kw) in enumerate(plan):
        if kind == 'toc':
            plan[i] = (name, kind, {'rows': rows, 'total': round(total / 60)})
    print(f'durată totală ≈ {mmss(total)}')
    # 2. Cardurile.
    asyncio.run(render_cards([(n, k, kw) for n, k, kw in plan if k != 'clip']))
    # 3. Segmentele (cu fade la capete), apoi lipirea lor.
    segs = []
    for i, (name, kind, kw) in enumerate(plan):
        seg = os.path.join(WORK, f'{i:03d}_{name}.mp4')
        if kind == 'clip':
            clip_to_segment(os.path.join(CLIPS, f'{name}.mp4'), seg)
        else:
            still_to_mp4(os.path.join(WORK, f'{name}.png'), seg, CARD_SECONDS[kind])
        segs.append(seg)
        print('segment', i + 1, '/', len(plan), name)
    lst = os.path.join(WORK, 'segments.txt')
    with open(lst, 'w') as f:
        f.write(''.join(f"file '{s}'\n" for s in segs))
    out = os.path.join(OUT, 'Laborator-Emanuela-prezentare.mp4')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', lst,
                    '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], check=True)
    with open(os.path.join(OUT, 'capitole.txt'), 'w') as f:
        f.write('\n'.join(f'{m} {n} · {title}' for n, title, m in rows) + '\n')
    print('gata', out, mmss(dur(out)))


if __name__ == '__main__':
    main()
