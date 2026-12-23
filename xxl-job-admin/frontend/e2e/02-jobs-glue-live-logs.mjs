import { assert, loginAsAdmin, runWithBrowser, sleep, step } from './helpers.mjs';

export const SUITE_NAME = '02-jobs-glue-live-logs';

function findJobIdByNameExpr(jobName) {
  return `(() => {
    const rows = Array.from(document.querySelectorAll('[data-testid="jobs-table"] tbody tr[data-row-key]'));
    for (const row of rows) {
      if ((row.innerText || '').includes(${JSON.stringify(jobName)})) {
        const key = Number(row.getAttribute('data-row-key'));
        if (Number.isFinite(key) && key > 0) return key;
      }
    }
    return null;
  })()`;
}

export async function run() {
  await runWithBrowser(SUITE_NAME, async (browser, config) => {
    await step('Sign in as admin', async () => {
      await loginAsAdmin(browser, config);
    });

    await step('Navigate to /jobs and verify pre-seeded demoJobHandler (id=1)', async () => {
      await browser.clickTestId('nav-jobs');
      await browser.waitTestId('jobs-page');
      await browser.waitTestId('job-run-btn-1', { timeoutMs: 15_000 });
      const rowText = browser.evalJs(`(() => {
        const row = document.querySelector('[data-testid="jobs-table"] tbody tr[data-row-key="1"]');
        return row ? row.innerText : '';
      })()`);
      assert(
        rowText.includes('demoJobHandler'),
        `Expected pre-seeded job #1 to include demoJobHandler, got: ${rowText}`,
      );
      browser.screenshot('04-jobs-table');
    });

    await step('Preview Next 5 Trigger Times on job #1', async () => {
      await browser.clickTestId('job-next-btn-1');
      await browser.waitTestId('job-next-runs-modal');
      await browser.waitForFn(
        `(() => {
          const modal = document.querySelector('[data-testid="job-next-runs-modal"]');
          if (!modal) return false;
          const text = modal.innerText || '';
          return text.includes('#1') && text.includes('#5');
        })()`,
        { label: '5 trigger times in job-next-runs-modal' },
      );
      await browser.closeModal('job-next-runs-modal');
    });

    await step(
      'Verify live Online Executor Node (xxl-job-executor-sample-springboot:9999)',
      async () => {
        const deadline = Date.now() + 20_000;
        let foundLiveNode = false;
        let lastModalText = '';

        while (Date.now() < deadline) {
          await browser.clickTestId('job-nodes-btn-1');
          await browser.waitTestId('job-nodes-modal');
          await browser.waitForFn(
            `(() => {
            const modal = document.querySelector('[data-testid="job-nodes-modal"]');
            if (!modal) return false;
            const text = modal.innerText || '';
            return !text.includes('Loading...') && !text.includes('加载中');
          })()`,
            { label: 'job-nodes-modal finished loading' },
          );
          lastModalText = browser.getTestIdText('job-nodes-modal') || '';
          if (lastModalText.includes('xxl-job-executor-sample-springboot:9999')) {
            foundLiveNode = true;
            await browser.closeModal('job-nodes-modal');
            break;
          }
          await browser.closeModal('job-nodes-modal');
          await sleep(1500);
        }

        assert(
          foundLiveNode,
          `Expected live executor node xxl-job-executor-sample-springboot:9999 in job-nodes-modal, last text: ${lastModalText}`,
        );
      },
    );

    await step(
      'Trigger Run Once on job #1, inspect Trigger Info & Live Log Terminal Drawer',
      async () => {
        await browser.clickTestId('job-run-btn-1');
        await browser.waitTestId('job-trigger-modal');
        await browser.clickModalOk('job-trigger-modal');
        await browser.waitTestIdHidden('job-trigger-modal', { timeoutMs: 15_000 });

        await browser.clickTestId('job-logs-btn-1');
        await browser.waitTestId('logs-page');

        // Poll logs table until the triggered execution log for job #1 appears with trigger info + console
        let latestLogId = null;
        const pollDeadline = Date.now() + 20_000;
        while (Date.now() < pollDeadline) {
          latestLogId = browser.evalJs(`(() => {
          const rows = Array.from(document.querySelectorAll('[data-testid="logs-table"] tbody tr[data-row-key]'));
          for (const row of rows) {
            const id = Number(row.getAttribute('data-row-key'));
            if (!Number.isFinite(id) || id <= 0) continue;
            const infoBtn = row.querySelector('[data-testid="log-trigger-info-btn-' + id + '"]');
            const consoleBtn = row.querySelector('[data-testid="log-console-btn-' + id + '"]');
            if (infoBtn && consoleBtn && !consoleBtn.disabled) {
              return id;
            }
          }
          return null;
        })()`);
          if (latestLogId) {
            break;
          }
          await browser.clickTestId('logs-refresh-btn');
          await sleep(1000);
        }
        assert(
          latestLogId,
          'Expected a triggered execution log row with trigger info and enabled live console',
        );

        // Open Trigger Info modal and verify safe XSS-free rendering
        await browser.clickTestId(`log-trigger-info-btn-${latestLogId}`);
        await browser.waitTestId('log-trigger-info-modal');
        await browser.waitTestId('log-trigger-msg-body');
        const triggerCheck = browser.evalJs(`(() => {
        const body = document.querySelector('[data-testid="log-trigger-msg-body"]');
        if (!body) return null;
        const dangerous = body.querySelectorAll('script, iframe, object, embed, img');
        const inlineHandlers = Array.from(body.querySelectorAll('*')).filter((el) =>
          Array.from(el.attributes).some((attr) => attr.name.toLowerCase().startsWith('on')),
        );
        return {
          text: (body.innerText || '').trim(),
          dangerousCount: dangerous.length,
          inlineHandlerCount: inlineHandlers.length,
        };
      })()`);
        assert(
          triggerCheck && triggerCheck.text.length > 0,
          'Expected non-empty Trigger Info body',
        );
        assert(
          triggerCheck.dangerousCount === 0 && triggerCheck.inlineHandlerCount === 0,
          `Detected unsafe HTML/XSS nodes in trigger info: ${JSON.stringify(triggerCheck)}`,
        );
        await browser.closeModal('log-trigger-info-modal');

        // Open Live Log Terminal Drawer and assert real executor log output
        await browser.clickTestId(`log-console-btn-${latestLogId}`);
        await browser.waitTestId('log-terminal-drawer');
        await browser.waitTestId('terminal-output');

        const logDeadline = Date.now() + 25_000;
        let terminalText = '';
        while (Date.now() < logDeadline) {
          terminalText = browser.getTestIdText('terminal-output') || '';
          if (terminalText.includes('XXL-JOB, Hello World')) {
            break;
          }
          await browser.clickTestId('terminal-refresh-btn');
          await sleep(1200);
        }
        assert(
          terminalText.includes('XXL-JOB, Hello World'),
          `Expected real executor output "XXL-JOB, Hello World" in terminal-output, got: ${terminalText}`,
        );

        const terminalSafe = browser.evalJs(`(() => {
        const out = document.querySelector('[data-testid="terminal-output"]');
        if (!out) return false;
        return out.querySelectorAll('script, iframe, img').length === 0;
      })()`);
        assert(terminalSafe, 'Detected unsafe HTML elements inside terminal-output');
        await browser.waitForNoToasts();
        browser.screenshot('06-logs-live-terminal');

        // Close terminal drawer cleanly and wait for slide-out animation
        await browser.closeDrawer('log-terminal-drawer');
      },
    );

    const uniqueSuffix = Date.now().toString(36);
    const glueJobName = `e2e-glue-shell-${uniqueSuffix}`;
    let createdJobId = null;
    let copiedJobId = null;
    const pendingJobIds = new Set();

    try {
      await step('Create new GLUE_SHELL job with inline Next 5 Trigger Times preview', async () => {
        await browser.clickTestId('nav-jobs');
        await browser.waitTestId('jobs-page');
        await browser.waitTestId('jobs-create-btn');
        await sleep(150);
        await browser.clickTestId('jobs-create-btn');
        await browser.waitTestId('job-form-modal');
        await sleep(250);

        await browser.fillTestId('job-form-name', glueJobName);
        await browser.fillTestId('job-form-author', 'e2e-author');

        // Test inline preview next 5 trigger times
        await browser.clickTestId('job-form-preview-next-btn');
        await browser.waitTestId('job-form-next-runs-preview', { timeoutMs: 10_000 });
        const previewTagCount = browser.evalJs(
          `document.querySelectorAll('[data-testid="job-form-next-runs-preview"] .ant-tag').length`,
        );
        assert(
          previewTagCount === 5,
          `Expected 5 inline next-run preview tags, got: ${previewTagCount}`,
        );

        // Switch glueType to GLUE (Shell)
        await browser.selectAntOption('job-form-glue-type', 'GLUE (Shell)');
        await browser.waitForFn(
          `(() => {
          const el = document.querySelector('[data-testid="job-form-handler"]');
          const input = el?.tagName === 'INPUT' ? el : el?.querySelector('input');
          return Boolean(input && input.disabled);
        })()`,
          { label: 'job-form-handler disabled for GLUE_SHELL' },
        );

        await browser.clickModalOk('job-form-modal');
        await browser.waitTestIdHidden('job-form-modal', { timeoutMs: 15_000 });

        await browser.fillTestId('jobs-filter-name', glueJobName);
        await browser.clickTestId('jobs-search-btn');
        createdJobId = await browser.waitForFn(findJobIdByNameExpr(glueJobName), {
          label: `created job ${glueJobName} in table`,
        });
        assert(
          Number.isFinite(createdJobId) && createdJobId > 0,
          `Invalid createdJobId: ${createdJobId}`,
        );
        pendingJobIds.add(createdJobId);
      });

      await step(
        'Edit GLUE_SHELL script in Monaco IDE, save v1 & v2, and verify Monaco Side-by-Side Diff',
        async () => {
          await browser.clickTestId(`job-glue-btn-${createdJobId}`);
          await browser.waitTestId('job-code-page', { timeoutMs: 15_000 });
          await browser.waitVisible(
            '[data-testid="monaco-code-editor"] .monaco-editor .view-lines',
            {
              timeoutMs: 20_000,
            },
          );

          const editMonacoAndSave = async (markerLine, remark) => {
            browser.click('[data-testid="monaco-code-editor"] .monaco-editor .view-lines');
            browser.press('Enter');
            browser.keyboardInsertText(markerLine);
            await browser.waitForFn(
              `(() => {
            const lines = document.querySelector('[data-testid="monaco-code-editor"] .monaco-editor .view-lines');
            const normalized = (lines?.innerText || '').replace(/\\u00a0/g, ' ');
            return normalized.includes(${JSON.stringify(markerLine)});
          })()`,
              { label: `Monaco editor contains "${markerLine}"` },
            );
            await browser.clickTestId('jobcode-save-btn');
            await browser.waitTestId('jobcode-save-modal');
            await browser.fillTestId('jobcode-remark-input', remark);
            await browser.clickModalOk('jobcode-save-modal');
            await browser.waitTestIdHidden('jobcode-save-modal', { timeoutMs: 15_000 });
            await browser.waitForFn(
              `(() => {
            const panel = document.querySelector('[data-testid="jobcode-history-panel"]');
            return Boolean(panel && (panel.innerText || '').includes(${JSON.stringify(remark)}));
          })()`,
              { label: `revision "${remark}" in history panel` },
            );
          };

          const v1Remark = 'E2E shell version 1';
          const v2Remark = 'E2E shell version 2';
          await editMonacoAndSave('# E2E_V1_MARKER', v1Remark);
          await editMonacoAndSave('# E2E_V2_MARKER', v2Remark);

          // Find the v1 revision card so original (v1) differs from modified (v2)
          const v1RevId = browser.evalJs(`(() => {
        const cards = Array.from(document.querySelectorAll('[data-testid^="jobcode-revision-"]'));
        for (const card of cards) {
          if ((card.innerText || '').includes(${JSON.stringify(v1Remark)})) {
            const idAttr = card.getAttribute('data-testid') || '';
            return idAttr.replace('jobcode-revision-', '');
          }
        }
        return null;
      })()`);
          assert(v1RevId, 'Could not locate v1 revision card in history panel');

          await browser.clickTestId(`jobcode-diff-btn-${v1RevId}`);
          await browser.waitTestId('jobcode-diff-modal');
          await browser.waitTestId('monaco-diff-viewer');
          await browser.waitVisible('[data-testid="monaco-diff-viewer"] .monaco-diff-editor', {
            timeoutMs: 20_000,
          });

          // Verify Split / Inline / Wrap controls
          const initialSplit = browser.evalJs(
            `document.querySelector('[data-testid="diff-mode-split"]')?.classList.contains('ant-btn-primary')`,
          );
          assert(initialSplit, 'Expected diff-mode-split active by default');

          await browser.clickTestId('diff-mode-inline');
          await browser.waitForFn(
            `document.querySelector('[data-testid="diff-mode-inline"]')?.classList.contains('ant-btn-primary')`,
            { label: 'diff-mode-inline active' },
          );

          await browser.clickTestId('diff-mode-split');
          await browser.waitForFn(
            `document.querySelector('[data-testid="diff-mode-split"]')?.classList.contains('ant-btn-primary')`,
            { label: 'diff-mode-split re-activated' },
          );

          await browser.clickTestId('diff-wrap-toggle');
          await browser.waitForFn(
            `document.querySelector('[data-testid="diff-wrap-toggle"]')?.getAttribute('aria-checked') === 'true'`,
            { label: 'diff-wrap-toggle enabled' },
          );
          await browser.waitForNoToasts();
          browser.screenshot('05-glue-monaco-diff');

          await browser.closeModal('jobcode-diff-modal');
          await browser.clickTestId('jobcode-back-btn');
          await browser.waitTestId('jobs-page');
        },
      );

      await step('Start, Stop, Copy, and cleanly Delete test jobs', async () => {
        await browser.fillTestId('jobs-filter-name', glueJobName);
        await browser.clickTestId('jobs-search-btn');
        await browser.waitTestId(`job-status-switch-${createdJobId}`);

        // Start job
        await browser.clickTestId(`job-status-switch-${createdJobId}`);
        await browser.waitForFn(
          `document.querySelector('[data-testid="job-status-switch-${createdJobId}"]')?.getAttribute('aria-checked') === 'true'`,
          { label: `job #${createdJobId} started` },
        );

        // Stop job
        await browser.clickTestId(`job-status-switch-${createdJobId}`);
        await browser.waitForFn(
          `document.querySelector('[data-testid="job-status-switch-${createdJobId}"]')?.getAttribute('aria-checked') === 'false'`,
          { label: `job #${createdJobId} stopped` },
        );

        // Copy job (localized suffix: (副本) in zh-CN / zh-TC, (Copy) in en)
        await browser.clickTestId(`job-copy-btn-${createdJobId}`);
        await browser.waitTestId('job-form-modal');
        const copyInputVal = browser.evalJs(`(() => {
        const el = document.querySelector('[data-testid="job-form-name"]');
        const input = el?.tagName === 'INPUT' ? el : el?.querySelector('input');
        return input ? input.value : '';
      })()`);
        assert(
          copyInputVal === `${glueJobName} (副本)` || copyInputVal === `${glueJobName} (Copy)`,
          `Expected localized copied job name for "${glueJobName}", got: "${copyInputVal}"`,
        );
        const copiedJobName = copyInputVal;
        await browser.clickModalOk('job-form-modal');
        await browser.waitTestIdHidden('job-form-modal', { timeoutMs: 15_000 });

        copiedJobId = await browser.waitForFn(findJobIdByNameExpr(copiedJobName), {
          label: `copied job "${copiedJobName}" in table`,
        });
        assert(
          Number.isFinite(copiedJobId) && copiedJobId > 0 && copiedJobId !== createdJobId,
          `Invalid copiedJobId: ${copiedJobId}`,
        );
        pendingJobIds.add(copiedJobId);

        // Delete copied job
        await browser.clickTestId(`job-delete-btn-${copiedJobId}`);
        await browser.confirmPopconfirm();
        await browser.waitForFn(
          `!document.querySelector('[data-testid="jobs-table"] tbody tr[data-row-key="${copiedJobId}"]')`,
          { label: `copied job #${copiedJobId} removed` },
        );
        pendingJobIds.delete(copiedJobId);

        // Delete original test job
        await browser.clickTestId(`job-delete-btn-${createdJobId}`);
        await browser.confirmPopconfirm();
        await browser.waitForFn(
          `!document.querySelector('[data-testid="jobs-table"] tbody tr[data-row-key="${createdJobId}"]')`,
          { label: `test job #${createdJobId} removed` },
        );
        pendingJobIds.delete(createdJobId);
      });
    } finally {
      if (pendingJobIds.size > 0) {
        const ids = Array.from(pendingJobIds);
        try {
          browser.evalJs(`(async () => {
            const body = new URLSearchParams();
            for (const id of ${JSON.stringify(ids)}) body.append('ids[]', String(id));
            await fetch(${JSON.stringify(`${config.contextPath}/jobinfo/delete`)}, {
              method: 'POST',
              credentials: 'include',
              headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
              body: body.toString(),
            }).catch(() => {});
          })()`);
          await sleep(400);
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
