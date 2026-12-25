'use strict';
/**
 * view.js - what is on the cluster right now, as plain data. Pure (no clock, no I/O), Node 8.
 *
 *   build(i) -> { layers: { name: { rect?, u: { uniform: [numbers] } } },   the layers that show, with their uniforms
 *                texts: { name: { s, x, y, fs, face, color, align, w } },   y: the baseline
 *                map: null | { x, y, w, h, src_x, src_y, src_w, src_h } }   where the phone's map goes
 *
 * i = { look: 'road' | 'sport' | 'track', page, index, count, t (values), rpm (shown), roll: { a, b }, boost: { actual,
 *       target, iat }, power: { hp, tq, peakHp, peakTq }, media, cover (its picture is there), mapUp, mapText, dim, gearWin, demo }
 * Sizes and places are the final design's; the Sport / Track layout sits DX to the left of it, clear of the hood (x 110..1810 is used).
 */
const F = require('./mt_fonts');
const { ENGINE: E } = require('./mt_config');
const S = require('./shaders');
const badge = require('./art_badge');
const Accent = require('./accent');

/** The boost scale's top, psi: a quarter is 7. */
const PSI = 28;
const DX = -70, KMH = 1.609344;
const W = [0.965, 0.945, 0.918, 1], G = [0.643, 0.616, 0.584, 1], O = [0.957, 0.416, 0.122, 1], K = [0.11, 0.04, 0.015, 1], RED = [1, 0.33, 0.38, 1];
const num = (v) => typeof v === 'number' && isFinite(v);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const r1 = (v) => Math.round(v * 100) / 100;
const DASH = '--';
const int = (v) => (num(v) ? String(Math.round(v)) : DASH);
const f2c = (c) => (num(c) ? c * 1.8 + 32 : null);
const degF = (c) => (num(c) ? Math.round(f2c(c)) + '\u00b0F' : DASH);
const psi = (v) => (num(v) ? v.toFixed(1) : DASH);

const PAGES = { speed: 'Speed', roll: 'Roll timer', music: 'Music', boost: 'Boost and power', tires: 'Tires', g: 'G-meter', trip: 'Trip', map: 'Map', setup: 'Setup' };
/** The BC button's order; Track starts with the roll timer, Sport with the plain speed page. */
const ORDER = ['music', 'boost', 'tires', 'g', 'trip', 'map', 'setup'];
const pagesFor = (look) => (look === 'track' ? ['roll'].concat(ORDER) : look === 'sport' ? ['speed'].concat(ORDER) : ORDER);

/** What the head-up display can show by itself, in the wheel menu's order. */
const HUD_NAMES = Object.assign({ same: 'Same page', min: 'Revs only' }, PAGES);
const HUD_PAGES = ['same'].concat(ORDER, ['roll', 'min']);

/* ---- the scales ---- */
const ROAD = { x: [275, 125, 320], w: [78, 80, 78], y: [612, 350, 84] };
const MB = { x: [1122 + DX, 1260.6 + DX, 1399.2 + DX], w: [128, 128, 128], y: [596, 344, 92] };
/** Where a page's design (its middle at 576, 355) goes: the middle of the panel, or the left panel of Sport and Track. */
const FIT = { road: { x: 960, y: 365, k: 1.28 }, m: { x: 458, y: 363, k: 1.25 } };
/** y on the Road rails at f (0..1 of the scale), along their length as the printed scale is. */
function roadY(f) {
    const a = Math.sqrt(150 * 150 + 262 * 262), b = Math.sqrt(195 * 195 + 266 * 266), s = clamp(f, 0, 1) * (a + b);
    return s <= a ? 612 - 262 * s / a : 350 - 266 * (s - a) / b;
}
const mY = (rpm) => 596 - 504 * clamp(rpm / E.max, 0, 1);

function build(i) {
    const t = i.t, dim = [i.dim], L = {}, X = {}, road = i.look === 'road', track = i.look === 'track';
    const mph = num(t.speed) ? t.speed / KMH : null, rpm = num(i.rpm) ? i.rpm : null, page = i.page;
    const flash = rpm !== null && rpm >= E.flash ? (rpm >= E.redline ? 1 : i.blink ? 1 : 0) : 0;
    const mapOn = page === 'map' && i.mapUp;
    const text = (n, s, x, y, fs, color, o) => { if (s !== '' && s !== null && s !== undefined) X[n] = Object.assign({ s: String(s), x, y, fs, color, face: 'lbl', align: 'left', w: 0 }, o); };
    const big = (n, s, x, y, fs, color, align) => text(n, s, x, y, fs, color, { face: 'num', align: align || 'left' });
    const A = { bars: [], minis: [], foot: [], menu: [] };
    const bar = (to, x, y, w, h, k, col, a, e) => { if (w > 0 && h > 0 && A[to].length < S.BARS) A[to].push([r1(x), r1(y), r1(w), r1(h), k, col, a === undefined ? 1 : a, e || 0]); };
    const gear = gearText(t, mph, rpm);
    const hot = (c) => (num(c) ? clamp((f2c(c) - 120) / 180, 0, 1) : 0), oil = hot(t.oil), fuel = num(t.fuel) ? clamp(t.fuel, 0, 1) : 0;

    if (road) {
        L.plateRoad = { u: { u_dim: dim, u_gear: i.gearWin, u_map: [mapOn ? 1 : 0] } };
        const ptr = (y, red, side) => ({ u_dim: dim, u_x: ROAD.x, u_w: ROAD.w, u_y: ROAD.y, u_rev: [r1(y), red, 0, side ? flash : 0], u_side: [side] });
        L.bandL = { u: ptr(mph === null ? 700 : roadY(mph / 200), -10, 0) };
        L.bandR = { u: ptr(rpm === null ? 700 : roadY(rpm / E.max), r1(roadY(E.redline / E.max)), 1) };
        big('speed', int(mph), 412, 392, 132, W, 'center');
        text('unit', 'mph', 412, 432, 30, G, { align: 'center' });
        big('gear', gear, 1508, 392, 132, flash ? RED : W, 'center');
        // the dials: slanted the other way on the left
        const y0 = 584, y1 = 455, dx = 74;
        bar('minis', 446 - 7, y0 - (y0 - y1) * fuel, 14, (y0 - y1) * fuel, -dx / 129, 1, 1, (y1 - y0) / 4);
        bar('minis', 1920 - 446 - 7, y0 - (y0 - y1) * oil, 14, (y0 - y1) * oil, dx / 129, 1, 1, (y1 - y0) / 4);
        L.minis = { rect: [350, 446, 1220, 146] };
    } else {
        L.plateM = { u: { u_dim: dim, u_gear: i.gearWin, u_map: [mapOn ? 1 : 0] } };
        L.bandM = { u: { u_dim: dim, u_x: MB.x, u_w: MB.w, u_y: MB.y, u_rev: [rpm === null ? 700 : r1(mY(rpm)), r1(mY(E.redline)), 31.5, flash], u_side: [0] } };
        big('gear', gear, 1072 + DX, 398, 176, flash ? RED : W, 'center');
        const s = int(mph), sw = F.width(F.num, s, 82);
        if (page !== 'speed') {      // that page has it large
            big('speed', s, 1003 + DX, 526, 82, W, 'center');
            text('unit', 'mph', 1003 + DX + sw / 2 + 8, 526, 25, G);
        }
        [[1460, hot(t.coolant)], [1625, oil], [1790, fuel]].forEach((q) => bar('minis', q[0] + DX, 578 - 172 * q[1], 20, 172 * q[1], 94 / 172, 1, 1, -43));
        L.minis = { rect: [1380, 398, 470, 188] };
        if (!i.menu) text('title', PAGES[page] || '', 581 + DX, 129, 38, K, { align: 'center' });
        if (track) L.badge = { u: { u_dim: dim } };
        else {      // Sport: the G-meter beside the revs, where Track has its lettering
            const g = gNow(t);
            L.pic2 = gPic(g, t, [1568, 116, 244, 244], dim);
            text('g', (g === null ? DASH : g.toFixed(2)) + ' g', 1690, 390, 28, g === null ? G : W, { align: 'center' });
        }
    }
    content(i, page, FIT[road ? 'road' : 'm'], { text, big, bar, L, dim, road, mapOn });
    // the steering wheel's menu, where the title is: the cluster's page on the left, the head-up display's on the right
    if (i.menu) {
        const x0 = road ? 620 : 201, y = road ? 92 : 86, w = 332, h = 62;
        [['Cluster', i.menu.page], ['HUD', i.menu.hud]].forEach((q, k) => {
            const on = i.menu.side === k, X = x0 + k * (w + 8), c = X + w / 2 + 8;
            bar('menu', X, y, w, h, 0.25, on ? 0 : 2);
            text('m' + k, q[0], c, y + 22, 19, on ? K : G, { align: 'center' }); text('n' + k, q[1], c, y + 51, 29, on ? K : W, { align: 'center' });
        });
        L.menu = { rect: [x0 - 4, y - 2, 2 * w + 30, h + 4] };
    }
    // the page the BC button is on
    const n = i.count, cx = road ? 834 : 300 + DX, dy = road ? 592 : 584;
    for (let k = 0; k < n && k < 8; k++) if (k === i.index) bar('foot', cx + k * 36, dy, 26, 8, 0.25, 0); else bar('foot', cx + k * 36, dy, 26, 8, 0.25, 3, 0.75);
    if (road && !mapOn && !i.menu) text('title', PAGES[page] || '', 960, 136, 38, O, { align: 'center' });
    // the bottom row
    const fx = 60;
    text('clock', i.clock || '', fx, 687, 34, G);
    text('mpg', num(t.consumption) && t.consumption > 0 ? (235.2146 / t.consumption).toFixed(1) + ' mpg' : '', 398, 687, 34, G);
    text('range', num(t.rangeKm) ? Math.round(t.rangeKm / KMH) + ' mi' : '', fx + 178, 687, 34, G, { w: 120 });
    const mode = i.demo ? 'DEMO' : i.look.toUpperCase(), mw = F.width(F.lbl, mode, 30) + 78;
    bar('foot', 690, 651, mw, 46, 0.25, road && !i.demo ? 2 : 0);
    text('mode', mode, 690 + mw / 2 + 5, 685, 30, road && !i.demo ? W : K, { align: 'center' });
    if (!road && i.m) { bar('foot', 690 + mw + 14, 651, 78, 46, 0.25, 2); text('chip', 'M' + i.m, 690 + mw + 58, 685, 28, W, { align: 'center' }); }
    text('temp', num(t.outside) ? degF(t.outside) : '', 1866, 687, 34, G, { align: 'right' });
    // two foot regions (dots, chips) in one layer
    L.foot = { rect: [Math.min(cx, 690) - 4, dy - 4, 1100 - Math.min(cx, 690), 704 - dy] };
    if (A.bars.length) L.bars = { rect: road ? [650, 140, 620, 460] : [160, 150, 600, 440] };
    ['bars', 'minis', 'foot', 'menu'].forEach((k) => {
        if (!L[k]) return;
        const a = [], b = [];
        for (let j = 0; j < S.BARS; j++) { const q = A[k][j] || [-99, -99, 0, 0, 0, 0, 0, 0]; a.push(q[0], q[1], q[2], q[3]); b.push(r1(q[4] * 100) / 100, q[5], q[6], r1(q[7])); }
        L[k].u = { u_dim: dim, u_a: a, u_b: b };
    });
    const acc = i.acc || Accent.get('');
    Object.keys(X).forEach((n) => { X[n].color = X[n].color === K ? acc.ink : Accent.tint(Accent.at(acc, X[n].x), X[n].color); });
    return { layers: L, texts: X, acc, map: page === 'map' ? (road ? { x: 312, y: 92, w: 1296, h: 512, src_x: 0, src_y: 25, src_w: 1088, src_h: 430 }
        : { x: 18, y: 102, w: 975, h: 500, src_x: 139, src_y: 0, src_w: 936, src_h: 480 }) : null };
}

const gNow = (t) => (num(t.gLat) && num(t.gLong) ? Math.sqrt(t.gLat * t.gLat + t.gLong * t.gLong) : null);
const gPic = (g, t, rect, dim) => { const q = g > 1.2 ? 1.2 / g : 1; return { rect, u: { u_dim: dim, u_page: [4], u_size: [270, 270], u_dot: g === null ? [0, 0] : [r1(t.gLat * q / 1.2 * 128), r1(-t.gLong * q / 1.2 * 128)] } }; };
/** One page, written in its design's places and put where f says, k times the size. */
function content(i, page, f, o) {
    const X = (v) => f.x + (v - 576) * f.k, Y = (v) => f.y + (v - 355) * f.k, k = f.k, t = i.t, b = i.boost, m = i.media, x = (v) => v;
    const c = { dim: o.dim, mapOn: o.mapOn, L: { set pic(p) { o.L.pic = place(p); }, set cover(p) { o.L.cover = place(p); } },
        text: (n, s, a, y, fs, col, q) => o.text(n, s, X(a), Y(y), fs * k, col, q), big: (n, s, a, y, fs, col, al) => o.big(n, s, X(a), Y(y), fs * k, col, al),
        bar: (to, a, y, w, h, l, col, al, e) => o.bar(to, X(a), Y(y), w * k, h * k, l, col, al, (e || 0) * k) };
    const place = (p) => { const r = p.rect; if (p.u.u_page) p.u.u_size = [r[2], r[3]]; return { rect: [X(r[0]), Y(r[1]), r[2] * k, r[3] * k], u: p.u }; };
    const val = (n, s, X, Y, fs, al) => c.big(n, s, x(X), Y, fs, s === DASH ? G : W, al);
    const lab = (n, s, X, Y, fs, al) => c.text(n, s, x(X), Y, fs || 25, G, { align: al || 'left' });
    const boostBar = (X, Y, w, h) => {
        c.bar('bars', x(X), Y, w, h, 0.25, 2, 1, w / 4);
        if (num(b.actual)) c.bar('bars', x(X), Y, w * clamp(b.actual / PSI, 0, 1), h, 0.25, 0, 1, w / 4);
        [1, 2, 3].forEach((q) => c.text('q' + q, String(PSI / 4 * q), X + w / 4 * q, Y + h + 18, 18, G, { align: 'center' }));
        if (num(b.target)) c.bar('bars', x(X) + w * clamp(b.target / PSI, 0, 1) - 3, Y - 8, 7, h + 16, 0.25, 1);
    };
    if (page === 'speed') {
        const v = num(t.speed) ? t.speed / KMH : null;
        val('v1', int(v), 574, 372, 170, 'center'); lab('l1', 'mph', 574, 412, 28, 'center');
        c.bar('bars', 354, 446, 434, 13, 0.25, 2, 1, 434 / 4);
        if (v !== null) c.bar('bars', 354, 446, 434 * clamp(v / 200, 0, 1), 13, 0.25, 0, 1, 434 / 4);
        [0, 50, 100, 150, 200].forEach((q, n) => c.text('q' + n, String(q), 354 + 434 / 4 * n, 485, 21, G, { align: 'center' }));
    } else if (page === 'roll') {
        const a = i.roll.a, q = i.roll.b, s = num(a.s) ? a.s.toFixed(2) : '0.00', w = F.width(F.num, s, 112);
        lab('l1', '60\u2013130 mph', 372, 222, 28);
        c.big('v1', s, x(352), 330, 112, a.state === 'run' || num(a.s) ? W : G);
        if (w < 280) lab('l2', 's', 352 + w + 8, 330, 34);       // from 10 s there is no room for it beside the best time
        lab('l3', 'Best', 680, 280, 23);
        val('v2', num(a.best) ? a.best.toFixed(2) : DASH, 680, 320, 38);
        lab('l4', '100\u2013150 mph', 352, 385);
        c.text('l5', q.state === 'run' ? q.s.toFixed(2) + ' s' : num(q.s) ? q.s.toFixed(2) + ' s' : 'armed', x(780), 385, 27, O, { align: 'right' });
        lab('l6', 'Boost', 362, 435, 24);
        val('v3', psi(b.actual) + ' / ' + psi(b.target) + ' psi', 780, 435, 28, 'right');
        boostBar(368, 450, 400, 12);
        lab('l7', 'IAT', 395, 522); val('v4', degF(b.iat), 440, 522, 30);
    } else if (page === 'boost') {
        const s = psi(b.actual);
        lab('l1', 'Boost', 372, 225, 28); val('v1', s, 755, 232, 56, 'right'); lab('l2', 'psi', 765, 232, 23);
        boostBar(352, 258, 440, 13);
        lab('l3', 'Commanded', 352, 326); val('v2', num(b.target) ? psi(b.target) + ' psi' : DASH, 790, 326, 28, 'right');
        const w = i.power || {}, top = Math.max(w.peakHp || 0, w.peakTq || 0, w.hp || 0, w.tq || 0) > 790 ? 1200 : 800;
        [['HP', w.hp, w.peakHp, 382, 352], ['TQ', w.tq, w.peakTq, 456, 372]].forEach((q, k) => {
            const X = q[4], Y = q[3], len = 792 - X;
            lab('l' + (4 + k), q[0], X + 12, Y, 28); lab('l' + (6 + k), 'peak ' + int(q[2]), X + 80, Y, 23);
            val('v' + (3 + k), int(q[1]), 730, Y, 44, 'right'); lab('l' + (8 + k), k ? 'lb-ft' : 'hp', 738, Y, 23);
            c.bar('bars', x(X), Y + 13, len, 10, 0.25, 2, 1, len / 4);
            if (num(q[1])) c.bar('bars', x(X), Y + 13, len * clamp(q[1] / top, 0, 1), 10, 0.25, 0, 1, len / 4);
            if (num(q[2])) c.bar('bars', x(X) + len * clamp(q[2] / top, 0, 1) - 3, Y + 8, 6, 22, 0.25, 1);
        });
        lab('l10', 'IAT', 395, 522); val('v5', degF(b.iat), 440, 522, 30);
    } else if (page === 'music') {
        if (!m || !m.title) { lab('l1', 'Nothing playing', 372, 350, 30); return; }
        if (i.cover) c.L.cover = { rect: [488, 200, 176, 176], u: { u_dim: c.dim } }; else c.L.pic = { rect: [476, 207, 200, 162], u: { u_dim: c.dim, u_page: [1], u_dot: [0, 0] } };
        c.text('l5', F.fit(F.lbl, m.title, 31, 400), 576, 416, 31, W, { align: 'center' });
        c.text('l2', F.fit(F.lbl, m.artist || '', 24, 380), 576, 447, 24, O, { align: 'center' });
        if (m.total > 0) {
            const mmss = (s) => Math.floor(s / 60) + ':' + ('0' + Math.floor(s % 60)).slice(-2);
            c.bar('bars', 354, 466, 434, 7, 0.25, 3); c.bar('bars', 354, 466, 434 * clamp(m.elapsed / m.total, 0, 1), 8, 0.25, 0);
            lab('l3', mmss(m.elapsed), 354, 496, 22); lab('l4', mmss(m.total), 788, 496, 22, 'right');
        }
    } else if (page === 'tires') {
        c.L.pic = { rect: [x(496), 208, 160, 306], u: { u_dim: c.dim, u_page: [3], u_dot: [0, 0] } };
        const p = t.tyreP || {}, k = t.tyreT || {};
        [['FL', 470, 285, 'right'], ['FR', 682, 285, 'left'], ['RL', 470, 445, 'right'], ['RR', 682, 445, 'left']].forEach((q, n) => {
            const s = num(p[q[0]]) ? String(Math.round(p[q[0]] * 14.5038)) : DASH;
            val('v' + (n + 1), s, q[1], q[2], 50, q[3]); lab('l' + (n + 1), num(k[q[0]]) ? degF(k[q[0]]) : 'psi', q[1], q[2] + 32, 24, q[3]);
        });
    } else if (page === 'g') {
        const g = gNow(t);
        c.L.pic = gPic(g, t, [390, 212, 270, 270], c.dim);
        val('v1', g === null ? DASH : g.toFixed(2), 690, 345, 44); lab('l1', 'g', 690, 380, 26);
        lab('l2', 'Peak', 690, 435, 23); val('v2', num(i.gPeak) ? i.gPeak.toFixed(2) : DASH, 690, 470, 32);
    } else if (page === 'trip') {
        [['Distance', num(t.tripKm) ? (t.tripKm / KMH).toFixed(1) : DASH, 'mi'], ['Average', num(t.avgSpeed) ? int(t.avgSpeed / KMH) : DASH, 'mph'], ['Economy', num(t.consumption) && t.consumption > 0 ? (235.2146 / t.consumption).toFixed(1) : DASH, 'mpg']].forEach((q, k) => {
            const y = 262 + k * 95; lab('l' + (k + 1), q[0], 372, y, 30); val('v' + (k + 1), q[1], 690, y, 50, 'right'); lab('l' + (k + 4), q[2], 702, y, 26);
            if (k < 2) c.bar('bars', x(372), y + 28, 400, 2, 0, 3, 0.6);
        });
    } else if (page === 'map') {
        if (!c.mapOn) { lab('l1', i.mapText || '', 576, 345, 27, 'center'); }
    } else if (page === 'setup') {
        const lv = i.levels || {};
        const lvl = (k) => (lv[k] >= 1 && lv[k] <= 3 ? lv[k] : 0);
        c.L.pic = { rect: [x(352), 208, 430, 266], u: { u_dim: c.dim, u_page: [6], u_dot: [lvl('engine') + 4 * lvl('chassis'), lvl('steering') + 4 * lvl('brakes')] } };
        [['Engine', 'engine'], ['Chassis', 'chassis'], ['Steering', 'steering'], ['Brakes', 'brakes']].forEach((q, k) => {
            const y = 240 + k * 66, n = lvl(q[1]);
            lab('l' + (k + 1), q[0], 416, y, 26);
            c.text('v' + (k + 1), n ? ['', 'COMFORT', 'SPORT', 'SPORT PLUS'][n] : DASH, x(775), y, 28, n ? W : G, { align: 'right' });
        });
        c.text('l5', i.m ? 'M' + i.m + (i.saved ? ' on, saved setup' : ' on') : 'M1 / M2 off', x(576), 513, 24, O, { align: 'center' });
    }
}

/**
 * The gear. The car's own when it sends one; a manual that does not gets an estimate from revs and speed, shown only
 * while they fit one of the six ratios within 6 %: with the clutch in, a dash.
 */
function gearText(t, mph, rpm) {
    if (t.gear === -1 || t.stage === 'R') return 'R';
    if (num(t.gear) && t.gear >= 1) return String(t.gear);
    if (!(mph > 4) || !(rpm > 700)) return t.stage === 'P' ? 'P' : 'N';
    const r = rpm / (mph * E.rpmPerMph);
    let best = 0, d = 0.06;
    E.ratios.forEach((x, k) => { const e = Math.abs(r / x - 1); if (e < d) { d = e; best = k + 1; } });
    return best ? String(best) : '\u2013';
}
module.exports = { build, HUD_PAGES, HUD_NAMES, PSI, pagesFor, PAGES, gearText, DX, roadY, mY, badgeRect: [badge.x, badge.y, badge.w, badge.h] };
