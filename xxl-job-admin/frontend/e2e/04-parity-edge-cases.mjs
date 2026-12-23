import { assert, loginAsAdmin, runWithBrowser, sleep, step } from './helpers.mjs';

export const SUITE_NAME = '04-parity-edge-cases';

async function signOutViaMenu(browser) {
  await browser.clickDropdownItem('user-menu-btn', 'menu-sign-out');
  await browser.waitTestId('login-page', { timeoutMs: 15_000 });
}

async function signInAs(browser, username, password) {
  await browser.waitTestId('login-page', { timeoutMs: 15_000 });
  await browser.fillTestId('login-username-input', username);
  await browser.fillTestId('login-password-input', password);
  await browser.clickTestId('login-submit-btn');
  await browser.waitTestId('dashboard-page', { timeoutMs: 20_000 });
}

async function findRowByText(browser, text) {
  return browser.evalJs(`(() => {
    const rows = Array.from(document.querySelectorAll('.ant-table-tbody tr.ant-table-row'));
    const hit = rows.find((r) => (r.innerText || '').includes(${JSON.stringify(text)}));
    return hit ? hit.getAttribute('data-row-key') : null;
  })()`);
}

export async function run() {
  await runWithBrowser(SUITE_NAME, async (browser, config) => {
    const suffix = Date.now().toString(36).slice(-5);
    const normUser = `e2enorm${suffix}`;
    const noPermUser = `e2enoperm${suffix}`;
    const tempPass = 'pass1234';
    const createdJobIds = [];
    const pendingUserIds = new Set();
    const pendingJobIds = new Set();

    try {
      await step('Log in as admin', async () => {
        await loginAsAdmin(browser, config);
        await browser.clickTestId('theme-switcher');
        await browser.waitTestId('theme-popover-content');
        await sleep(250);
        await browser.clickTestId('surface-option-light');
        await browser.clickTestId('theme-switcher');
        await browser.waitTestIdHidden('theme-popover-content');
      });

      await step('Verify Dashboard has no raw route paths in quick links', async () => {
        const dashText = browser.evalJs(
          `document.querySelector('[data-testid="dashboard-page"]')?.innerText || ''`,
        );
        assert(
          !dashText.includes('/jobs?triggerStatus=1') &&
            !dashText.includes('/logs?logStatus=2') &&
            !dashText.includes('/executors'),
          'Dashboard quick links should not expose raw SPA route paths',
        );
      });

      await step('Create temp normal user (group #1) & zero-permission normal user', async () => {
        await browser.clickTestId('nav-users');
        await browser.waitTestId('users-page');

        // 1) Normal user with Executor #1 permission
        await browser.clickTestId('users-create-btn');
        await browser.waitTestId('user-form-modal');
        await browser.fillTestId('user-form-username', normUser);
        await browser.fillTestId('user-form-password', tempPass);
        await browser.selectRadioValue('user-form-role', 0);
        await browser.waitTestId('user-form-permissions');
        await browser.selectAntOption('user-form-permissions', 'xxl-job-executor-sample');
        await browser.dismissAntSelectDropdown('user-form-modal');
        await browser.clickModalOk('user-form-modal');
        await browser.waitTestIdHidden('user-form-modal');
        await browser.waitForFn(
          `Array.from(document.querySelectorAll('.ant-table-tbody tr.ant-table-row')).some((r) => (r.innerText || '').includes(${JSON.stringify(normUser)}))`,
          { label: `normal user ${normUser} created` },
        );
        const normUserId = await findRowByText(browser, normUser);
        if (normUserId) pendingUserIds.add(normUserId);

        // 2) Normal user with NO executor permissions
        await browser.clickTestId('users-create-btn');
        await browser.waitTestId('user-form-modal');
        await browser.fillTestId('user-form-username', noPermUser);
        await browser.fillTestId('user-form-password', tempPass);
        await browser.selectRadioValue('user-form-role', 0);
        await browser.clickModalOk('user-form-modal');
        await browser.waitTestIdHidden('user-form-modal');
        await browser.waitForFn(
          `Array.from(document.querySelectorAll('.ant-table-tbody tr.ant-table-row')).some((r) => (r.innerText || '').includes(${JSON.stringify(noPermUser)}))`,
          { label: `zero-perm user ${noPermUser} created` },
        );
        const noPermUserId = await findRowByText(browser, noPermUser);
        if (noPermUserId) pendingUserIds.add(noPermUserId);
      });

      await step(
        'Normal user (role=0, perm=#1) accesses Dashboard/Jobs/Logs without permission errors & clamps unauthorized URL',
        async () => {
          await signOutViaMenu(browser);
          await signInAs(browser, normUser, tempPass);

          const navState = browser.evalJs(`(() => ({
          hasExecutors: Boolean(document.querySelector('[data-testid="nav-executors"]')),
          hasUsers: Boolean(document.querySelector('[data-testid="nav-users"]')),
        }))()`);
          assert(
            !navState.hasExecutors && !navState.hasUsers,
            `Admin nav items should be hidden for normal user: ${JSON.stringify(navState)}`,
          );

          // Direct navigation to /executors or /users renders 403 Result cleanly (never exposes admin data)
          browser.evalJs(`window.location.hash = '#/executors'`);
          await browser.waitForFn(`Boolean(document.querySelector('.ant-result-403'))`, {
            timeoutMs: 10_000,
            label: '403 Result on /executors for normal user',
          });
          browser.evalJs(`window.location.hash = '#/users'`);
          await browser.waitForFn(`Boolean(document.querySelector('.ant-result-403'))`, {
            timeoutMs: 10_000,
            label: '403 Result on /users for normal user',
          });

          browser.evalJs(`window.location.hash = '#/jobs?jobGroup=99'`);
          await browser.waitTestId('jobs-page', { timeoutMs: 15_000 });
          await browser.waitForFn(
            `document.querySelectorAll('.ant-table-tbody tr.ant-table-row').length >= 1`,
            { label: 'normal user jobs loaded after clamping group 99' },
          );
          const errToastJobs = browser.evalJs(
            `Array.from(document.querySelectorAll('.ant-message-error')).map((e) => e.innerText).join(' ')`,
          );
          assert(!errToastJobs, `Unexpected error toast on normal user jobs: ${errToastJobs}`);
          await browser.waitForNoToasts();
          browser.screenshot('09-normal-user-jobs');

          browser.evalJs(`window.location.hash = '#/logs?jobGroup=99'`);
          await browser.waitTestId('logs-page', { timeoutMs: 15_000 });
          await sleep(600);
          const errToastLogs = browser.evalJs(
            `Array.from(document.querySelectorAll('.ant-message-error')).map((e) => e.innerText).join(' ')`,
          );
          assert(!errToastLogs, `Unexpected error toast on normal user logs: ${errToastLogs}`);
        },
      );

      await step(
        'Zero-permission normal user (role=0, perm="") shows clean alert & disables write actions',
        async () => {
          await signOutViaMenu(browser);
          await signInAs(browser, noPermUser, tempPass);

          browser.evalJs(`window.location.hash = '#/jobs'`);
          await browser.waitTestId('jobs-page', { timeoutMs: 15_000 });
          await browser.waitTestId('jobs-no-permission-alert', { timeoutMs: 10_000 });
          const jobsAddDisabled = browser.evalJs(
            `Boolean(document.querySelector('[data-testid="jobs-create-btn"]')?.disabled)`,
          );
          assert(jobsAddDisabled, 'Expected jobs-create-btn disabled for zero-permission user');

          browser.evalJs(`window.location.hash = '#/logs'`);
          await browser.waitTestId('logs-page', { timeoutMs: 15_000 });
          await browser.waitTestId('logs-no-permission-alert', { timeoutMs: 10_000 });
          const logsClearDisabled = browser.evalJs(
            `Boolean(document.querySelector('[data-testid="logs-clear-btn"]')?.disabled)`,
          );
          assert(logsClearDisabled, 'Expected logs-clear-btn disabled for zero-permission user');
        },
      );

      await step('Sign back in as admin and clean up temp users', async () => {
        await signOutViaMenu(browser);
        await signInAs(browser, config.username, config.password);

        await browser.clickTestId('nav-users');
        await browser.waitTestId('users-page');
        for (const u of [normUser, noPermUser]) {
          const id = await findRowByText(browser, u);
          if (id) {
            await browser.clickTestId(`user-delete-btn-${id}`);
            await browser.confirmPopconfirm();
            await browser.waitForFn(
              `!Array.from(document.querySelectorAll('.ant-table-tbody tr.ant-table-row')).some((r) => (r.innerText || '').includes(${JSON.stringify(u)}))`,
              { label: `user ${u} deleted` },
            );
            pendingUserIds.delete(id);
          }
        }
      });

      await step(
        'Jobs parity: NONE schedule disabled controls, glueType immutable on Edit, Copy GLUE_SHELL -> GLUE_PYTHON uses Python template',
        async () => {
          await browser.clickTestId('nav-jobs');
          await browser.waitTestId('jobs-page');
          await browser.waitForFn(
            `document.querySelectorAll('.ant-table-tbody tr.ant-table-row').length >= 2`,
            { label: 'sample jobs loaded' },
          );

          const noneCheck = browser.evalJs(`(() => {
          const sw = document.querySelector('[data-testid="job-status-switch-2"]');
          const nextBtn = document.querySelector('[data-testid="job-next-btn-2"]');
          return {
            switchDisabled: Boolean(sw && (sw.disabled || sw.classList.contains('ant-switch-disabled'))),
            nextDisabled: Boolean(nextBtn?.disabled),
          };
        })()`);
          assert(
            noneCheck.switchDisabled && noneCheck.nextDisabled,
            `Expected NONE job #2 switch and next-time disabled, got: ${JSON.stringify(noneCheck)}`,
          );

          await browser.clickTestId('job-edit-btn-1');
          await browser.waitTestId('job-form-modal');
          const glueDisabledOnEdit = browser.evalJs(
            `Boolean(document.querySelector('[data-testid="job-form-glue-type"]')?.classList.contains('ant-select-disabled'))`,
          );
          assert(
            glueDisabledOnEdit,
            'Expected glueType select disabled when editing an existing job',
          );
          await browser.closeModal('job-form-modal');

          const shellJobName = `e2e-shell-${suffix}`;
          const pyJobName = `e2e-py-copy-${suffix}`;
          await browser.clickTestId('jobs-create-btn');
          await browser.waitTestId('job-form-modal');
          await browser.fillTestId('job-form-name', shellJobName);
          await browser.fillTestId('job-form-author', 'e2e');
          const isEnglish = browser.evalJs(
            `document.querySelector('[data-testid="nav-dashboard"]')?.innerText?.trim() === 'Dashboard'`,
          );
          await browser.selectAntOption(
            'job-form-schedule-type',
            isEnglish ? 'Fixed Rate' : '固定速度',
          );
          await browser.fillTestId('job-form-schedule-conf', 'abc');
          await browser.clickModalOk('job-form-modal');
          await browser.waitForFn(
            `Boolean(document.querySelector('[data-testid="job-form-modal"] .ant-form-item-explain-error'))`,
            { label: 'invalid FIX_RATE rejected' },
          );
          await browser.fillTestId('job-form-schedule-conf', '30');
          await browser.selectAntOption('job-form-glue-type', 'GLUE (Shell)');
          await browser.clickModalOk('job-form-modal');
          await browser.waitTestIdHidden('job-form-modal');

          await browser.waitForFn(
            `Array.from(document.querySelectorAll('.ant-table-tbody tr.ant-table-row')).some((r) => (r.innerText || '').includes(${JSON.stringify(shellJobName)}))`,
            { label: 'temp GLUE_SHELL job created' },
          );
          const shellJobId = await findRowByText(browser, shellJobName);
          assert(shellJobId, 'Could not find created GLUE_SHELL job ID');
          createdJobIds.push(shellJobId);
          pendingJobIds.add(shellJobId);

          await browser.clickTestId(`job-copy-btn-${shellJobId}`);
          await browser.waitTestId('job-form-modal');
          await browser.fillTestId('job-form-name', pyJobName);
          await browser.selectAntOption('job-form-glue-type', 'GLUE (Python3)');
          await browser.clickModalOk('job-form-modal');
          await browser.waitTestIdHidden('job-form-modal');

          await browser.waitForFn(
            `Array.from(document.querySelectorAll('.ant-table-tbody tr.ant-table-row')).some((r) => (r.innerText || '').includes(${JSON.stringify(pyJobName)}))`,
            { label: 'copied GLUE_PYTHON job created' },
          );
          const pyJobId = await findRowByText(browser, pyJobName);
          assert(pyJobId, 'Could not find copied GLUE_PYTHON job ID');
          createdJobIds.push(pyJobId);
          pendingJobIds.add(pyJobId);

          await browser.clickTestId(`job-glue-btn-${pyJobId}`);
          await browser.waitTestId('job-code-page', { timeoutMs: 20_000 });
          await browser.waitForFn(
            `(() => {
            const text = document.querySelector('[data-testid="job-code-page"] .monaco-editor')?.innerText || '';
            return text.includes('python') || text.includes('print');
          })()`,
            { timeoutMs: 20_000, label: 'copied job has Python template (not Shell)' },
          );
          const editorText = browser.evalJs(
            `document.querySelector('[data-testid="job-code-page"] .monaco-editor')?.innerText || ''`,
          );
          assert(
            !editorText.includes('#!/bin/bash'),
            `Expected Python template instead of stale Shell script, got: ${editorText.slice(0, 120)}`,
          );

          browser.evalJs(`window.location.hash = '#/jobs'`);
          await browser.waitTestId('jobs-page', { timeoutMs: 15_000 });
          for (const id of createdJobIds.reverse()) {
            await browser.clickTestId(`job-delete-btn-${id}`);
            await browser.confirmPopconfirm();
            await browser.waitForFn(`!document.querySelector('[data-row-key="${id}"]')`, {
              label: `temp job #${id} deleted`,
            });
            pendingJobIds.delete(id);
          }
        },
      );

      await step(
        'Direct navigation to BEAN job GLUE IDE (#/jobs/1/code) shows clean guard Alert',
        async () => {
          browser.evalJs(`window.location.hash = '#/jobs/1/code'`);
          await browser.waitForFn(`Boolean(document.querySelector('.ant-alert-error'))`, {
            timeoutMs: 15_000,
            label: 'BEAN job GLUE guard error alert',
          });
        },
      );

      await step(
        'Logs parity: Live Terminal line count label, Kill running job, safe triggerMsg modal, Clear Logs cascade & URL sync',
        async () => {
          browser.evalJs(`window.location.hash = '#/jobs'`);
          await browser.waitTestId('jobs-page', { timeoutMs: 15_000 });
          await browser.clickTestId('job-run-btn-1');
          await browser.waitTestId('job-trigger-modal');
          await browser.clickModalOk('job-trigger-modal');
          await browser.waitTestIdHidden('job-trigger-modal');

          browser.evalJs(`window.location.hash = '#/logs?jobGroup=1&jobId=1'`);
          await browser.waitTestId('logs-page', { timeoutMs: 15_000 });
          await browser.waitForFn(
            `document.querySelectorAll('.ant-table-tbody tr.ant-table-row').length >= 1`,
            { label: 'job #1 logs loaded' },
          );

          const latestLogId = browser.evalJs(
            `document.querySelector('.ant-table-tbody tr.ant-table-row')?.getAttribute('data-row-key')`,
          );
          assert(latestLogId, 'Expected latest log row for Job #1');

          await browser.clickTestId(`log-console-btn-${latestLogId}`);
          await browser.waitTestId('log-terminal-drawer', { timeoutMs: 15_000 });
          await browser.waitForFn(
            `(document.querySelector('[data-testid="terminal-output"]')?.innerText || '').includes('Hello World')`,
            { timeoutMs: 15_000, label: 'live terminal shows Hello World' },
          );

          const metaText = browser.evalJs(
            `document.querySelector('[data-testid="log-terminal-drawer"] .ant-descriptions')?.innerText || ''`,
          );
          assert(
            !metaText.includes('共 ') && !/\d+\s+lines/i.test(metaText),
            `Expected non-duplicated line count label in terminal metadata, got: ${metaText}`,
          );

          const hasKillBtn = browser.evalJs(
            `Boolean(document.querySelector('[data-testid="terminal-kill-btn"]'))`,
          );
          if (hasKillBtn) {
            await browser.clickTestId('terminal-kill-btn');
            await browser.confirmPopconfirm();
            await sleep(600);
          }
          await browser.closeDrawer('log-terminal-drawer');

          const hasTriggerMsg = browser.evalJs(
            `Boolean(document.querySelector('[data-testid="log-trigger-info-btn-${latestLogId}"]'))`,
          );
          if (hasTriggerMsg) {
            await browser.clickTestId(`log-trigger-info-btn-${latestLogId}`);
            await browser.waitTestId('log-trigger-info-modal');
            const msgBody = browser.evalJs(
              `document.querySelector('[data-testid="log-trigger-msg-body"]')?.innerText || ''`,
            );
            assert(
              !msgBody.includes('<br') && !msgBody.includes('<span'),
              `Expected formatted triggerMsg without raw HTML tags, got: ${msgBody}`,
            );
            await browser.closeModal('log-trigger-info-modal');
          }

          await browser.clickTestId('logs-clear-btn');
          await browser.waitTestId('logs-clear-modal');
          await browser.selectAntOption('clear-logs-group', 'xxl-job-executor-sample');
          await browser.closeModal('logs-clear-modal');

          browser.evalJs(`window.location.hash = '#/logs?logStatus=2'`);
          await browser.waitForFn(
            `(() => {
            const sel = document.querySelector('[data-testid="logs-filter-status"]');
            const txt = (sel?.innerText || '').toLowerCase();
            return txt.includes('失败') || txt.includes('fail');
          })()`,
            { timeoutMs: 10_000, label: 'logs status filter synced from URL query while mounted' },
          );
        },
      );

      await step('Executors edit immutability (appname disabled)', async () => {
        await browser.clickTestId('nav-executors');
        await browser.waitTestId('executors-page');
        await browser.clickTestId('executor-edit-btn-1');
        await browser.waitTestId('executor-form-modal');
        const appnameDisabled = browser.evalJs(`(() => {
        const el = document.querySelector('[data-testid="executor-form-appname"]');
        const input = el?.tagName === 'INPUT' ? el : el?.querySelector('input');
        return Boolean(input && input.disabled);
      })()`);
        assert(appnameDisabled, 'Expected appname disabled when editing executor');
        await browser.closeModal('executor-form-modal');
      });

      await step('1280x800 responsive zero-overflow check across all 5 pages', async () => {
        browser.exec(['set', 'viewport', '1280', '800']);
        await sleep(200);
        for (const [navId, pageId, shotName] of [
          ['nav-dashboard', 'dashboard-page', null],
          ['nav-jobs', 'jobs-page', '10-jobs-1280'],
          ['nav-logs', 'logs-page', '11-logs-1280'],
          ['nav-executors', 'executors-page', null],
          ['nav-users', 'users-page', null],
        ]) {
          await browser.clickTestId(navId);
          await browser.waitTestId(pageId, { timeoutMs: 15_000 });
          await sleep(300);
          const overflow = browser.evalJs(
            '({ scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth })',
          );
          assert(
            overflow.scrollW <= overflow.innerW + 2,
            `Horizontal overflow on ${pageId} at 1280x800: ${JSON.stringify(overflow)}`,
          );
          if (shotName) {
            await browser.waitForNoToasts();
            browser.screenshot(shotName);
          }
        }
        browser.exec(['set', 'viewport', '1440', '900']);
      });
    } finally {
      if (pendingUserIds.size > 0 || pendingJobIds.size > 0) {
        const userIds = Array.from(pendingUserIds);
        const jobIds = Array.from(pendingJobIds);
        try {
          browser.evalJs(`(async () => {
            const loginBody = new URLSearchParams({
              userName: ${JSON.stringify(config.username)},
              password: ${JSON.stringify(config.password)},
              ifRemember: 'on',
            });
            await fetch(${JSON.stringify(`${config.contextPath}/auth/doLogin`)}, {
              method: 'POST',
              credentials: 'include',
              headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
              body: loginBody.toString(),
            }).catch(() => {});
            if (${JSON.stringify(jobIds)}.length > 0) {
              const jobBody = new URLSearchParams();
              for (const id of ${JSON.stringify(jobIds)}) jobBody.append('ids[]', String(id));
              await fetch(${JSON.stringify(`${config.contextPath}/jobinfo/delete`)}, {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
                body: jobBody.toString(),
              }).catch(() => {});
            }
            if (${JSON.stringify(userIds)}.length > 0) {
              const userBody = new URLSearchParams();
              for (const id of ${JSON.stringify(userIds)}) userBody.append('ids[]', String(id));
              await fetch(${JSON.stringify(`${config.contextPath}/user/delete`)}, {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
                body: userBody.toString(),
              }).catch(() => {});
            }
          })()`);
          await sleep(500);
        } catch {
          // Best-effort cleanup
        }
      }
    }
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  run().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
