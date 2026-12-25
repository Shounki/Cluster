'use strict';
/**
 * center.js - the app on the centre screen, laid out after iDrive 8: an icon rail, slanted tiles, orange only. Node 8.
 *
 * Six pages: Home (three tiles, each any of nine widgets), Sport gauges, My car, Media, Navigation and Theme (on / off,
 * which look, demo, what the car sends). Every control takes a tap and the iDrive controller (the kit's targets).
 * It shows the engine's values and only changes this app's own settings. There is no control here for the music or
 * CarPlay itself: no way to give them orders is known.
 */
const zlib = require('zlib');
const G = require('./kit/gauges');
const { setImage } = require('./kit/record');
const Arrows = require('./rl_arrows');
const { turnText } = require('./hud_view');
const { gearText, PSI } = require('./view');
const Accent = require('./accent');
const COVER_PX = require('./cover').SIZE;
const W = 1600, H = 520, KMH = 1.609344, X0 = 112, X1 = 1588, Y0 = 42, Y1 = 514, LEAN = 150;
const BASE = { bg: '#0b0b0b', rail: '#131211', card: '#232020', card2: '#2e2a28', brown: '#2c170f', brown2: '#3d1e11', on: '#f46a1f', off: '#8f3d12', ink: '#160a04', text: '#f6f1ea', dim: '#a49d95', track: '#3a302b', peak: '#ffb98f', note: '#3a1d10', slab: '#241712', slab2: '#1d1614', s1: '#6e2c0c', s2: '#b14612', s3: '#7d330e', s4: '#d95a18', s5: '#a03f10' };
/** The colours in use: BASE in the theme's colour (paint). */
const C = Object.assign({}, BASE);
let acc = Accent.get(''), OR = [244, 106, 31, 255];
function paint(a) {
    if (a === acc) return;
    acc = a; OR = a.rgb.map((v) => Math.round(v * 255)).concat([255]);
    Object.keys(BASE).forEach((k) => { C[k] = Accent.hex(a, BASE[k]); });
    C.ink = '#' + a.ink.slice(0, 3).map((v) => ('0' + Math.round(v * 255).toString(16)).slice(-2)).join('');
    pal = null;
}
const DIM = [120, 110, 104, 255], WH = [246, 241, 234, 255];
const PAGES = ['home', 'gauges', 'car', 'media', 'nav', 'theme'];
const WIDGETS = [['car', 'My car'], ['nav', 'Navigation'], ['media', 'Media'], ['gauges', 'Sport gauges'], ['tires', 'Tires'], ['g', 'G-meter'], ['roll', 'Roll timer'], ['trip', 'Trip'], ['temps', 'Temperatures']];
const OPENS = { car: 'car', nav: 'nav', media: 'media', gauges: 'gauges', tires: 'car', g: 'gauges', roll: 'gauges', trip: 'car', temps: 'gauges' };
const LOOKS = [['m', 'M1 / M2'], ['mmode', 'M Mode button'], ['road', 'Road'], ['sport', 'Sport'], ['track', 'Track']];
const LEVELS = { KOMFORT: 'Comfort', SPORT: 'Sport', SPORT_PLUS: 'Sport Plus', none: '--' };
const num = (v) => typeof v === 'number' && isFinite(v), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), DASH = '--';
const int = (v) => (num(v) ? String(Math.round(v)) : DASH), f1 = (v) => (num(v) ? v.toFixed(1) : DASH), degF = (c) => (num(c) ? Math.round(c * 1.8 + 32) + '\u00b0F' : DASH), F = (c) => (num(c) ? c * 1.8 + 32 : null);
const mmss = (s) => Math.floor(s / 60) + ':' + ('0' + Math.floor(s % 60)).slice(-2);
const L = (o) => Object.assign({ literal: true }, o);
const CAR_BIG = 0x62626331, CAR_SMALL = 0x62626332, COVER = 0x62626333;

/* ---- the car's pictures: composed onto their tile's colour, as the renderer's images have no transparency ---- */
let art = null, pal = null;
const shown = {};
/** The seats and the light on the paint take the colour too. */
function palette() {
    const p = Buffer.from(art.pal, 'base64');
    for (let k = 1; k < 256; k++) { const c = Accent.tint(acc, [p[k * 4] / 255, p[k * 4 + 1] / 255, p[k * 4 + 2] / 255]); for (let j = 0; j < 3; j++) p[k * 4 + j] = Math.round(c[j] * 255); }
    return p;
}
function car(id, frame, bg, half) {
    const key = frame + bg + acc.id;
    if (shown[id] === key) return;
    shown[id] = key;
    if (!art) art = require('./art_car');
    if (!pal) pal = palette();
    const ix = zlib.inflateSync(Buffer.from(art.z[frame], 'base64')), n = parseInt(bg.slice(1), 16), b = [n >> 16, (n >> 8) & 255, n & 255], lut = new Uint8Array(1024);
    for (let k = 0; k < 256; k++) { const a = k ? pal[k * 4 + 3] / 255 : 0; for (let j = 0; j < 3; j++) lut[k * 4 + j] = Math.round(pal[k * 4 + j] * a + b[j] * (1 - a)); lut[k * 4 + 3] = 255; }
    if (!half) {
        const out = new Uint8Array(art.w * art.h * 4);
        for (let i = 0; i < ix.length; i++) { const p = ix[i] * 4, o = i * 4; out[o] = lut[p]; out[o + 1] = lut[p + 1]; out[o + 2] = lut[p + 2]; out[o + 3] = 255; }
        setImage(id, art.w, art.h, out); return;
    }
    const w = 414, h = 207, k = art.w / w, out = new Uint8Array(w * h * 4);        // two thirds the size, smoothed
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const sx = Math.min(art.w - 2, x * k), sy = Math.min(art.h - 2, y * k), x0 = sx | 0, y0 = sy | 0, fx = sx - x0, fy = sy - y0, q = y0 * art.w + x0;
        const p = [ix[q] * 4, ix[q + 1] * 4, ix[q + art.w] * 4, ix[q + art.w + 1] * 4], o = (y * w + x) * 4;
        for (let j = 0; j < 3; j++) out[o + j] = (lut[p[0] + j] * (1 - fx) + lut[p[1] + j] * fx) * (1 - fy) + (lut[p[2] + j] * (1 - fx) + lut[p[3] + j] * fx) * fy;
        out[o + 3] = 255;
    }
    setImage(id, w, h, out);
}
/** A bar leaning right: x its bottom left corner, lean px over its height. */
const slant = (cv, x, y0, y1, w, lean, c) => cv.quad([[x + lean, y0], [x + w + lean, y0], [x + w, y1], [x, y1]], c);
/** Redline's arrows want a canvas; this is as much of one as they use. */
const pen = (cv) => ({ line: (a, b, c, d, w, k) => cv.line(a, b, c, d, w, k), circle: (x, y, r, k) => cv.circle(x, y, r, k), arc: (x, y, a, b, c, d, k) => cv.arc(x, y, a, b, c, d, k), fillRect: (x, y, w, h, k) => cv.fillRect(x, y, w, h, k),
    triangle: (p, k) => cv.quad([p[0], p[1], p[2], p[2]], k), text: (s, x, y, z, k, o) => cv.text(s, x, y, z, k, L(o)), textWidth: (s, z, o) => cv.textWidth(s, z, L(o)) });

/** Icons in a 48 px box around cx, cy. */
const ICON = {
    home(cv, x, y, c) { [[-1, -1], [0, -1], [-1, 0], [0, 0]].forEach((q) => cv.fillRect(x + q[0] * 22 + 2, y + q[1] * 22 + 2, 18, 18, c)); },
    gauges(cv, x, y, c) { cv.arc(x, y + 5, 20, 24, -115, 115, c); cv.line(x, y + 8, x + 9, y - 6, 4, c); },
    car(cv, x, y, c, bg) { cv.quad([[x - 13, y - 14], [x + 10, y - 14], [x + 18, y], [x - 18, y]], c); cv.roundRect(x - 24, y - 2, 48, 14, 4, c); [-13, 13].forEach((q) => { cv.circle(x + q, y + 12, 8, bg); cv.circle(x + q, y + 12, 5.5, c); }); },
    media(cv, x, y, c) { cv.circle(x - 11, y + 14, 7, c); cv.circle(x + 12, y + 9, 7, c); cv.fillRect(x - 7, y - 16, 4, 30, c); cv.fillRect(x + 16, y - 21, 4, 30, c); cv.quad([[x - 7, y - 16], [x + 20, y - 21], [x + 20, y - 13], [x - 7, y - 8]], c); },
    nav(cv, x, y, c) { cv.quad([[x, y - 22], [x + 16, y + 20], [x, y + 11], [x, y - 22]], c); cv.quad([[x, y - 22], [x, y + 11], [x - 16, y + 20], [x, y - 22]], c); },
    theme(cv, x, y, c) { [-12, 0, 12].forEach((q, k) => { cv.fillRect(x - 21, y + q - 2, 42, 4, c); cv.circle(x + [8, -9, 3][k], y + q, 6, c); }); },
    tires(cv, x, y, c) { cv.arc(x, y, 13, 23, 0, 360, c); cv.circle(x, y, 4, c); },
    g(cv, x, y, c) { cv.arc(x, y, 19, 22, 0, 360, c); cv.line(x - 20, y, x + 20, y, 2, c); cv.line(x, y - 20, x, y + 20, 2, c); cv.circle(x + 7, y - 7, 5, c); },
    roll(cv, x, y, c) { cv.arc(x, y + 3, 17, 21, 0, 360, c); cv.fillRect(x - 6, y - 25, 12, 5, c); cv.line(x, y + 3, x, y - 7, 4, c); },
    trip(cv, x, y, c) { cv.line(x - 8, y - 20, x - 18, y + 20, 4, c); cv.line(x + 8, y - 20, x + 18, y + 20, 4, c);[-16, -2, 12].forEach((q) => cv.fillRect(x - 2, y + q, 4, 8, c)); },
    temps(cv, x, y, c) { cv.roundRect(x - 6, y - 22, 12, 32, 6, c); cv.circle(x, y + 13, 10, c); [-14, -6, 2].forEach((q) => cv.fillRect(x + 11, y + q, 9, 3, c)); },
};

class Center {
    constructor(ctx, eng) { this.ctx = ctx; this.eng = eng; this.page = 'home'; this.pick = null; this.note = ''; this.noteAt = 0; this.frame = 0; this.spin = false; this.n = 0; this.wrap = eng ? eng.guard.guard : (n, f) => f; }
    start() {
        this.loop = this.ctx.loop('MAIN', 15, () => this.wrap('page', () => this.draw())());
        this.kick = () => { this.n = 0; if (this.loop && this.loop.kick) this.loop.kick(); };
        if (this.eng) this.eng.on('status', () => { if (this.page === 'theme') this.kick(); });
        if (this.ctx.settings.onChange) this.ctx.settings.onChange(this.kick);
    }
    go(p) { this.page = p; this.pick = null; this.spin = false; }
    get(k) { return this.ctx.settings.get(k); }
    say(s) { if (s) { this.note = s; this.noteAt = Date.now(); } }
    press(cv, x, y, w, h, key, run, r) { cv.target(x, y, w, h, () => { this.wrap('button ' + key, run)(); this.kick(); }, key, r === undefined ? 10 : r); }
    button(cv, x, y, w, h, s, on, key, run) { cv.roundRect(x, y, w, h, 10, on ? C.on : C.card); cv.text(s, x + w / 2, y + h / 2 + 8, 22, on ? C.ink : C.text, L({ align: 'center', font: on ? 'bold' : 'label' })); this.press(cv, x, y, w, h, key, run); }

    draw() {
        const d = this.ctx.display;
        if (d && d.sheet && d.canSheet && d.canSheet()) return null;     // the kit's settings list is over the page
        // the moving pages 15 times a second, the others 4
        const live = this.page === 'gauges' || this.spin || (this.page === 'home' && !this.pick);
        if (this.n++ % (live ? 1 : 4)) return null;
        if (this.spin) this.frame = (this.frame + 1) % 36;
        paint(Accent.get(this.get('color')));
        const cv = this.ctx.canvas(W, H), e = this.eng, wants = this.page === 'gauges' || this.page === 'car' || (this.page === 'home' && [1, 2, 3].some((k) => ['gauges', 'temps'].indexOf(this.get('tile' + k)) >= 0));
        const i = e ? e.glance(wants) : null, st = e ? e.status() : null;
        cv.clear(C.bg);
        G.frame(cv, this.ctx.theme(), [], -1, [{ text: st && st.showing ? st.look.toUpperCase() : 'BMW CLUSTER', color: st && st.showing ? C.on : C.dim }]);
        this.rail(cv);
        if (this.page === 'theme' || !i) this.themePage(cv, st); else if (this.pick) this.picker(cv); else this[this.page + 'Page'](cv, i);
        if (this.note && Date.now() - this.noteAt < 4000) { cv.roundRect(560, 444, 600, 48, 24, C.note); cv.text(this.note, 860, 475, 20, C.text, L({ align: 'center' })); }
        return this.ctx.ui.image('MAIN_GFX', cv);
    }
    rail(cv) {
        cv.fillRect(12, 38, 92, 482, C.rail);
        PAGES.forEach((p, k) => {
            const y = 38 + k * 80.3, on = p === this.page;
            if (on) cv.fillRect(12, y, 92, 80.3, C.on);
            ICON[p](cv, 58, y + 40, on ? C.ink : C.text, on ? C.on : C.rail);
            this.press(cv, 12, y, 92, 80, 'rail ' + p, () => this.go(p), 0);
        });
    }

    /* ---- Home ---- */
    homePage(cv, i) {
        const edge = [X0, 610, 1070, X1], at = (k, y) => (k === 0 || k === 3 ? edge[k] : edge[k] + LEAN * (0.5 - (y - Y0) / (Y1 - Y0)));
        [1, 2, 3].forEach((n, k) => {
            const w = this.get('tile' + n) || ['car', 'nav', 'media'][k], bg = k === 0 ? C.brown : k === 1 ? '#191716' : C.card;
            cv.quad([[at(k, Y0), Y0], [at(k + 1, Y0), Y0], [at(k + 1, Y1), Y1], [at(k, Y1), Y1]], bg);
            const box = { bg, l: (y) => at(k, y) + (k ? 44 : 28), r: (y) => at(k + 1, y) - 28, cx: (y) => (at(k, y) + at(k + 1, y)) / 2 + (k ? 8 : 0) };
            this.press(cv, edge[k] + (k ? 80 : 0), Y0, edge[k + 1] - edge[k] - (k ? 80 : 0) - (k < 2 ? 80 : 0), 370, 'tile' + n, () => this.go(OPENS[w]), 0);
            this['w_' + w](cv, i, box);
            const x = box.l(486), name = WIDGETS.find((q) => q[0] === w)[1].toUpperCase();
            cv.text(name, x + 22, 446, 30, C.text, L({ font: 'bold' }));
            cv.text(this.sub(w, i), x + 6, 480, 21, C.dim, L());
            const bx = at(k + 1, 486) - (k === 2 ? 66 : 74);
            [0, 1, 2].forEach((q) => cv.circle(bx + 14 + q * 13, 474, 4, C.dim));
            this.press(cv, bx - 14, 440, 72, 66, 'change' + n, () => { this.pick = n; }, 10);
        });
        [1, 2].forEach((k) => { const a = at(k, Y0), b = at(k, Y1); cv.quad([[a - 8, Y0], [a + 5, Y0], [b + 5, Y1], [b - 8, Y1]], C.on); cv.quad([[a + 12, Y0], [a + 18, Y0], [b + 18, Y1], [b + 12, Y1]], C.off); });
    }
    sub(w, i) {
        const t = i.t, n = i.nav.show ? turnText(i.nav.show) : null;
        switch (w) {
            case 'car': return 'Coolant ' + degF(t.coolant) + ' \u00b7 Range ' + (num(t.rangeKm) ? Math.round(t.rangeKm / KMH) + ' mi' : DASH);
            case 'nav': return n ? n.road || 'Route running' : 'No route running';
            case 'media': return i.media && i.media.title ? i.media.artist || '' : 'Nothing playing';
            case 'gauges': return 'Coolant ' + degF(t.coolant);
            case 'tires': return 'psi';
            case 'g': return 'Peak ' + (num(i.gPeak) ? i.gPeak.toFixed(2) : DASH) + ' g';
            case 'roll': return 'Best ' + (num(i.roll.a.best) ? i.roll.a.best.toFixed(2) + ' s' : DASH);
            case 'trip': return 'Since start';
            default: return 'Outside ' + degF(t.outside);
        }
    }
    w_car(cv, i, b) { car(CAR_SMALL, 6, b.bg, true); const w = 430; cv.image(CAR_SMALL, b.cx(200) - w / 2 - 6, 96, w, w / 2); }
    w_nav(cv, i, b) {
        const m = i.nav.show;
        if (!m) { ICON.nav(cv, b.cx(230), 220, C.track); return; }
        Arrows.drawArrow(pen(cv), m, b.cx(180), 185, 2, OR, DIM);
        cv.text(turnText(m).dist, b.cx(340), 340, 50, C.text, L({ font: 'bold', align: 'center' }));
    }
    /** The song's cover at x, y; false when there is none. */
    cover(cv, i, x, y, s) {
        const c = this.eng && this.eng.cover;
        if (!i.cover || !c || !c.img) return false;
        if (shown[COVER] !== c.id) { shown[COVER] = c.id; setImage(COVER, COVER_PX, COVER_PX, new Uint8Array(c.img)); }
        cv.image(COVER, x, y, s, s);
        return true;
    }
    stripes(cv, x, y0, y1, w) { const h = y1 - y0, l = h * 0.32; [[0, C.s1], [0.2, C.s2], [0.4, C.s3], [0.58, C.s4], [0.8, C.s5]].forEach((q, k, a) => slant(cv, x + q[0] * w, y0, y1, ((a[k + 1] ? a[k + 1][0] : 1) - q[0]) * w, l, q[1])); }
    w_media(cv, i, b) {
        const m = i.media, x = b.l(330) - 10;
        if (!this.cover(cv, i, b.cx(150) - 92, 64, 190)) this.stripes(cv, b.cx(150) - 100, 76, 236, 150);
        if (!m || !m.title) return;
        cv.text(this.fit(cv, m.title, 32, b.r(300) - x - 12), x + 12, 300, 32, C.text, L({ font: 'bold' }));
        cv.text(this.fit(cv, m.artist || '', 23, b.r(334) - x), x, 334, 23, C.dim, L());
        if (m.total > 0) { const w = b.r(370) - x - 20; cv.fillRect(x, 362, w, 6, C.track); cv.fillRect(x, 362, w * clamp(m.elapsed / m.total, 0, 1), 6, C.on); }
    }
    fit(cv, s, z, w) { s = String(s); if (cv.textWidth(s, z, L()) <= w) return s; while (s.length > 1 && cv.textWidth(s + '\u2026', z, L()) > w) s = s.slice(0, -1); return s.trim() + '\u2026'; }
    w_gauges(cv, i, b) {
        const p = i.power || {}, q = [['HP', p.hp, 800, int(p.hp)], ['TQ', p.tq, 800, int(p.tq)], ['PSI', i.boost.actual, PSI, f1(i.boost.actual)]];
        q.forEach((v, k) => { const x = b.l(350) + 10 + k * 104; slant(cv, x, 96, 330, 52, 74, C.track); const f = num(v[1]) ? clamp(v[1] / v[2], 0, 1) : 0, y = 330 - 234 * f; if (f > 0) slant(cv, x, y, 330, 52, 74 * f, C.on); [0.25, 0.5, 0.75].forEach((z) => slant(cv, x + 74 * z, 328.5 - 234 * z, 331.5 - 234 * z, 52, 1, f >= z ? C.ink : C.peak)); slant(cv, x + 74 * f - 4, y - 3, y + 3, 60, 1, C.text); cv.text(v[3], x + 10, 366, 27, C.text, L({ font: 'bold', align: 'center' })); cv.text(v[0], x + 6, 392, 18, C.dim, L({ align: 'center' })); });
    }
    w_tires(cv, i, b) {
        const p = i.t.tyreP || {}, x = b.cx(220), y = 120;
        cv.roundRect(x - 42, y - 20, 84, 230, 30, '#3a3633'); cv.roundRect(x - 29, y + 30, 58, 30, 8, '#111'); cv.roundRect(x - 27, y + 160, 54, 22, 8, '#111');
        [['FL', -1, 30], ['FR', 1, 30], ['RL', -1, 172], ['RR', 1, 172]].forEach((q) => { cv.roundRect(x + q[1] * 46 - 6, y + q[2] - 20, 12, 44, 4, C.on); cv.text(num(p[q[0]]) ? String(Math.round(p[q[0]] * 14.5038)) : DASH, x + q[1] * 72, y + q[2] + 16, 42, C.text, L({ font: 'bold', align: q[1] < 0 ? 'right' : 'left' })); });
    }
    w_g(cv, i, b) { this.ring(cv, i, b.cx(220), 215, 125); }
    ring(cv, i, x, y, r) {
        const a = i.t.gLat, c = i.t.gLong, g = num(a) && num(c) ? Math.sqrt(a * a + c * c) : null, q = g > 1.2 ? 1.2 / g : 1;
        [1, 0.66, 0.33].forEach((k) => cv.arc(x, y, r * k - 1.5, r * k + 1, 0, 360, '#5d534c'));
        cv.line(x - r, y, x + r, y, 1.5, '#5d534c'); cv.line(x, y - r, x, y + r, 1.5, '#5d534c');
        if (g !== null) cv.circle(x + a * q / 1.2 * r, y - c * q / 1.2 * r, 13, C.on);
        cv.text(g === null ? DASH : g.toFixed(2) + ' g', x + r + 4, y + r + 8, 30, C.text, L({ font: 'bold', align: 'right' }));
    }
    w_roll(cv, i, b) {
        const a = i.roll.a, q = i.roll.b, x = b.l(250);
        cv.text('60\u2013130 mph', x + 24, 130, 24, C.dim, L()); cv.text(num(a.s) ? a.s.toFixed(2) : '0.00', x + 6, 218, 88, a.state === 'run' || num(a.s) ? C.text : C.dim, L({ font: 'bold' }));
        cv.text('100\u2013150 mph', x - 14, 290, 24, C.dim, L()); cv.text(q.state !== 'armed' && num(q.s) ? q.s.toFixed(2) + ' s' : 'armed', x - 26, 338, 40, C.on, L({ font: 'bold' }));
    }
    w_trip(cv, i, b) {
        const t = i.t;
        [[num(t.tripKm) ? (t.tripKm / KMH).toFixed(1) : DASH, 'mi'], [num(t.avgSpeed) ? int(t.avgSpeed / KMH) : DASH, 'mph average'], [num(t.consumption) && t.consumption > 0 ? (235.2146 / t.consumption).toFixed(1) : DASH, 'mpg']].forEach((q, k) => { const y = 140 + k * 90, w = cv.text(q[0], b.l(y), y, 58, C.text, L({ font: 'bold' })); cv.text(q[1], b.l(y) + w + 12, y, 24, C.dim, L()); });
    }
    w_temps(cv, i, b) { [['Coolant', i.t.coolant], ['Oil', i.t.oil], ['Intake', i.boost.iat]].forEach((q, k) => { const y = 140 + k * 90; cv.text(q[0], b.l(y), y - 2, 26, C.dim, L()); cv.text(degF(q[1]), b.r(y), y, 50, C.text, L({ font: 'bold', align: 'right' })); }); }

    picker(cv) {
        cv.text('CHOOSE A WIDGET FOR TILE ' + this.pick, 128, 76, 26, C.dim, L());
        this.button(cv, 1428, 46, 150, 44, 'Cancel', false, 'cancel', () => { this.pick = null; });
        const now = this.get('tile' + this.pick);
        WIDGETS.forEach((q, k) => {
            const y = 104 + Math.floor(k / 3) * 137, x = 128 + (2 - Math.floor(k / 3)) * 44 + (k % 3) * 462, on = q[0] === now, w = 446;
            slant(cv, x, y, y + 125, w - 44, 44, on ? C.on : C.card);
            ICON[q[0]](cv, x + 84, y + 62, on ? C.ink : C.text, on ? C.on : C.card);
            cv.text(q[1], x + 132, y + 72, 28, on ? C.ink : C.text, L({ font: 'bold' }));
            this.press(cv, x + 20, y, w - 44, 125, 'pick ' + q[0], () => { this.ctx.settings.set('tile' + this.pick, q[0]); this.pick = null; }, 0);
        });
    }

    /* ---- Sport gauges ---- */
    gaugesPage(cv, i) {
        const t = i.t, p = i.power || {}, b = i.boost, top = Math.max(p.peakHp || 0, p.peakTq || 0) > 790 ? 1200 : 800;
        const list = [['Torque', 'lb-ft', p.tq, 0, top, int(p.tq), p.peakTq], ['Power', 'hp', p.hp, 0, top, int(p.hp), p.peakHp], ['Boost', 'psi', b.actual, 0, PSI, f1(b.actual), b.target], ['Oil', '\u00b0F', F(t.oil), 120, 300, int(F(t.oil))], ['Coolant', '\u00b0F', F(t.coolant), 120, 300, int(F(t.coolant))]];
        list.forEach((g, k) => {
            const x = 122 + k * 262, lean = 140, y0 = 82, y1 = 366, f = num(g[2]) ? clamp((g[2] - g[3]) / (g[4] - g[3]), 0, 1) : 0, bl = 92, bx = x + 82, yv = y1 - (y1 - y0) * f;
            slant(cv, x, Y0, Y1, 250, 150, k % 2 ? C.slab2 : C.slab);
            slant(cv, bx, y0, y1, 82, bl, C.track);
            if (f > 0) slant(cv, bx, yv, y1, 82, bl * f, C.on);
            // quarters: a notch each, the number beside it
            [0.25, 0.5, 0.75].forEach((q) => { const y = y1 - (y1 - y0) * q; slant(cv, bx + bl * q, y - 1.5, y + 1.5, 82, 1, f >= q ? C.ink : C.peak); cv.text(int(g[3] + (g[4] - g[3]) * q), bx + bl * q - 8, y + 6, 17, C.dim, L({ align: 'right' })); });
            if (num(g[6])) { const m = clamp((g[6] - g[3]) / (g[4] - g[3]), 0, 1), y = y1 - (y1 - y0) * m; slant(cv, bx + bl * m - 6, y - 2, y + 2, 94, 1, C.peak); cv.text((k === 2 ? 'cmd ' + f1(g[6]) : 'peak ' + int(g[6])), bx + bl * m + 94, clamp(y + 7, 90, 360), 18, C.peak, L()); }
            if (num(g[2])) slant(cv, bx + bl * f - 5, yv - 4, yv + 4, 92, 2, C.text);
            cv.text(g[5], x + 122, 432, 56, C.text, L({ font: 'bold', align: 'center' }));
            cv.text(g[0] + ' \u00b7 ' + g[1], x + 104, 468, 22, C.dim, L({ align: 'center' }));
        });
        cv.text('IAT ' + degF(b.iat), 1578, 500, 24, C.text, L({ align: 'right', font: 'bold' }));
    }

    /* ---- My car ---- */
    carPage(cv, i) {
        const t = i.t, bg = C.brown, p = t.tyreP || {}, k = t.tyreT || {}, e = this.eng, m = i.m;
        cv.quad([[X0, Y0], [1060, Y0], [900, Y1], [X0, Y1]], bg);
        cv.quad([[1064, Y0], [1077, Y0], [917, Y1], [904, Y1]], C.on); cv.quad([[1084, Y0], [1090, Y0], [930, Y1], [924, Y1]], C.off);
        const s = cv.textScale > 1 ? cv.textScale : 1.16, w = 620 / s * 1.0, h = w / 2;
        car(CAR_BIG, this.frame, bg, false);
        cv.image(CAR_BIG, 536 - w / 2, 124, w, h);
        [['Front L', 'FL', 132, 84], ['Front R', 'FR', 850, 84], ['Rear L', 'RL', 132, 440], ['Rear R', 'RR', 736, 440]].forEach((q) => {
            cv.text(q[0], q[2], q[3] - 6, 18, C.dim, L());
            const a = cv.text(num(p[q[1]]) ? String(Math.round(p[q[1]] * 14.5038)) : DASH, q[2], q[3] + 38, 42, C.text, L({ font: 'bold' }));
            cv.text('psi' + (num(k[q[1]]) ? ' \u00b7 ' + degF(k[q[1]]) : ''), q[2] + a + 8, q[3] + 38, 19, C.dim, L());
        });
        // turning it: ten degrees a tap, or round and round
        const turn = (d) => () => { this.spin = false; this.frame = (this.frame + d + 36) % 36; };
        [['\u2039', turn(-1), 'left'], [this.spin ? 'Stop' : 'Spin', () => { this.spin = !this.spin; }, 'spin'], ['\u203a', turn(1), 'right']].forEach((q, n) => {
            const x = 410 + [0, 66, 156][n], w2 = [58, 82, 58][n];
            cv.roundRect(x, 450, w2, 50, 25, C.brown2);
            if (n === 1) cv.text(q[0], x + 41, 482, 20, C.text, L({ align: 'center' })); else { const o = n ? -5 : 5; cv.line(x + 29 - o, 475, x + 29 + o, 465, 4, C.text); cv.line(x + 29 - o, 475, x + 29 + o, 485, 4, C.text); if (n) { /* the same arrow, the other way */ } }
            this.press(cv, x, 450, w2, 50, 'car ' + q[2], q[1], 25);
        });
        cv.text('M SETUPS', 1112, 74, 24, C.dim, L());
        [1, 2].forEach((n, r) => {
            const y = 92 + r * 146, x = 1104 - r * 48, on = m === n, S = (q) => LEVELS[this.get('m' + n + q)] || DASH;
            slant(cv, x - 44, y, y + 134, 470, 44, on ? C.card2 : C.card); slant(cv, x - 44, y, y + 134, 10, 44, on ? C.on : '#57504b');
            cv.text('M' + n, x + 22, y + 44, 36, C.text, L({ font: 'bold' })); cv.text('Cluster: ' + (n === 1 ? 'SPORT' : 'TRACK'), x + 88, y + 42, 22, C.text, L());
            if (on) cv.text('ACTIVE', x + 418, y + 40, 20, C.on, L({ font: 'bold', align: 'right' }));
            cv.text('Chassis ' + S('chassis') + ' \u00b7 Steering ' + S('steering'), x + 8, y + 82, 20, C.dim, L());
            cv.text('Brakes ' + S('brakes') + (on && i.levels.engine ? ' \u00b7 Engine ' + ['', 'Comfort', 'Sport', 'Sport Plus'][i.levels.engine] : ''), x - 2, y + 112, 20, C.dim, L());
        });
        [['Coolant', t.coolant], ['Oil', t.oil], ['Intake', i.boost.iat]].forEach((q, n) => { const x = 984 + n * 200; cv.text(q[0], x, 416, 21, C.dim, L()); cv.text(degF(q[1]), x, 464, 42, C.text, L({ font: 'bold' })); });
    }

    /* ---- Media, Navigation ---- */
    mediaPage(cv, i) {
        const m = i.media;
        slant(cv, X0, Y0, Y1, 1326, 150, C.card);
        if (!this.cover(cv, i, 268, 108, 320)) this.stripes(cv, 190, 110, 430, 290);
        if (!m || !m.title) { cv.text('Nothing playing', 660, 270, 44, C.dim, L()); return; }
        cv.text(this.fit(cv, m.title, 58, 800), 660, 220, 58, C.text, L({ font: 'bold' })); cv.text(this.fit(cv, m.artist || '', 34, 800), 646, 276, 34, C.dim, L());
        if (m.total > 0) { cv.fillRect(630, 340, 760, 9, C.track); cv.fillRect(630, 340, 760 * clamp(m.elapsed / m.total, 0, 1), 9, C.on); cv.text(mmss(m.elapsed), 630, 384, 24, C.dim, L()); cv.text(mmss(m.total), 1390, 384, 24, C.dim, L({ align: 'right' })); }
        cv.text('Play and skip: steering wheel or CarPlay', 610, 446, 21, C.dim, L());
    }
    navPage(cv, i) {
        const m = i.nav.show;
        slant(cv, X0, Y0, Y1, 1326, 150, '#191716');
        if (!m) { ICON.nav(cv, 380, 260, C.track); cv.text(i.nav.routing ? 'Waiting for the next turn' : 'No route running', 480, 262, 40, C.text, L({ font: 'bold' })); cv.text('Start one in Apple Maps or BMW navigation: the next turn shows here and on the HUD', 470, 306, 23, C.dim, L()); return; }
        const w = turnText(m);
        Arrows.drawArrow(pen(cv), m, 400, 270, 3.6, OR, DIM);
        cv.text(w.dist, 640, 220, 96, C.text, L({ font: 'bold' })); cv.text(this.fit(cv, w.road, 42, 780), 620, 286, 42, C.dim, L());
        if (m.lanes) Arrows.drawLanes(Object.assign(pen(cv), { line: (a, b, c, d, z, k) => cv.line(600 + (a - 600) * 2.2, 390 + (b - 390) * 2.2, 600 + (c - 600) * 2.2, 390 + (d - 390) * 2.2, z * 2.2, k), circle: (x, y, r, k) => cv.circle(600 + (x - 600) * 2.2, 390 + (y - 390) * 2.2, r * 2.2, k), triangle: (p, k) => { const q = p.map((v) => [600 + (v[0] - 600) * 2.2, 390 + (v[1] - 390) * 2.2]); cv.quad([q[0], q[1], q[2], q[2]], k); } }), m.lanes, 604, 390, 24, WH, DIM);
    }

    /* ---- the theme's own switches ---- */
    themePage(cv, st) {
        const e = this.eng, on = this.get('enabled') !== false, set = (k, v) => this.ctx.settings.set(k, v), hud = this.get('hud') !== false;
        this.button(cv, 128, 52, 290, 76, on ? 'Cluster is ON' : 'Cluster is OFF', on, 'on', () => set('enabled', !on));
        this.button(cv, 430, 52, 230, 76, hud ? 'HUD is ON' : 'HUD is OFF', hud && on, 'hud', () => set('hud', !hud));
        cv.text(st ? st.reason + (st.detail ? ': ' + st.detail : '') : 'Not started: see the log', 684, 84, 22, C.text, L());
        cv.text('Off brings BMW\'s own display back at once.', 684, 115, 18, C.dim, L());
        cv.text('Look', 128, 164, 18, C.dim, L());
        LOOKS.forEach((l, k) => this.button(cv, 128 + k * 206, 176, 196, 58, l[1], (this.get('look') || 'm') === l[0], 'look' + l[0], () => set('look', l[0])));
        cv.text('Color', 128, 258, 18, C.dim, L());
        const now = Accent.get(this.get('color')).id;
        Accent.LIST.forEach((a, k) => {
            const x = 128 + k * 182, sel = a.id === now, c = '#' + a.rgb.map((v) => ('0' + Math.round(v * 255).toString(16)).slice(-2)).join('');
            cv.roundRect(x, 268, 174, 54, 10, sel ? C.text : C.card); if (sel) cv.roundRect(x + 3, 271, 168, 48, 8, C.card);
            cv.roundRect(x + 11, 281, 28, 28, 6, c); cv.text(a.name, x + 47, 301, 17, C.text, L({ font: sel ? 'bold' : 'label' }));
            this.press(cv, x, 268, 174, 54, 'color ' + a.id, () => set('color', a.id));
        });
        if (!e || !st) return;
        this.button(cv, 1186, 176, 190, 58, st.demo ? 'Stop demo' : 'Play demo', st.demo, 'demo', () => (st.demo ? e.stopDemo() : this.say(e.startDemo())));
        this.button(cv, 1388, 176, 190, 58, 'Test grid', st.test, 'test', () => this.say(e.testPattern(!st.test)));
// the lines: the M signal over the whole width, the rest in two columns
        st.lines.forEach((l, k) => { const wide = k < 3, q = k - 3, x = wide || q % 2 === 0 ? 128 : 860, y = 356 + (wide ? k : 3 + (q >> 1)) * 24; cv.text(l[0], x, y, 17, C.dim, L()); cv.text(this.fit(cv, l[1], 17, wide ? 1280 : 560), x + 150, y, 17, C.text, L()); });
    }
}
module.exports = { Center, WIDGETS, PAGES };
