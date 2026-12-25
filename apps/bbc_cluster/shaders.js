'use strict';
/**
 * shaders.js - the theme's fragment shaders, GLSL ES 1.00 (v_uv 0,0 at the layer's top left). Node 8.
 * Small on purpose: at most one texture read, short loops with fixed bounds, few uniforms. Everything fades with u_alive,
 * which the watchdog lets go to 0 when the app hangs. Colours are straight (not premultiplied).
 */
const HEAD = '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\nvarying vec2 v_uv;\nuniform vec4 u_rect;\nuniform float u_alive;\nuniform float u_dim;\n' + require('./accent').GLSL;
// u_mvp, u_mv, u_m, u_v, u_p and u_normal are the renderer's own: never a uniform's name here
const ORANGE = 'vec3(0.957, 0.416, 0.122)', RED = 'vec3(1.0, 0.169, 0.227)', WHITE = 'vec3(0.965, 0.945, 0.918)';

/** A plate: the static picture, with BMW's gear block left open and the window for the phone's map. */
const plate = (kind) => HEAD + `uniform sampler2D u_plate;
uniform vec4 u_gear;
uniform float u_map;
void main() {
    vec2 p = v_uv * vec2(1920.0, 720.0);
    vec3 col = texture2D(u_plate, v_uv).rgb * u_dim;
    vec2 g = max(u_gear.xy - p, p - u_gear.xy - u_gear.zw);
    float a = step(0.0, max(g.x, g.y));
${kind === 'road' ? `    float inner = p.y < 350.0 ? mix(327.0, 134.8, (p.y - 84.0) / 266.0) : mix(134.8, 282.0, (p.y - 350.0) / 262.0);
    float side = min(p.x, 1920.0 - p.x) - max(inner + 70.0, 318.0);
    float hole = smoothstep(4.0, 150.0, side) * smoothstep(94.0, 146.0, p.y) * smoothstep(602.0, 552.0, p.y);
    // the two dials and their words stay on black
    hole *= 1.0 - smoothstep(640.0, 590.0, min(p.x, 1920.0 - p.x)) * smoothstep(395.0, 440.0, p.y);` : `    // the whole left panel is the map: in from its two leaning edges on the left and the black bar on the right, under the title
    float e = min(0.8317 * (p.x - 20.0) - 0.5556 * (345.0 - p.y), 0.8654 * (p.x - 20.0) - 0.5012 * (p.y - 345.0));
    e = min(e, 0.8799 * (988.0 - p.x) - 0.4751 * (p.y - 92.0));
    e = min(e, min(p.y - 103.0, (600.0 - p.y) * 0.6));
    float bar = max(p.y - 148.0, max(0.8716 * (220.0 - p.x) + 0.4903 * (p.y - 84.0), 0.8716 * (p.x - 802.0) + 0.4903 * (p.y - 84.0)));
    float hole = 0.95 * smoothstep(3.0, 36.0, e) * smoothstep(1.0, 9.0, bar);`}
    gl_FragColor = vec4(tint(col), a * (1.0 - hole * u_map) * u_alive);
}`;

/**
 * A rev or speed band between two rails that bend once: filled from the bottom up to the value, a white pointer across it.
 * u_x / u_w: the outer rail's x and the band's width at u_y (bottom, bend, top). u_rev: pointer y, y where red starts,
 * tick spacing in px (0 none), the shift flash. u_side 1: mirrored about the panel's middle.
 */
const band = () => HEAD + `uniform vec3 u_x;
uniform vec3 u_w;
uniform vec3 u_y;
uniform vec4 u_rev;
uniform float u_side;
void main() {
    vec2 p = u_rect.xy + v_uv * u_rect.zw;
    float x = u_side > 0.5 ? 1920.0 - p.x : p.x;
    bool low = p.y > u_y.y;
    float t = low ? (p.y - u_y.y) / (u_y.x - u_y.y) : (p.y - u_y.z) / (u_y.y - u_y.z);
    float xo = low ? mix(u_x.y, u_x.x, t) : mix(u_x.z, u_x.y, t);
    float w = low ? mix(u_w.y, u_w.x, t) : mix(u_w.z, u_w.y, t);
    float d = x - xo;
    float inY = step(u_y.z, p.y) * step(p.y, u_y.x);
    float inside = smoothstep(0.0, 1.2, d) * smoothstep(0.0, 1.2, w - d) * inY;
    float lit = step(u_rev.x, p.y);
    float redZone = step(p.y, u_rev.y);
    float up = (u_y.x - p.y) / (u_y.x - u_y.z);
    vec3 col = mix(${ORANGE} * 0.72, ${ORANGE} + vec3(0.05, 0.12, 0.13), clamp(up * 1.25, 0.0, 1.0));
    col = mix(col, ${RED}, redZone);
    float a = inside * max(lit, redZone * u_rev.w);
    if (u_rev.z > 0.0) {
        float k = (u_y.x - p.y) / u_rev.z;
        float n = abs(k - floor(k + 0.5)) * u_rev.z;
        float major = step(abs(fract(floor(k + 0.5) * 0.5)), 0.1);
        float tick = (1.0 - smoothstep(1.0, 2.0, n)) * step(w - mix(16.0, 26.0, major), d) * step(d, w - 7.0) * lit * inside;
        col = mix(col, vec3(1.0), tick);
    }
    float ptr = (1.0 - smoothstep(3.6, 4.8, abs(p.y - u_rev.x))) * smoothstep(-9.0, -7.0, d) * smoothstep(-9.0, -7.0, w - d);
    col = mix(col, vec3(1.0), ptr);
    // a light colour: a dark edge under the white pointer keeps it in sight
    float edge = step(2.5, u_acc.w) * step(u_acc.w, 3.5) * step(4.6, p.y - u_rev.x) * step(p.y - u_rev.x, 8.5) * inside;
    gl_FragColor = vec4(mix(tint(col), vec3(0.05), edge) * u_dim, max(a, ptr) * u_alive);
}`;

/**
 * Up to N slanted bars: u_a (x, y, w, h), u_b (lean, colour, alpha, notches). x is the bottom left corner. Notches: one
 * every so many px along the bar, up from the bottom when negative; light on an empty bar, dark on a lit one.
 */
const BARS = 10;
const bars = () => HEAD + `uniform vec4 u_a[${BARS}];
uniform vec4 u_b[${BARS}];
void main() {
    vec2 p = u_rect.xy + v_uv * u_rect.zw;
    vec4 o = vec4(0.0);
    for (int i = 0; i < ${BARS}; i++) {
        vec4 a = u_a[i], b = u_b[i];
        float x = p.x - a.x - (a.y + a.w - p.y) * b.x;
        float dx = min(x, a.z - x), dy = min(p.y - a.y, a.y + a.w - p.y);
        float c = clamp(dx + 0.5, 0.0, 1.0) * clamp(dy + 0.5, 0.0, 1.0) * b.z;
        vec3 k = b.y < 0.5 ? ${ORANGE} : b.y < 1.5 ? ${WHITE} : b.y < 2.5 ? vec3(0.153, 0.145, 0.141) : b.y < 3.5 ? vec3(0.42, 0.34, 0.29) : ${RED};
        float at = b.w > 0.0 ? x : a.y + a.w - p.y, ev = max(abs(b.w), 1.0), n = floor(at / ev + 0.5);
        float cut = step(0.5, abs(b.w)) * step(0.5, n) * clamp(2.0 - abs(at - n * ev), 0.0, 1.0);
        k = mix(k, b.y > 1.5 && b.y < 2.5 ? vec3(0.64, 0.616, 0.584) : vec3(0.08, 0.05, 0.04), cut);
        o = vec4(mix(o.rgb, k, c), max(o.a, c));
    }
    gl_FragColor = vec4(tint(o.rgb) * u_dim, o.a * u_alive);
}`;

/** The BC pages' small pictures, drawn for u_size px: u_page 1 cover stripes, 3 the car, 4 the G-meter (u_dot: its dot), 6 the M setup. */
const pic = () => HEAD + `uniform float u_page;
uniform vec2 u_dot;
uniform vec2 u_size;
float box(vec2 p, vec2 h, float r) { vec2 q = abs(p) - h + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
void main() {
    vec2 p = (v_uv - 0.5) * u_size;
    vec3 col = ${WHITE};
    float a = 0.0;
    if (u_page < 2.0) {
        float x = p.x + p.y * 0.25;
        a = clamp(80.0 - abs(x) + 0.5, 0.0, 1.0) * clamp(80.0 - abs(p.y) + 0.5, 0.0, 1.0);
        float s = step(fract((x + 80.0) / 40.0), 0.42);
        col = mix(vec3(0.30, 0.12, 0.05), ${ORANGE} * (0.45 + 0.5 * floor((x + 80.0) / 40.0) / 3.0), s);
    } else if (u_page < 3.5) {
        float body = box(p, vec2(50.0, 138.0), 34.0);
        float glass = min(box(p - vec2(0.0, -42.0), vec2(34.0, 18.0), 8.0), box(p - vec2(0.0, 84.0), vec2(32.0, 13.0), 7.0));
        float tyres = box(vec2(abs(p.x) - 53.0, abs(p.y) - 84.0), vec2(7.0, 25.0), 4.0);
        float edge = 1.0 - smoothstep(0.8, 2.2, abs(body));
        float fill = 1.0 - smoothstep(-0.7, 0.7, body);
        a = max(fill, 1.0 - smoothstep(-0.7, 0.7, tyres));
        col = mix(${ORANGE}, mix(vec3(0.23, 0.21, 0.20), vec3(0.07), 1.0 - smoothstep(-0.7, 0.7, glass)), fill);
        col = mix(col, vec3(0.64, 0.62, 0.58), edge);
    } else if (u_page < 5.0) {
        float r = length(p);
        float ring = min(abs(r - 130.0), min(abs(r - 86.0), abs(r - 43.0)));
        float ax = min(abs(p.x), abs(p.y));
        a = max(1.0 - smoothstep(0.8, 1.9, ring), (1.0 - smoothstep(0.6, 1.5, ax)) * step(r, 130.0)) * 0.9;
        col = vec3(0.45, 0.40, 0.36);
        float dot_ = 1.0 - smoothstep(12.0, 13.5, length(p - u_dot));
        col = mix(col, ${ORANGE}, dot_);
        a = max(a, dot_);
    } else {
        // Setup: four rows of 66 px, an icon and three steps each; u_dot packs the levels, 0..3 each
        vec2 q = v_uv * u_size;
        float row = min(floor(q.y / 66.0), 3.0);
        float pack = row < 1.5 ? u_dot.x : u_dot.y;
        float hi = floor(pack / 4.0 + 0.01);
        float lv = mod(row, 2.0) < 0.5 ? pack - 4.0 * hi : hi;
        q.y -= row * 66.0;
        float bx = q.x - 60.0 - (50.0 - q.y) * 0.25;
        float seg = floor(bx / 122.0), sx = bx - seg * 122.0;
        float in_ = step(0.0, bx) * step(bx, 362.0) * clamp(min(sx, 118.0 - sx) + 0.5, 0.0, 1.0) * clamp(3.5 - abs(q.y - 46.5), 0.0, 1.0);
        vec2 c = q - vec2(24.0, 30.0);
        float r = length(c), d;
        if (row < 0.5) d = min(max(abs(r - 17.0), c.y - 11.0), max(abs(dot(c, vec2(0.7, 0.72))) - 0.3, max(r - 11.0, c.y)));
        else if (row < 1.5) {
            vec2 e = vec2(dot(c, vec2(0.7071)), dot(c, vec2(-0.7071, 0.7071)));
            d = min(max(abs(e.y), abs(e.x) - 19.0), max(abs(mod(e.x + 3.5, 7.0) - 3.5), max(abs(e.y) - 8.0, abs(e.x) - 11.0)));
        } else if (row < 2.5) d = min(abs(r - 17.0), max(min(abs(c.y), max(abs(c.x), -c.y)), r - 17.0));
        else d = min(abs(r - 10.0), max(abs(r - 18.0), abs(c.y) - 12.0));
        float ic = 1.0 - smoothstep(1.0, 2.2, d);
        col = in_ > 0.0 ? mix(vec3(0.42, 0.34, 0.29), ${ORANGE}, step(seg + 0.5, lv)) : col;
        a = max(in_, ic);
    }
    gl_FragColor = vec4(tint(col) * u_dim, a * u_alive);
}`;

/** The song's cover, its corners rounded. */
const cover = () => HEAD + `uniform sampler2D u_pic;
void main() {
    vec2 h = u_rect.zw * 0.5, q = abs(v_uv * u_rect.zw - h) - h + 12.0;
    float d = length(max(q, 0.0)) - 12.0;
    gl_FragColor = vec4(texture2D(u_pic, v_uv).rgb * u_dim, clamp(0.5 - d, 0.0, 1.0) * u_alive);
}`;

/** BBC BUILT / SHERGILL: white from its coverage picture, and the orange line under it. */
const badge = (line) => HEAD + `uniform sampler2D u_badge;
void main() {
    vec2 p = u_rect.xy + v_uv * u_rect.zw;
    float a = texture2D(u_badge, v_uv).r;
    float x = (p.x - ${line[0].toFixed(1)}) / ${line[2].toFixed(1)};
    float l = step(${line[1].toFixed(1)}, p.y) * step(p.y, ${(line[1] + line[3]).toFixed(1)}) * smoothstep(0.0, 0.25, x) * smoothstep(1.0, 0.8, x);
    vec3 col = mix(mix(${ORANGE}, vec3(1.0, 0.82, 0.68), smoothstep(0.25, 0.8, x)), vec3(1.0), a);
    gl_FragColor = vec4(tint(col) * u_dim, max(a, l) * u_alive);
}`;

/** Parked only: a grid every 100 px and the hood line as measured on an X3, to photograph. */
const test = () => HEAD + `void main() {
    vec2 p = v_uv * vec2(1920.0, 720.0);
    vec2 g = min(mod(p, 100.0), 100.0 - mod(p, 100.0));
    float l = 1.0 - step(1.0, min(g.x, g.y));
    float h = 1.0 - step(2.0, min(abs(p.x - 960.0), abs(p.y - 360.0)));
    gl_FragColor = vec4(tint(mix(vec3(0.02), mix(vec3(0.5), ${ORANGE}, h), max(l, h))), u_alive);
}`;
/* ---- the head-up display: black is see-through there ---- */
/**
 * The rev band as in the M head-up display of iDrive 7: a white line that climbs at 40 degrees, bends softly and runs on
 * dead level, the band hanging under it, notches down from the line, the leaning shift boxes over it. 69.8 px per
 * thousand all along the line (RAIL in hud_view.js has the same figures).
 * u_rev: revs in thousands (-1 none), boxes lit of six, 1 the last three red / 2 all red, 1 with boxes.
 */
const tach = () => HEAD + `uniform vec4 u_rev;
void main() {
    vec2 p = u_rect.xy + v_uv * u_rect.zw;
    vec2 q = p - vec2(287.9, 264.0), g = p - vec2(138.0, 228.0);
    float phi = atan(-q.x, -q.y);
    float n, s;
    if (q.x > 0.0) { n = p.y - 140.0; s = 178.4 + q.x; }
    else if (phi < 0.698 && q.y < 0.0) { n = 124.0 - length(q); s = 91.9 + (0.698 - phi) * 124.0; }
    else { n = dot(g, vec2(0.6428, 0.766)); s = dot(g, vec2(0.766, -0.6428)); }
    float val = s / 69.8;
    float along = smoothstep(-0.7, 0.7, s + 0.5) * smoothstep(-0.7, 0.7, 558.9 - s);
    float band = smoothstep(1.6, 2.6, n) * smoothstep(17.0, 16.0, n) * along;
    float zone = step(7.2, val);
    float inset = smoothstep(4.6, 5.6, n) * smoothstep(13.4, 12.4, n);
    vec3 col = mix(vec3(0.27, 0.25, 0.235), vec3(0.62, 0.13, 0.18), zone * inset);
    col = mix(col, mix(${ORANGE}, ${RED}, zone), step(val, u_rev.x));
    float a = band;
    float line = smoothstep(-2.0, -1.0, n) * smoothstep(2.2, 1.2, n) * along;
    float k = floor(val + 0.5);
    float px = abs(s - k * 69.8);
    float major = step(abs(fract(k * 0.5)), 0.1);
    float depth = mix(8.0, 11.5, major);
    float tick = smoothstep(0.7, -0.5, px - mix(3.6, 1.0, clamp(n / depth, 0.0, 1.0)) * mix(0.7, 1.0, major)) * step(0.0, n) * step(n, depth) * step(-0.05, val) * step(val, 8.05);
    float ptr = smoothstep(3.2, 2.2, abs(s - u_rev.x * 69.8)) * step(-5.0, n) * step(n, 21.0) * step(0.0, u_rev.x);
    float w = max(max(line, tick), ptr);
    col = mix(col, vec3(1.0), w);
    a = max(a, w);
    float bx = p.x - 262.0 - (134.0 - p.y) * 0.95;
    float cell = floor(bx / 42.6), cx = bx - cell * 42.6;
    float e = min(min(cx, 36.0 - cx) * 0.725, min(p.y - 111.0, 134.0 - p.y));
    float in_ = clamp(e + 0.5, 0.0, 1.0) * step(0.0, cell) * step(cell, 8.0) * u_rev.w;
    float last = step(5.5, cell);
    float lit = max(step(cell + 0.5, u_rev.y) * (1.0 - last), max(step(1.5, u_rev.z), step(0.5, u_rev.z) * last));
    vec3 bc = mix(${ORANGE}, ${RED}, max(last, step(1.5, u_rev.z)));
    float rim = 1.0 - smoothstep(1.3, 2.1, e);
    vec3 off = mix(vec3(0.62, 0.27, 0.08), vec3(0.72, 0.17, 0.23), last);
    col = mix(col, mix(off, bc, lit), step(0.001, in_));
    a = max(a, in_ * max(lit, rim));
    float gap = u_rev.x * 69.8 - s;
    float edge = step(2.5, u_acc.w) * step(u_acc.w, 3.5) * band * (1.0 - ptr) * step(3.0, gap) * step(gap, 6.5);
    gl_FragColor = vec4(mix(tint(col), vec3(0.0), edge), a * u_alive);
}`;
/** Black over all of the head-up display: it hides the phone's map there (another app's layer) while other things show. */
const black = () => HEAD + `void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, u_alive); }`;
/** A picture the app drew (the turn's arrow, the lanes). */
const picture = () => HEAD + `uniform sampler2D u_pic;
void main() { vec4 c = texture2D(u_pic, v_uv); gl_FragColor = vec4(c.rgb, c.a * u_alive); }`;
/** The G-meter's ring and dot; u_dot from the middle, px. */
const dot = () => HEAD + `uniform vec2 u_dot;
void main() {
    vec2 p = (v_uv - 0.5) * u_rect.zw;
    float ring = 1.0 - smoothstep(0.9, 1.9, abs(length(p) - 29.0));
    float d = 1.0 - smoothstep(5.5, 6.6, length(p - u_dot));
    gl_FragColor = vec4(tint(mix(vec3(1.0), ${ORANGE}, d)), max(ring, d) * u_alive);
}`;
module.exports = { plate, band, bars, pic, cover, badge, test, tach, black, picture, dot, BARS };
