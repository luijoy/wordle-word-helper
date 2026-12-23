'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const CHROME_CANDIDATES = [
    '/opt/google/chrome/chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser'
];
const CHROME = CHROME_CANDIDATES.find((candidate) => fs.existsSync(candidate));

function contentType(filePath) {
    if (filePath.endsWith('.html')) return 'text/html; charset=utf-8';
    if (filePath.endsWith('.js')) return 'text/javascript; charset=utf-8';
    if (filePath.endsWith('.json')) return 'application/json; charset=utf-8';
    return 'text/plain; charset=utf-8';
}

function startStaticServer() {
    const server = http.createServer((req, res) => {
        const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
        const relativePath = urlPath === '/' ? '/index.html' : urlPath;
        const filePath = path.normalize(path.join(ROOT, relativePath));
        if (!filePath.startsWith(ROOT)) {
            res.writeHead(403);
            res.end('Forbidden');
            return;
        }
        fs.readFile(filePath, (error, data) => {
            if (error) {
                res.writeHead(404);
                res.end('Not found');
                return;
            }
            res.writeHead(200, { 'Content-Type': contentType(filePath) });
            res.end(data);
        });
    });

    return new Promise((resolve) => {
        server.listen(0, '127.0.0.1', () => {
            resolve({ server, port: server.address().port });
        });
    });
}

function dumpDom(url, timeZone) {
    const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wordle-chrome-'));
    return new Promise((resolve, reject) => {
        const child = spawn(CHROME, [
            '--headless=new',
            '--disable-gpu',
            '--no-sandbox',
            '--disable-dev-shm-usage',
            `--user-data-dir=${userDataDir}`,
            '--dump-dom',
            url
        ], {
            env: { ...process.env, TZ: timeZone }
        });
        const timeout = setTimeout(() => {
            child.kill('SIGKILL');
        }, 15000);

        let stdout = '';
        let stderr = '';
        child.stdout.on('data', (chunk) => { stdout += chunk; });
        child.stderr.on('data', (chunk) => { stderr += chunk; });
        child.on('error', reject);
        child.on('close', (code) => {
            clearTimeout(timeout);
            fs.rmSync(userDataDir, { recursive: true, force: true });
            if (code !== 0) {
                reject(new Error(`Chrome exited ${code}: ${stderr}`));
                return;
            }
            resolve(stdout);
        });
    });
}

function readIndicator(html) {
    const match = html.match(/id="lastWordAdded"[^>]*>([^<]*)</);
    return match ? match[1].trim() : '';
}

function localDateInZone(timeZone) {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).format(new Date());
}

function expectedPuzzleNumber(localToday) {
    if (localToday > '2026-12-22') return '#2012';
    if (localToday > '2026-12-21') return '#2011';
    if (localToday > '2026-12-20') return '#2010';
    return null;
}

describe('last word added browser cutoff', () => {
    let server;
    let port;

    before(async () => {
        assert.ok(CHROME, 'Chrome is required for the last-word-added browser test');
        ({ server, port } = await startStaticServer());
    });

    after(() => {
        if (server) server.close();
    });

    it('shows #2012 on Dec 23 in Australia and #2011 on Dec 22 in Hawaii', async () => {
        const url = `http://127.0.0.1:${port}/`;
        const sydneyHtml = await dumpDom(url, 'Australia/Sydney');
        const hawaiiHtml = await dumpDom(url, 'Pacific/Honolulu');

        const sydneyToday = localDateInZone('Australia/Sydney');
        const hawaiiToday = localDateInZone('Pacific/Honolulu');

        assert.equal(readIndicator(sydneyHtml), expectedPuzzleNumber(sydneyToday));
        assert.equal(readIndicator(hawaiiHtml), expectedPuzzleNumber(hawaiiToday));

        if (sydneyToday === '2026-12-23') {
            assert.equal(readIndicator(sydneyHtml), '#2012');
            assert.match(sydneyHtml, /Last updated: <span id="lastUpdated">December 22, 2026<\/span>/);
        }
        if (hawaiiToday === '2026-12-22') {
            assert.equal(readIndicator(hawaiiHtml), '#2011');
            assert.match(hawaiiHtml, /Last updated: <span id="lastUpdated">December 21, 2026<\/span>/);
        }
    });
});
