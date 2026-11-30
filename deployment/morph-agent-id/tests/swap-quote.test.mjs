import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost } from '../functions/api/swap-quote.js';

const URL = 'https://morph-agent-id.pages.dev/api/swap-quote';
const wallet = '0x2222222222222222222222222222222222222222';
const router = '0x1111111111111111111111111111111111111111';
const env = { BGW_API_KEY: 'test-key', BGW_API_SECRET: 'test-secret' };

function request(body, headers = {}) {
  return new Request(URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body)
  });
}

async function withFetch(fetchImpl, operation) {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = fetchImpl;
  try { return await operation(); }
  finally { globalThis.fetch = previousFetch; }
}

test('validates origin and credentials before calling the Bitget API', async () => {
  const origin = await onRequestPost({ request: request({}, { origin: 'https://attacker.example' }), env });
  assert.equal(origin.status, 403);
  const credentials = await onRequestPost({ request: request({}), env: {} });
  assert.equal(credentials.status, 503);
});

test('builds a standard quote and swap request for the selected EVM chain', async () => {
  const calls = [];
  const result = await withFetch(async (url, options) => {
    calls.push({ url, options, body: JSON.parse(options.body) });
    const data = calls.length === 1
      ? { market: 'bgwevmaggregator', toAmount: '2.5' }
      : { contract: router, calldata: '0x12345678', slippage: 1, deadline: 300 };
    return new Response(JSON.stringify({ status: 0, data }), { status: 200 });
  }, async () => {
    const response = await onRequestPost({
      request: request({
        mode: 'standard', network: 'base', chainId: 8453,
        tokenIn: 'USDC', tokenInAddress: '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913', tokenInDecimals: 6,
        tokenOut: 'WETH', tokenOutAddress: '0x4200000000000000000000000000000000000006', tokenOutDecimals: 18,
        amount: '2500000', slippage: '1', recipient: wallet
      }), env
    });
    return response;
  });

  assert.equal(result.status, 200);
  const body = await result.json();
  assert.equal(body.provider, 'Bitget Wallet');
  assert.equal(body.chainId, 8453);
  assert.equal(body.quote.toAmount, '2500000000000000000');
  assert.equal(body.quote.minToAmount, '2475000000000000000');
  assert.deepEqual(body.transaction, { to: router, data: '0x12345678', value: '0' });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].body.fromChain, 'base');
  assert.equal(calls[0].body.fromAmount, '2.5');
  assert.equal(calls[0].body.fromAddress, wallet);
  assert.equal(calls[1].body.market, 'bgwevmaggregator');
  assert.equal(calls[1].options.headers['x-api-signature'].length > 0, true);
});

test('creates and submits a NoGas order with validated signatures', async () => {
  const calls = [];
  const result = await withFetch(async (_url, options) => {
    const body = JSON.parse(options.body);
    calls.push(body);
    const data = body.feature === 'no_gas'
      ? { orderId: 'order_12345678', signatures: [{ kind: 'signature', chainId: 56, hash: `0x${'1'.repeat(64)}`, data: { signType: 'eip712', message: { deadline: 1_900_000_000 } } }] }
      : { features: ['no_gas'], market: 'bgwevmaggregator', toAmount: '10', toMinAmount: '9.9' };
    return new Response(JSON.stringify({ status: 0, data }), { status: 200 });
  }, async () => onRequestPost({
    request: request({
      mode: 'no_gas', network: 'bsc', chainId: 56,
      tokenIn: 'USDC', tokenInAddress: '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d', tokenInDecimals: 18,
      tokenOut: 'USDT', tokenOutAddress: '0x55d398326f99059ff775485246999027b3197955', tokenOutDecimals: 18,
      amount: '2500000000000000000', slippage: '1', recipient: wallet
    }), env
  }));

  assert.equal(result.status, 200);
  const body = await result.json();
  assert.equal(body.mode, 'no_gas');
  assert.equal(body.order.orderId, 'order_12345678');
  assert.equal(body.order.signatures[0].chainId, 56);
  assert.equal(calls[0].fromAmount, '2.5');
  assert.equal(calls[1].feature, 'no_gas');

  const submitted = await withFetch(async (_url, options) => {
    const payload = JSON.parse(options.body);
    assert.deepEqual(payload, { orderId: 'order_12345678', signedTxs: [`0x${'2'.repeat(130)}`] });
    return new Response(JSON.stringify({ status: 0, data: { accepted: true } }), { status: 200 });
  }, async () => onRequestPost({
    request: request({ mode: 'no_gas_submit', orderId: 'order_12345678', signedTxs: [`0x${'2'.repeat(130)}`] }), env
  }));
  assert.equal(submitted.status, 200);
  assert.deepEqual((await submitted.json()).result, { accepted: true });
});

test('rejects a network and chain ID mismatch without upstream traffic', async () => {
  const response = await withFetch(async () => assert.fail('the upstream API must not be called'), async () => onRequestPost({
    request: request({ mode: 'standard', network: 'base', chainId: 56 }), env
  }));
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /chain ID mismatch/);
});
