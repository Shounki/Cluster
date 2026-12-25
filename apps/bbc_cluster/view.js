'use strict';
/**
 * view.js - what is on the cluster right now, as plain data. Pure (no clock, no I/O), Node 8.
 *
 *   build(i) -> { layers: { name: { rect?, u: { uniform: [numbers] } } },   the layers that show, with their uniforms
 *                texts: { name: { s, x, y, fs, face, color, align, w } },   y: the baseline
 *                map: null | { x, y, w, h, src_x, src_y, src_w, src_h } }   where the phone's map goes
 *
 * i = { look: 'road' | 'sport' | 'track', page, index, count, t (values), rpm (shown), roll: { a, b }, boost: { actual,
 *       target, iat }, power: { hp, tq, peakHp, peakTq }, media, mapUp, mapText, dim, gearWin, demo }
 * Sizes and places are the final design's; the Sport / Track layout sits DX to the left of it, clear of the hood.
 */
const F = require('./mt_fonts');
const { ENGINE: E } = require('./mt_config');
const S = require('./shaders');
const badge = require('./art_badge');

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

const PAGES = { roll: 'Roll timer', music: 'Music', boost: 'Boost and power', tires: 'Tires', g: 'G-meter', trip: 'Trip', map: 'Map', setup: 'Setup' };
/** The BC button's order; Track starts with the roll timer. */
const ORDER = ['music', 'boost', 'tires', 'g', 'trip', 'map', 'setup'];
const pagesFor = (look) => (look === 'track' ? ['roll'].concat(ORDER) : ORDER);

/* ---- the scales ---- */
const ROAD = { x: [440, 300, 430], w: [62, 63.9, 62], y: [585, 345, 95] };
const MB = { x: [1132 + DX, 1261.25 + DX, 1390.5 + DX], w: [128, 128, 128], y: [580, 345, 110] };
/** y on the Road rails at f (0..1 of the scale), along their length as the printed scale is. */
function roadY(f) {
    const a = Math.sqrt(140 * 140 + 240 * 240), b = Math.sqrt(130 * 130 + 250 * 250), s = clamp(f, 0, 1) * (a + b);
    return s <= a ? 585 - 240 * s / a : 345 - 250 * (s - a) / b;
}
const mY = (rpm) => 580 - 470 * clamp(rpm / E.max, 0, 1);

function build(i) {
    const t = i.t, dim = [i.dim], L = {}, X = {}, road = i.look === 'road', track = i.look === 'track';
    const mph = num(t.speed) ? t.speed / KMH : null, rpm = num(i.rpm) ? i.rpm : null, page = i.page;
    const flash = rpm !== null && rpm >= E.flash ? (rpm >= E.redline ? 1 : i.blink ? 1 : 0) : 0;
    const mapOn = page === 'map' && i.mapUp;
    const text = (n, s, x, y, fs, color, o) => { if (s !== '' && s !== null && s !== undefined) X[n] = Object.assign({ s: String(s), x, y, fs, color, face: 'lbl', align: 'left', w: 0 }, o); };
    const big = (n, s, x, y, fs, color, align) => text(n, s, x, y, fs, color, { face: 'num', align: align || 'left' });
    const A = { bars: [], minis: [], foot: [] };
    const bar = (to, x, y, w, h, k, col, a) => { if (w > 0 && h > 0 && A[to].length < S.BARS) A[to].push([r1(x), r1(y), r1(w), r1(h), k, col, a === undefined ? 1 : a]); };
    const gear = gearText(t, mph, rpm);
    const oilF = f2c(t.oil), oil = num(oilF) ? clamp((oilF - 120) / 180, 0, 1) : 0, fuel = num(t.fuel) ? clamp(t.fuel, 0, 1) : 0;

    if (road) {
        L.plateRoad = { u: { u_dim: dim, u_gear: i.gearWin, u_map: [mapOn ? 1 : 0] } };
        const ptr = (y, red, side) => ({ u_dim: dim, u_x: ROAD.x, u_w: ROAD.w, u_y: ROAD.y, u_rev: [r1(y), red, 0, side ? flash : 0], u_side: [side] });
        L.bandL = { u: ptr(mph === null ? 700 : roadY(mph / 200), -10, 0) };
        L.bandR = { u: ptr(rpm === null ? 700 : roadY(rpm / E.max), r1(roadY(E.redline / E.max)), 1) };
        big('speed', int(mph), 505, 375, 104, W, 'center');
        text('unit', 'mph', 505, 412, 26, G, { align: 'center' });
        big('gear', gear, 1420, 375, 104, flash ? RED : W, 'center');
        // the dials: slanted the other way on the left
        const y0 = 560, y1 = 452, dx = 62;
        bar('minis', 544 - 6, y0 - (y0 - y1) * fuel, 12, (y0 - y1) * fuel, -dx / 108, 1);
        bar('minis', 1920 - 544 - 6, y0 - (y0 - y1) * oil, 12, (y0 - y1) * oil, dx / 108, 1);
        L.minis = { rect: [470, 440, 980, 128] };
    } else {
        L.plateM = { u: { u_dim: dim, u_gear: i.gearWin, u_map: [mapOn ? 1 : 0] } };
        L.bandM = { u: { u_dim: dim, u_x: MB.x, u_w: MB.w, u_y: MB.y, u_rev: [rpm === null ? 700 : r1(mY(rpm)), r1(mY(E.redline)), 29.375, flash], u_side: [0] } };
        big('gear', gear, 1072 + DX, 398, 176, flash ? RED : W, 'center');
        const s = int(mph), sw = F.width(F.num, s, 82);
        big('speed', s, 1010 + DX, 515, 82, W, 'center');
        text('unit', 'mph', 1010 + DX + sw / 2 + 8, 515, 25, G);
        [[1500, oil], [1650, fuel]].forEach((q) => bar('minis', q[0] + DX, 565 - 155 * q[1], 18, 155 * q[1], 85 / 155, 1));
        L.minis = { rect: [1410, 400, 290, 172] };
        text('title', PAGES[page] || '', 610 + DX, 144, 32, K, { align: 'center' });
        if (track) L.badge = { u: { u_dim: dim } };
    }
    content(i, page, road ? 384 : DX, { text, big, bar, L, dim, road, mapOn });
    // the page the BC button is on
    const n = i.count, cx = road ? 834 : 400 + DX, dy = road ? 562 : 545;
    for (let k = 0; k < n && k < 8; k++) if (k === i.index) bar('foot', cx + k * 36, dy, 26, 8, 0.25, 0); else bar('foot', cx + k * 36, dy, 26, 8, 0.25, 3, 0.75);
    if (road && !mapOn) text('title', PAGES[page] || '', 960, 160, 32, O, { align: 'center' });
    // the bottom row
    const fx = road ? 330 : 330 + DX;
    text('clock', i.clock || '', fx, 668, 28, G);
    text('range', num(t.rangeKm) ? Math.round(t.rangeKm / KMH) + ' mi' : '', fx + 152, 668, 28, G, { w: 105 });
    const mode = i.demo ? 'DEMO' : i.look.toUpperCase(), mw = F.width(F.lbl, mode, 27) + 74;
    bar('foot', 690, 638, mw, 42, 0.25, road && !i.demo ? 2 : 0);
    text('mode', mode, 690 + mw / 2 + 5, 669, 27, road && !i.demo ? W : K, { align: 'center' });
    if (!road && i.m) { bar('foot', 690 + mw + 14, 638, 72, 42, 0.25, 2); text('chip', 'M' + i.m, 690 + mw + 55, 669, 25, W, { align: 'center' }); }
    text('temp', num(t.outside) ? degF(t.outside) : '', 1556, 668, 28, G);
    // two foot regions (dots, chips) in one layer
    L.foot = { rect: [Math.min(cx, 690) - 4, dy - 4, road ? 700 : 640, 146] };
    if (A.bars.length) L.bars = { rect: road ? [700, 190, 520, 350] : [270, 190, 460, 350] };
    ['bars', 'minis', 'foot'].forEach((k) => {
        if (!L[k]) return;
        const a = [], b = [];
        for (let j = 0; j < S.BARS; j++) { const q = A[k][j] || [-99, -99, 0, 0, 0, 0, 0]; a.push(q[0], q[1], q[2], q[3]); b.push(r1(q[4] * 100) / 100, q[5], q[6], 0); }
        L[k].u = { u_dim: dim, u_a: a, u_b: b };
    });
    return { layers: L, texts: X, map: page === 'map' ? (road ? { x: 416, y: 100, w: 1088, h: 480, src_x: 0, src_y: 0, src_w: 1088, src_h: 480 }
        : { x: 270, y: 166, w: 416, h: 366, src_x: 336, src_y: 57, src_w: 416, src_h: 366 }) : null };
}

/** The middle of Road, the left panel of Sport and Track: one page. ox: how far it sits from the design's place. */
function content(i, page, ox, c) {
    const t = i.t, x = (v) => v + ox, b = i.boost, m = i.media;
    const val = (n, s, X, Y, fs, al) => c.big(n, s, x(X), Y, fs, s === DASH ? G : W, al);
    const lab = (n, s, X, Y, fs, al) => c.text(n, s, x(X), Y, fs || 25, G, { align: al || 'left' });
    const boostBar = (X, Y, w, h) => {
        c.bar('bars', x(X), Y, w, h, 0.25, 2);
        if (num(b.actual)) c.bar('bars', x(X), Y, w * clamp(b.actual / 25, 0, 1), h, 0.25, 0);
        if (num(b.target)) c.bar('bars', x(X) + w * clamp(b.target / 25, 0, 1) - 3, Y - 8, 7, h + 16, 0.25, 1);
    };
    if (page === 'roll') {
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
        boostBar(368, 448, 400, 18);
        lab('l7', 'IAT', 395, 515); val('v4', degF(b.iat), 440, 515, 30);
    } else if (page === 'boost') {
        const s = psi(b.actual);
        lab('l1', 'Boost', 372, 225, 28); val('v1', s, 755, 232, 56, 'right'); lab('l2', 'psi', 765, 232, 23);
        boostBar(352, 254, 440, 22);
        lab('l3', 'Commanded', 352, 318); val('v2', num(b.target) ? psi(b.target) + ' psi' : DASH, 790, 318, 28, 'right');
        const w = i.power || {}, top = Math.max(w.peakHp || 0, w.peakTq || 0, w.hp || 0, w.tq || 0) > 690 ? 1000 : 700;
        [['HP', w.hp, w.peakHp, 382, 352], ['TQ', w.tq, w.peakTq, 456, 372]].forEach((q, k) => {
            const X = q[4], Y = q[3], len = 792 - X;
            lab('l' + (4 + k), q[0], X + 12, Y, 28); lab('l' + (6 + k), 'peak ' + int(q[2]), X + 80, Y, 23);
            val('v' + (3 + k), int(q[1]), 730, Y, 44, 'right'); lab('l' + (8 + k), k ? 'lb-ft' : 'hp', 738, Y, 23);
            c.bar('bars', x(X), Y + 11, len, 16, 0.25, 2);
            if (num(q[1])) c.bar('bars', x(X), Y + 11, len * clamp(q[1] / top, 0, 1), 16, 0.25, 0);
            if (num(q[2])) c.bar('bars', x(X) + len * clamp(q[2] / top, 0, 1) - 3, Y + 8, 6, 22, 0.25, 1);
        });
        lab('l10', 'IAT', 395, 522); val('v5', degF(b.iat), 440, 522, 30);
    } else if (page === 'music') {
        if (!m || !m.title) { lab('l1', 'Nothing playing', 372, 350, 30); return; }
        c.L.pic = { rect: [x(375), 235, 200, 162], u: { u_dim: c.dim, u_page: [1], u_dot: [0, 0] } };
        c.text('l1', F.fit(F.lbl, m.title, 36, 215), x(588), 300, 36, W);
        c.text('l2', F.fit(F.lbl, m.artist || '', 26, 205), x(578), 340, 26, G);
        if (m.total > 0) {
            const mmss = (s) => Math.floor(s / 60) + ':' + ('0' + Math.floor(s % 60)).slice(-2);
            c.bar('bars', x(375), 432, 400, 8, 0.25, 3); c.bar('bars', x(375), 432, 400 * clamp(m.elapsed / m.total, 0, 1), 8, 0.25, 0);
            lab('l3', mmss(m.elapsed), 375, 475, 24); lab('l4', mmss(m.total), 775, 475, 24, 'right');
        }
    } else if (page === 'tires') {
        c.L.pic = { rect: [x(496), 208, 160, 306], u: { u_dim: c.dim, u_page: [3], u_dot: [0, 0] } };
        const p = t.tyreP || {}, k = t.tyreT || {};
        [['FL', 470, 285, 'right'], ['FR', 682, 285, 'left'], ['RL', 470, 445, 'right'], ['RR', 682, 445, 'left']].forEach((q, n) => {
            const s = num(p[q[0]]) ? String(Math.round(p[q[0]] * 14.5038)) : DASH;
            val('v' + (n + 1), s, q[1], q[2], 50, q[3]); lab('l' + (n + 1), num(k[q[0]]) ? degF(k[q[0]]) : 'psi', q[1], q[2] + 32, 24, q[3]);
        });
    } else if (page === 'g') {
        const g = num(t.gLat) && num(t.gLong) ? Math.sqrt(t.gLat * t.gLat + t.gLong * t.gLong) : null, q = g > 1.2 ? 1.2 / g : 1;
        c.L.pic = { rect: [x(390), 212, 270, 270], u: { u_dim: c.dim, u_page: [4], u_dot: g === null ? [0, 0] : [r1(t.gLat * q / 1.2 * 128), r1(-t.gLong * q / 1.2 * 128)] } };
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
module.exports = { build, pagesFor, PAGES, gearText, DX, roadY, mY, badgeRect: [badge.x, badge.y, badge.w, badge.h] };
