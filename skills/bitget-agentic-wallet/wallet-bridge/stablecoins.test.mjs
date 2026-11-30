import test from 'node:test';
import assert from 'node:assert/strict';
import { stablecoinAmountUsdcMicros, stablecoinInfo } from './stablecoins.mjs';

test('recognizes verified stablecoins and normalizes token decimals to USDC micros', () => {
  const usdc = '0xcfb1186f4e93d60e60a8bdd997427d1f33bc372b';
  const usd1 = '0x111111d2bf19e43c34263401e0cad979ed1cdb61';
  assert.deepEqual(stablecoinInfo('morph', usdc), { symbol: 'USDC', decimals: 6 });
  assert.equal(stablecoinAmountUsdcMicros('morph', usdc, 6, '2.5'), 2500000n);
  assert.equal(stablecoinAmountUsdcMicros('morph', usd1, 18, '2.5'), 2500000n);
  assert.equal(stablecoinAmountUsdcMicros('morph', '0x0000000000000000000000000000000000000001', 6, '2.5'), null);
});

test('rejects a verified stablecoin with the wrong decimals', () => {
  assert.throws(
    () => stablecoinAmountUsdcMicros('morph', '0xcfb1186f4e93d60e60a8bdd997427d1f33bc372b', 18, '2.5'),
    /must use 6 decimals/
  );
});
