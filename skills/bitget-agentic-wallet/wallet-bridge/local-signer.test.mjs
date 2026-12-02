import test from 'node:test';
import assert from 'node:assert/strict';
import { ethers } from 'ethers';
import { deployPlannedLocalContract, signLocalEip712, sendLocalTransaction } from './local-signer.mjs';
import { NETWORK_KEYS, getNetwork } from './networks.mjs';

const wallet = ethers.Wallet.createRandom();
const signer = { wallet, network: { chainId: 56 } };

test('signs the official eth_sign hash locally after validating EIP-712 data', async () => {
  const domain = { name: 'Bitget Wallet', version: '1', chainId: 56, verifyingContract: '0x1111111111111111111111111111111111111111' };
  const types = { Order: [{ name: 'msgSender', type: 'address' }, { name: 'amount', type: 'uint256' }] };
  const message = { msgSender: wallet.address, amount: 7n };
  const hash = ethers.TypedDataEncoder.hash(domain, types, message);
  const signature = await signLocalEip712(signer, {
    kind: 'signature',
    chainId: 56,
    hash,
    data: { signType: 'eip712', domain, types, message }
  });
  assert.match(signature, /^0x[0-9a-fA-F]{130}$/);
  assert.equal(ethers.verifyMessage(ethers.getBytes(hash), signature), wallet.address);
});

test('rejects a NoGas hash that does not match its typed data', async () => {
  const domain = { name: 'Bitget Wallet', version: '1', chainId: 56, verifyingContract: '0x1111111111111111111111111111111111111111' };
  const types = { Order: [{ name: 'msgSender', type: 'address' }] };
  const message = { msgSender: wallet.address };
  await assert.rejects(() => signLocalEip712(signer, {
    kind: 'signature',
    chainId: 56,
    hash: ethers.id('wrong-hash'),
    data: { signType: 'eip712', domain, types, message }
  }), /typed-data hash does not match/);
});

test('rejects malformed local transaction destinations before signing', async () => {
  await assert.rejects(() => sendLocalTransaction({ wallet, provider: {} }, { to: '0x1234', data: '0x', value: 0n }), /destination is invalid/);
});

test('plans and verifies local contract deployment on every supported EVM network', async () => {
  const bytecode = '0x60006000556001600055';
  for (const networkKey of NETWORK_KEYS) {
    const network = getNetwork(networkKey);
    let sent = 0;
    const provider = {
      async getNetwork() { return { chainId: BigInt(network.chainId) }; },
      async getTransactionCount() { return 4; },
      async getFeeData() { return { maxFeePerGas: 2n, maxPriorityFeePerGas: 1n, gasPrice: null }; },
      async estimateGas() { return 100_000n; },
      async getBalance() { return 1_000_000_000_000_000_000n; },
      async getCode() { return '0x6001'; }
    };
    const signer = {
      address: wallet.address,
      network,
      provider,
      wallet: {
        async sendTransaction(transaction) {
          sent += 1;
          assert.equal(transaction.data, bytecode);
          return { hash: `0x${'a'.repeat(64)}`, async wait() { return { status: 1, contractAddress: ethers.getCreateAddress({ from: wallet.address, nonce: 4 }) }; } };
        }
      }
    };
    const prepared = await deployPlannedLocalContract(signer, { bytecode });
    assert.equal(prepared.prepared, true);
    assert.equal(prepared.plan.networkKey, networkKey);
    assert.equal(prepared.plan.chainId, network.chainId);
    assert.match(prepared.confirmationCode, new RegExp(`^EVM-DEPLOY-${network.chainId}-[0-9A-F]{8}$`));
    assert.equal(sent, 0);
    const result = await deployPlannedLocalContract(signer, { bytecode }, prepared.confirmationCode);
    assert.equal(result.submitted, true);
    assert.equal(result.codeVerified, true);
    assert.equal(sent, 1);
  }
});

test('refuses a changed deployment plan before signing', async () => {
  const network = getNetwork('base');
  let sent = false;
  const provider = {
    async getNetwork() { return { chainId: BigInt(network.chainId) }; },
    async getTransactionCount() { return 1; },
    async getFeeData() { return { maxFeePerGas: 2n, maxPriorityFeePerGas: 1n, gasPrice: null }; },
    async estimateGas() { return 100_000n; },
    async getBalance() { return 1_000_000_000_000_000_000n; },
    async getCode() { return '0x6001'; }
  };
  const signer = { address: wallet.address, network, provider, wallet: { async sendTransaction() { sent = true; } } };
  const prepared = await deployPlannedLocalContract(signer, { bytecode: '0x6000' });
  await assert.rejects(() => deployPlannedLocalContract(signer, { bytecode: '0x6001' }, prepared.confirmationCode), /plan changed|confirmation code/);
  assert.equal(sent, false);
});
