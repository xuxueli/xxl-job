import { assert, loginAsAdmin, runWithBrowser, step } from './helpers.mjs';

export const SUITE_NAME = '03-executors-users';

export async function run() {
  await runWithBrowser(SUITE_NAME, async (browser, config) => {
    const suffix = Date.now().toString(36).slice(-6);
    const tempAppname = `e2e-exec-${suffix}`;
    const tempExecName = `E2E Executor ${suffix}`;
    const tempExecNameEdited = `E2E Executor Updated ${suffix}`;
    const tempExecToken = `e2e_tok_${suffix}`;
    const tempUsername = `e2eusr${suffix}`;

    await step('Sign in as admin', async () => {
      await loginAsAdmin(browser, config);
    });

    await step(
      'Verify xxl-job-executor-sample online node and masked AccessToken toggle',
      async () => {
        await browser.clickTestId('nav-executors');
        await browser.waitTestId('executors-page');

        const sampleId = await browser.waitForFn(
          `(() => {
          const rows = Array.from(document.querySelectorAll('[data-testid="executors-table"] tbody tr[data-row-key]'));
          for (const row of rows) {
            if ((row.innerText || '').includes('xxl-job-executor-sample') && !(row.innerText || '').includes('xxl-job-executor-sample-ai')) {
              const id = Number(row.getAttribute('data-row-key'));
              if (Number.isFinite(id) && id > 0) return id;
            }
          }
          return null;
        })()`,
          { label: 'xxl-job-executor-sample row' },
        );

        // Verify online node badge/popover
        await browser.waitTestId(`executor-nodes-btn-${sampleId}`, { timeoutMs: 20_000 });
        await browser.clickTestId(`executor-nodes-btn-${sampleId}`);
        await browser.waitForFn(
          `(() => {
          const pops = Array.from(document.querySelectorAll('.ant-popover:not(.ant-popover-hidden)'));
          return pops.some((p) => {
            const t = p.innerText || '';
            return (t.includes('ONLINE') || t.includes('在线') || t.includes('在線')) && t.includes(':9999');
          });
        })()`,
          { label: 'online node popover shows live :9999 node' },
        );
        await browser.clickTestId(`executor-nodes-btn-${sampleId}`);

        // Verify masked AccessToken toggle on sample executor
        await browser.waitTestId(`executor-token-toggle-${sampleId}`);
        const maskedBefore = browser.evalJs(
          `document.querySelector('[data-testid="executors-table"] tbody tr[data-row-key="${sampleId}"]')?.innerText || ''`,
        );
        assert(
          maskedBefore.includes('••••••••••••') && !maskedBefore.includes('default_token'),
          `Expected AccessToken to be masked initially, got: ${maskedBefore}`,
        );

        await browser.clickTestId(`executor-token-toggle-${sampleId}`);
        await browser.waitForFn(
          `(document.querySelector('[data-testid="executors-table"] tbody tr[data-row-key="${sampleId}"]')?.innerText || '').includes('default_token')`,
          { label: 'AccessToken revealed after toggle' },
        );

        await browser.clickTestId(`executor-token-toggle-${sampleId}`);
        await browser.waitForFn(
          `!(document.querySelector('[data-testid="executors-table"] tbody tr[data-row-key="${sampleId}"]')?.innerText || '').includes('default_token')`,
          { label: 'AccessToken re-masked after toggle' },
        );
        await browser.waitForNoToasts();
        browser.screenshot('07-executors');
      },
    );

    await step('Create, Edit, and Delete temporary manual executor cleanly', async () => {
      await browser.clickTestId('executors-create-btn');
      await browser.waitTestId('executor-form-modal');

      await browser.fillTestId('executor-form-appname', tempAppname);
      await browser.fillTestId('executor-form-name', tempExecName);
      await browser.selectRadioValue('executor-form-address-type', 1);
      await browser.waitTestId('executor-form-address-list');
      await browser.fillTestId('executor-form-address-list', 'http://127.0.0.1:9998/');
      await browser.fillTestId('executor-form-token', tempExecToken);

      await browser.clickModalOk('executor-form-modal');
      await browser.waitTestIdHidden('executor-form-modal', { timeoutMs: 15_000 });

      await browser.fillTestId('executors-filter-appname', tempAppname);
      await browser.clickTestId('executors-search-btn');

      const tempExecId = await browser.waitForFn(
        `(() => {
          const rows = Array.from(document.querySelectorAll('[data-testid="executors-table"] tbody tr[data-row-key]'));
          for (const row of rows) {
            if ((row.innerText || '').includes(${JSON.stringify(tempAppname)})) {
              const id = Number(row.getAttribute('data-row-key'));
              if (Number.isFinite(id) && id > 0) return id;
            }
          }
          return null;
        })()`,
        { label: `created executor ${tempAppname}` },
      );

      // Edit temporary executor
      await browser.clickTestId(`executor-edit-btn-${tempExecId}`);
      await browser.waitTestId('executor-form-modal');
      const appnameDisabled = browser.evalJs(`(() => {
        const el = document.querySelector('[data-testid="executor-form-appname"]');
        const input = el?.tagName === 'INPUT' ? el : el?.querySelector('input');
        return Boolean(input && input.disabled);
      })()`);
      assert(appnameDisabled, 'Expected appname input to be disabled while editing executor');

      await browser.fillTestId('executor-form-name', tempExecNameEdited);
      await browser.clickModalOk('executor-form-modal');
      await browser.waitTestIdHidden('executor-form-modal', { timeoutMs: 15_000 });

      await browser.waitForFn(
        `(document.querySelector('[data-testid="executors-table"] tbody tr[data-row-key="${tempExecId}"]')?.innerText || '').includes(${JSON.stringify(tempExecNameEdited)})`,
        { label: 'edited executor name reflected in table' },
      );

      // Delete temporary executor
      await browser.clickTestId(`executor-delete-btn-${tempExecId}`);
      await browser.confirmPopconfirm();
      await browser.waitForFn(
        `!document.querySelector('[data-testid="executors-table"] tbody tr[data-row-key="${tempExecId}"]')`,
        { label: `executor #${tempExecId} deleted` },
      );
      await browser.clickTestId('executors-reset-btn');
    });

    await step('Navigate to /users and verify self-edit/delete guard on admin', async () => {
      await browser.clickTestId('nav-users');
      await browser.waitTestId('users-page');

      const adminGuard = await browser.waitForFn(
        `(() => {
          const rows = Array.from(document.querySelectorAll('[data-testid="users-table"] tbody tr[data-row-key]'));
          for (const row of rows) {
            const text = row.innerText || '';
            if (
              text.includes('admin') &&
              (text.includes('YOU') || text.includes('当前') || text.includes('當前'))
            ) {
              const id = Number(row.getAttribute('data-row-key'));
              const editBtn = row.querySelector('[data-testid="user-edit-btn-' + id + '"]');
              const delBtn = row.querySelector('[data-testid="user-delete-btn-' + id + '"]');
              if (editBtn && delBtn) {
                return { id, editDisabled: Boolean(editBtn.disabled), delDisabled: Boolean(delBtn.disabled) };
              }
            }
          }
          return null;
        })()`,
        { label: 'admin row with self-edit/delete guard' },
      );
      assert(
        adminGuard.editDisabled && adminGuard.delDisabled,
        `Expected admin edit & delete buttons disabled, got: ${JSON.stringify(adminGuard)}`,
      );
    });

    await step(
      'Create, Edit, and Delete temporary normal user with executor permission',
      async () => {
        await browser.clickTestId('users-create-btn');
        await browser.waitTestId('user-form-modal');

        await browser.fillTestId('user-form-username', tempUsername);
        await browser.fillTestId('user-form-password', 'e2ePass123');
        await browser.selectRadioValue('user-form-role', 0);
        await browser.waitTestId('user-form-permissions');
        await browser.selectAntOption('user-form-permissions', 'xxl-job-executor-sample');
        await browser.waitForFn(
          `document.querySelectorAll('[data-testid="user-form-permissions"] .ant-select-selection-item').length > 0`,
          { label: 'executor permission chip selected' },
        );
        // Dismiss multi-select dropdown cleanly by clicking the modal header before saving
        await browser.dismissAntSelectDropdown('user-form-modal');

        await browser.clickModalOk('user-form-modal');
        await browser.waitTestIdHidden('user-form-modal', { timeoutMs: 15_000 });

        await browser.fillTestId('users-filter-username', tempUsername);
        await browser.clickTestId('users-search-btn');

        const tempUserId = await browser.waitForFn(
          `(() => {
          const rows = Array.from(document.querySelectorAll('[data-testid="users-table"] tbody tr[data-row-key]'));
          for (const row of rows) {
            if ((row.innerText || '').includes(${JSON.stringify(tempUsername)})) {
              const id = Number(row.getAttribute('data-row-key'));
              if (Number.isFinite(id) && id > 0) return id;
            }
          }
          return null;
        })()`,
          { label: `created user ${tempUsername}` },
        );

        // Verify executor permission tag rendered on the normal user row
        const userRowText = browser.evalJs(
          `document.querySelector('[data-testid="users-table"] tbody tr[data-row-key="${tempUserId}"]')?.innerText || ''`,
        );
        assert(
          userRowText.includes('Sample') || userRowText.includes('#1'),
          `Expected assigned executor permission tag on user row, got: ${userRowText}`,
        );

        // Edit temporary user (promote to Admin role)
        await browser.clickTestId(`user-edit-btn-${tempUserId}`);
        await browser.waitTestId('user-form-modal');
        const usernameDisabled = browser.evalJs(`(() => {
        const el = document.querySelector('[data-testid="user-form-username"]');
        const input = el?.tagName === 'INPUT' ? el : el?.querySelector('input');
        return Boolean(input && input.disabled);
      })()`);
        assert(usernameDisabled, 'Expected username input to be disabled when editing user');

        await browser.selectRadioValue('user-form-role', 1);
        await browser.clickModalOk('user-form-modal');
        await browser.waitTestIdHidden('user-form-modal', { timeoutMs: 15_000 });

        await browser.waitForFn(
          `(() => {
          const row = document.querySelector('[data-testid="users-table"] tbody tr[data-row-key="${tempUserId}"]');
          const text = row ? row.innerText : '';
          return text.includes('管理员') || text.includes('Admin') || text.includes('管理員');
        })()`,
          { label: 'edited user role updated to Admin' },
        );

        // Delete temporary user cleanly
        await browser.clickTestId(`user-delete-btn-${tempUserId}`);
        await browser.confirmPopconfirm();
        await browser.waitForFn(
          `!document.querySelector('[data-testid="users-table"] tbody tr[data-row-key="${tempUserId}"]')`,
          { label: `user #${tempUserId} deleted` },
        );
        await browser.clickTestId('users-reset-btn');
        await browser.waitForFn(
          `(document.querySelector('[data-testid="users-table"] tbody')?.innerText || '').includes('admin')`,
          { label: 'users table reset shows admin' },
        );
        await browser.waitForNoToasts();
        browser.screenshot('08-users');
      },
    );

    await step(
      'Open Change Password modal and verify client-side validation without changing password',
      async () => {
        await browser.clickDropdownItem('user-menu-btn', 'menu-change-password');
        await browser.waitTestId('change-password-modal');

        await browser.fillTestId('pwd-old-input', config.password);
        await browser.fillTestId('pwd-new-input', 'tempNew123');
        await browser.fillTestId('pwd-confirm-input', 'mismatch456');
        await browser.clickModalOk('change-password-modal');

        await browser.waitForFn(
          `(() => {
          const modal = document.querySelector('[data-testid="change-password-modal"]');
          if (!modal) return false;
          const root = modal.closest('.ant-modal') || modal;
          return root.querySelectorAll('.ant-form-item-explain-error').length > 0;
        })()`,
          { label: 'password mismatch validation error' },
        );

        // Close modal without submitting valid password change
        await browser.closeModal('change-password-modal');
      },
    );
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  run().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
