import * as suite01 from './01-auth-dashboard-theme.mjs';
import * as suite02 from './02-jobs-glue-live-logs.mjs';
import * as suite03 from './03-executors-users.mjs';
import * as suite04 from './04-parity-edge-cases.mjs';
import { getConfig } from './helpers.mjs';

const ALL_SUITES = [
  { name: suite01.SUITE_NAME, run: suite01.run },
  { name: suite02.SUITE_NAME, run: suite02.run },
  { name: suite03.SUITE_NAME, run: suite03.run },
  { name: suite04.SUITE_NAME, run: suite04.run },
];

function resolveSuites() {
  const raw = process.env.E2E_SUITES;
  if (raw === undefined) {
    return ALL_SUITES;
  }

  const requested = raw
    .split(',')
    .map((s) => s.trim().replace(/\.mjs$/, ''))
    .filter(Boolean);

  if (requested.length === 0) {
    throw new Error(
      `E2E_SUITES parsed to 0 suite names (raw=${JSON.stringify(raw)}). Valid suites: ${ALL_SUITES.map((s) => s.name).join(', ')}`,
    );
  }

  const selected = [];
  for (const name of requested) {
    const match = ALL_SUITES.find((s) => s.name === name);
    if (!match) {
      throw new Error(
        `Unknown suite "${name}" in E2E_SUITES. Valid suites: ${ALL_SUITES.map((s) => s.name).join(', ')}`,
      );
    }
    if (!selected.includes(match)) {
      selected.push(match);
    }
  }

  return selected;
}

async function main() {
  const config = getConfig();
  const suites = resolveSuites();

  console.log('XXL-JOB Modern UI E2E Runner (agent-browser)');
  console.log(`Target: ${config.baseUrl} | Suites: ${suites.map((s) => s.name).join(', ')}`);
  if (config.shotDir) {
    console.log(`Screenshots: ${config.shotDir}`);
  }
  console.log('');

  const results = [];
  for (const suite of suites) {
    const startedAt = Date.now();
    console.log(`=== Running suite: ${suite.name} ===`);
    try {
      await suite.run();
      const durationMs = Date.now() - startedAt;
      results.push({ name: suite.name, status: 'PASS', durationMs });
      console.log(`PASS: ${suite.name} (${durationMs}ms)\n`);
    } catch (err) {
      const durationMs = Date.now() - startedAt;
      const message = err instanceof Error ? err.message : String(err);
      results.push({ name: suite.name, status: 'FAIL', durationMs, message });
      console.error(`FAIL: ${suite.name} (${durationMs}ms)\n  ${message}\n`);
    }
  }

  console.log('=== E2E Summary ===');
  for (const r of results) {
    console.log(`  [${r.status}] ${r.name} (${r.durationMs}ms)`);
  }

  const failed = results.filter((r) => r.status !== 'PASS');
  if (failed.length > 0) {
    console.error(`\n${failed.length}/${results.length} suite(s) failed.`);
    process.exit(1);
  }
  console.log(`\nAll ${results.length} suite(s) passed.`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
