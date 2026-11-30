import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  activateDeveloperAuthorization,
  getDeveloperAuthorization,
  reserveDeveloperAuthorizationSpend
} from './developer-authorization.mjs';

const address = '0x2222222222222222222222222222222222222222';

async function testDirectory() {
  return mkdtemp(join(tmpdir(), 'bitget-developer-authorization-'));
}

test('persists one seven-day cap across networks and prevents overspend', async () => {
  const directory = await testDirectory();
  const now = 1_700_000_000_000;
  const activated = await activateDeveloperAuthorization(address, {
    noGasEnabled: true,
    capUsdc: '5000',
    now,
    directory
  });
  assert.equal(activated.capUsdcMicros, '5000000000');
  const afterFirst = await reserveDeveloperAuthorizationSpend(address, '1250000000', { noGas: true, now: now + 1, directory });
  assert.equal(afterFirst.spentUsdcMicros, '1250000000');
  const afterSecond = await reserveDeveloperAuthorizationSpend(address, '2500000000', { noGas: false, now: now + 2, directory });
  assert.equal(afterSecond.spentUsdcMicros, '3750000000');
  await assert.rejects(
    reserveDeveloperAuthorizationSpend(address, '1250000001', { now: now + 3, directory }),
    /remaining seven-day developer authorization cap/
  );
  assert.equal((await getDeveloperAuthorization(address, { directory })).spentUsdcMicros, '3750000000');
});

test('does not extend or increase an active authorization window', async () => {
  const directory = await testDirectory();
  const now = 1_700_000_000_000;
  const first = await activateDeveloperAuthorization(address, { noGasEnabled: false, capUsdc: '5000', now, directory });
  const second = await activateDeveloperAuthorization(address, { noGasEnabled: false, capUsdc: '4000', now: now + 1000, directory });
  assert.equal(second.startedAt, first.startedAt);
  assert.equal(second.expiresAt, first.expiresAt);
  await assert.rejects(
    activateDeveloperAuthorization(address, { noGasEnabled: true, capUsdc: '4000', now: now + 2000, directory }),
    /NoGas cannot be enabled/
  );
});

test('writes a ledger without any private-key material', async () => {
  const directory = await testDirectory();
  await activateDeveloperAuthorization(address, { noGasEnabled: true, capUsdc: '1', now: 1_700_000_000_000, directory });
  const ledger = await readFile(join(directory, 'developer-authorization.json'), 'utf8');
  assert.doesNotMatch(ledger, /private|secret|seed|mnemonic/i);
});
