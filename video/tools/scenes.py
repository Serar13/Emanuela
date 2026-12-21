"""Scenele video scrise de mână (cele care nu sunt fluxuri din prototip):
ecranul împărțit cu 4 dispozitive, turul site-ului, turul webadmin-ului, pornirea
Crăciunului și trecerea la Paște. Se rulează prin record.py --scene NUME out.mp4.
"""
import asyncio, re, time

BASE = 'http://localhost:4610'
CLOCK = '2026-12-10T09:30'
PASTE_CLOCK = '2027-04-20T16:00'

FIND_JS = r"""
([text, within, plus, exact]) => {
  const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const leaves = [...document.querySelectorAll('div,span,button,a,p,h1,h2,h3,h4,label,strong,small,li')]
    .filter((e) => e.childElementCount === 0 && (exact ? norm(e.textContent) === text : norm(e.textContent).includes(text)));
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  let c = leaves.filter(vis);
  if (within) c = c.filter((e) => { for (let a = e; a; a = a.parentElement) { const t = norm(a.innerText); if (t.includes(within) && t.length < 700) return true; } return false; });
  const onTop = (e) => { const r = e.getBoundingClientRect(); const h = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return h && (h === e || e.contains(h) || h.contains(e)); };
  let el = c.find((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && onTop(e); }) || c[0];
  if (!el) return null;
  if (plus) {
    for (let a = el.parentElement, k = 0; a && k < 6; a = a.parentElement, k++) {
      const b = [...a.querySelectorAll('[role=button],[tabindex="0"],button')].find((x) => norm(x.innerText).length <= 2 && x.getBoundingClientRect().width > 20);
      if (b) { el = b; break; }
    }
  }
  let r = el.getBoundingClientRect();
  if (r.top < 60 || r.bottom > innerHeight - 70) { el.scrollIntoView({ block: 'center' }); r = el.getBoundingClientRect(); }
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: innerWidth };
}
"""


class Scene:
    def __init__(self, page, rec):
        self.page, self.rec = page, rec

    async def open(self, cfg):
        await self.page.goto(f'{BASE}/film/scena.html')
        await self.page.wait_for_function('window.film')
        await self.page.evaluate('(c) => film.setup(c)', cfg)
        await self.page.wait_for_timeout(900)  # fonturile

    async def dev(self, **d):
        await self.page.evaluate('(d) => film.device(d)', d)

    def frame(self, name):
        return self.page.frame(name=name)

    async def wait_text(self, name, text, timeout=15, exact=False):
        t = time.time()
        while time.time() - t < timeout:
            f = self.frame(name)
            if f:
                try:
                    if await f.evaluate(FIND_JS, [text, None, False, exact]):
                        return True
                except Exception:
                    pass
            await asyncio.sleep(0.25)
        raise RuntimeError(f'[{name}] nu apare „{text}”')

    async def text_of(self, name):
        return await self.frame(name).evaluate('() => document.body.innerText')

    async def _point(self, name, text, within=None, plus=False, exact=True, timeout=12):
        t = time.time()
        while True:
            f = self.frame(name)
            p = await f.evaluate(FIND_JS, [text, within, plus, exact]) if f else None
            if p:
                await asyncio.sleep(0.15)
                p = await f.evaluate(FIND_JS, [text, within, plus, exact]) or p
                box = await self.page.locator(f'iframe[name="{name}"]').bounding_box()
                s = box['width'] / p['w']
                return box['x'] + p['x'] * s, box['y'] + p['y'] * s
            if time.time() - t > timeout:
                raise RuntimeError(f'[{name}] nu găsesc „{text}”' + (f' în „{within}”' if within else ''))
            await asyncio.sleep(0.3)

    async def tap(self, name, text, within=None, plus=False, exact=True, settle=1.0):
        x, y = await self._point(name, text, within, plus, exact)
        await self.page.evaluate('([x, y]) => film.finger(x, y, false)', [x, y])
        await asyncio.sleep(0.55)
        await self.page.evaluate('([x, y]) => film.finger(x, y, true)', [x, y])
        await self.page.mouse.click(x, y)
        await asyncio.sleep(0.18)
        await self.page.evaluate('([x, y]) => film.finger(x, y, false)', [x, y])
        await asyncio.sleep(settle)

    async def type(self, name, placeholder, value, settle=0.6):
        f = self.frame(name)
        el = f.locator(f'input[placeholder^="{placeholder}"], textarea[placeholder^="{placeholder}"]').first
        await el.scroll_into_view_if_needed()
        box = await el.bounding_box()
        x, y = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
        await self.page.evaluate('([x, y]) => film.finger(x, y, false)', [x, y])
        await asyncio.sleep(0.5)
        await el.click()
        await el.fill('')
        await el.press_sequentially(value, delay=85)
        await self.page.evaluate('([x, y]) => film.finger(x, y, false, false)', [x, y])
        await asyncio.sleep(settle)

    async def scroll(self, name, dy, steps=6):
        box = await self.page.locator(f'iframe[name="{name}"]').bounding_box()
        await self.page.mouse.move(box['x'] + box['width'] / 2, box['y'] + box['height'] / 2)
        for _ in range(steps):
            await self.page.mouse.wheel(0, dy / steps)
            await asyncio.sleep(0.07)
        await asyncio.sleep(0.6)

    async def hide_finger(self):
        await self.page.evaluate('film.finger(0, 0, false, false)')

    async def step(self, i, hold=0.0):
        await self.hide_finger()
        await self.page.evaluate('(i) => film.step(i)', i)
        await asyncio.sleep(hold)


def app(role, keep, clock=CLOCK, campaign='craciun', live=True):
    return (f'/app/?n={time.time_ns()}#rol={role}&tema=light&lume={"pastreaza" if keep else "nou"}'
            f'&campanie={campaign}&ceas={clock}{"&viu=1" if live else ""}')


def web(kind, keep, section='', clock=CLOCK, campaign='craciun', live=True):
    role = 'admin' if kind == 'admin' else 'client'
    return (f'/{kind}/#rol={role}&campanie={campaign}&lume={"pastreaza" if keep else "nou"}&ceas={clock}'
            f'{"&sectiune=" + section if section else ""}{"&viu=1" if live else ""}&n={time.time_ns()}')


# ---------------------------------------------------------------- 3 · ecran împărțit
async def split(page, rec):
    s = Scene(page, rec)
    steps = [
        {'title': 'Patru ecrane, o singură comandă', 'body': 'Clientul, bucătăria, vitrina și webadmin-ul, deschise în același timp.'},
        {'title': 'Ioana comandă din aplicație', 'body': 'Două Mousse Baby Blue, ridicare din Cartierul Unirii. Primește un cod de 6 cifre.'},
        {'title': 'Bucătăria și webadmin-ul o văd imediat', 'body': 'Nimeni nu reîncarcă nimic: comanda apare singură, sus, la bucătar și în lista de comenzi.'},
        {'title': 'În preparare', 'body': 'Mihai începe comanda; pe telefonul Ioanei statusul se schimbă în aceeași secundă.'},
        {'title': 'Gata de ridicare', 'body': 'Ioana vede „Gata de ridicare”; la vitrină apare butonul „Predă clientului”.'},
        {'title': 'Predată pe cod', 'body': 'Ioana spune codul, Andreea îl scrie și predă. Comanda se închide peste tot, iar ștampila vine automat.'},
    ]
    await s.open({'split': True, 'season': 'winter', 'chapter': '3 · O comandă, patru oameni',
                  'title': 'Aceeași comandă, în același timp, pe patru ecrane', 'steps': steps})
    sc = 0.8
    await s.dev(id='client', kind='phone', x=40, y=168, scale=sc, label='📱 Clientul · <span>Ioana</span>', src=app('client', False))
    await s.wait_text('client', 'Catalog Meniu', 25)
    await s.dev(id='kitchen', kind='phone', x=410, y=168, scale=sc, label='👩‍🍳 Bucătăria · <span>Mihai</span>', src=app('kitchen', True))
    await s.dev(id='staff', kind='phone', x=780, y=168, scale=sc, label='🛍️ Vitrina · <span>Andreea</span>', src=app('staff', True))
    await s.dev(id='admin', kind='browser', x=1165, y=168, scale=0.56, label='🛠️ Webadmin · <span>Dashboard</span>',
                url='laborator-emanuela-admin.web.app', src=web('admin', True, 'dashboard'))
    await s.wait_text('kitchen', 'Bucătar', 25)
    await s.wait_text('staff', 'Staff', 25)
    await s.wait_text('admin', 'Vânzări totale', 25)
    await asyncio.sleep(1.5)
    await rec.start()
    await s.step(0, 3.5)

    await s.step(1, 1.0)
    await s.tap('client', 'Mousse Baby Blue', plus=True, settle=0.8)
    await s.tap('client', 'Mousse Baby Blue', plus=True, settle=0.8)
    await s.tap('client', 'Coșul Tău', settle=1.2)
    await s.tap('client', 'Ridicare din locație', settle=0.6)
    await s.tap('client', 'Cartierul Unirii', settle=0.8)
    await s.tap('client', 'La preluare / livrare', settle=0.6)
    await s.tap('client', 'Trimite Comanda', settle=2.0)
    txt = await s.text_of('client')
    m = re.search(r'COD RIDICARE\s*(\d{6})', txt)
    code = m.group(1) if m else ''
    await asyncio.sleep(2.0)
    await s.tap('client', 'Am salvat codul', settle=1.0)

    await s.step(2, 0.5)
    await page.evaluate("film.flash('kitchen'); film.flash('admin')")
    await asyncio.sleep(3.5)

    await s.step(3, 0.6)
    await s.tap('kitchen', 'Începe Prepararea', within='Ioana Pop', settle=0.6)
    await page.evaluate("film.flash('client')")
    await asyncio.sleep(3.0)

    await s.step(4, 0.6)
    await s.tap('kitchen', 'Gata de Ridicare / Pe Drum', within='Ioana Pop', settle=0.6)
    await page.evaluate("film.flash('client'); film.flash('staff')")
    await asyncio.sleep(3.0)

    await s.step(5, 0.6)
    await s.tap('staff', 'Predă clientului', within='Ioana Pop', settle=1.0)
    await s.type('staff', '••••••', code)
    await s.tap('staff', 'Verifică și predă', settle=1.0)
    await page.evaluate("film.flash('client'); film.flash('admin')")
    await asyncio.sleep(4.5)


# ---------------------------------------------------------------- utilitare pentru browser
async def tap_loc(sc, loc, settle=1.0):
    await loc.scroll_into_view_if_needed()
    box = await loc.bounding_box()
    x, y = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
    await sc.page.evaluate('([x, y]) => film.finger(x, y, false)', [x, y])
    await asyncio.sleep(0.55)
    await sc.page.evaluate('([x, y]) => film.finger(x, y, true)', [x, y])
    await sc.page.mouse.click(x, y)
    await asyncio.sleep(0.18)
    await sc.page.evaluate('([x, y]) => film.finger(x, y, false)', [x, y])
    await asyncio.sleep(settle)


async def smooth_scroll(sc, name, to_text=None, dy=None, frames=28):
    """Derulare lină în pagina din iframe (până la un text sau cu dy pixeli)."""
    f = sc.frame(name)
    target = await f.evaluate("""([t, dy]) => {
      if (dy != null) return scrollY + dy;
      const e = [...document.querySelectorAll('h1,h2,h3,h4,div,span,p,strong,label')].find((x) => x.childElementCount === 0 && x.textContent.trim().includes(t));
      if (!e) return scrollY; return Math.max(0, scrollY + e.getBoundingClientRect().top - 140);
    }""", [to_text, dy])
    start = await f.evaluate('scrollY')
    for i in range(1, frames + 1):
        k = i / frames
        e = k * k * (3 - 2 * k)
        await f.evaluate('(y) => window.scrollTo(0, y)', start + (target - start) * e)
        await asyncio.sleep(0.03)
    await asyncio.sleep(0.5)


# ---------------------------------------------------------------- 4 · site-ul
async def site(page, rec):
    s = Scene(page, rec)
    steps = [
        {'title': 'Prima pagină', 'body': 'Același brand, aceleași produse și aceeași campanie ca în aplicație.'},
        {'title': 'Meniul, cu prețul vechi tăiat', 'body': 'Pachetele de Crăciun arată reducerea: 205 lei tăiat, 180 lei acum.'},
        {'title': 'Coșul', 'body': 'Clientul adaugă Pachetul Premium; coșul se deschide singur.'},
        {'title': 'O oră când e închis? Nu trece.', 'body': 'Ridicare la 21:00: site-ul spune programul locației și cere altă oră.'},
        {'title': 'Ora bună: comanda pleacă', 'body': 'La 11:30 merge. Primește codul de ridicare, ca în aplicație.'},
        {'title': 'Comenzile mele', 'body': 'Istoricul comenzilor, cu statusul fiecăreia, e și pe site.'},
    ]
    await s.open({'season': 'winter', 'chapter': '4 · Site-ul', 'title': 'Același catalog, aceleași comenzi, în browser',
                  'who': 'laborator-emanuela.web.app, cu un client conectat.', 'steps': steps})
    await s.dev(id='site', kind='browser', x=44, y=150, scale=0.9, url='laborator-emanuela.web.app', src=web('site', False))
    await s.wait_text('site', 'Meniu', 25)
    await asyncio.sleep(2.5)
    await rec.start()
    f = s.frame('site')
    await s.step(0, 1.5)
    await smooth_scroll(s, 'site', dy=650, frames=40)
    await asyncio.sleep(2.5)
    await s.step(1, 0.6)
    await tap_loc(s, f.locator('header').get_by_text('Meniu', exact=True).first, settle=2.0)
    await smooth_scroll(s, 'site', to_text='Pachet Premium Crăciun', frames=40)
    await asyncio.sleep(3.0)
    await s.step(2, 0.6)
    card = f.locator('article, .product-card').filter(has_text='Pachet Premium Crăciun').first
    await tap_loc(s, card.get_by_text('Adaugă').first, settle=2.5)
    await s.step(3, 0.6)
    await tap_loc(s, f.get_by_text('Ridicare personală').first, settle=1.0)
    await f.locator('#pickup-location-select').select_option(index=0)
    await asyncio.sleep(0.6)
    await f.locator('#pickup-at').fill('2026-12-10T21:00')
    await asyncio.sleep(1.0)
    await tap_loc(s, f.get_by_text('Trimite comanda', exact=False).last, settle=1.0)
    await s.wait_text('site', 'Alege o oră între', 8)
    await asyncio.sleep(4.0)
    await s.step(4, 0.6)
    await f.locator('#pickup-at').fill('2026-12-10T11:30')
    await asyncio.sleep(1.0)
    await tap_loc(s, f.get_by_text('Trimite comanda', exact=False).last, settle=1.0)
    await s.wait_text('site', 'Comandă plasată cu succes', 10)
    await asyncio.sleep(4.0)
    await s.step(5, 0.6)
    await tap_loc(s, f.get_by_text('Vezi istoricul comenzilor mele').first, settle=2.5)
    await asyncio.sleep(4.0)


# ---------------------------------------------------------------- 5 · webadmin
async def admin(page, rec):
    s = Scene(page, rec)
    tour = [
        ('Dashboard', 'Dashboard', 'Vânzările zilei, comenzile în așteptare și cele mai vândute produse, dintr-o privire.', None),
        ('Comenzi', 'Comenzi', 'Toate comenzile, din aplicație și de pe site, cu statusul lor live.', None),
        ('Produse', 'Produse', 'Catalogul: prețuri, poze, stoc și prețul vechi tăiat pentru reduceri.', 'Pachet Premium Crăciun'),
        ('Promoții & coduri', 'Promoții & coduri', 'Happy Hour automat, coduri de reducere și „Ultima oră a prăjiturii”, cu bucăți numărate.', None),
        ('Notificări Push', 'Notificări Push', 'Mesaje pe telefoanele clienților: acum, programate sau pe oraș.', None),
        ('Locații & program', 'Locații & program', 'Cele 5 locații și programul lor; aplicația oferă ore de ridicare doar în program.', None),
        ('Clienți & Fidelitate', 'Clienți & Fidelitate', 'Clienții, ștampilele și Pașaportul Dulce.', None),
    ]
    steps = [{'title': t, 'body': b} for t, _, b, _ in tour]
    await s.open({'season': 'winter', 'chapter': '5 · Webadmin', 'title': 'Tot ce face echipa, dintr-un singur panou',
                  'who': 'laborator-emanuela-admin.web.app, ca administrator.', 'steps': steps})
    await s.dev(id='admin', kind='browser', x=44, y=150, scale=0.9, url='laborator-emanuela-admin.web.app', src=web('admin', False, 'dashboard'))
    await s.wait_text('admin', 'Vânzări totale', 25)
    await asyncio.sleep(2.0)
    await rec.start()
    f = s.frame('admin')
    for i, (title, nav, body, scroll_to) in enumerate(tour):
        await s.step(i, 0.6)
        if i > 0:
            await tap_loc(s, f.locator('.nav-item').filter(has_text=nav).first, settle=1.6)
        await asyncio.sleep(1.5)
        try:
            await f.evaluate("() => { const m = document.querySelector('.admin-main'); if (m) m.scrollTo({ top: 0 }); }")
        except Exception:
            pass
        await asyncio.sleep(3.2)


# ---------------------------------------------------------------- 6 · Crăciun pornit din webadmin
async def _campaign_switch(page, rec, *, to, chapter, title, who, steps, world, clock, stop_first):
    s = Scene(page, rec)
    await s.open({'chapter': chapter, 'title': title, 'who': who, 'steps': steps})
    await s.dev(id='admin', kind='browser', x=44, y=150, scale=0.9, url='laborator-emanuela-admin.web.app',
                src=web('admin', False, 'campaigns', clock=clock, campaign=world))
    await s.wait_text('admin', 'Campanii de sezon', 25)
    await asyncio.sleep(2.0)
    await rec.start()
    f = s.frame('admin')
    await s.step(0, 3.5)
    i = 1
    if stop_first:
        await s.step(i, 0.6); i += 1
        await tap_loc(s, f.get_by_text('Oprește campania', exact=False).first, settle=2.5)
    await s.step(i, 0.6); i += 1
    await tap_loc(s, f.locator('.camp-preset').filter(has_text='Paște' if to == 'paste' else 'Crăciun').first, settle=1.5)
    await smooth_scroll(s, 'admin', to_text='Zile de ridicare / livrare', frames=30)
    await asyncio.sleep(3.0)
    await s.step(i, 0.6); i += 1
    await smooth_scroll(s, 'admin', dy=-2000, frames=24)
    await tap_loc(s, f.get_by_text('Pornește campania', exact=False).first, settle=1.0)
    await s.wait_text('admin', 'este ACTIVĂ', 10)
    await asyncio.sleep(3.0)
    await s.step(i, 0.6)
    s_ = 'spring' if to == 'paste' else 'winter'
    await page.evaluate("(c) => { document.getElementById('stage').className = 'stage ' + c; }", s_)
    await s.dev(id='admin', kind='browser', x=44, y=150, scale=0.9, hidden=True)
    await s.dev(id='phone', kind='phone', x=40, y=110, scale=0.98, label='📱 Aplicația',
                src=app('client', True, clock=clock, campaign=world, live=False))
    await s.dev(id='site', kind='browser', x=480, y=260, scale=0.56, label='🌐 Site-ul', url='laborator-emanuela.web.app',
                src=web('site', True, clock=clock, campaign=world, live=False))
    await asyncio.sleep(9.0)


async def craciun(page, rec):
    steps = [
        {'title': 'Campanii de sezon', 'body': 'Acum nu e nicio campanie: aplicația și site-ul arată normal.'},
        {'title': 'Alege Crăciunul', 'body': 'Tema, produsele și zilele de ridicare vin completate; zilele se aleg din calendar.'},
        {'title': 'Pornește campania', 'body': 'Un singur buton. Produsele de Crăciun intră în catalog.'},
        {'title': 'Aplicația și site-ul se îmbracă de sărbătoare', 'body': 'Ecran de pornire de iarnă, ninsoare, banner cu ofertele și Golden Ticket.'},
    ]
    await _campaign_switch(page, rec, to='craciun', chapter='6 · Crăciun 🎄', title='O campanie pornită dintr-un buton',
                           who='Adminul pornește Oferta de Crăciun din webadmin.', steps=steps, world='nimic', clock=CLOCK, stop_first=False)


async def paste(page, rec):
    steps = [
        {'title': 'Crăciunul e încă pornit', 'body': 'Campania de Crăciun rulează în aplicație și pe site.'},
        {'title': 'Oprește Crăciunul', 'body': 'Ninsoarea și produsele de Crăciun dispar.'},
        {'title': 'Alege Paștele', 'body': 'Ouă pictate, lalele, produsele de Paște și zilele de ridicare.'},
        {'title': 'Pornește Paștele', 'body': 'Același buton. Produsele de Paște intră în catalog.'},
        {'title': 'Paște fericit', 'body': 'Ecran de pornire de primăvară și ouă care plutesc peste aplicație și site.'},
    ]
    await _campaign_switch(page, rec, to='paste', chapter='9 · Paște 🐣', title='Aceeași aplicație, altă sărbătoare',
                           who='Adminul trece de la Crăciun la Paște, tot din webadmin.', steps=steps, world='craciun', clock=PASTE_CLOCK, stop_first=True)
