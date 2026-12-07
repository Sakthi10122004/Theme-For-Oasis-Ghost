#!/usr/bin/env node
/**
 * Builds assets/built/oasis.min.css from the files in assets/css/.
 *
 *   npm run build
 *
 * 1. BUNDLE — the files are joined in the order default.hbs used to load
 *    them, so the cascade (which rule wins) is unchanged. Comments and extra
 *    whitespace are stripped; strings and url() contents are left untouched.
 *
 * 2. PROPORTIONAL SCALING — so every screen of the same kind looks identical:
 *
 *      Phones   (< 768px)    designed at 390px  -> scaled to the screen width
 *      Tablets  (768-1199px) unchanged (16px base, original breakpoints)
 *      Desktops (>= 1200px)  designed at 1440px -> scaled to the screen width
 *
 *    a) Every px length (except hairlines <= 1px) becomes rem, and the root
 *       font-size is set from the viewport width (assets/css/scale.css).
 *       At 390px / 1440px / any tablet, 1rem = 16px, so those sizes render
 *       exactly as written; other widths are the same design, scaled.
 *    b) Breakpoints that fall INSIDE the phone or desktop range are rewritten
 *       so they always behave as they do at 390px / 1440px. Without this,
 *       e.g. a 360px phone and a 430px phone, or a 1280px laptop and a 1920px
 *       monitor, would still get different layouts.
 *
 *    Keep writing source CSS in px with normal media queries — the build
 *    handles the conversion. Breakpoints between 768px and 1199px (tablet)
 *    are never changed.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ORDER = [
    'styles', 'index', 'about', 'author', 'tag', 'post', 'page',
    'error', 'network', 'blog', 'events', 'forms', 'responses'
];
const RAW = ['scale']; // appended last, not transformed (defines the scaling itself)

// ---- scaling model (keep in sync with assets/css/scale.css) ----
const PHONE_MAX = 767;     // phones: 0 .. 767
const DESKTOP_MIN = 1200;  // desktops: 1200 .. infinity
const PHONE_REF = 390;     // phone design width
const DESKTOP_REF = 1440;  // desktop design width
const NEVER = 99999;
const BASE = 16;

const srcDir = path.join(__dirname, 'assets', 'css');
const outDir = path.join(__dirname, 'assets', 'built');
const outFile = path.join(outDir, 'oasis.min.css');

function minify(css) {
    let out = '';
    let i = 0;
    const n = css.length;
    while (i < n) {
        const c = css[i];
        if (c === '/' && css[i + 1] === '*') {                // comment
            const end = css.indexOf('*/', i + 2);
            i = end === -1 ? n : end + 2;
            continue;
        }
        if (c === '"' || c === "'") {                         // string: verbatim
            let j = i + 1;
            while (j < n && css[j] !== c) j += css[j] === '\\' ? 2 : 1;
            out += css.slice(i, j + 1);
            i = j + 1;
            continue;
        }
        if (/\s/.test(c)) {                                   // collapse whitespace
            while (i < n && /\s/.test(css[i])) i++;
            out += ' ';
            continue;
        }
        out += c;
        i++;
    }
    // drop spaces around structural characters (not ':' — "a :hover" != "a:hover")
    return out.replace(/ ?([{};,]) ?/g, '$1').replace(/;}/g, '}').trim();
}

/** Rewrite one (min|max)-width feature so phones act like 390px and desktops like 1440px. */
function rewriteFeature(kind, x) {
    if (kind === 'max') {
        if (x <= PHONE_MAX) return PHONE_REF <= x ? PHONE_MAX : 0;          // 0 = never matches
        if (x >= DESKTOP_MIN) return DESKTOP_REF <= x ? NEVER : DESKTOP_MIN - 1;
        return x;                                                           // tablet range
    }
    if (x <= PHONE_MAX) return PHONE_REF >= x ? 0 : PHONE_MAX + 1;          // 0 = always matches
    if (x >= DESKTOP_MIN) return DESKTOP_REF >= x ? DESKTOP_MIN : NEVER;
    return x;
}

function rewriteMediaPrelude(prelude) {
    return prelude.replace(/\((min|max)-width:\s*([\d.]+)px\)/g, (m, kind, num) =>
        `(${kind}-width:${rewriteFeature(kind, parseFloat(num))}px)`);
}

function pxToRem(text) {
    return text.replace(/(-?)(\d*\.?\d+)px\b/g, (m, sign, num) => {
        const v = parseFloat(num);
        if (v <= 1) return m;                        // keep hairlines crisp
        const rem = +(v / BASE).toFixed(4);
        return `${sign}${rem}rem`;
    });
}

/** Apply media rewriting + px->rem to minified CSS, skipping strings and url(). */
function scale(css) {
    let out = '';
    let buf = '';
    let i = 0;
    const n = css.length;
    const flush = () => { out += pxToRem(buf); buf = ''; };
    while (i < n) {
        const c = css[i];
        if (c === '"' || c === "'") {
            flush();
            let j = i + 1;
            while (j < n && css[j] !== c) j += css[j] === '\\' ? 2 : 1;
            out += css.slice(i, j + 1);
            i = j + 1;
            continue;
        }
        if (css.startsWith('url(', i)) {
            flush();
            const end = css.indexOf(')', i);
            out += css.slice(i, end + 1);
            i = end + 1;
            continue;
        }
        if (css.startsWith('@media', i)) {
            flush();
            const end = css.indexOf('{', i);
            out += rewriteMediaPrelude(css.slice(i, end));
            i = end;
            continue;
        }
        buf += c;
        i++;
    }
    flush();
    return out;
}

const all = ORDER.concat(RAW);
const missing = all.filter(f => !fs.existsSync(path.join(srcDir, f + '.css')));
if (missing.length) {
    console.error('Missing CSS files: ' + missing.join(', '));
    process.exit(1);
}

const read = f => fs.readFileSync(path.join(srcDir, f + '.css'), 'utf8');
const bundle = ORDER.map(f => scale(minify(read(f))))
    .concat(RAW.map(f => minify(read(f))))
    .join('\n');

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(outFile, bundle + '\n');

const before = all.reduce((s, f) => s + fs.statSync(path.join(srcDir, f + '.css')).size, 0);
console.log(`oasis.min.css: ${(before / 1024).toFixed(1)} KB -> ${(bundle.length / 1024).toFixed(1)} KB (${all.length} files -> 1, scaled)`);
