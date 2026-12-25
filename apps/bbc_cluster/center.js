'use strict';
/**
 * center.js - the app on the centre screen, laid out after iDrive 8: an icon rail, slanted tiles, orange only. Node 8.
 *
 * Six pages: Home (a row of up to twelve slanted widgets: pull it sideways, tap to open, dots to swap, move or remove), Sport gauges, My car, Media, Navigation and Theme (on / off,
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
    if (a.red) C.off = a.red;          // Blue / Red: the second line of each pair
    C.on2 = a.red || C.on;
    C.ink = '#' + a.ink.slice(0, 3).map((v) => ('0' + Math.round(v * 255).toString(16)).slice(-2)).join('');
    pal = null;
}
const DIM = [120, 110, 104, 255], WH = [246, 241, 234, 255];
const PAGES = ['home', 'gauges', 'car', 'media', 'nav', 'theme'];
const WIDGETS = [['car', 'My car'], ['nav', 'Navigation'], ['media', 'Media'], ['gauges', 'Sport gauges'], ['tires', 'Tires'], ['g', 'G-meter'], ['roll', 'Roll timer'], ['trip', 'Trip'], ['temps', 'Temperatures'], ['clock', 'Clock and date'], ['outside', 'Outside and range'], ['setup', 'M setup']];
/** The home row: a tile's width, the step from one to the next, and how many there can be. */
const TW = 424, STEP = 446, SLOTS = 12, HX = 120, CLIP = [108, 1590], TILE = ['car', 'nav', 'media', 'setup', 'gauges', 'tires', 'temps', 'clock'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const OPENS = { car: 'car', nav: 'nav', media: 'media', gauges: 'gauges', tires: 'car', g: 'gauges', roll: 'gauges', trip: 'car', temps: 'gauges', clock: 'theme', outside: 'car', setup: 'car' };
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
/** The part of a shape between x = CLIP[0] and CLIP[1]: nothing of the row reaches past the page. */
function clip(p) {
    [[CLIP[0], 1], [CLIP[1], -1]].forEach((e) => {
        const o = [], inn = (q) => (q[0] - e[0]) * e[1] >= 0;
        p.forEach((q, k) => { const n = p[(k + 1) % p.length], a = inn(q), b = inn(n); if (a) o.push(q); if (a !== b) o.push([e[0], q[1] + (n[1] - q[1]) * (e[0] - q[0]) / (n[0] - q[0])]); });
        p = o;
    });
    return p;
}
/** A convex shape of any number of corners, from the four-cornered ones the renderer has. */
const fill = (cv, p, c) => { for (let k = 1; k + 1 < p.length; k += 2) cv.quad([p[0], p[k], p[k + 1], p[k + 2] || p[k + 1]], c); };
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
    clock(cv, x, y, c) { cv.arc(x, y, 18, 22, 0, 360, c); cv.line(x, y, x, y - 13, 4, c); cv.line(x, y, x + 10, y + 5, 4, c); },
    outside(cv, x, y, c) { cv.circle(x, y, 10, c); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; cv.line(x + Math.cos(a) * 15, y + Math.sin(a) * 15, x + Math.cos(a) * 22, y + Math.sin(a) * 22, 4, c); } },
    setup(cv, x, y, c) { [16, 26, 36].forEach((h, k) => cv.quad([[x - 20 + k * 15, y + 18 - h], [x - 9 + k * 15, y + 18 - h], [x - 12 + k * 15, y + 18], [x - 23 + k * 15, y + 18]], c)); },
    temps(cv, x, y, c) { cv.roundRect(x - 6, y - 22, 12, 32, 6, c); cv.circle(x, y + 13, 10, c); [-14, -6, 2].forEach((q) => cv.fillRect(x + 11, y + q, 9, 3, c)); },
};

class Center {
    constructor(ctx, eng) { this.ctx = ctx; this.eng = eng; this.page = 'home'; this.pick = null; this.note = ''; this.noteAt = 0; this.frame = 0; this.spin = false; this.n = 0; this.sx = 0; this.sTo = 0; this.sAt = 0; this.hot = 0; this.wrap = eng ? eng.guard.guard : (n, f) => f; }
    start() {
        this.loop = this.ctx.loop('MAIN', 15, () => this.wrap('page', () => this.draw())());
        this.kick = () => { this.n = 0; if (this.loop && this.loop.kick) this.loop.kick(); };
        const d = this.ctx.display;
        // the wheel menu needs the renderer's word that the car's own list can be held shut; the bench brings its own
        if (this.eng && !this.eng.wheel && d && d.wheel) this.eng.wheel = { hold: (on) => d.wheel(on), available: () => d.wheelAvailable() };
        if (this.ctx.onScroll) this.ctx.onScroll((v, how) => this.pull(v, how));
        if (this.eng) this.eng.on('status', () => { if (this.page === 'theme') this.kick(); });
        if (this.ctx.settings.onChange) this.ctx.settings.onChange(this.kick);
    }
    go(p) { this.page = p; this.pick = null; this.spin = false; }
    slots() { const a = []; for (let n = 1; n <= SLOTS; n++) { const w = this.get('tile' + n) || TILE[n - 1] || 'none'; if (WIDGETS.some((q) => q[0] === w)) a.push({ n, w }); } return a; }
    far() { return Math.max(0, (this.slots().length + (this.slots().length < SLOTS ? 1 : 0) - 3) * STEP); }
    /** The row pulled by a finger (px) or turned by the controller ('step': tiles). False at its end. */
    pull(v, how) {
        if (this.page !== 'home' || this.pick) return false;
        const max = this.far(), step = how === 'step', to = clamp(step ? (Math.round(this.sTo / STEP) + (v > 0 ? 1 : -1)) * STEP : this.sTo + v, 0, max), moved = to !== this.sTo;
        this.sTo = to; if (!step) { this.sx = to; this.sAt = Date.now(); }
        if (moved && this.kick) this.kick();
        return moved;
    }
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
        const cv = this.ctx.canvas(W, H), e = this.eng, wants = this.page === 'gauges' || this.page === 'car' || (this.page === 'home' && this.slots().some((q, k) => ['gauges', 'temps'].indexOf(q.w) >= 0 && Math.abs(k * STEP - this.sx - STEP) < 1.6 * STEP));
        const i = e ? e.glance(wants) : null, st = e ? e.status() : null;
        cv.clear(C.bg);
        G.frame(cv, this.ctx.theme(), [], -1, [{ text: st && st.showing ? st.look.toUpperCase() : 'BMW CLUSTER', color: st && st.showing ? C.on : C.dim }]);
        // the home row slides sideways, for a finger and for the controller's knob
        const row = this.page === 'home' && !this.pick && !!i; if (d) d.scrollX = row; cv.scroll = row;
        if (!row) this.rail(cv);
        if (this.page === 'theme' || !i) this.themePage(cv, st); else if (this.pick) this.picker(cv); else this[this.page + 'Page'](cv, i);
        if (row) this.rail(cv);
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
        const S = this.slots(), n = S.length, max = this.far();
        this.sTo = clamp(this.sTo, 0, max);
        if (Date.now() - this.sAt > 220) { this.sTo = clamp(Math.round(this.sTo / STEP) * STEP, 0, max); this.sx += (this.sTo - this.sx) * 0.45; if (Math.abs(this.sTo - this.sx) < 2) this.sx = this.sTo; }
        const still = this.sx === this.sTo, all = n < SLOTS ? S.concat([{ n: 0, w: '+' }]) : S;
        const mix = (a, b, f) => { const p = parseInt(a.slice(1), 16), q = parseInt(b.slice(1), 16); return '#' + [16, 8, 0].map((z) => ('0' + Math.round(((p >> z) & 255) * (1 - f) + ((q >> z) & 255) * f).toString(16)).slice(-2)).join(''); };
        all.forEach((q, k) => {
            const x = HX + k * STEP - this.sx;
            if (x > CLIP[1] || x + TW + LEAN < CLIP[0]) return;
            const at = (y) => x + LEAN * (Y1 - y) / (Y1 - Y0), hot = q.w !== '+' && q.n === (this.hot || S[0].n), bg = mix(C.brown, C.on, hot ? 0.34 : 0.1);
            const p = clip([[at(Y0), Y0], [at(Y0) + TW, Y0], [at(Y1) + TW, Y1], [at(Y1), Y1]]);
            if (p.length > 2) fill(cv, p, bg);
            // a lighter band on the slant, and a bright edge: wide on the tile used last
            const strip = (a, w, c) => { const e = clip([[at(Y0) + a, Y0], [at(Y0) + a + w, Y0], [at(Y1) + a + w, Y1], [at(Y1) + a, Y1]]); if (e.length > 2) fill(cv, e, c); };
            strip(TW - 20, hot ? 14 : 4, hot ? C.on : mix(bg, C.on, 0.5)); if (hot) strip(TW - 3, 3, C.on2);
            // what is in a tile shows while the tile is on the page; the rail is drawn over its left edge
            if (x < CLIP[0] - 90 || at(Y0) + TW > CLIP[1] + 6) return;
            const box = { bg, l: (y) => at(y) + 30, r: (y) => at(y) + TW - 24, cx: (y) => at(y) + TW / 2 };
            if (q.w === '+') {
                cv.fillRect(box.cx(230) - 60, 226, 120, 9, C.text); cv.fillRect(box.cx(230) - 4.5, 170, 9, 120, C.text); cv.text('Add a widget', box.cx(400), 400, 28, C.text, L({ align: 'center', font: 'bold' }));
                if (still) this.press(cv, x + 100, Y0, TW - 50, 440, 'add', () => { this.pick = this.free(); }, 0);
                return;
            }
            if (still) this.press(cv, x + 100, Y0, TW - 50, 372, 'tile' + q.n, () => { this.hot = q.n; this.go(OPENS[q.w]); }, 0);
            this['w_' + q.w](cv, i, box);
            cv.text(WIDGETS.find((v) => v[0] === q.w)[1].toUpperCase(), box.l(446), 446, 29, C.text, L({ font: 'bold' }));
            cv.text(this.fit(cv, this.sub(q.w, i), 21, TW - 130), box.l(480), 480, 21, C.dim, L());
            const bx = at(474) + TW - 84;
            [0, 1, 2].forEach((v) => cv.circle(bx + 14 + v * 13, 474, 4, C.dim));
            if (still) this.press(cv, bx - 14, 440, 72, 66, 'change' + q.n, () => { this.pick = q.n; }, 10);
        });
        // where in the row this is
        if (max > 0) { const w = 260, f = 3 / all.length; cv.fillRect(720, 36, w, 3, C.track); cv.fillRect(720 + (w - w * f) * this.sx / max, 36, w * f, 3, C.on); }
    }
    free() { for (let n = 1; n <= SLOTS; n++) if (!this.slots().some((q) => q.n === n)) return n; return SLOTS; }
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
            case 'clock': return DAYS[new Date().getDay()];
            case 'outside': return 'Range ' + (num(t.rangeKm) ? Math.round(t.rangeKm / KMH) + ' mi' : DASH);
            case 'setup': return i.m ? 'M' + i.m + ' on' : 'M1 / M2 off';
            default: return 'Outside ' + degF(t.outside);
        }
    }
    w_car(cv, i, b) { car(CAR_SMALL, 6, b.bg, true); const w = 330; cv.image(CAR_SMALL, b.cx(212) - w / 2, 130, w, w / 2); }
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
        if (!this.cover(cv, i, b.cx(150) - 95, 64, 190)) this.stripes(cv, b.cx(150) - 100, 76, 236, 150);
        if (!m || !m.title) return;
        cv.text(this.fit(cv, m.title, 32, b.r(300) - x - 12), x + 12, 300, 32, C.text, L({ font: 'bold' }));
        cv.text(this.fit(cv, m.artist || '', 23, b.r(334) - x), x, 334, 23, C.dim, L());
        if (m.total > 0) { const w = b.r(370) - x - 20; cv.fillRect(x, 362, w, 6, C.track); cv.fillRect(x, 362, w * clamp(m.elapsed / m.total, 0, 1), 6, C.on); }
    }
    fit(cv, s, z, w) { s = String(s); if (cv.textWidth(s, z, L()) <= w) return s; while (s.length > 1 && cv.textWidth(s + '\u2026', z, L()) > w) s = s.slice(0, -1); return s.trim() + '\u2026'; }
    w_gauges(cv, i, b) {
        const p = i.power || {};
        [['HP', p.hp, 800, int(p.hp)], ['TQ', p.tq, 800, int(p.tq)], ['PSI', i.boost.actual, PSI, f1(i.boost.actual)]].forEach((v, k) => {
            const x = b.l(350) + 4 + k * 108, f = num(v[1]) ? clamp(v[1] / v[2], 0, 1) : 0;
            slant(cv, x, 122, 350, 56, 72, C.track); if (f > 0) slant(cv, x, 350 - 228 * f, 350, 56, 72 * f, k > 1 ? C.on2 : C.on);
            cv.text(v[3], x + 104, 108, 34, C.text, L({ font: 'bold', align: 'center' })); cv.text(v[0], x + 20, 382, 22, C.dim, L({ align: 'center' }));
        });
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

    w_clock(cv, i, b) {
        const d = new Date();
        cv.text(i.clock || DASH, b.cx(150), 160, 60, C.text, L({ font: 'bold', align: 'center' }));
        cv.text(String(d.getDate()), b.cx(310), 330, 140, C.on, L({ font: 'bold', align: 'center' })); cv.text(MONTHS[d.getMonth()] + ' ' + d.getFullYear(), b.cx(385), 385, 27, C.text, L({ align: 'center' }));
    }
    w_outside(cv, i, b) {
        const t = i.t; cv.text(degF(t.outside), b.cx(200), 220, 96, C.text, L({ font: 'bold', align: 'center' }));
        const x = b.l(330), w = TW - 100, f = num(t.fuel) ? clamp(t.fuel, 0, 1) : 0;
        cv.text('Fuel', x, 312, 24, C.dim, L()); cv.text(num(t.fuel) ? Math.round(f * 100) + ' %' : DASH, x + w, 312, 28, C.text, L({ font: 'bold', align: 'right' }));
        cv.fillRect(x, 330, w, 10, C.track); cv.fillRect(x, 330, w * f, 10, C.on); [1, 2, 3].forEach((k) => cv.fillRect(x + w * k / 4 - 1, 330, 3, 10, b.bg));
    }
    w_setup(cv, i, b) {
        [['Engine', 'engine'], ['Chassis', 'chassis'], ['Steering', 'steering'], ['Brakes', 'brakes']].forEach((q, k) => {
            const y = 112 + k * 80, x = b.l(y), n = i.levels && i.levels[q[1]] || 0;
            cv.text(q[0], x, y, 23, C.dim, L()); cv.text(['--', 'COMFORT', 'SPORT', 'SPORT PLUS'][n], x + 330, y, 25, C.text, L({ font: 'bold', align: 'right' }));
            [0, 1, 2].forEach((v) => slant(cv, x - 6 + v * 113, y + 14, y + 21, 108, 2, v < n ? C.on : C.track));
        });
    }
    /** Two widgets change places. */
    swap(d) {
        const S = this.slots(), k = S.findIndex((q) => q.n === this.pick), o = S[k + d];
        if (k < 0 || !o) return;
        this.ctx.settings.set('tile' + o.n, S[k].w); this.ctx.settings.set('tile' + S[k].n, o.w); this.pick = o.n;
    }

    picker(cv) {
        const S = this.slots(), at = S.findIndex((q) => q.n === this.pick);
        cv.text(at < 0 ? 'ADD A WIDGET' : 'WIDGET ' + (at + 1) + ' OF ' + S.length, 128, 76, 26, C.dim, L());
        if (at > 0) this.button(cv, 700, 46, 170, 48, 'Move left', false, 'left', () => this.swap(-1));
        if (at >= 0 && at < S.length - 1) this.button(cv, 882, 46, 170, 48, 'Move right', false, 'right', () => this.swap(1));
        if (at >= 0 && S.length > 1) this.button(cv, 1064, 46, 170, 48, 'Remove', false, 'remove', () => { this.ctx.settings.set('tile' + this.pick, 'none'); this.pick = null; });
        this.button(cv, 1408, 46, 170, 48, 'Done', true, 'cancel', () => { this.pick = null; });
        const now = at < 0 ? '' : S[at].w;
        WIDGETS.forEach((q, k) => {
            const y = 108 + Math.floor(k / 4) * 134, x = 122 + (2 - Math.floor(k / 4)) * 44 + (k % 4) * 344, on = q[0] === now, w = 330;
            slant(cv, x, y, y + 122, w - 44, 44, on ? C.on : C.card);
            ICON[q[0]](cv, x + 66, y + 61, on ? C.ink : C.text, on ? C.on : C.card);
            cv.text(this.fit(cv, q[1], 24, w - 140), x + 106, y + 70, 24, on ? C.ink : C.text, L({ font: 'bold' }));
            this.press(cv, x + 20, y, w - 44, 122, 'pick ' + q[0], () => { const add = at < 0; this.ctx.settings.set('tile' + this.pick, q[0]); this.pick = null; if (add) this.sTo = this.far(); }, 0);
        });
    }

    /* ---- Sport gauges ---- */
    /** The bars again, plain: what each makes right now, over its bar. */
    gaugesPage(cv, i) {
        const t = i.t, p = i.power || {}, b = i.boost, top = Math.max(p.peakHp || 0, p.peakTq || 0) > 790 ? 1200 : 800;
        [['Power', 'hp', p.hp, 0, top, int(p.hp)], ['Torque', 'lb-ft', p.tq, 0, top, int(p.tq)], ['Boost', 'psi', b.actual, 0, PSI, f1(b.actual)], ['Oil', '\u00b0F', F(t.oil), 120, 300, int(F(t.oil))], ['Coolant', '\u00b0F', F(t.coolant), 120, 300, int(F(t.coolant))]].forEach((g, k) => {
            const x = 122 + k * 262, y0 = 140, y1 = 440, bl = 96, bx = x + 66, on = k > 2 ? C.on2 : C.on, f = num(g[2]) ? clamp((g[2] - g[3]) / (g[4] - g[3]), 0, 1) : 0;
            slant(cv, x, Y0, Y1, 250, 150, k % 2 ? C.slab2 : C.slab);
            slant(cv, bx, y0, y1, 96, bl, C.track);
            if (f > 0) slant(cv, bx, y1 - (y1 - y0) * f, y1, 96, bl * f, on);
            cv.text(g[5], bx + bl + 54, 120, 58, C.text, L({ font: 'bold', align: 'center' }));
            cv.text(g[0] + ' \u00b7 ' + g[1], bx + 34, 482, 24, C.dim, L({ align: 'center' }));
        });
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
            const x = 128 + k * 162, sel = a.id === now, c = '#' + a.rgb.map((v) => ('0' + Math.round(v * 255).toString(16)).slice(-2)).join('');
            cv.roundRect(x, 268, 156, 54, 10, sel ? C.text : C.card); if (sel) cv.roundRect(x + 3, 271, 150, 48, 8, C.card);
            cv.roundRect(x + 8, 283, 24, 24, 6, c); if (a.red) cv.fillRect(x + 20, 283, 12, 24, a.red); cv.text(a.name, x + 38, 301, 15, C.text, L({ font: sel ? 'bold' : 'label' }));
            this.press(cv, x, 268, 156, 54, 'color ' + a.id, () => set('color', a.id));
        });
        if (!e || !st) return;
        this.button(cv, 1186, 176, 190, 58, st.demo ? 'Stop demo' : 'Play demo', st.demo, 'demo', () => (st.demo ? e.stopDemo() : this.say(e.startDemo())));
        this.button(cv, 1388, 176, 190, 58, 'Test grid', st.test, 'test', () => this.say(e.testPattern(!st.test)));
// the lines: the M signal over the whole width, the rest in two columns
        st.lines.forEach((l, k) => { const wide = k < 3, q = k - 3, x = wide || q % 2 === 0 ? 128 : 860, y = 356 + (wide ? k : 3 + (q >> 1)) * 24; cv.text(l[0], x, y, 17, C.dim, L()); cv.text(this.fit(cv, l[1], 17, wide ? 1280 : 560), x + 150, y, 17, C.text, L()); });
    }
}
module.exports = { Center, WIDGETS, PAGES };
