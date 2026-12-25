'use strict';
/**
 * page.js - the app's own page on the centre screen: on and off, which look, the demo and what the car is sending.
 * Drawn on the MGU App Kit's canvas (1600 x 520); every button takes a tap and the iDrive controller. Node 8.
 */
const G = require('./kit/gauges');
const W = 1600, H = 520;
const C = { bg: '#0b0b0b', card: '#1b1a1a', on: '#f46a1f', ink: '#160a04', text: '#f6f1ea', dim: '#a49d95', good: '#4cd38a' };
const LOOKS = [['m', 'M1 / M2'], ['mmode', 'M Mode button'], ['road', 'Road'], ['sport', 'Sport'], ['track', 'Track']];

class Page {
    constructor(ctx, eng) { this.ctx = ctx; this.eng = eng; this.note = ''; this.noteAt = 0; this.wrap = eng ? eng.guard.guard : (n, f) => f; }
    start() {
        this.loop = this.ctx.loop('MAIN', 4, () => this.wrap('page', () => this.draw())());
        const kick = () => { if (this.loop && this.loop.kick) this.loop.kick(); };
        this.kick = kick;
        if (this.eng) this.eng.on('status', kick);
        if (this.ctx.settings.onChange) this.ctx.settings.onChange(kick);
    }
    button(cv, x, y, w, h, s, on, run, key) {
        cv.roundRect(x, y, w, h, 10, on ? C.on : C.card);
        cv.text(s, x + w / 2, y + h / 2 + 8, 22, on ? C.ink : C.text, { align: 'center', font: on ? 'bold' : 'label', literal: true });
        cv.target(x, y, w, h, () => { this.wrap('button ' + key, run)(); this.kick(); }, key, 10);
    }
    say(s) { if (s) { this.note = s; this.noteAt = Date.now(); } }
    draw() {
        const ctx = this.ctx, d = ctx.display;
        if (d && d.sheet && d.canSheet && d.canSheet()) return null;     // the kit's settings list is over the page
        const cv = ctx.canvas(W, H), e = this.eng, get = (k) => ctx.settings.get(k), set = (k, v) => ctx.settings.set(k, v);
        cv.clear(C.bg);
        const st = e ? e.status() : null, on = get('enabled') !== false;
        G.frame(cv, ctx.theme(), [], -1, [{ text: st && st.showing ? 'ON THE CLUSTER: ' + st.look.toUpperCase() : 'BMW CLUSTER', color: st && st.showing ? C.good : C.dim }]);
        const L = { literal: true };
        this.button(cv, 24, 60, 330, 84, on ? 'Theme is ON' : 'Theme is OFF', on, () => set('enabled', !on), 'on');
        cv.text(st ? st.reason + (st.detail ? ': ' + st.detail : '') : 'Not started: see the log', 380, 95, 22, C.text, L);
        cv.text('Off brings BMW\'s own cluster back at once.', 380, 128, 18, C.dim, L);
        cv.text('Look', 24, 190, 18, C.dim, L);
        LOOKS.forEach((l, k) => this.button(cv, 24 + k * 236, 202, 224, 60, l[1], (get('look') || 'm') === l[0], () => set('look', l[0]), 'look' + l[0]));
        if (e && st) {
            this.button(cv, 1232, 202, 170, 60, st.demo ? 'Stop demo' : 'Play demo', st.demo, () => (st.demo ? e.stopDemo() : this.say(e.startDemo())), 'demo');
            this.button(cv, 1414, 202, 162, 60, 'Test grid', st.test, () => this.say(e.testPattern(!st.test)), 'test');
            st.lines.forEach((l, k) => {
                const y = 300 + k * 24;
                cv.text(l[0], 24, y, 17, C.dim, L);
                cv.text(String(l[1]).slice(0, 150), 190, y, 17, C.text, L);
            });
        }
        if (this.note && Date.now() - this.noteAt < 4000) { cv.roundRect(500, 440, 600, 48, 24, '#3a1d10'); cv.text(this.note, W / 2, 471, 20, C.text, { align: 'center', literal: true }); }
        return ctx.ui.image('MAIN_GFX', cv);
    }
}
module.exports = { Page };
