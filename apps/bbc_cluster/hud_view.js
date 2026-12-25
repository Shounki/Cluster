'use strict';
/**
 * hud_view.js - what is on the head-up display, as plain data like view.js's. Pure, Node 8.
 *
 * cluster-render's hud target is 800 x 480; the windshield shows about x 120..680, y 95..385 of it. BMW's own speed and
 * speed limit stay at the bottom left (x 120..350, y 235..380) and cannot be moved: everything here keeps clear of them.
 * i = view.js's, and nav { show, metres, routing }, opt { speed, x, y }.
 */
const F = require('./mt_fonts');
const { ENGINE: E } = require('./mt_config');
const S = require('./shaders');
const { PSI, gearText } = require('./view');
const Accent = require('./accent');
const W = [1, 1, 1, 1], G = [0.8, 0.77, 0.73, 1], O = [0.957, 0.416, 0.122, 1], RED = [1, 0.36, 0.4, 1];
const num = (v) => typeof v === 'number' && isFinite(v), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const KMH = 1.609344, DASH = '--', X0 = 372, X1 = 668, NEAR_M = 805;
const degF = (c) => (num(c) ? Math.round(c * 1.8 + 32) + '\u00b0F' : DASH), int = (v) => (num(v) ? String(Math.round(v)) : DASH), f1 = (v) => (num(v) ? v.toFixed(1) : DASH);
/** Where the numbers sit: under the rail, 69.8 px to the thousand (shaders.js tach). [middle, baseline] */
const RAIL = { 0: [170, 247], 2: [263, 186], 4: [388.7, 182], 6: [528.3, 182], 8: [660, 182] };

/** The next turn as short words: { dist, road }. */
function turnText(m) {
    const road = m.kind === 'destination' ? (m.flag === false ? 'Stop' : 'Arrive') + (m.road ? ', ' + m.road : '') : m.road || '';
    return { dist: m.dist ? m.dist + ' ' + (m.unit || '') : '', road };
}
function buildHud(i) {
    const t = i.t, L = {}, X = {}, sport = i.look !== 'road', mph = num(t.speed) ? t.speed / KMH : null, rpm = num(i.rpm) ? i.rpm : null;
    const text = (n, s, x, y, fs, color, align, face) => { if (s) X[n] = { s: String(s), x, y, fs, color, face: face || 'lbl', align: align || 'left', w: 0 }; };
    const big = (n, s, x, y, fs, color, align) => text(n, s, x, y, fs, color, align, 'num');
    const mapPage = i.page === 'map' && !!i.hudMap;      // the phone's map has the HUD: nothing of ours over it but the revs
    if (!mapPage) L.black = { place: [-(i.opt.x || 0), -(i.opt.y || 0), 800, 480], u: {} };
    const bars = [], bar = (x, y, w, h, k, col, a, e) => { if (w > 0 && bars.length < S.BARS) bars.push([x, y, w, h, k, col, a === undefined ? 1 : a, e || 0]); };
    const red = rpm !== null && rpm >= E.redline, flash = rpm !== null && rpm >= E.flash;
    // six boxes fill from 4,080 to 6,480; the last three are the shift light
    L.tach = { u: { u_rev: [rpm === null ? -1 : Math.round(clamp(rpm / 1000, 0, 8) * 200) / 200, rpm === null ? 0 : clamp(Math.floor((rpm - 3600) / 480), 0, 6), red ? 2 : flash && i.blink ? 1 : 0, sport ? 1 : 0] } };
    [0, 2, 4, 6, 8].forEach((k) => text('n' + k, String(k), RAIL[k][0], RAIL[k][1], 24, k === 8 ? RED : W, 'center', 'sq'));
    text('gear', gearText(t, mph, rpm), 318, 232, 50, flash ? RED : W, 'center', 'sq');
    if (i.opt.speed) { bar(262, 243, 90, 3, 0, 1); text('speed', int(mph), 307, 290, 46, W, 'center', 'sq'); text('unit', 'mph', 356, 262, 17, G); }

    const n = i.nav, turn = n.show && !mapPage && (i.page === 'map' || (!i.picked && n.metres !== null && n.metres < NEAR_M)) ? n.show : null;
    let key = '';
    if (turn) {
        const w = turnText(turn), k = sport ? 0.62 : 1;
        L.arrow = { place: [X0, sport ? 196 : 226, 110 * k, 110 * k], rect: [0, 0, 110, 110], u: {} };
        const tx = X0 + 110 * k + 12, ty = sport ? 224 : 266;
        text('t1', w.dist, tx, ty, sport ? 32 : 40, W);
        if (sport) text('t2', F.fit(F.lbl, w.road, 20, X1 - tx), tx, ty + 27, 20, W);
        else text('t2', F.fit(F.lbl, w.road, 25, X1 - X0), X0, 217, 25, W);
        if (turn.lanes && !sport) L.lanes = { place: [tx, 284, 150, 48], rect: [0, 0, 150, 48], u: {} };
        // the last quarter mile runs down on a bar, as BMW's does
        if (!sport && n.metres !== null && n.metres < 402) { const h = 100 * clamp(n.metres / 402, 0, 1); bar(X1 - 9, 232, 9, 100, 0, 3, 0.6); bar(X1 - 9, 332 - h, 9, h, 0, 1); }
        key = JSON.stringify([turn.kind, turn.dir, turn.geom, turn.exit, turn.exitAngle, turn.side, turn.flag, turn.lanes]);
    } else if (!mapPage) page(i, sport, { text, big, bar, L });
    if (sport && !mapPage && i.page !== 'min') {
        const b = i.boost, y = 306;
        text('b1', 'Boost', X0, y - 9, 21, W); big('b2', f1(b.actual) + ' / ' + f1(b.target) + ' psi', X1, y - 9, 24, W, 'right');
        bar(X0, y, 296, 13, 0.25, 3, 0.7, 74);
        if (num(b.actual)) bar(X0, y, 296 * clamp(b.actual / PSI, 0, 1), 13, 0.25, 0, 1, 74);
        if (num(b.target)) bar(X0 + 296 * clamp(b.target / PSI, 0, 1) - 3, y - 5, 6, 23, 0.25, 1);
        text('b3', 'IAT', X0, 347, 21, W); big('b4', degF(b.iat), X0 + 44, 347, 26, W);
    }
    if (bars.length) {
        const a = [], b = [];
        for (let j = 0; j < S.BARS; j++) { const q = bars[j] || [-99, -99, 0, 0, 0, 0, 0, 0]; a.push(q[0], q[1], q[2], q[3]); b.push(q[4], q[5], q[6], q[7]); }
        L.bars = { rect: i.opt.speed ? [230, 196, 450, 160] : [360, 196, 320, 160], u: { u_dim: [1], u_a: a, u_b: b } };
    }
    const acc = i.acc || Accent.get('');
    Object.keys(X).forEach((n) => { X[n].color = Accent.tint(Accent.at(acc, X[n].x, true), X[n].color); });
    if (key) key += acc.id;
    return { layers: L, texts: X, acc, map: null, off: [i.opt.x || 0, i.opt.y || 0], turn, key };
}
/** The BC button's page, the same one as on the cluster, in two lines (four without the boost row under it). */
function page(i, sport, c) {
    const t = i.t, m = i.media, one = (s, col) => c.text('t1', F.fit(F.lbl, s, 32, X1 - X0), X0, 226, 32, col || W), two = (s) => c.text('t2', F.fit(F.lbl, s, 23, X1 - X0), X0, 255, 23, G);
    const three = (s) => { if (!sport) c.text('t3', F.fit(F.lbl, s, 23, X1 - X0), X0, 284, 23, G); };
    const p = i.power || {}, b = i.boost;
    if (i.page === 'roll') {
        const a = i.roll.a;
        c.big('t1', num(a.s) ? a.s.toFixed(2) : '0.00', X0, 250, 66, a.state === 'run' || num(a.s) ? W : G);
        c.text('t2', '60\u2013130', X1, 220, 24, O, 'right'); c.text('t3', 'best ' + (num(a.best) ? a.best.toFixed(2) : DASH), X1, 249, 22, W, 'right');
    } else if (i.page === 'music') {
        if (m && m.title) { one(m.title); two(m.artist || ''); }
    } else if (i.page === 'boost') {
        // Sport and Track have the boost underneath already
        if (sport) { one(int(p.hp) + ' hp'); two(int(p.tq) + ' lb-ft'); } else { one('Boost ' + f1(b.actual) + ' psi'); two('Commanded ' + f1(b.target) + ' psi'); three(int(p.hp) + ' hp \u00b7 ' + int(p.tq) + ' lb-ft'); }
    } else if (i.page === 'tires') {
        const v = t.tyreP || {}, s = (k) => (num(v[k]) ? String(Math.round(v[k] * 14.5038)) : DASH);
        [['FL', 0, 0], ['FR', 1, 0], ['RL', 0, 1], ['RR', 1, 1]].forEach((q, k) => c.big('p' + k, s(q[0]), X0 + q[1] * 60, 224 + q[2] * 34, 32, W));
        c.text('t2', 'psi', X0 + 124, 241, 22, G);
    } else if (i.page === 'g') {
        const g = num(t.gLat) && num(t.gLong) ? Math.sqrt(t.gLat * t.gLat + t.gLong * t.gLong) : null, q = g > 1.2 ? 1.2 / g : 1;
        c.L.dot = { rect: [X0, 200, 64, 64], u: { u_dot: g === null ? [0, 0] : [Math.round(t.gLat * q / 1.2 * 22), Math.round(-t.gLong * q / 1.2 * 22)] } };
        c.text('t1', (g === null ? DASH : g.toFixed(2)) + ' g', X0 + 78, 230, 32, W); c.text('t2', 'peak ' + (num(i.gPeak) ? i.gPeak.toFixed(2) : DASH), X0 + 78, 257, 22, G);
    } else if (i.page === 'trip') {
        one((num(t.tripKm) ? (t.tripKm / KMH).toFixed(1) : DASH) + ' mi'); two((num(t.consumption) && t.consumption > 0 ? (235.2146 / t.consumption).toFixed(1) : DASH) + ' mpg'); three(int(num(t.avgSpeed) ? t.avgSpeed / KMH : null) + ' mph average');
    } else if (i.page === 'setup') {
        const l = i.levels || {}, s = (k) => ['', 'C', 'S', 'S+'][l[k]] || DASH;
        [['Engine', 'engine', 0, 0], ['Chassis', 'chassis', 1, 0], ['Steering', 'steering', 0, 1], ['Brakes', 'brakes', 1, 1]].forEach((q, k) => { const x = X0 + q[2] * 156, y = 222 + q[3] * 32; c.text('q' + k, q[0], x, y, 23, G); c.text('s' + k, s(q[1]), x + 106, y, 23, O); });
    }
}
module.exports = { buildHud, turnText };
