'use strict';
/**
 * accent.js - the theme's colour, by the G82's interior colours. Pure, Node 8.
 *
 * Everything is drawn in Kyalami Orange; for another colour, what is orange (and the browns made of it) is turned into it
 * on the way out: the same sum here and in shaders.js. Greys, white and the red of the redline stay, but with a red
 * interior the warnings turn yellow: red on red would hide the shift light.
 * rgb: how it looks on a black screen, not a leather sample. mode: 0 as drawn, 1 tinted, 2 red (yellow warnings), 3 light
 * (a dark edge beside the white pointer), 4 two colours: blue on the left, red (as mode 2) on the right. ink: the text on a filled patch.
 */
const DARK = [0.06, 0.06, 0.065, 1], LIGHT = [1, 1, 1, 1];
const LIST = [
    ['kyalami', 'Kyalami Orange', [0.957, 0.416, 0.122], 0, [0.11, 0.04, 0.015, 1]],
    ['silverstone', 'Silverstone', [0.80, 0.82, 0.84], 3, DARK],
    ['yasmarina', 'Yas Marina Blue', [0.15, 0.65, 0.92], 1, DARK],
    ['black', 'Black', [0.52, 0.54, 0.57], 1, DARK],
    ['ivory', 'Ivory White', [0.91, 0.86, 0.75], 3, DARK],
    ['fjord', 'Fjord Blue', [0.27, 0.45, 0.80], 1, LIGHT],
    ['fiona', 'Fiona Red', [0.80, 0.16, 0.24], 2, LIGHT],
    ['tartufo', 'Tartufo', [0.70, 0.47, 0.31], 1, DARK],
    ['mblue', 'Blue / Red', [0.10, 0.44, 0.95], 4, LIGHT],
].map((q) => ({ id: q[0], name: q[1], rgb: q[2], mode: q[3], ink: q[4], u: q[2].concat([q[3]]) }));
/** Blue / Red: where one turns into the other, x of the middle and the half width of the change: the cluster, the HUD. */
const SPLIT = { panel: [930, 70], hud: [330, 80] }, BLUE = [0.10, 0.44, 0.95], RED = [0.90, 0.10, 0.15];
const SIDES = [{ id: 'mblue', rgb: BLUE, mode: 1 }, { id: 'mblue', rgb: RED, mode: 2 }];
LIST.filter((a) => a.mode === 4).forEach((a) => { a.red = '#e61a26'; a.u = SPLIT.panel.concat([0, 4]); a.uHud = SPLIT.hud.concat([0, 4]); });
/** The accent at x of the cluster (or the HUD): itself but for Blue / Red. */
const at = (a, x, hud) => (a.mode === 4 ? SIDES[x > SPLIT[hud ? 'hud' : 'panel'][0] ? 1 : 0] : a);
const WARN = [1, 0.82, 0.12];
const get = (id) => LIST.find((a) => a.id === id) || LIST[0];
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** [r, g, b(, a)] 0..1 in the theme's orange -> the same in accent a. */
function tint(a, c) {
    if (!a.mode) return c;
    if (a.mode === 4) return tint(SIDES[0], c);
    const mx = Math.max(c[0], c[1], c[2]), d = mx - Math.min(c[0], c[1], c[2]);
    if (mx > c[0] || d < 0.0001) return c;
    const s = d / mx, h = (c[1] - c[2]) / d, o = ss(0.1, 0.22, h), wo = o * (1 - ss(0.78, 0.9, h)) * ss(0.06, 0.2, s), wr = (1 - o) * ss(0.2, 0.4, s) * (a.mode === 2 ? 1 : 0), k = Math.min(1, s / 0.873);
    const out = [0, 1, 2].map((j) => { const t = mx * (1 + (a.rgb[j] / 0.957 - 1) * k), w = mx * (1 + (WARN[j] - 1) * k); return Math.min(1, c[j] * (1 - wo - wr) + t * wo + w * wr); });
    return c.length > 3 ? out.concat([c[3]]) : out;
}
/** '#rrggbb' the same way. */
function hex(a, s) {
    if (!a.mode) return s;
    const n = parseInt(s.slice(1), 16);
    return '#' + tint(a, [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]).map((v) => ('0' + Math.round(v * 255).toString(16)).slice(-2)).join('');
}
const GLSL = `uniform vec4 u_acc;
vec3 tint(vec3 c) {
    if (u_acc.w < 0.5) return c;
    float mx = max(c.r, max(c.g, c.b)), d = mx - min(c.r, min(c.g, c.b));
    if (mx > c.r + 0.0005 || d < 0.0005) return c;
    float two = step(3.5, u_acc.w), r = two * smoothstep(u_acc.x - u_acc.y, u_acc.x + u_acc.y, u_rect.x + v_uv.x * u_rect.z);
    vec3 A = mix(u_acc.rgb, mix(vec3(0.10, 0.44, 0.95), vec3(0.90, 0.10, 0.15), r), two);
    float s = d / mx, h = (c.g - c.b) / d, o = smoothstep(0.1, 0.22, h);
    float wo = o * (1.0 - smoothstep(0.78, 0.9, h)) * smoothstep(0.06, 0.2, s);
    float wr = (1.0 - o) * smoothstep(0.2, 0.4, s) * mix(step(1.5, u_acc.w) * step(u_acc.w, 2.5), r, two);
    float k = min(1.0, s / 0.873);
    vec3 t = mx * mix(vec3(1.0), A / 0.957, k), w = mx * mix(vec3(1.0), vec3(1.0, 0.82, 0.12), k);
    return c * (1.0 - wo - wr) + t * wo + w * wr;
}
`;
module.exports = { LIST, get, at, tint, hex, GLSL };
