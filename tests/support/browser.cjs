const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');
const { spawn, spawnSync } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');
const { createServer } = require('../../scripts/serve.cjs');

function findChrome() {
  if (process.env.CHROME_BIN) return process.env.CHROME_BIN;
  const candidates = ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'];
  return candidates.find(bin => spawnSync('which', [bin]).status === 0) || 'google-chrome';
}

async function launchBrowser({ windowSize } = {}) {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port + '/index.html';
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'leaf-reader-'));
  const chrome = spawn(findChrome(), [
    '--headless=new',
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage',
    '--remote-debugging-port=0',
    '--user-data-dir=' + profile,
    ...(windowSize ? ['--window-size=' + windowSize] : []),
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    'about:blank',
  ]);
  let diagnostics = '';
  let failure;
  let ws;
  chrome.stderr.on('data', chunk => {
    diagnostics = (diagnostics + chunk).slice(-4000);
  });
  chrome.on('error', error => {
    failure = error;
  });

  // Chrome can still be writing its profile after the main process exits.
  // Request a normal shutdown and wait for its child processes to close stdio.
  const closed = new Promise(resolve => chrome.once('close', resolve));
  async function close() {
    if (chrome.pid && chrome.exitCode === null && chrome.signalCode === null) {
      if (ws?.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ id: 0, method: 'Browser.close' }));
      } else {
        chrome.kill('SIGTERM');
      }
    }
    const timeout = setTimeout(() => chrome.kill('SIGKILL'), 5000);
    await closed;
    clearTimeout(timeout);
    ws?.close();
    server.close();
    server.closeAllConnections();
    await fs.promises.rm(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 200 });
  }

  try {
    // Ask Chrome for the assigned port so multiple suites can run independently.
    const marker = path.join(profile, 'DevToolsActivePort');
    for (let i = 0; i < 300 && !failure && chrome.exitCode === null; i++) {
      await delay(100);
      if (!fs.existsSync(marker)) continue;
      const port = Number(fs.readFileSync(marker, 'utf8').split('\n')[0]);
      if (!port) continue;
      try {
        const response = await fetch('http://127.0.0.1:' + port + '/json/list', {
          signal: AbortSignal.timeout(1000),
        });
        const target = (await response.json()).find(t => t.type === 'page' && t.webSocketDebuggerUrl);
        if (!target) continue;
        ws = new WebSocket(target.webSocketDebuggerUrl);
        break;
      } catch {
        /* The endpoint is still starting. */
      }
    }
    if (failure) throw failure;
    if (!ws) throw Error('Chrome debugging endpoint unavailable. ' + diagnostics);
    await once(ws, 'open', { signal: AbortSignal.timeout(10000) });
    const consoleErrors = [];
    const pending = new Map();
    let messageId = 0;
    ws.onmessage = event => {
      const msg = JSON.parse(event.data);
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        consoleErrors.push(msg.params.args.map(arg => arg.value || arg.description).join(' '));
      }
      if (msg.method === 'Runtime.exceptionThrown') {
        const { text, exception } = msg.params.exceptionDetails;
        consoleErrors.push(text + ' ' + (exception?.description || ''));
      }
      const job = pending.get(msg.id);
      if (!job) return;
      pending.delete(msg.id);
      if (msg.error) job.reject(Error(msg.error.message));
      else job.resolve(msg);
    };
    ws.addEventListener('close', () => {
      for (const job of pending.values()) job.reject(Error('Chrome connection closed'));
      pending.clear();
    });

    function send(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = ++messageId;
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
      });
    }

    async function evaluate(expression) {
      const { result } = await send('Runtime.evaluate', {
        expression,
        returnByValue: true,
        awaitPromise: true,
      });
      if (result.exceptionDetails) {
        throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
      }
      return result.result?.value;
    }

    return { close, consoleErrors, evaluate, send, url, ws };
  } catch (error) {
    await close();
    throw error;
  }
}

module.exports = { launchBrowser };
