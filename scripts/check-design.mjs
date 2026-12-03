import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const publicDir = path.join(root, 'public');
const artifact = path.join(root, 'docs/design-metrics.json');
const failures = [];
const read = file => fs.readFileSync(file, 'utf8');
const relative = file => path.relative(root, file).replaceAll('\\', '/');
const requireFile = file => fs.existsSync(file) || (failures.push(`Missing required asset: ${relative(file)}`), false);
const measure = file => { const bytes = fs.readFileSync(file); return { file: relative(file), bytes: bytes.length, gzipBytes: gzipSync(bytes, { level: 9 }).length }; };
const sum = files => ({ bytes: files.reduce((n, f) => n + f.bytes, 0), gzipBytes: files.reduce((n, f) => n + f.gzipBytes, 0), files });
const withoutComments = css => css.replace(/\/\*[\s\S]*?\*\//g, '');
const properties = css => Object.fromEntries([...css.matchAll(/(--[\w-]+)\s*:\s*([^;{}]+)/g)].map(m => [m[1], m[2].trim()]));
function color(tokens, name, visited = []) {
    if (visited.includes(name)) throw Error(`Circular color token: ${name}`);
    const value = tokens[name];
    if (!value) throw Error(`Missing color token: ${name}`);
    const alias = value.match(/^var\((--[\w-]+)\)$/);
    if (alias) return color(tokens, alias[1], [...visited, name]);
    if (!/^#[\da-f]{6}$/i.test(value)) throw Error(`Expected opaque six-digit color for ${name}, received ${value}`);
    return value;
}
function luminance(hex) {
    const rgb = hex.slice(1).match(/../g).map(c => parseInt(c, 16) / 255).map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);
    return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722;
}
function contrast(a, b) { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }

const tokenPath = path.join(publicDir, 'tokens.css');
const contrastChecks = [];
if (!tokenPath) failures.push('Missing CampusFind tokens.css.');
else {
    const source = withoutComments(read(tokenPath));
    const lightBlock = source.match(/:root\s*\{([^}]+)\}/)?.[1];
    const darkBlock = source.match(/html\[data-theme=['"]?dark['"]?\]\s*\{([^}]+)\}/)?.[1];
    if (!lightBlock || !darkBlock) failures.push('Both explicit light and dark token blocks are required.');
    const base = properties(lightBlock || '');
    const dark = { ...base, ...properties(darkBlock || '') };
    for (const [theme, tokens] of Object.entries({ light: base, dark })) {
        const pairs = ['--bg', '--surface', '--surface-raised'].flatMap(background => [
            ...['--text', '--text-muted', '--lost', '--found', '--sighting', '--match', '--danger'].map(foreground => ({ foreground, background, minimum: 4.5, use: 'body text and semantic labels' })),
            ...['--focus', '--control-border'].map(foreground => ({ foreground, background, minimum: 3, use: 'focus or control boundary' })),
        ]);
        pairs.push({ foreground: '--primary-text', background: '--primary', minimum: 4.5, use: 'primary button label' });
        pairs.push({ foreground: '--bg', background: '--text', minimum: 4.5, use: 'toast label' });
        for (const pair of pairs) {
            try {
                const foregroundColor = color(tokens, pair.foreground), backgroundColor = color(tokens, pair.background);
                const ratio = contrast(foregroundColor, backgroundColor), pass = ratio >= pair.minimum;
                contrastChecks.push({ theme, ...pair, foregroundColor, backgroundColor, ratio: Number(ratio.toFixed(3)), pass });
                if (!pass) failures.push(`${theme} ${pair.foreground} on ${pair.background}: ${ratio.toFixed(2)}:1 < ${pair.minimum}:1`);
            } catch (error) { failures.push(error.message); }
        }
    }
}

const lintFiles = ['base.css', 'components.css', 'pages.css', 'explorer.css'].map(file => path.join(publicDir, file));
const rawColors = [];
for (const file of lintFiles) {
    if (!requireFile(file)) continue;
    const css = withoutComments(read(file));
    // Inspect declaration values, so selectors such as #face-panel are not colors.
    for (const declaration of css.matchAll(/(?:^|[;{])\s*[-\w]+\s*:\s*([^;{}]+)/g)) {
        for (const raw of declaration[1].matchAll(/#[\da-f]{3,8}\b/gi)) {
            rawColors.push({ file: relative(file), color: raw[0], declaration: declaration[0].slice(1).trim() });
        }
    }
}
if (rawColors.length) failures.push(`${rawColors.length} raw hexadecimal color(s) outside tokens.css.`);

function resolveLocal(specifier, from) {
    if (/^(?:https?:|\/\/|data:)/i.test(specifier)) throw Error(`External runtime dependency: ${specifier}`);
    const clean = specifier.split(/[?#]/)[0];
    if (!clean.startsWith('.') && !clean.startsWith('/')) throw Error(`Unbundled runtime import: ${specifier}`);
    const resolved = clean.startsWith('/') ? path.join(publicDir, clean) : path.resolve(path.dirname(from), clean);
    if (!resolved.startsWith(publicDir + path.sep)) throw Error(`Runtime asset escapes public/: ${specifier}`);
    return resolved;
}
function graph(entries) {
    const visited = new Set();
    function visit(file) {
        if (visited.has(file) || !requireFile(file)) return;
        visited.add(file);
        for (const match of read(file).matchAll(/\b(?:import|export)\s+(?:[^'";]*?\bfrom\s*)?['"]([^'"]+)['"]/g)) visit(resolveLocal(match[1], file));
    }
    entries.forEach(visit);
    return [...visited];
}
let initial = sum([]), lazyScene = sum([]), lazyExplorer = sum([]);
const localReferences = [];
try {
    const htmlPath = path.join(publicDir, 'index.html');
    if (requireFile(htmlPath)) {
        const html = read(htmlPath);
        for (const link of html.matchAll(/<link\b[^>]*\bhref=['"]([^'"]+)['"][^>]*>/gi)) {
            const file = resolveLocal(link[1], htmlPath);
            localReferences.push(relative(file));
            requireFile(file);
        }
        for (const cssPath of [tokenPath, ...lintFiles].filter(file => file && fs.existsSync(file))) {
            for (const url of read(cssPath).matchAll(/url\(\s*['"]?([^'"\s)]+)['"]?\s*\)/gi)) {
                const file = resolveLocal(url[1], cssPath);
                localReferences.push(relative(file));
                requireFile(file);
            }
        }
        const scripts = [...html.matchAll(/<script\b[^>]*\bsrc=['"]([^'"]+)['"][^>]*>/gi)].map(m => resolveLocal(m[1], htmlPath));
        const initialFiles = graph(scripts);
        initial = sum(initialFiles.map(measure));
        initial.budgetGzipBytes = 120 * 1024;
        initial.pass = initial.gzipBytes <= initial.budgetGzipBytes;
        if (!initial.pass) failures.push(`Initial JS ${initial.gzipBytes} gzip bytes exceeds ${initial.budgetGzipBytes}.`);
        if (initialFiles.some(file => /(?:explorer(?:-scene)?\.js|vendor[/\\]scene\.js|three)/i.test(file))) failures.push('Venue/Three.js entered the initial JavaScript graph.');
        const explorerPath = path.join(publicDir, 'explorer.js');
        lazyExplorer = sum(graph([explorerPath]).map(measure));
        const scenePath = path.join(publicDir, 'vendor/scene.js');
        lazyScene = sum(graph([scenePath]).map(measure));
        lazyScene.budgetGzipBytes = 250 * 1024;
        lazyScene.pass = lazyScene.files.length > 0 && lazyScene.gzipBytes <= lazyScene.budgetGzipBytes;
        if (!lazyScene.pass) failures.push(`Lazy scene missing or exceeds ${lazyScene.budgetGzipBytes} gzip bytes.`);
        if (!initialFiles.some(file => /import\(\s*['"]\/explorer\.js['"]\s*\)/.test(read(file)))) failures.push('No dynamic route import of /explorer.js found in initial JS.');
        if (fs.existsSync(explorerPath) && !/import\(\s*['"]\/vendor\/scene\.js['"]\s*\)/.test(read(explorerPath))) failures.push('Venue renderer is not dynamically importing its scene bundle.');
    }
} catch (error) { failures.push(error.message); }

const previous = fs.existsSync(artifact) ? JSON.parse(read(artifact)) : {};
const baseline = previous.baseline || null;
const css = ['tokens.css', 'base.css', 'components.css', 'pages.css', 'explorer.css'].map(f => path.join(publicDir, f)).filter(fs.existsSync).map(measure);
const fontsDir = path.join(publicDir, 'fonts');
const fonts = fs.existsSync(fontsDir) ? fs.readdirSync(fontsDir).filter(f => f.endsWith('.woff2')).map(f => measure(path.join(fontsDir, f))) : [];
const cssTotal = sum(css);
const fontTotal = fonts.reduce((n,f)=>n+f.bytes,0);
if (cssTotal.gzipBytes > 50*1024) failures.push(`CSS ${cssTotal.gzipBytes} gzip bytes exceeds 50 KB.`);
if (fontTotal > 300*1024) failures.push(`Fonts ${fontTotal} bytes exceeds 300 KB.`);
const shipped = [path.join(publicDir,'index.html'),path.join(publicDir,'styleguide.html'),...graph([path.join(publicDir,'js/app.js')])];
for (const file of shipped.filter(fs.existsSync)) {
 const source=read(file);
 if (/\bstyle\s*=\s*['"]/.test(source)) failures.push(`Inline style attribute in ${relative(file)}`);
 if (/\bon(?:click|input|change|submit|load)\s*=\s*['"]/.test(source)) failures.push(`Inline event handler in ${relative(file)}`);
}
const report = { measuredAt: new Date().toISOString(), tokenSource: tokenPath ? relative(tokenPath) : null, scope: 'Unified CampusFind shell, page modules and optional venue assets.', pass: failures.length === 0, baseline, tokenLint: { files: lintFiles.map(relative), rawColors }, contrast: { method: 'WCAG relative sRGB luminance; opaque foreground/background token pairs. Browser/axe verifies rendered compositions separately.', checks: contrastChecks }, assets: { initialJavaScript: initial, lazyExplorerJavaScript: lazyExplorer, lazySceneJavaScript: lazyScene, stylesheets: css, cssTotal, fontTotal, localFonts: fonts, localReferences }, browserPerformance: previous.browserPerformance || { status: 'Measured separately by tests/unified-browser.cjs in docs/browser-metrics.json; static byte counts do not establish browser timings.' }, failures };
fs.mkdirSync(path.dirname(artifact), { recursive: true });
fs.writeFileSync(artifact, JSON.stringify(report, null, 2) + '\n');
console.log(`Token lint: ${rawColors.length} raw colors. Contrast: ${contrastChecks.filter(c => c.pass).length}/${contrastChecks.length} pairs passed.`);
console.log(`Initial JS: ${initial.gzipBytes} gzip bytes; lazy scene: ${lazyScene.gzipBytes} gzip bytes.`);
console.log(`Evidence: ${relative(artifact)}`);
for (const failure of failures) console.error(failure);
if (failures.length) process.exitCode = 1;
