import test from 'node:test';
import assert from 'node:assert/strict';
import { ethers } from 'ethers';
import { signLocalEip712, sendLocalTransaction } from './local-signer.mjs';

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
