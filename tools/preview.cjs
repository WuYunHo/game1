const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { transpile } = require('./typescript.cjs');
const root = path.resolve(__dirname, '..');
const port = Number(process.env.PORT || 4173);

const scriptsRoot = path.join(root, 'assets', 'scripts');

function resolveTsFile(baseDir, spec) {
    const raw = path.resolve(baseDir, spec);
    const candidates = [raw + '.ts', path.join(raw, 'index.ts')];
    for (const c of candidates) {
        if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
    }
    throw new Error(`Cannot resolve preview module "${spec}" from ${baseDir}`);
}

function toModuleId(absFile) {
    return './' + path.relative(scriptsRoot, absFile).replace(/\\/g, '/').replace(/\.ts$/, '');
}

function collectGraph(entrySpecs) {
    const visited = new Set();
    const order = [];
    const entryIds = [];

    function visit(absFile) {
        const id = toModuleId(absFile);
        if (visited.has(id)) return id;
        visited.add(id);
        const source = fs.readFileSync(absFile, 'utf8');
        const dir = path.dirname(absFile);
        const compiled = transpile(source, absFile);
        const deps = [];
        const reqRe = /\brequire\((['"])(\.[^'"]*)\1\)/g;
        let match;
        while ((match = reqRe.exec(compiled)) !== null) {
            deps.push({ raw: match[2], abs: resolveTsFile(dir, match[2]) });
        }
        for (const dep of deps) visit(dep.abs);
        const rewritten = compiled.replace(reqRe, (_, q, spec) => {
            const depId = toModuleId(resolveTsFile(dir, spec));
            return `require(${q}${depId}${q})`;
        });
        order.push({ id, code: rewritten });
        return id;
    }

    for (const spec of entrySpecs) {
        const abs = resolveTsFile(scriptsRoot, spec);
        entryIds.push(visit(abs));
    }
    return { order, entryIds };
}

function bundle(entrySpecs, exportName) {
    const { order, entryIds } = collectGraph(entrySpecs);
    let output = 'const modules = Object.create(null);\n';
    for (const mod of order) {
        output += `modules[${JSON.stringify(mod.id)}] = function(module,exports,require){\n${mod.code}\n};\n`;
    }
    const requireList = entryIds.map(id => `...require(${JSON.stringify(id)})`).join(', ');
    return output + `const cache = {}; function require(name) { if(cache[name]) return cache[name].exports; const m=cache[name]={exports:{}}; if(!modules[name]) throw new Error('Missing preview module: ' + name); modules[name](m,m.exports,require); return m.exports; }
    window.${exportName} = { ${requireList} };
`;
}

const routes = {
    '/zombie-gate.js': () => bundle(
        [
            'core/ZombieGateConfig',
            'core/ZombieGateLevel',
            'core/TutorialFlow',
            'core/ZombieGateModel',
            'meta',
            'meta/MetaProgressService',
            'ui/SafeArea',
            'ui/UiTheme',
            'ui/UiPixelArt',
            'ui/combat/LeaderboardUi',
            'ui/combat/MovePadUi',
            'ui/combat/CombatHudUi',
            'ui/combat/CombatHudIcons',
            'ui/combat/TutorialOverlay',
            'platform/AudioFeedback',
            'platform/AdService',
            'render3d/voxel',
            'ui/out/OutOfMatchIcons',
            'ui/combat/ZombieGatePresentation',
            'ui/out/OutOfMatchUi',
            'ui/out/OutOfMatchController',
        ],
        'ZombieGate',
    ),
};

const types = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.png': 'image/png',
};

http.createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (routes[pathname]) {
        try {
            res.writeHead(200, { 'Content-Type': types['.js'], 'Cache-Control': 'no-store' });
            res.end(routes[pathname]());
        } catch (error) {
            res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end(String(error && error.stack || error));
        }
        return;
    }
    const relative = pathname === '/' || pathname === '/zombie-gate' || pathname === '/zombie-gate/'
        ? 'preview/zombie-gate.html'
        : pathname.slice(1);
    const file = path.resolve(root, relative);
    if (!file.startsWith(root + path.sep) || !(relative.startsWith('preview/') || relative.startsWith('assets/resources/art/'))) {
        res.writeHead(403); res.end(); return;
    }
    fs.readFile(file, (error, data) => {
        if (error) { res.writeHead(404); res.end('Not found'); return; }
        res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
        res.end(data);
    });
}).listen(port, '127.0.0.1', () => {
    console.log(`Preview: http://127.0.0.1:${port}`);
    console.log(`Zombie Gate: http://127.0.0.1:${port}/zombie-gate`);
});
