import { assert, runWithBrowser, sleep, step } from './helpers.mjs';

export const SUITE_NAME = '01-auth-dashboard-theme';

export async function run() {
  await runWithBrowser(SUITE_NAME, async (browser, config) => {
    await step('Unauthenticated /v2/ redirects to /v2/#/login', async () => {
      browser.open(config.baseUrl);
      await browser.waitTestId('login-page', { timeoutMs: 20_000 });
      const currentUrl = browser.url();
      assert(
        currentUrl.includes('/v2/') && currentUrl.includes('#/login'),
        `Expected /v2/#/login URL, got: ${currentUrl}`,
      );
      browser.screenshot('01-login-light');
    });

    await step('Verify XxlJobLogo SVG, universal favicon.svg, and clean login copy', async () => {
      const brand = browser.evalJs(`(() => {
        const logo = document.querySelector('[data-testid="xxljob-logo"]');
        const svg = logo ? logo.querySelector('svg') : null;
        const iconLink = document.querySelector('link[rel="icon"]');
        const pageText = (document.querySelector('[data-testid="login-page"]')?.innerText || '');
        return {
          hasLogo: Boolean(logo),
          hasSvg: Boolean(svg),
          pathCount: svg ? svg.querySelectorAll('path').length : 0,
          iconHref: iconLink ? iconLink.getAttribute('href') : null,
          iconType: iconLink ? iconLink.getAttribute('type') : null,
          hasRedundantHeading: pageText.includes('登录 XXL-JOB') || pageText.includes('Sign in to XXL-JOB'),
          hasRedundantFooter: pageText.includes('Distributed Task Scheduling Platform · v'),
        };
      })()`);
      assert(
        brand.hasLogo && brand.hasSvg && brand.pathCount >= 4,
        `Expected redesigned <XxlJobLogo /> vector SVG, got: ${JSON.stringify(brand)}`,
      );
      assert(
        brand.iconHref?.includes('favicon.svg') && brand.iconType === 'image/svg+xml',
        `Expected universal favicon.svg link, got: ${JSON.stringify(brand)}`,
      );
      assert(
        !brand.hasRedundantHeading && !brand.hasRedundantFooter,
        `Expected redundant login heading/footer removed, got: ${JSON.stringify(brand)}`,
      );
    });

    await step('Invalid login shows login-error-alert', async () => {
      await browser.fillTestId('login-username-input', config.username);
      await browser.fillTestId('login-password-input', 'wrong');
      await browser.clickTestId('login-submit-btn');
      await browser.waitTestId('login-error-alert', { timeoutMs: 10_000 });
      const alertText = browser.getTestIdText('login-error-alert');
      assert(alertText && alertText.length > 0, 'Expected non-empty error alert text');
    });

    await step('Valid login navigates to /v2/#/dashboard', async () => {
      await browser.fillTestId('login-username-input', config.username);
      await browser.fillTestId('login-password-input', config.password);
      await browser.clickTestId('login-submit-btn');
      await browser.waitTestId('dashboard-page', { timeoutMs: 20_000 });
      await browser.waitForFn(`window.location.hash.includes('/dashboard')`, {
        label: 'dashboard hash route',
      });
      const currentUrl = browser.url();
      assert(currentUrl.includes('#/dashboard'), `Expected #/dashboard, got: ${currentUrl}`);
    });

    await step(
      'Verify shell XxlJobLogo SVG, favicon.svg, and bottom-left legacy-ui-link',
      async () => {
        const shellCheck = browser.evalJs(`(() => {
        const logo = document.querySelector('[data-testid="xxljob-logo"] svg');
        const icon = document.querySelector('link[rel="icon"]');
        const legacy = document.querySelector('[data-testid="legacy-ui-link"]');
        return {
          hasSvg: Boolean(logo),
          iconHref: icon ? icon.getAttribute('href') : null,
          legacyText: legacy ? (legacy.innerText || '').trim() : null,
          legacyHref: legacy ? legacy.getAttribute('href') : null,
        };
      })()`);
        assert(shellCheck.hasSvg, 'Expected XxlJobLogo SVG in AppShell sidebar');
        assert(
          shellCheck.iconHref?.includes('favicon.svg'),
          `Expected favicon.svg link, got: ${shellCheck.iconHref}`,
        );
        assert(
          shellCheck.legacyText === '回到旧版' || shellCheck.legacyText === 'Back to Legacy',
          `Unexpected legacy-ui-link text: ${shellCheck.legacyText}`,
        );
        assert(
          shellCheck.legacyHref?.endsWith('/'),
          `Unexpected legacy-ui-link href: ${shellCheck.legacyHref}`,
        );
      },
    );

    await step('Header Help dropdown opens Keyboard Shortcuts modal', async () => {
      await browser.clickTestId('header-help-btn');
      await browser.waitTestId('help-shortcuts-btn');
      await sleep(200);
      const hasLinks = browser.evalJs(`(() => ({
        docs: Boolean(document.querySelector('[data-testid="help-official-docs"]')),
        github: Boolean(document.querySelector('[data-testid="help-github-link"]')),
      }))()`);
      assert(hasLinks.docs && hasLinks.github, `Missing help links: ${JSON.stringify(hasLinks)}`);
      const marker = `help-sc-${Date.now()}`;
      browser.evalJs(`(() => {
        const el = document.querySelector('[data-testid="help-shortcuts-btn"]');
        const item = el?.closest('.ant-dropdown-menu-item') || el;
        item?.setAttribute('data-e2e-dd-item', ${JSON.stringify(marker)});
        return true;
      })()`);
      browser.click(`[data-e2e-dd-item="${marker}"]`);
      await browser.waitTestId('shortcuts-modal');
      await browser.closeModal('shortcuts-modal');
    });

    await step('Cmd+K Command Palette opens via trigger and filters items', async () => {
      await browser.clickTestId('cmd-k-trigger');
      await browser.waitTestId('command-palette-modal');
      await browser.fillTestId('command-palette-input', 'jobs');
      await browser.waitTestId('cmd-item-nav-jobs');
      browser.press('Escape');
      await browser.waitTestIdHidden('command-palette-modal');
      await sleep(150);

      // Verify keyboard shortcut listener (Cmd/Ctrl+K) also opens the palette
      browser.evalJs(`(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true, bubbles: true, cancelable: true }));
        return true;
      })()`);
      await browser.waitTestId('command-palette-modal');
      browser.evalJs(`document.querySelector('[data-testid="command-palette-input"]')?.focus()`);
      browser.press('Escape');
      await browser.waitTestIdHidden('command-palette-modal');
      await sleep(150);
    });

    await step('Click-to-select Language switcher toggles zh-CN / zh-TC / en', async () => {
      await browser.clickDropdownItem('lang-switcher', 'lang-option-en');
      await browser.waitForFn(
        `document.querySelector('[data-testid="nav-dashboard"]')?.innerText?.trim() === 'Dashboard'`,
        { label: 'English UI applied' },
      );
      assert(
        browser.getTestIdText('legacy-ui-link')?.includes('Back to Legacy'),
        'Expected Back to Legacy in English',
      );
      assert(
        browser.evalJs(`window.localStorage.getItem('xxljob.portal.lang')`) === 'en',
        'Expected lang persisted as en',
      );

      await browser.clickDropdownItem('lang-switcher', 'lang-option-zh-TC');
      await browser.waitForFn(
        `window.localStorage.getItem('xxljob.portal.lang') === 'zh-TC' && document.documentElement.lang === 'zh-Hant'`,
        { label: 'zh-TC applied' },
      );

      await browser.clickDropdownItem('lang-switcher', 'lang-option-zh-CN');
      await browser.waitForFn(
        `document.querySelector('[data-testid="nav-dashboard"]')?.innerText?.trim() === '运行报表'`,
        { label: 'zh-CN UI applied' },
      );
      assert(
        browser.getTestIdText('legacy-ui-link')?.includes('回到旧版'),
        'Expected 回到旧版 in zh-CN',
      );
    });

    await step(
      'Theme Popover tests Light/Dark/Glass, Polar Green #52c41a reload persistence, and Reset',
      async () => {
        await browser.clickTestId('theme-switcher');
        await browser.waitTestId('theme-popover-content');
        await sleep(200);

        await browser.clickTestId('surface-option-system');
        await browser.waitForFn(`window.localStorage.getItem('xxljob.portal.theme') === 'system'`, {
          label: 'system surface selected',
        });
        await browser.clickTestId('surface-option-dark');
        await browser.waitForFn(`document.documentElement.dataset.surface === 'dark'`, {
          label: 'dark surface',
        });
        await browser.clickTestId('surface-option-glass');
        await browser.waitForFn(`document.documentElement.dataset.surface === 'glass'`, {
          label: 'glass surface',
        });
        await browser.clickTestId('surface-option-light');
        await browser.waitForFn(`document.documentElement.dataset.surface === 'light'`, {
          label: 'light surface',
        });

        // Pick Dark + Polar Green #52c41a and verify persistence across full reload
        await browser.clickTestId('surface-option-dark');
        await browser.clickTestId('color-preset-52c41a');
        await browser.waitForFn(
          `(() => {
          const saved = window.localStorage.getItem('xxljob.portal.primaryColor');
          const css = getComputedStyle(document.documentElement)
            .getPropertyValue('--xxl-primary')
            .trim()
            .toLowerCase();
          return (
            saved === '#52c41a' &&
            (css === '#52c41a' || css === '#49aa19' || css === 'rgb(82, 196, 26)' || css === 'rgb(73, 170, 25)')
          );
        })()`,
          { label: 'Polar Green #52c41a active' },
        );
        // Close popover so dark dashboard screenshot is clean
        await browser.clickTestId('theme-switcher');
        await browser.waitTestIdHidden('theme-popover-content');
        await sleep(200);
        browser.screenshot('03-dashboard-dark-theme');

        browser.reload();
        await browser.waitTestId('dashboard-page', { timeoutMs: 20_000 });
        const persisted = browser.evalJs(`(() => ({
        surface: document.documentElement.dataset.surface,
        savedTheme: window.localStorage.getItem('xxljob.portal.theme'),
        savedColor: window.localStorage.getItem('xxljob.portal.primaryColor'),
        cssPrimary: getComputedStyle(document.documentElement).getPropertyValue('--xxl-primary').trim().toLowerCase(),
      }))()`);
        assert(
          persisted.surface === 'dark',
          `Expected dark after reload, got: ${JSON.stringify(persisted)}`,
        );
        assert(
          persisted.savedColor === '#52c41a' &&
            (persisted.cssPrimary === '#52c41a' ||
              persisted.cssPrimary === '#49aa19' ||
              persisted.cssPrimary === 'rgb(82, 196, 26)' ||
              persisted.cssPrimary === 'rgb(73, 170, 25)'),
          `Expected #52c41a persisted after reload, got: ${JSON.stringify(persisted)}`,
        );

        // Reset to defaults
        await browser.clickTestId('theme-switcher');
        await browser.waitTestId('theme-popover-content');
        // Move mouse off the header icon so AntD Tooltip doesn't cover theme-reset-btn
        browser.mouseMove(10, 10);
        await sleep(300);
        await browser.clickTestId('theme-reset-btn');
        await browser.waitForFn(
          `window.localStorage.getItem('xxljob.portal.theme') === 'system' &&
         window.localStorage.getItem('xxljob.portal.primaryColor') === '#1677ff'`,
          { label: 'theme reset to system + #1677ff' },
        );
        // Switch explicitly to light so light dashboard screenshot is deterministic regardless of OS theme
        await browser.clickTestId('surface-option-light');
        await browser.waitForFn(`document.documentElement.dataset.surface === 'light'`, {
          label: 'light surface for screenshot',
        });
        await browser.clickTestId('theme-switcher');
        await browser.waitTestIdHidden('theme-popover-content');
        await sleep(150);
      },
    );

    await step(
      'Dashboard KPI cards and Trend/Donut charts render with preset switching',
      async () => {
        for (const kpiId of [
          'kpi-total-jobs',
          'kpi-total-executions',
          'kpi-success-rate',
          'kpi-online-executors',
        ]) {
          await browser.waitForFn(
            `(() => {
            const card = document.querySelector(${JSON.stringify(`[data-testid="${kpiId}"]`)});
            return Boolean(card && card.querySelector('.ant-statistic-content'));
          })()`,
            { label: `${kpiId} statistic loaded` },
          );
        }

        await browser.waitTestId('dashboard-trend-chart');
        await browser.waitTestId('dashboard-donut-chart');

        await browser.clickTestId('preset-today-btn');
        await browser.waitForFn(
          `document.querySelector('[data-testid="preset-today-btn"]')?.classList.contains('ant-btn-primary')`,
          { label: 'preset-today-btn active' },
        );
        await browser.waitTestId('dashboard-trend-chart');

        await browser.clickTestId('preset-7d-btn');
        await browser.waitForFn(
          `document.querySelector('[data-testid="preset-7d-btn"]')?.classList.contains('ant-btn-primary')`,
          { label: 'preset-7d-btn active' },
        );
        await browser.waitTestId('dashboard-trend-chart');
        await browser.waitTestId('dashboard-donut-chart');

        const charts = browser.evalJs(`(() => ({
        trendSvg: Boolean(document.querySelector('[data-testid="dashboard-trend-chart"] svg')),
        donutSvg: Boolean(document.querySelector('[data-testid="dashboard-donut-chart"] svg')),
      }))()`);
        assert(
          charts.trendSvg && charts.donutSvg,
          `Expected trend & donut SVGs: ${JSON.stringify(charts)}`,
        );
        // Wait for AntD wave animation and any transient toasts to settle before capturing screenshot
        await browser.waitForNoToasts();
        await sleep(350);
        browser.screenshot('02-dashboard-light');
      },
    );

    await step('Logout returns to login page', async () => {
      await browser.clickDropdownItem('user-menu-btn', 'menu-sign-out');
      await browser.waitTestId('login-page', { timeoutMs: 15_000 });
      await browser.waitForFn(`window.location.hash.includes('/login')`, {
        label: 'redirected back to #/login',
      });
    });

    await step('Legacy /auth/login remains untouched and accessible', async () => {
      browser.open(config.legacyLoginUrl);
      await browser.waitVisible('#loginForm', { timeoutMs: 15_000 });
      const legacyDom = browser.evalJs(`(() => ({
        hasForm: Boolean(document.querySelector('#loginForm')),
        hasUserInput: Boolean(document.querySelector('input[name="userName"]')),
        hasPassInput: Boolean(document.querySelector('input[name="password"]')),
        logoText: document.querySelector('.login-logo')?.innerText?.trim() || '',
      }))()`);
      assert(
        legacyDom.hasForm && legacyDom.hasUserInput && legacyDom.hasPassInput,
        `Legacy /auth/login DOM mismatch: ${JSON.stringify(legacyDom)}`,
      );
      assert(
        legacyDom.logoText.includes('XXL-JOB'),
        `Expected XXL-JOB in legacy login logo, got: ${legacyDom.logoText}`,
      );
    });
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  run().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
