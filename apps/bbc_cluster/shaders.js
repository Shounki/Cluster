'use strict';
/**
 * shaders.js - the theme's fragment shaders, GLSL ES 1.00 (v_uv 0,0 at the layer's top left). Node 8.
 * Small on purpose: at most one texture read, short loops with fixed bounds, few uniforms. Everything fades with u_alive,
 * which the watchdog lets go to 0 when the app hangs. Colours are straight (not premultiplied).
 */
const HEAD = '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\nvarying vec2 v_uv;\nuniform vec4 u_rect;\nuniform float u_alive;\nuniform float u_dim;\n';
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
${kind === 'road' ? `    float inner = p.y < 345.0 ? mix(492.0, 364.0, (p.y - 95.0) / 250.0) : mix(364.0, 502.0, (p.y - 345.0) / 240.0);
    float side = min(p.x, 1920.0 - p.x) - inner;
    float hole = smoothstep(4.0, 250.0, side) * step(99.0, p.y) * step(p.y, 581.0);` : `    vec2 h = max(vec2(276.0, 170.0) - p, p - vec2(680.0, 528.0));
    float hole = 1.0 - smoothstep(-16.0, 0.0, max(h.x, h.y));`}
    gl_FragColor = vec4(col, a * (1.0 - hole * u_map) * u_alive);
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
    gl_FragColor = vec4(col * u_dim, max(a, ptr) * u_alive);
}`;

/** Up to N slanted bars: u_a (x, y, w, h), u_b (lean, colour, alpha, corner). x is the bottom left corner. */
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
        o = vec4(mix(o.rgb, k, c), max(o.a, c));
    }
    gl_FragColor = vec4(o.rgb * u_dim, o.a * u_alive);
}`;

/** The BC pages' small pictures: u_page 1 cover stripes, 3 the car, 4 the G-meter (u_dot: its dot), 6 the M setup. */
const pic = () => HEAD + `uniform float u_page;
uniform vec2 u_dot;
float box(vec2 p, vec2 h, float r) { vec2 q = abs(p) - h + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
void main() {
    vec2 p = (v_uv - 0.5) * u_rect.zw;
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
        vec2 q = v_uv * u_rect.zw;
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
    gl_FragColor = vec4(col * u_dim, a * u_alive);
}`;

/** BBC BUILT / SHERGILL: white from its coverage picture, and the orange line under it. */
const badge = (line) => HEAD + `uniform sampler2D u_badge;
void main() {
    vec2 p = u_rect.xy + v_uv * u_rect.zw;
    float a = texture2D(u_badge, v_uv).r;
    float x = (p.x - ${line[0].toFixed(1)}) / ${line[2].toFixed(1)};
    float l = step(${line[1].toFixed(1)}, p.y) * step(p.y, ${(line[1] + line[3]).toFixed(1)}) * smoothstep(0.0, 0.25, x) * smoothstep(1.0, 0.8, x);
    vec3 col = mix(mix(${ORANGE}, vec3(1.0, 0.82, 0.68), smoothstep(0.25, 0.8, x)), vec3(1.0), a);
    gl_FragColor = vec4(col * u_dim, max(a, l) * u_alive);
}`;

/** Parked only: a grid every 100 px and the hood line as measured on an X3, to photograph. */
const test = () => HEAD + `void main() {
    vec2 p = v_uv * vec2(1920.0, 720.0);
    vec2 g = min(mod(p, 100.0), 100.0 - mod(p, 100.0));
    float l = 1.0 - step(1.0, min(g.x, g.y));
    float h = 1.0 - step(2.0, min(abs(p.x - 960.0), abs(p.y - 360.0)));
    gl_FragColor = vec4(mix(vec3(0.02), mix(vec3(0.5), ${ORANGE}, h), max(l, h)), u_alive);
}`;
module.exports = { plate, band, bars, pic, badge, test, BARS };
