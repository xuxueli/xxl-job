import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

export const AGENT_BROWSER_BIN = process.env.AGENT_BROWSER_BIN || 'agent-browser';
export const VIEWPORT_WIDTH = 1440;
export const VIEWPORT_HEIGHT = 900;

export function getConfig() {
  const rawBaseUrl = (process.env.XXL_JOB_BASE_URL || 'http://127.0.0.1:8088/v2/').trim();
  const baseUrl = rawBaseUrl.endsWith('/') ? rawBaseUrl : `${rawBaseUrl}/`;
  const parsed = new URL(baseUrl);
  const v2Index = parsed.pathname.indexOf('/v2');
  const contextPath = v2Index > 0 ? parsed.pathname.slice(0, v2Index).replace(/\/+$/, '') : '';
  const legacyLoginUrl = `${parsed.origin}${contextPath}/auth/login`;

  return {
    baseUrl,
    origin: parsed.origin,
    contextPath,
    legacyLoginUrl,
    username: process.env.XXL_JOB_USERNAME || 'admin',
    password: process.env.XXL_JOB_PASSWORD || '123456',
    shotDir: process.env.E2E_SHOT_DIR ? process.env.E2E_SHOT_DIR.trim() : '',
  };
}

export function assert(condition, message) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function step(label, fn) {
  const startedAt = Date.now();
  process.stdout.write(`  [step] ${label} ... `);
  try {
    const result = await fn();
    const elapsed = Date.now() - startedAt;
    process.stdout.write(`ok (${elapsed}ms)\n`);
    return result;
  } catch (err) {
    const elapsed = Date.now() - startedAt;
    process.stdout.write(`FAIL (${elapsed}ms)\n`);
    throw err;
  }
}

function parseJsonOutput(raw, commandDesc) {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error(`Empty JSON output from agent-browser ${commandDesc}`);
  }
  try {
    return JSON.parse(trimmed);
  } catch {
    const lines = trimmed.split(/\r?\n/).reverse();
    for (const line of lines) {
      const candidate = line.trim();
      if (candidate.startsWith('{') && candidate.endsWith('}')) {
        return JSON.parse(candidate);
      }
    }
    throw new Error(`Failed to parse JSON from agent-browser ${commandDesc}: ${trimmed}`);
  }
}

function makeSessionId(suiteName) {
  const safe = suiteName.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 32);
  const rand = Math.random().toString(36).slice(2, 7);
  return `xxl-e2e-${safe}-${Date.now().toString(36)}-${rand}`;
}

export class AgentBrowserSession {
  constructor(suiteName, config = getConfig()) {
    this.suiteName = suiteName;
    this.session = makeSessionId(suiteName);
    this.config = config;
    this.launched = false;
    this.closed = false;
  }

  exec(args, { json = false, timeout = 45_000 } = {}) {
    const fullArgs = ['--session', this.session];
    if (json) {
      fullArgs.push('--json');
    }
    fullArgs.push(...args);

    try {
      const stdout = execFileSync(AGENT_BROWSER_BIN, fullArgs, {
        encoding: 'utf8',
        maxBuffer: 16 * 1024 * 1024,
        timeout,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      if (!json) {
        return stdout.trim();
      }
      const parsed = parseJsonOutput(stdout, args.join(' '));
      if (!parsed.success) {
        throw new Error(
          `agent-browser ${args.join(' ')} returned error: ${parsed.error || JSON.stringify(parsed)}`,
        );
      }
      return parsed.data;
    } catch (err) {
      if (err && typeof err === 'object' && 'stderr' in err) {
        const stderr = String(err.stderr || '').trim();
        const stdout = String(err.stdout || '').trim();
        throw new Error(
          `agent-browser failed (${args.join(' ')}): ${stderr || stdout || err.message}`,
        );
      }
      throw err;
    }
  }

  open(url) {
    this.exec(['open', url]);
    if (!this.launched) {
      this.launched = true;
      this.setViewport(VIEWPORT_WIDTH, VIEWPORT_HEIGHT);
    }
  }

  setViewport(width = VIEWPORT_WIDTH, height = VIEWPORT_HEIGHT) {
    this.exec(['set', 'viewport', String(width), String(height)]);
  }

  reload() {
    this.exec(['reload']);
  }

  url() {
    const data = this.exec(['get', 'url'], { json: true });
    return String(data?.url || '');
  }

  fill(selector, value) {
    this.exec(['fill', selector, String(value)]);
  }

  click(selector) {
    this.exec(['click', selector]);
  }

  press(key) {
    this.exec(['press', key]);
  }

  mouseMove(x, y) {
    this.exec(['mouse', 'move', String(x), String(y)]);
  }

  keyboardInsertText(text) {
    this.exec(['keyboard', 'inserttext', String(text)]);
  }

  keyboardType(text) {
    this.exec(['keyboard', 'type', String(text)]);
  }

  scrollIntoView(selector) {
    this.exec(['scrollintoview', selector]);
  }

  wait(target) {
    this.exec(['wait', String(target)]);
  }

  evalJs(expression) {
    const b64 = Buffer.from(expression, 'utf8').toString('base64');
    const data = this.exec(['eval', '-b', b64], { json: true });
    return data?.result;
  }

  consoleMessages() {
    const data = this.exec(['console'], { json: true });
    return Array.isArray(data?.messages) ? data.messages : [];
  }

  pageErrors() {
    const data = this.exec(['errors'], { json: true });
    return Array.isArray(data?.errors) ? data.errors : [];
  }

  screenshot(name) {
    if (!this.config.shotDir) {
      return null;
    }
    mkdirSync(this.config.shotDir, { recursive: true });
    const safeName = name.replace(/[^a-zA-Z0-9._-]/g, '-');
    const filePath = join(
      this.config.shotDir,
      safeName.endsWith('.png') ? safeName : `${safeName}.png`,
    );
    this.exec(['screenshot', filePath]);
    return filePath;
  }

  close() {
    if (this.closed) {
      return;
    }
    this.closed = true;
    try {
      this.exec(['close'], { timeout: 15_000 });
    } catch {
      // Ignore close errors if daemon already exited
    }
  }

  assertNoErrors() {
    const messages = this.consoleMessages();
    const consoleErrors = messages.filter((m) => m && m.type === 'error');
    const errors = this.pageErrors();
    if (consoleErrors.length > 0 || errors.length > 0) {
      const details = [];
      if (consoleErrors.length > 0) {
        details.push(
          `Console errors (${consoleErrors.length}):\n${consoleErrors
            .map((e) => `  - ${e.text || JSON.stringify(e)}`)
            .join('\n')}`,
        );
      }
      if (errors.length > 0) {
        details.push(
          `Page errors (${errors.length}):\n${errors
            .map((e) => `  - ${e.text || JSON.stringify(e)}`)
            .join('\n')}`,
        );
      }
      throw new Error(`Zero-error policy violated!\n${details.join('\n')}`);
    }
  }

  async waitForFn(expression, { timeoutMs = 15_000, intervalMs = 200, label = 'condition' } = {}) {
    const deadline = Date.now() + timeoutMs;
    let lastValue;
    while (Date.now() < deadline) {
      lastValue = this.evalJs(expression);
      if (lastValue) {
        return lastValue;
      }
      await sleep(intervalMs);
    }
    throw new Error(
      `Timed out after ${timeoutMs}ms waiting for ${label} (last value: ${JSON.stringify(lastValue)})`,
    );
  }

  async waitVisible(selector, options = {}) {
    const selJson = JSON.stringify(selector);
    return this.waitForFn(
      `(() => {
        const el = document.querySelector(${selJson});
        if (!el) return false;
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
          return false;
        }
        const hiddenAncestor = el.closest(
          '.ant-popover-hidden, .ant-dropdown-hidden, .ant-select-dropdown-hidden, .ant-drawer-content-wrapper-hidden',
        );
        if (hiddenAncestor) return false;
        const modalWrap = el.closest('.ant-modal-wrap');
        if (modalWrap && window.getComputedStyle(modalWrap).display === 'none') return false;
        const modal = el.closest('.ant-modal');
        if (
          modal &&
          (modal.classList.contains('ant-zoom-enter') || modal.classList.contains('ant-zoom-appear'))
        ) {
          return false;
        }
        const drawer = el.closest('.ant-drawer');
        if (drawer && !drawer.classList.contains('ant-drawer-open')) return false;
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 && rect.left < window.innerWidth && rect.right > 0;
      })()`,
      { label: `visible(${selector})`, ...options },
    );
  }

  async waitHidden(selector, options = {}) {
    const selJson = JSON.stringify(selector);
    return this.waitForFn(
      `(() => {
        const el = document.querySelector(${selJson});
        if (!el) return true;
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
          return true;
        }
        const hiddenAncestor = el.closest(
          '.ant-popover-hidden, .ant-dropdown-hidden, .ant-select-dropdown-hidden, .ant-drawer-content-wrapper-hidden',
        );
        if (hiddenAncestor) return true;
        const modalWrap = el.closest('.ant-modal-wrap');
        if (modalWrap && window.getComputedStyle(modalWrap).display === 'none') return true;
        const drawer = el.closest('.ant-drawer');
        if (drawer && !drawer.classList.contains('ant-drawer-open')) return true;
        const rect = el.getBoundingClientRect();
        return rect.width === 0 || rect.height === 0 || rect.left >= window.innerWidth || rect.right <= 0;
      })()`,
      { label: `hidden(${selector})`, ...options },
    );
  }

  async waitTestId(testId, options = {}) {
    return this.waitVisible(`[data-testid="${testId}"]`, options);
  }

  async waitTestIdHidden(testId, options = {}) {
    return this.waitHidden(`[data-testid="${testId}"]`, options);
  }

  async clickTestId(testId, options = {}) {
    const selector = `[data-testid="${testId}"]`;
    await this.waitVisible(selector, options);
    const needsScroll = this.evalJs(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return r.top < 0 || r.bottom > window.innerHeight || r.left < 0 || r.right > window.innerWidth;
    })()`);
    if (needsScroll) {
      this.scrollIntoView(selector);
    }
    this.click(selector);
  }

  async clickDropdownItem(triggerTestId, itemTestId, options = {}) {
    await this.clickTestId(triggerTestId, options);
    const itemSel = `[data-testid="${itemTestId}"]`;
    await this.waitVisible(itemSel, options);
    // Allow AntD Dropdown enter transition to settle before clicking
    await sleep(200);
    const marker = `dd-${itemTestId}-${Date.now()}`;
    const tagged = this.evalJs(`(() => {
      const el = document.querySelector(${JSON.stringify(itemSel)});
      if (!el) return false;
      const target = el.closest('.ant-dropdown-menu-item') || el;
      const r = target.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return false;
      target.setAttribute('data-e2e-dd-item', ${JSON.stringify(marker)});
      return true;
    })()`);
    assert(tagged, `Could not locate visible dropdown item for data-testid="${itemTestId}"`);
    this.click(`[data-e2e-dd-item="${marker}"]`);
    await this.waitHidden(itemSel, options);
    await sleep(150);
  }

  async fillTestId(testId, value, options = {}) {
    const selector = `[data-testid="${testId}"]`;
    await this.waitVisible(selector, options);
    const targetSelector = this.evalJs(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return null;
      const tag = el.tagName.toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA') {
        return ${JSON.stringify(selector)};
      }
      const inner = el.querySelector('input, textarea');
      if (!inner) return null;
      const marker = 'e2e-input-' + ${JSON.stringify(testId)};
      inner.setAttribute('data-e2e-input', marker);
      return '[data-e2e-input="' + marker + '"]';
    })()`);
    assert(targetSelector, `Could not resolve input/textarea for data-testid="${testId}"`);
    this.fill(targetSelector, value);
  }

  getText(selector) {
    return this.evalJs(
      `(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        return el ? (el.innerText ?? el.textContent ?? '').trim() : null;
      })()`,
    );
  }

  getTestIdText(testId) {
    return this.getText(`[data-testid="${testId}"]`);
  }

  async clickModalOk(modalTestId, options = {}) {
    const selectorJson = JSON.stringify(`[data-testid="${modalTestId}"]`);
    const marker = `ok-${modalTestId}`;
    await this.waitForFn(
      `(() => {
        const el = document.querySelector(${selectorJson});
        if (!el) return false;
        const modal = el.closest('.ant-modal') || el;
        if (modal.classList.contains('ant-zoom-enter') || modal.classList.contains('ant-zoom-appear')) {
          return false;
        }
        const btn = modal.querySelector('.ant-modal-footer .ant-btn-primary');
        if (!btn || btn.disabled) return false;
        const r = btn.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      })()`,
      { label: `modal OK button (${modalTestId})`, ...options },
    );
    await sleep(200);
    this.evalJs(`(() => {
      const el = document.querySelector(${selectorJson});
      const modal = el.closest('.ant-modal') || el;
      const btn = modal.querySelector('.ant-modal-footer .ant-btn-primary');
      btn.setAttribute('data-e2e-modal-ok', ${JSON.stringify(marker)});
      return true;
    })()`);
    this.click(`[data-e2e-modal-ok="${marker}"]`);
  }

  async closeModal(modalTestId, options = {}) {
    const selectorJson = JSON.stringify(`[data-testid="${modalTestId}"]`);
    const marker = `close-${modalTestId}`;
    await sleep(150);
    const hasCloseBtn = this.evalJs(`(() => {
      const el = document.querySelector(${selectorJson});
      if (!el) return false;
      const modal = el.closest('.ant-modal') || el;
      const btn =
        modal.querySelector('.ant-modal-close') ||
        modal.querySelector('.ant-modal-footer .ant-btn-default');
      if (!btn) return false;
      const r = btn.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return false;
      btn.setAttribute('data-e2e-modal-close', ${JSON.stringify(marker)});
      return true;
    })()`);
    if (hasCloseBtn) {
      this.click(`[data-e2e-modal-close="${marker}"]`);
    } else {
      this.press('Escape');
    }
    await this.waitTestIdHidden(modalTestId, options);
    await sleep(150);
  }

  async closeDrawer(drawerTestId, options = {}) {
    const selectorJson = JSON.stringify(`[data-testid="${drawerTestId}"]`);
    const marker = `drawer-close-${drawerTestId}-${Date.now()}`;
    // Wait until the Drawer slide-in animation settles and close button is inside viewport
    await this.waitForFn(
      `(() => {
        const el = document.querySelector(${selectorJson});
        const drawer = el ? el.closest('.ant-drawer') : document.querySelector('.ant-drawer-open');
        if (!drawer) return false;
        const btn = drawer.querySelector('.ant-drawer-close');
        if (!btn) return false;
        const r = btn.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && r.left >= 0 && r.right <= window.innerWidth;
      })()`,
      { label: `drawer close button inside viewport (${drawerTestId})`, ...options },
    );
    await sleep(150);
    const tagged = this.evalJs(`(() => {
      const el = document.querySelector(${selectorJson});
      const drawer = el ? el.closest('.ant-drawer') : document.querySelector('.ant-drawer-open');
      const btn = drawer ? drawer.querySelector('.ant-drawer-close') : null;
      if (!btn) return false;
      btn.setAttribute('data-e2e-drawer-close', ${JSON.stringify(marker)});
      return true;
    })()`);
    assert(tagged, `Could not find close button for drawer "${drawerTestId}"`);
    this.click(`[data-e2e-drawer-close="${marker}"]`);
    await this.waitTestIdHidden(drawerTestId, options);
    await this.waitForFn(
      `(() => {
        if (document.querySelector('.ant-drawer-open, .ant-drawer-mask-motion-leave')) return false;
        const masks = Array.from(document.querySelectorAll('.ant-drawer-mask'));
        return masks.every((m) => {
          const st = window.getComputedStyle(m);
          return st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0;
        });
      })()`,
      {
        label: `drawer & mask fully closed (${drawerTestId})`,
        ...options,
      },
    );
    await sleep(150);
  }

  async confirmPopconfirm(options = {}) {
    const marker = `pop-${Date.now()}`;
    await this.waitForFn(
      `(() => {
        const popovers = Array.from(document.querySelectorAll('.ant-popconfirm, .ant-popover'));
        for (const pop of popovers) {
          if (pop.classList.contains('ant-popover-hidden')) continue;
          const style = window.getComputedStyle(pop);
          if (style.display === 'none' || style.visibility === 'hidden') continue;
          const btn = pop.querySelector('.ant-popconfirm-buttons .ant-btn-primary');
          if (!btn || btn.disabled) continue;
          const r = btn.getBoundingClientRect();
          if (r.width > 0 && r.height > 0) return true;
        }
        return false;
      })()`,
      { label: 'visible Popconfirm confirm button', ...options },
    );
    await sleep(150);
    const tagged = this.evalJs(`(() => {
      const popovers = Array.from(document.querySelectorAll('.ant-popconfirm, .ant-popover'));
      for (const pop of popovers) {
        if (pop.classList.contains('ant-popover-hidden')) continue;
        const style = window.getComputedStyle(pop);
        if (style.display === 'none' || style.visibility === 'hidden') continue;
        const btn = pop.querySelector('.ant-popconfirm-buttons .ant-btn-primary');
        if (!btn || btn.disabled) continue;
        const r = btn.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          btn.setAttribute('data-e2e-popconfirm-ok', ${JSON.stringify(marker)});
          return true;
        }
      }
      return false;
    })()`);
    assert(tagged, 'Failed to locate visible Popconfirm OK button');
    this.click(`[data-e2e-popconfirm-ok="${marker}"]`);
  }

  async selectAntOption(selectTestId, textSubstring, options = {}) {
    await this.clickTestId(selectTestId, options);
    const marker = `opt-${selectTestId}-${Date.now()}`;
    const needleJson = JSON.stringify(textSubstring.toLowerCase());
    await this.waitForFn(
      `(() => {
        const dropdowns = Array.from(document.querySelectorAll('.ant-select-dropdown'));
        for (const dd of dropdowns) {
          if (dd.classList.contains('ant-select-dropdown-hidden')) continue;
          const st = window.getComputedStyle(dd);
          if (st.display === 'none' || st.visibility === 'hidden') continue;
          const opts = Array.from(dd.querySelectorAll('.ant-select-item-option'));
          const hit = opts.find((o) => {
            const label = ((o.getAttribute('title') || '') + ' ' + (o.innerText || '')).toLowerCase();
            return label.includes(${needleJson});
          });
          if (hit) {
            const r = hit.getBoundingClientRect();
            if (r.width > 0 && r.height > 0) return true;
          }
        }
        return false;
      })()`,
      { label: `Select option "${textSubstring}" in ${selectTestId}`, ...options },
    );
    await sleep(150);
    const tagged = this.evalJs(`(() => {
      const dropdowns = Array.from(document.querySelectorAll('.ant-select-dropdown'));
      for (const dd of dropdowns) {
        if (dd.classList.contains('ant-select-dropdown-hidden')) continue;
        const st = window.getComputedStyle(dd);
        if (st.display === 'none' || st.visibility === 'hidden') continue;
        const opts = Array.from(dd.querySelectorAll('.ant-select-item-option'));
        const hit = opts.find((o) => {
          const label = ((o.getAttribute('title') || '') + ' ' + (o.innerText || '')).toLowerCase();
          return label.includes(${needleJson});
        });
        if (hit) {
          hit.setAttribute('data-e2e-select-opt', ${JSON.stringify(marker)});
          return true;
        }
      }
      return false;
    })()`);
    assert(tagged, `Could not tag option "${textSubstring}" for ${selectTestId}`);
    this.click(`[data-e2e-select-opt="${marker}"]`);
    await sleep(150);
  }

  async dismissAntSelectDropdown(modalTestId, options = {}) {
    const marker = `dismiss-dd-${Date.now()}`;
    const tagged = this.evalJs(`(() => {
      const el = document.querySelector(${JSON.stringify(`[data-testid="${modalTestId}"]`)});
      const modal = el ? el.closest('.ant-modal') || el : null;
      const target =
        modal?.querySelector('.ant-form-item-label label') ||
        modal?.querySelector('.ant-form-item-label') ||
        modal?.querySelector('.ant-modal-title');
      if (!target) return false;
      target.setAttribute('data-e2e-dismiss-dd', ${JSON.stringify(marker)});
      return true;
    })()`);
    if (tagged) {
      this.click(`[data-e2e-dismiss-dd="${marker}"]`);
    }
    await this.waitForFn(
      `(() => {
        const dropdowns = Array.from(document.querySelectorAll('.ant-select-dropdown'));
        return dropdowns.every((dd) => {
          if (dd.classList.contains('ant-select-dropdown-hidden')) return true;
          const st = window.getComputedStyle(dd);
          return st.display === 'none' || st.visibility === 'hidden';
        });
      })()`,
      { label: 'Select dropdown dismissed', ...options },
    );
    await sleep(150);
  }

  async selectRadioValue(groupTestId, value, options = {}) {
    const groupSel = `[data-testid="${groupTestId}"]`;
    await this.waitVisible(groupSel, options);
    const marker = `radio-${groupTestId}-${value}`;
    const tagged = this.evalJs(`(() => {
      const group = document.querySelector(${JSON.stringify(groupSel)});
      if (!group) return false;
      const input = group.querySelector('input[type="radio"][value="' + ${JSON.stringify(String(value))} + '"]');
      if (!input) return false;
      const label = input.closest('label') || input;
      label.setAttribute('data-e2e-radio', ${JSON.stringify(marker)});
      return true;
    })()`);
    assert(tagged, `Radio value "${value}" not found inside ${groupTestId}`);
    this.click(`[data-e2e-radio="${marker}"]`);
  }

  async waitForNoToasts(timeoutMs = 4500) {
    try {
      await this.waitForFn(`document.querySelectorAll('.ant-message-notice').length === 0`, {
        timeoutMs,
        intervalMs: 200,
        label: 'AntD message toasts cleared',
      });
    } catch {
      // Non-fatal: proceed even if a sticky message remains
    }
    await sleep(120);
  }
}

export async function loginAsAdmin(browser, config = getConfig()) {
  browser.open(config.baseUrl);
  await browser.waitTestId('login-page', { timeoutMs: 20_000 });
  await browser.fillTestId('login-username-input', config.username);
  await browser.fillTestId('login-password-input', config.password);
  await browser.clickTestId('login-submit-btn');
  await browser.waitTestId('dashboard-page', { timeoutMs: 20_000 });
  await browser.waitForFn(`window.location.hash.includes('/dashboard')`, {
    label: 'hash URL includes /dashboard',
  });
}

export async function runWithBrowser(suiteName, fn) {
  const config = getConfig();
  const browser = new AgentBrowserSession(suiteName, config);
  try {
    await fn(browser, config);
    browser.assertNoErrors();
  } catch (err) {
    try {
      if (browser.launched) {
        console.error(`  [diag] url=${browser.url()}`);
        const consoleErrs = browser.consoleMessages().filter((m) => m && m.type === 'error');
        const pageErrs = browser.pageErrors();
        if (consoleErrs.length > 0) {
          console.error(`  [diag] console errors: ${JSON.stringify(consoleErrs)}`);
        }
        if (pageErrs.length > 0) {
          console.error(`  [diag] page errors: ${JSON.stringify(pageErrs)}`);
        }
        if (config.shotDir) {
          const failShot = browser.screenshot(`${suiteName}-failure`);
          if (failShot) {
            console.error(`  [screenshot] saved failure capture: ${failShot}`);
          }
        }
      }
    } catch {
      // Ignore diagnostic errors during failure reporting
    }
    throw err;
  } finally {
    browser.close();
  }
}
