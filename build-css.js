#!/usr/bin/env node
/**
 * Bundles assets/css/*.css into assets/built/oasis.min.css.
 *
 * The files are joined in exactly the order default.hbs used to load them,
 * so the cascade (which rule wins) is unchanged. Comments and extra
 * whitespace are stripped; strings and url() contents are left untouched.
 *
 * Run after editing any CSS file:   npm run build
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ORDER = [
    'styles', 'index', 'about', 'author', 'tag', 'post', 'page',
    'error', 'network', 'blog', 'events', 'forms', 'responses'
];

const srcDir = path.join(__dirname, 'assets', 'css');
const outDir = path.join(__dirname, 'assets', 'built');
const outFile = path.join(outDir, 'oasis.min.css');

function minify(css) {
    let out = '';
    let i = 0;
    const n = css.length;
    while (i < n) {
        const c = css[i];
        // comments
        if (c === '/' && css[i + 1] === '*') {
            const end = css.indexOf('*/', i + 2);
            i = end === -1 ? n : end + 2;
            continue;
        }
        // strings: copy verbatim
        if (c === '"' || c === "'") {
            let j = i + 1;
            while (j < n && css[j] !== c) j += css[j] === '\\' ? 2 : 1;
            out += css.slice(i, j + 1);
            i = j + 1;
            continue;
        }
        // whitespace: collapse to a single space
        if (/\s/.test(c)) {
            while (i < n && /\s/.test(css[i])) i++;
            out += ' ';
            continue;
        }
        out += c;
        i++;
    }
    // drop spaces around structural characters (not ':' — "a :hover" != "a:hover")
    return out
        .replace(/ ?([{};,]) ?/g, '$1')
        .replace(/;}/g, '}')
        .trim();
}

const missing = ORDER.filter(f => !fs.existsSync(path.join(srcDir, f + '.css')));
if (missing.length) {
    console.error('Missing CSS files: ' + missing.join(', '));
    process.exit(1);
}

const bundle = ORDER
    .map(f => minify(fs.readFileSync(path.join(srcDir, f + '.css'), 'utf8')))
    .join('\n');

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(outFile, bundle + '\n');

const before = ORDER.reduce((s, f) => s + fs.statSync(path.join(srcDir, f + '.css')).size, 0);
console.log(`oasis.min.css: ${(before / 1024).toFixed(1)} KB -> ${(bundle.length / 1024).toFixed(1)} KB (${ORDER.length} files -> 1)`);
