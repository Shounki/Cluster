'use strict';
/**
 * BBC Cluster - an instrument cluster theme for one 2021 G82 M4 with iDrive 7: Road, Sport (M1) and Track (M2).
 * The platform starts it with the car (app.json "autostart"); the centre screen's pages (center.js) are for looking and for changes. It listens to the car and
 * draws; it never writes to a control unit. An exit counts as a crash on the car, so a failed start logs and stays idle.
 */
const mgu = require('./kit/mgu');
const { Engine } = require('./engine');
const { Center } = require('./center');
let feed = null;
function start(bg) {
    try {
        // the bench on a computer sets BBC_FEED; on the car it is never set
        const signals = process.env.BBC_FEED ? (feed = feed || require('./mt_emufeed').create(process.env.BBC_FEED, bg.log)) : bg.signals;
        const eng = new Engine({ log: bg.log, settings: bg.settings, signals, dataDir: bg.dataDir });
        if (feed && process.env.BBC_BENCH) eng.dme = require(process.env.BBC_BENCH).dme(eng);
        if (feed && process.env.BBC_BENCH) require(process.env.BBC_BENCH).nav(signals);
        if (feed && process.env.BBC_BENCH) eng.wheel = require(process.env.BBC_BENCH).wheel;
        eng.start();
        if (feed) feed.attach({ engine: Object.assign(Object.create(eng), { simulateBc: () => eng.nextPage(), restore() {}, resume() {}, watchdogTest() {} }), settings: bg.settings });
        process.on('exit', () => { try { eng.stop(); } catch (e) { /* exiting anyway */ } });
        return eng;
    } catch (e) { bg.log.error('BBC Cluster failed to start: ' + (e && e.stack || e)); return null; }
}
mgu.run({
    background: (bg) => start(bg),
    start(ctx) {
        try { new Center(ctx, ctx.background || start(ctx)).start(); } catch (e) { ctx.log.error('page failed: ' + (e && e.stack || e)); }
    },
});
