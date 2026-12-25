'use strict';
/**
 * out.js - the theme on the cluster through cluster-render (target `panel`, 1920 x 720). Node 8.
 *
 *   start() / stop()       connect and make every layer, hidden; close: the service drops them all at once
 *   apply(view)            sends what changed since the last view (view.js build())
 *   setShown(on)           the theme appears and goes whole
 *   watchdog(on)           re-arms the fade the cluster plays if this app stops (needs a cluster that plays animations)
 *   state()                { link, target, holder, quarantine, layerError, hostState, ... }
 *
 * Modelled on markwwd/BMW-Apps' mt_cluster.js (MIT): the error rules, the shared watchdog value and the text fades.
 */
const EventEmitter = require('events');
const zlib = require('zlib');
const C = require('./mt_config');
const F = require('./mt_fonts');
const S = require('./shaders');
const V = require('./view');
const { mono } = require('./mt_clock');
const COVER = require('./cover').SIZE;
let ClusterRender = null;
try { ClusterRender = require('./cluster_render_client').ClusterRender; } catch (e) { /* tested without it */ }

const art = (n) => { const a = require('./art_' + n); return { a, px: () => zlib.inflateSync(Buffer.from(a.z, 'base64')) }; };
const PANEL = [0, 0, C.PANEL.w, C.PANEL.h];
/** The effect layers, bottom to top. */
const EFFECTS = [
    { name: 'plateRoad', fs: () => S.plate('road'), rect: PANEL, z: 0, tex: ['u_plate', 'road'] },
    { name: 'plateM', fs: () => S.plate('m'), rect: PANEL, z: 0, tex: ['u_plate', 'm'] },
    { name: 'bandL', fs: S.band, rect: [110, 78, 300, 544], z: 10 },
    { name: 'bandR', fs: S.band, rect: [1510, 78, 300, 544], z: 10 },
    { name: 'bandM', fs: S.band, rect: [1040, 86, 432, 516], z: 10 },
    { name: 'minis', fs: S.bars, rect: [0, 0, 8, 8], z: 11 },
    { name: 'bars', fs: S.bars, rect: [0, 0, 8, 8], z: 12 },
    { name: 'foot', fs: S.bars, rect: [0, 0, 8, 8], z: 13 },
    { name: 'menu', fs: S.bars, rect: [0, 0, 8, 8], z: 14 },
    { name: 'pic', fs: S.pic, rect: [0, 0, 8, 8], z: 12 },
    { name: 'pic2', fs: S.pic, rect: [0, 0, 8, 8], z: 12 },
    { name: 'cover', fs: S.cover, rect: [0, 0, 8, 8], z: 12, draw: ['u_pic', COVER, COVER] },
    { name: 'badge', fs: () => S.badge(art('badge').a.line), rect: V.badgeRect, z: 12, tex: ['u_badge', 'badge'] },
    { name: 'test', fs: S.test, rect: PANEL, z: 900 },
];
const ARRAYS = { u_a: 'vec4', u_b: 'vec4' };
const SLOTS = { num: 8, lbl: 27 };             // text layers of each face: what any page needs at once, and a few more
const TEXT_W = 640;
const PANEL_DEF = { app: C.RENDERER.app, target: C.PANEL.target, effects: EFFECTS, slots: SLOTS };
/** The head-up display: its own connection, so that trouble there leaves the cluster alone. */
const HUD_DEF = { app: C.RENDERER.app + '_hud', target: 'hud', slots: { sq: 7, num: 7, lbl: 11 }, effects: [
    { name: 'black', fs: S.black, rect: [0, 0, 800, 480], z: 5 },
    { name: 'tach', fs: S.tach, rect: [122, 106, 560, 146], z: 6 },
    { name: 'bars', fs: S.bars, rect: [360, 196, 320, 160], z: 7 },
    { name: 'arrow', fs: S.picture, rect: [372, 226, 110, 110], z: 7, draw: ['u_pic', 110, 110] },
    { name: 'lanes', fs: S.picture, rect: [494, 284, 150, 48], z: 7, draw: ['u_pic', 150, 48] },
    { name: 'dot', fs: S.dot, rect: [372, 200, 64, 64], z: 7 },
] };
const same = (a, b) => !!a && !!b && a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) < 1e-4);

class Out extends EventEmitter {
    constructor(o) {
        super();
        this.log = o.log; this.now = o.now || mono; this.socket = o.socket || C.RENDERER.socket;
        this.Client = o.Client || ClusterRender;
        this.def = o.def || PANEL_DEF;
        this.cr = null; this.errors = [];
        this._reset();
    }
    _reset() {
        this.link = 'off'; this.target = 'idle'; this.holder = ''; this.quarantine = ''; this.layerError = ''; this.hostState = '';
        this.bad = {}; this.refusal = ''; this.refs = {}; this.names = {}; this.sent = {}; this.want = {}; this.slots = []; this.of = {};
        this.shown = false; this.testOn = false; this.preload = false; this.alive = 0; this.aliveAnim = 0; this.connectAt = 0; this.hosted = null; this.features = {};
    }
    start() {
        if (this.cr) return;
        if (!this.Client) { this.link = 'unsupported'; return; }
        this._reset();
        const cr = this.cr = new this.Client(this.def.app, this.socket);
        this.link = 'connecting'; this.connectAt = this.now();
        cr.on('ready', () => {
            this.link = cr.texts ? 'ready' : 'unsupported';
            this.features = { text: !!cr.texts, values: !!cr.values, preload: !!cr.preload, map: !!cr.hostLayers };
            if (!cr.texts) this._err('hello', 'this cluster-render is too old: update it to 0.9.0 or newer');
            this.log.info('cluster-render ready: ' + JSON.stringify(this.features));
        });
        cr.on('disconnected', () => {
            this.link = 'connecting'; this.target = 'idle'; this.connectAt = this.now(); this.hostState = ''; this.bad = {}; this.refusal = ''; this._judge();
            this.log.warn('cluster-render connection lost: reconnecting');
        });
        cr.on('layer', (ref, state, reason) => {
            const n = this.names[ref] || String(ref);
            if (state === 'error') {
                if (!this.bad[n]) this._err('layer ' + n, reason || 'refused');
                this.bad[n] = reason || 'error';
            } else delete this.bad[n];
            this._judge();
        });
        cr.on('target', (name, state, holder) => { if (name === this.def.target) { this.target = state; this.holder = holder || ''; } });
        cr.on('quarantine', (reason) => { this.quarantine = reason || ''; });
        cr.on('hosting', (target, ev) => { if (target === 'map') this.hostState = ev.state || ''; });
        cr.on('refused', (op, ref, reason) => {
            const n = this.names[ref] || '';
            this._err(op + (n ? ' ' + n : ''), reason);
            if (/not supported on this car/.test(reason || '')) this.link = 'unsupported';
            if (n && !/^t\d/.test(n) && n !== 'test' && ['layer', 'bind', 'asset', 'uniform', 'font'].indexOf(op) >= 0) { if (!this.refusal) this.refusal = n + ': ' + (reason || op + ' refused'); this._judge(); }
        });
        this._build();
        cr.connect();
    }
    stop() { if (this.cr) { try { this.cr.close(); } catch (e) { /* closing anyway */ } } this.cr = null; this._reset(); }

    /** An effect layer in error, or refused: half a theme is never shown. A label in error is only missing. */
    _judge() {
        const k = Object.keys(this.bad).filter((n) => !/^t\d/.test(n) && n !== 'test');
        this.layerError = this.refusal || (k.length ? k[0] + ': ' + this.bad[k[0]] : '');
    }
    _err(what, reason) { this.errors.push(what + ': ' + reason); if (this.errors.length > 12) this.errors.shift(); this.log.warn('cluster-render: ' + what + ': ' + reason); }

    _build() {
        const cr = this.cr, target = this.def.target, add = (n, ref) => { this.refs[n] = ref; this.names[ref] = n; return ref; };
        const fonts = {};
        Object.keys(this.def.slots).map((k) => F[k]).forEach((f) => {
            const a = add('atlas ' + f.name, cr.asset({ target, format: 'r8', w: f.w, h: f.h, sampling: 'bilinear' }));
            cr.pixels(a, null, f.pixels());
            fonts[f.name] = add('font ' + f.name, cr.font(a, { line: f.line, glyphs: F.glyphTable(f), kerning: F.kerningTable(f), sdf: f.sdf }));
        });
        const alive = this.alive = add('alive', cr.value({ target, type: 'float', v: 1 }));
        this.def.effects.forEach((e) => {
            const r = e.rect, ref = add(e.name, cr.effect({ target, klass: 'content', z: e.z, x: r[0], y: r[1], w: r[2], h: r[3], visible: false, fs: e.fs() }));
            cr.uniform(ref, 'u_alive', [1]);
            if (e.tex) {
                const p = art(e.tex[1]), as = add('tex ' + e.tex[1], cr.asset({ target, format: p.a.format, w: p.a.w, h: p.a.h, sampling: 'bilinear' }));
                cr.pixels(as, null, p.px());
                cr.bind(ref, e.tex[0], as);
            }
            if (e.draw) {     // a picture the app draws while it runs: clear at first
                const as = add('tex ' + e.name, cr.asset({ target, format: 'rgba8', w: e.draw[1], h: e.draw[2], sampling: 'bilinear' }));
                cr.pixels(as, null, Buffer.alloc(e.draw[1] * e.draw[2] * 4));
                cr.bind(ref, e.draw[0], as);
            }
            if (alive) cr.link(ref, 'u_alive', alive);
            this.sent[e.name] = { rect: r.slice(), u: {}, vis: false };
            this._uniform(e.name, 'u_rect', r);
        });
        let n = 0;
        Object.keys(this.def.slots).forEach((face) => {
            for (let k = 0; k < this.def.slots[face]; k++) {
                const name = 't' + n++;
                const ref = add(name, cr.text({ target, klass: 'content', z: 30, x: 0, y: 0, w: TEXT_W, h: 40, visible: false, font: fonts[face], max: 32, align: 'left', spacing: 0, size: 40, color: [1, 1, 1, 1], text: '' }));
                this.slots.push({ name, ref, face, id: null, s: '', key: '', color: null, vis: false, anim: 0, armAt: -1e12 });
            }
        });
    }
    _uniform(layer, name, v) {
        const s = this.sent[layer];
        if (same(s.u[name], v)) return;
        s.u[name] = v.slice();
        this.cr.uniform(this.refs[layer], name, v, ARRAYS[name] ? { type: ARRAYS[name] } : undefined);
    }
    /** Runs fn and sends all it sends in one write, so the cluster gets a frame whole. */
    batch(fn) {
        const k = this.cr && this.cr.sock;
        if (!k || !k.cork) { fn(); return; }
        k.cork();
        try { fn(); } finally { k.uncork(); }
    }
    busy() { return !!(this.cr && this.cr.blocked); }

    apply(view) {
        if (!this.cr) return;
        this.want = {};
        const off = this.off = view.off || [0, 0];
        Object.keys(view.layers).forEach((n) => {
            const l = view.layers[n], s = this.sent[n];
            this.want[n] = true;
            if (l.rect) {
                const r = l.rect.map((v) => Math.round(v));
                if (!same(s.rect, r)) { s.rect = r; if (!l.place && !view.off) this.cr.set(this.refs[n], { x: r[0], y: r[1], w: r[2], h: r[3] }); this._uniform(n, 'u_rect', r); }
            }
            if (view.off) {        // where it goes on the glass, apart from the place it was laid out at
                const e = this.def.effects.find((x) => x.name === n), p = (l.place || l.rect || e.rect).map((v, k) => Math.round(v + (k < 2 ? off[k] : 0)));
                if (!same(s.at, p)) { s.at = p; this.cr.set(this.refs[n], { x: p[0], y: p[1], w: p[2], h: p[3] }); }
            }
            Object.keys(l.u || {}).forEach((u) => this._uniform(n, u, l.u[u]));
        });
        if (view.acc) this.def.effects.forEach((e) => { if (!e.draw) this._uniform(e.name, 'u_acc', this.def === HUD_DEF && view.acc.uHud || view.acc.u); });
        this._texts(view.texts);
        this._map(view.map);
        this._visible();
    }
    /** New pixels for a drawn picture (RGBA, whole). */
    paint(name, px) { if (this.cr) this.cr.pixels(this.refs['tex ' + name], null, px); }
    /** The rev pointer alone, between two whole views. */
    move(layer, v) { if (this.cr && this.want[layer]) this._uniform(layer, 'u_rev', v); }

    _texts(T) {
        this.slots.forEach((q) => { if (q.id !== null && (!T[q.id] || T[q.id].face !== q.face)) { delete this.of[q.id]; q.id = null; } });
        Object.keys(T).forEach((id) => {
            const t = T[id];
            let q = this.of[id];
            if (!q) {
                q = this.slots.find((x) => x.id === null && x.face === t.face);
                if (!q) { if (!this.full) { this.full = true; this.log.warn('no text layer left for ' + id); } return; }
                q.id = id; this.of[id] = q;
            }
            const f = F[t.face], k = t.fs / f.size, size = Math.round(f.line * k * 100) / 100, h = Math.ceil(size), top = Math.round(t.y - f.ascent * k) + this.off[1];
            const x = Math.round(t.align === 'right' ? t.x - TEXT_W : t.align === 'center' ? t.x - TEXT_W / 2 : t.x) + this.off[0], key = [x, top, h, t.align, size].join(' ');
            if (q.key !== key) {
                q.key = key;
                this.cr.set(q.ref, { x, y: top, w: TEXT_W, h });
                this.cr.textStyle(q.ref, { size, align: t.align });
            }
            if (q.s !== t.s) { q.s = t.s; this.cr.setText(q.ref, t.s); }
            if (!same(q.color, t.color)) { q.color = t.color.slice(); this.cr.textStyle(q.ref, { color: t.color }); if (this.dimText !== undefined) q.armAt = -1e12; }
        });
    }
    /** Where the phone's map goes in the theme, or null: back to its own place. */
    _map(r) {
        const want = r && this.shown ? JSON.stringify(r) : null;
        if (want === this.hosted || this.def.target !== C.PANEL.target) return;
        this.hosted = want;
        if (!this.cr.host) return;
        if (r && want) this.cr.host(C.PANEL.target, Object.assign({ target: 'map' }, r)); else { this.cr.unhost('map'); this.hostState = ''; }
    }
    _visible() {
        const cr = this.cr;
        this.def.effects.forEach((e) => {
            const s = this.sent[e.name], v = e.name === 'test' ? this.testOn && this.shown : this.shown && !this.testOn && !!this.want[e.name];
            if (s.vis !== v) { s.vis = v; cr.set(this.refs[e.name], { visible: v }); }
        });
        this.slots.forEach((q) => { const v = this.shown && !this.testOn && q.id !== null; if (q.vis !== v) { q.vis = v; cr.set(q.ref, { visible: v }); if (!v && q.anim) { cr.stop(q.ref, q.anim); q.anim = 0; } } });
    }
    setShown(on, test) {
        if (!this.cr || (this.shown === !!on && this.testOn === !!test)) return;
        if (this.shown !== !!on) this.log.info(on ? 'theme shown' : 'theme hidden');
        this.shown = !!on; this.testOn = !!test;
        if (!on) { this._map(null); this.watchdog(false); }
        this._visible();
    }
    setPreload(on) { if (this.cr && this.refs.plateRoad && this.preload !== on) { this.preload = on; this.cr.set(this.refs.plateRoad, { preload: on }); } }

    /** While shown, re-armed every watchdogArmMs: 1 is held for watchdogHoldMs, then fades to 0 unless it is armed again. */
    watchdog(on) {
        const T = C.TIMING, cr = this.cr;
        if (!cr || !this.alive || !this.features.values) return;
        if (!on) {
            if (this.aliveAnim) { cr.stop(this.alive, this.aliveAnim); this.aliveAnim = 0; }
            this.slots.forEach((q) => { if (q.anim) { cr.stop(q.ref, q.anim); q.anim = 0; } q.armAt = -1e12; });
            return;
        }
        this.aliveAnim = cr.animate(this.alive, { property: 'value', anim: this.aliveAnim || undefined, keys: '0:1 ' + T.watchdogHoldMs + ':1 ' + (T.watchdogHoldMs + T.watchdogFadeMs) + ':0' });
        // text layers cannot follow the shared value: a fade of their own colour (premultiplied), a few at a time
        const now = this.now();
        this.slots.filter((q) => q.vis && q.color && now - q.armAt >= T.textArmMs).sort((a, b) => a.armAt - b.armAt).slice(0, T.textsAtOnce).forEach((q) => {
            const c = q.color.map((v) => Math.round(v * 1000) / 1000).join(',');
            q.armAt = now;
            q.anim = cr.animate(q.ref, { property: 'uniform', name: 'u_color', anim: q.anim || undefined, keys: '0:' + c + ' ' + T.textHoldMs + ':' + c + ' ' + (T.textHoldMs + T.watchdogFadeMs) + ':0,0,0,0' });
        });
    }
    state() {
        // no service after 10 s: say so
        const down = this.link === 'connecting' && this.now() - this.connectAt > 10000;
        return { link: down ? 'down' : this.link, target: this.target, holder: this.holder, quarantine: this.quarantine, layerError: this.layerError, hostState: this.hostState, features: this.features, errors: this.errors.slice(-3), shown: this.shown };
    }
}
module.exports = { Out, EFFECTS, SLOTS, HUD_DEF };
