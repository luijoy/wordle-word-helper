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
    '/usr/bin/chromium-browser',
    '/usr/local/bin/google-chrome'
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

function waitForChromeDebugger(child) {
    return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
            reject(new Error('Timed out waiting for Chrome DevTools'));
        }, 15000);
        let stderr = '';
        child.stderr.on('data', (chunk) => {
            stderr += chunk;
            const match = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
            if (match) {
                clearTimeout(timeout);
                resolve(match[1]);
            }
        });
        child.on('error', (error) => {
            clearTimeout(timeout);
            reject(error);
        });
        child.on('exit', (code) => {
            clearTimeout(timeout);
            reject(new Error(`Chrome exited ${code} before DevTools was ready: ${stderr}`));
        });
    });
}

function fetchJson(url) {
    return new Promise((resolve, reject) => {
        http.get(url, (res) => {
            let body = '';
            res.on('data', (chunk) => { body += chunk; });
            res.on('end', () => {
                try {
                    resolve(JSON.parse(body));
                } catch (error) {
                    reject(error);
                }
            });
        }).on('error', reject);
    });
}

async function connectCdp(wsUrl) {
    assert.equal(typeof WebSocket, 'function', 'WebSocket is required for the search-clear browser test');
    const socket = new WebSocket(wsUrl);
    await new Promise((resolve, reject) => {
        socket.addEventListener('open', resolve);
        socket.addEventListener('error', reject);
    });

    let nextId = 0;
    const pending = new Map();
    socket.addEventListener('message', (event) => {
        const message = JSON.parse(event.data);
        if (message.id && pending.has(message.id)) {
            const { resolve, reject } = pending.get(message.id);
            pending.delete(message.id);
            if (message.error) reject(new Error(message.error.message));
            else resolve(message.result);
        }
    });

    function send(method, params = {}) {
        const id = ++nextId;
        socket.send(JSON.stringify({ id, method, params }));
        return new Promise((resolve, reject) => {
            pending.set(id, { resolve, reject });
        });
    }

    return {
        send,
        close() {
            socket.close();
        }
    };
}

async function evaluate(cdp, expression) {
    const result = await cdp.send('Runtime.evaluate', {
        expression,
        returnByValue: true,
        awaitPromise: true
    });
    if (result.exceptionDetails) {
        throw new Error(result.exceptionDetails.text || 'Runtime.evaluate failed');
    }
    return result.result.value;
}

describe('search clear button', () => {
    let server;
    let port;
    let chrome;
    let userDataDir;
    let cdp;

    before(async () => {
        assert.ok(CHROME, 'Chrome is required for the search-clear browser test');
        ({ server, port } = await startStaticServer());
        userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wordle-clear-chrome-'));
        chrome = spawn(CHROME, [
            '--headless=new',
            '--disable-gpu',
            '--no-sandbox',
            '--disable-dev-shm-usage',
            '--remote-debugging-port=0',
            `--user-data-dir=${userDataDir}`,
            'about:blank'
        ]);
        const browserWs = await waitForChromeDebugger(chrome);
        const debuggerUrl = browserWs.replace('ws://', 'http://').replace(/\/devtools\/browser\/.*$/, '');
        const targets = await fetchJson(`${debuggerUrl}/json/list`);
        const pageTarget = targets.find((target) => target.type === 'page') || targets[0];
        cdp = await connectCdp(pageTarget.webSocketDebuggerUrl);
        await cdp.send('Page.enable');
        await cdp.send('Runtime.enable');
        await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/` });
        await evaluate(cdp, `new Promise((resolve) => {
            if (document.readyState === 'complete') resolve(true);
            else window.addEventListener('load', () => resolve(true), { once: true });
        })`);
    });

    after(() => {
        if (cdp) cdp.close();
        if (chrome) chrome.kill('SIGKILL');
        if (server) server.close();
        if (userDataDir) fs.rmSync(userDataDir, { recursive: true, force: true });
    });

    it('hides the clear button when the search input is empty', async () => {
        const state = await evaluate(cdp, `(() => {
            const input = document.getElementById('wordInput');
            const button = document.getElementById('clearSearch');
            return {
                value: input.value,
                hidden: button.hidden,
                display: getComputedStyle(button).display,
                type: button.getAttribute('type'),
                ariaLabel: button.getAttribute('aria-label'),
                inputType: input.getAttribute('type')
            };
        })()`);

        assert.equal(state.value, '');
        assert.equal(state.hidden, true);
        assert.equal(state.display, 'none');
        assert.equal(state.type, 'button');
        assert.equal(state.ariaLabel, 'Clear search');
        assert.equal(state.inputType, 'text');
    });

    it('shows a large top-right clear button as soon as the input has text', async () => {
        const state = await evaluate(cdp, `(() => {
            const input = document.getElementById('wordInput');
            const button = document.getElementById('clearSearch');
            const box = document.querySelector('.search-box');
            input.value = 'C';
            input.dispatchEvent(new Event('input', { bubbles: true }));
            const buttonRect = button.getBoundingClientRect();
            const boxRect = box.getBoundingClientRect();
            const inputRect = input.getBoundingClientRect();
            return {
                hidden: button.hidden,
                display: getComputedStyle(button).display,
                width: buttonRect.width,
                height: buttonRect.height,
                topOffset: buttonRect.top - boxRect.top,
                rightOffset: boxRect.right - buttonRect.right,
                inputPaddingRight: parseFloat(getComputedStyle(input).paddingRight),
                inputRight: inputRect.right,
                buttonLeft: buttonRect.left
            };
        })()`);

        assert.equal(state.hidden, false);
        assert.notEqual(state.display, 'none');
        assert.ok(state.width >= 40, `clear button width should be at least 40px, got ${state.width}`);
        assert.ok(state.height >= 40, `clear button height should be at least 40px, got ${state.height}`);
        assert.ok(state.topOffset <= 12, 'clear button should sit in the top-right corner of the input');
        assert.ok(state.rightOffset <= 12, 'clear button should sit in the top-right corner of the input');
        assert.ok(state.inputPaddingRight >= 44, 'typed letters should have room beside the clear button');
    });

    it('clears the input and result, hides the button, and refocuses the search field', async () => {
        const typed = await evaluate(cdp, `(() => {
            const input = document.getElementById('wordInput');
            input.value = 'CRANE';
            input.dispatchEvent(new Event('input', { bubbles: true }));
            const result = document.getElementById('result');
            return {
                value: input.value,
                resultClass: result.className,
                resultText: result.textContent,
                buttonHidden: document.getElementById('clearSearch').hidden
            };
        })()`);

        assert.equal(typed.value, 'CRANE');
        assert.match(typed.resultClass, /result/);
        assert.notEqual(typed.resultClass, 'result');
        assert.ok(typed.resultText.trim().length > 0);
        assert.equal(typed.buttonHidden, false);

        const cleared = await evaluate(cdp, `(() => {
            document.getElementById('clearSearch').click();
            const input = document.getElementById('wordInput');
            const result = document.getElementById('result');
            const button = document.getElementById('clearSearch');
            return {
                value: input.value,
                resultClass: result.className,
                resultHtml: result.innerHTML,
                resultDisplay: getComputedStyle(result).display,
                buttonHidden: button.hidden,
                buttonDisplay: getComputedStyle(button).display,
                activeId: document.activeElement && document.activeElement.id
            };
        })()`);

        assert.equal(cleared.value, '');
        assert.equal(cleared.resultClass, 'result');
        assert.equal(cleared.resultHtml, '');
        assert.equal(cleared.resultDisplay, 'none');
        assert.equal(cleared.buttonHidden, true);
        assert.equal(cleared.buttonDisplay, 'none');
        assert.equal(cleared.activeId, 'wordInput');
    });
});
