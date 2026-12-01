// Mâinile unui om pe telefon: găsește un element din aplicația reală (în
// iframe), mută degetul până la el și îl apasă, ca aplicația să reacționeze
// exact ca la un vizitator. Dacă nu găsește ce trebuie, pasul PICĂ.

export class StepFailed extends Error {
  constructor(what) {
    super(`nu am găsit ${what}`);
    this.what = what;
  }
}
export class Cancelled extends Error {}

const CLICKABLE = (el) =>
  el.tagName === 'BUTTON' ||
  el.tagName === 'A' ||
  el.getAttribute('role') === 'button' ||
  el.getAttribute('role') === 'tab' ||
  el.getAttribute('role') === 'link' ||
  el.tabIndex >= 0;

const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();

export class PhoneDriver {
  constructor({ frame, onFinger }) {
    this.frame = frame; // <iframe>
    this.onFinger = onFinger; // ({x, y, down, visible})
    this.fast = false;
    this.cancelled = false;
    this.skip = null; // resolve pentru „Pasul următor”
    this.paused = false;
    this.finger = { x: 195, y: 640, down: false, visible: false };
  }

  get doc() {
    return this.frame?.contentDocument;
  }

  get win() {
    return this.frame?.contentWindow;
  }

  check() {
    if (this.cancelled) throw new Cancelled();
  }

  async wait(ms, { skippable = false } = {}) {
    this.check();
    const dur = this.fast ? Math.min(ms, 15) : ms;
    await new Promise((resolve) => {
      const t = setTimeout(resolve, dur);
      if (skippable) this.skip = () => { clearTimeout(t); resolve(); };
    });
    this.skip = null;
    while (this.paused && !this.cancelled) await new Promise((r) => setTimeout(r, 120));
    this.check();
  }

  setFinger(patch) {
    this.finger = { ...this.finger, ...patch };
    this.onFinger(this.finger);
  }

  // --- găsire -------------------------------------------------------------

  visible(el) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const w = this.win;
    if (x < 0 || y < 0 || x > w.innerWidth || y > w.innerHeight) return false;
    const hit = this.doc.elementFromPoint(x, y);
    return !!hit && (hit === el || el.contains(hit) || hit.contains(el));
  }

  /** Elementele-frunză cu exact acest text (sau care încep cu el, la `prefix`). */
  leaves(text, { prefix = false } = {}) {
    const d = this.doc;
    if (!d) return [];
    const want = norm(text);
    return [...d.querySelectorAll('div,span,button,a,p,h3')].filter((e) => {
      if (e.childElementCount !== 0) return false;
      const t = norm(e.textContent);
      return prefix ? t.startsWith(want) : t === want;
    });
  }

  /** Primul (sau al n-lea) element cu textul dat care chiar poate fi atins. */
  findText(text, { index = 0, prefix = false, reachable = true } = {}) {
    const pick = (pool) => (index < 0 ? pool[pool.length + index] : pool[index]);
    const inLayout = this.leaves(text, { prefix }).filter((e) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && !this.hiddenBehind(e);
    });
    if (!reachable) return pick(inLayout);
    // Întâi ce se vede deja; altfel ce e doar derulat în afara propriei liste
    // (reveal() o derulează). Ce e acoperit de alt ecran sau de o animație
    // nu se ia: waitFor reîncearcă până se liniștește ecranul.
    const seen = inLayout.filter((e) => this.visible(e));
    if (seen.length) return pick(seen);
    return pick(inLayout.filter((e) => this.clipped(e)));
  }

  // Un element derulat în afara ecranului e „ascuns” doar dacă e sub un ecran
  // care nu se vede (alt tab/ecran din stivă). Îl derulăm și verificăm.
  hiddenBehind(el) {
    for (let a = el; a; a = a.parentElement) {
      const cs = this.win.getComputedStyle(a);
      if (cs.display === 'none' || cs.visibility === 'hidden') return true;
    }
    return false;
  }

  /** Cel mai apropiat container care se derulează pe axa dată ('y' sau 'x'). */
  scrollParent(el, axis = 'y') {
    const w = this.win;
    for (let a = el.parentElement; a && a !== this.doc.documentElement; a = a.parentElement) {
      const cs = w.getComputedStyle(a);
      const ov = axis === 'y' ? cs.overflowY : cs.overflowX;
      const more = axis === 'y' ? a.scrollHeight > a.clientHeight + 1 : a.scrollWidth > a.clientWidth + 1;
      if (/(auto|scroll)/.test(ov) && more) return a;
    }
    return null;
  }

  onActiveScreen(sc) {
    const box = sc.getBoundingClientRect();
    const x = Math.max(box.left, 0) + Math.min(box.width, this.win.innerWidth) / 2;
    const y = Math.max(box.top, 0) + Math.min(box.height, this.win.innerHeight) / 2;
    const mid = this.doc.elementFromPoint(x, y);
    return !!mid && sc.contains(mid);
  }

  /** Elementul e într-o listă derulabilă, dar în afara porțiunii ei vizibile. */
  clipped(el) {
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    for (const axis of ['x', 'y']) {
      const sc = this.scrollParent(el, axis);
      if (!sc || !this.onActiveScreen(sc)) continue;
      const box = sc.getBoundingClientRect();
      const [v, lo, hi] = axis === 'y' ? [y, box.top, box.bottom] : [x, box.left, box.right];
      if (v < lo || v > hi) return true;
      if (axis === 'y') {
        // în cutia listei, dar sub bara de taburi / antet: tot de derulat
        const hit = this.doc.elementFromPoint(x, y);
        if (hit && !sc.contains(hit)) return true;
      }
    }
    return false;
  }

  /** Derulează doar containerele care chiar se derulează, până elementul e la mijloc. */
  centre(el, smooth = false) {
    const behavior = smooth && !this.fast ? 'smooth' : 'auto';
    const sx = this.scrollParent(el, 'x');
    if (sx) {
      const box = sx.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      if (r.left < box.left || r.right > box.right) {
        sx.scrollBy({ left: r.left + r.width / 2 - (box.left + box.width / 2), behavior });
      }
    }
    const sy = this.scrollParent(el, 'y');
    if (sy) {
      const box = sy.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      const delta = r.top + r.height / 2 - (box.top + box.height / 2);
      if (Math.abs(delta) > 1) sy.scrollBy({ top: delta, behavior });
    }
  }

  async reveal(el) {
    if (!this.visible(el)) {
      this.centre(el, true);
      await this.wait(this.fast ? 30 : 420);
    }
  }

  clickTarget(el) {
    for (let t = el; t; t = t.parentElement) if (CLICKABLE(t)) return t;
    return el;
  }

  /** Butonul fără text cel mai apropiat de un text (de ex. „+” lângă produs). */
  findNear(text, { index = 0, pick = 'last' } = {}) {
    const l = this.findText(text, { index });
    if (!l) return null;
    for (let a = l.parentElement; a; a = a.parentElement) {
      const cs = [...a.querySelectorAll('*')].filter(CLICKABLE).filter((c) => !c.contains(l) && !l.contains(c));
      if (cs.length) return pick === 'first' ? cs[0] : cs[cs.length - 1];
    }
    return null;
  }

  async waitFor(fn, what, timeout = 6000) {
    const t0 = Date.now();
    for (;;) {
      this.check();
      const r = fn();
      if (r) return r;
      if (Date.now() - t0 > timeout) throw new StepFailed(what);
      await new Promise((res) => setTimeout(res, 120));
    }
  }

  // --- acțiuni ------------------------------------------------------------


  async moveTo(el) {
    const r = el.getBoundingClientRect();
    this.setFinger({ x: r.left + r.width / 2, y: r.top + r.height / 2, visible: true });
    await this.wait(520);
  }

  async press(el) {
    this.setFinger({ down: true });
    await this.wait(140);
    const target = this.clickTarget(el);
    target.click();
    this.setFinger({ down: false });
  }

  async tapEl(el, settle = 700) {
    await this.reveal(el);
    await this.moveTo(el);
    await this.press(el);
    await this.wait(settle);
  }

  async tap(text, { index = 0, prefix = false, settle = 700, timeout = 6000 } = {}) {
    const el = await this.waitFor(() => this.findText(text, { index, prefix }), `„${text}”`, timeout);
    await this.tapEl(el, settle);
  }

  async tapNear(text, { index = 0, pick = 'last', settle = 800 } = {}) {
    const el = await this.waitFor(() => this.findNear(text, { index, pick }), `butonul de lângă „${text}”`);
    await this.tapEl(el, settle);
  }

  /** Apasă textul `text` din cardul care conține `anchor` (de ex. butonul comenzii unui client). */
  /**
   * Cardul lui `anchor`: cel mai mic strămoș care conține și `card` (un text
   * care apare o dată pe card, de ex. „Total Comandă:”). În el caută `text`.
   */
  findWithin(anchor, text, { card = 'Total Comandă:' } = {}) {
    const leafIn = (root, t) => [...root.querySelectorAll('div,span,button')].find(
      (e) => e.childElementCount === 0 && norm(e.textContent) === norm(t),
    );
    // Întâi ancorele care se văd, apoi restul (de ex. un card derulat mai jos).
    const anchors = this.leaves(anchor).filter((e) => e.getBoundingClientRect().width > 0);
    anchors.sort((a, b) => Number(this.visible(b)) - Number(this.visible(a)));
    for (const a of anchors) {
      for (let p = a.parentElement; p; p = p.parentElement) {
        const marks = [...p.querySelectorAll('div,span,button')].filter(
          (e) => e.childElementCount === 0 && norm(e.textContent) === norm(card),
        ).length;
        if (!marks) continue;
        if (marks > 1) break; // am trecut de card: e lista întreagă
        const hit = leafIn(p, text);
        if (hit) return hit;
        break;
      }
    }
    return null;
  }

  /** Pasul trece doar dacă în cardul lui `anchor` apare `text`. */
  async expectWithin(anchor, text, { timeout = 6000, card } = {}) {
    await this.waitFor(() => this.findWithin(anchor, text, card ? { card } : {}), `„${text}” la „${anchor}”`, timeout);
  }

  async tapWithin(anchor, text, { settle = 800, card } = {}) {
    const el = await this.waitFor(() => this.findWithin(anchor, text, card ? { card } : {}), `„${text}” la „${anchor}”`);
    await this.tapEl(el, settle);
  }

  /** Scrie într-un câmp găsit după placeholder, literă cu literă. */
  async type(placeholder, text, { settle = 400 } = {}) {
    const field = await this.waitFor(
      () => [...this.doc.querySelectorAll('input,textarea')].find((i) => (i.placeholder || '').startsWith(placeholder)),
      `câmpul „${placeholder}”`,
    );
    await this.reveal(field);
    await this.moveTo(field);
    await this.press(field);
    field.focus();
    const proto = field.tagName === 'TEXTAREA' ? this.win.HTMLTextAreaElement.prototype : this.win.HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    let v = '';
    for (const ch of text) {
      v += ch;
      setter.call(field, v);
      field.dispatchEvent(new this.win.Event('input', { bubbles: true }));
      await this.wait(this.fast ? 0 : 45);
    }
    field.blur();
    await this.wait(settle);
  }

  /** Derulează până se vede textul (fără apăsare). */
  async scrollTo(text, { index = 0, prefix = false } = {}) {
    const el = await this.waitFor(() => this.findText(text, { index, prefix }), `„${text}”`);
    this.setFinger({ visible: false });
    this.centre(el, true);
    await this.wait(this.fast ? 20 : 700);
  }

  /** Pasul trece doar dacă textul apare pe ecran. */
  async expect(text, { prefix = false, timeout = 6000 } = {}) {
    await this.waitFor(() => this.findText(text, { prefix, reachable: false }), `„${text}” pe ecran`, timeout);
  }

  /** Textul care urmează pe ecran după eticheta dată (de ex. codul după „COD RIDICARE”). */
  async readAfter(label, { timeout = 6000 } = {}) {
    return this.waitFor(() => {
      const all = [...this.doc.querySelectorAll('div,span')].filter((e) => e.childElementCount === 0 && norm(e.textContent));
      const i = all.findIndex((e) => norm(e.textContent) === norm(label) && e.getBoundingClientRect().width > 0);
      return i >= 0 && all[i + 1] ? norm(all[i + 1].textContent) : null;
    }, `textul de după „${label}”`, timeout);
  }

  /** Pasul trece doar dacă textul NU mai e pe ecranul activ. */
  async gone(text, { timeout = 6000 } = {}) {
    await this.waitFor(() => !this.leaves(text).some((e) => this.visible(e)), `„${text}” dispărut de pe ecran`, timeout);
  }

  /** Câte elemente cu textul ăsta se văd acum. */
  count(text) {
    return this.leaves(text).filter((e) => this.visible(e)).length;
  }

  hideFinger() {
    this.setFinger({ visible: false, down: false });
  }
}
