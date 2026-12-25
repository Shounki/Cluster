'use strict';
/**
 * hud.js - the head-up display beside the cluster theme: when it shows, and what goes out. Node 8.
 *
 * It shows only while the cluster theme does (the same safety rules) and the panel has been up for a moment, never while
 * another app holds the HUD (kit/hud_claim.js) or while a BMW route runs whose turns cannot be read: BMW's own
 * directions are hidden behind an app's HUD. cluster-render gives way to BMW's HUD lists and calls by itself.
 * Its errors stay here: the HUD goes for a minute, the cluster theme carries on.
 */
const { Canvas } = require('./kit/canvas');
const { HudClaim } = require('./kit/hud_claim');
const { Out, HUD_DEF } = require('./out');
const { buildHud } = require('./hud_view');
const Arrows = require('./rl_arrows');
const Accent = require('./accent');
const ID = 'bbc_cluster', AFTER_MS = 2000, REST_MS = 60000, ARM_MS = 1000;
const WH = [255, 255, 255, 255], DIM = [120, 110, 104, 255];

class Hud {
    constructor(o) { this.log = o.log; this.now = o.now; this.socket = o.socket; this.OutClass = o.Out || Out; this.out = null; this.why = 'off'; this.upAt = null; this.restAt = -1e12; this.key = ''; this.claim = new HudClaim(ID, o.log); this.view = null; this.armAt = 0; this.othersAt = -1e12; this.others = []; }
    /** want: the setting. panelUp: the cluster theme is on the panel. i: the view's data. */
    tick(want, panelUp, i) {
        const now = this.now();
        try {
            if (!want || now - this.restAt < REST_MS) { this.why = want ? 'resting after an error' : 'off'; this._close(); return; }
            if (!panelUp) { this.upAt = null; this.why = 'waiting for the cluster theme'; this._hide(); return; }
            if (this.upAt === null) this.upAt = now;
            if (now - this.upAt < AFTER_MS) return;
            if (now - this.othersAt > 2000) { this.othersAt = now; this.others = HudClaim.others(ID); }
            if (this.others.length) { this.why = 'another app has the HUD: ' + this.others.join(', '); this._hide(); return; }
            if (i.nav.giveWay) { this.why = 'BMW\'s own directions'; this._hide(); return; }
            if (!this.out) { this.out = new this.OutClass({ log: this.log, now: this.now, socket: this.socket, def: HUD_DEF }); this.out.start(); }
            const s = this.out.state();
            if (s.quarantine || s.layerError) { this.why = s.quarantine || s.layerError; this._hide(); return; }
            if (s.link !== 'ready') { this.why = s.link; return; }
            this.why = s.target;
            this.claim.hold(true);
            this.view = buildHud(i);
            this.out.batch(() => {
                if (this.view.turn && this.view.key !== this.key) { this.key = this.view.key; this._draw(this.view.turn, Accent.at(Accent.get(this.view.acc.id), 480, true).rgb.map((v) => Math.round(v * 255)).concat([255])); }
                this.out.setShown(true, false);
                this.out.apply(this.view);
                if (now - this.armAt >= ARM_MS) { this.armAt = now; this.out.watchdog(true); }
            });
        } catch (e) { this.log.error('HUD: ' + (e && e.stack || e)); this.restAt = now; this._close(); }
    }
    /** The arrow and the lanes, only when the turn changes. */
    _draw(m, col) {
        const a = new Canvas(110, 110);
        Arrows.drawArrow(a, m, 55, 55, 1.25, col, DIM);
        this.out.paint('arrow', Buffer.from(a.d.buffer, a.d.byteOffset, a.d.length));
        if (m.lanes) { const l = new Canvas(150, 48); Arrows.drawLanes(l, m.lanes, 6, 24, Math.min(24, 138 / Math.min(6, m.lanes.lanes.length)), WH, DIM); this.out.paint('lanes', Buffer.from(l.d.buffer, l.d.byteOffset, l.d.length)); }
    }
    _hide() { this.claim.hold(false); if (this.out && this.out.shown) this.out.setShown(false, false); }
    _close() { this.claim.hold(false); if (this.out) { this.out.stop(); this.out = null; this.key = ''; } }
    stop() { this._close(); }
}
module.exports = { Hud };
