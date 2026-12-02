import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ethers } from 'ethers';

const MODULE_DIR = dirname(fileURLToPath(import.meta.url));
const CONFIG_SCRIPT = resolve(MODULE_DIR, '..', 'scripts', 'configure-local-wallet.ps1');
const PRIVATE_KEY = /^0x[0-9a-fA-F]{64}$/;
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

function runPowerShell(args) {
  if (process.platform !== 'win32') throw new Error('The local automatic signer requires Windows DPAPI.');
  return new Promise((resolvePromise, reject) => {
    const child = spawn('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', CONFIG_SCRIPT, ...args], {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let stdout = '';
    let stderr = '';
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill();
      reject(new Error('The local wallet configuration helper timed out.'));
    }, 15000);
    child.stdout.on('data', chunk => {
      stdout += chunk.toString();
      if (stdout.length > 512) {
        settled = true;
        clearTimeout(timer);
        child.kill();
        reject(new Error('The local wallet configuration helper returned unexpected output.'));
      }
    });
    child.stderr.on('data', chunk => {
      stderr += chunk.toString();
      if (stderr.length > 4096) stderr = stderr.slice(-4096);
    });
    child.once('error', error => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(error);
    });
    child.once('close', code => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code !== 0) {
        reject(new Error(stderr.trim() || 'The local wallet is not configured.'));
        return;
      }
      resolvePromise(stdout.trim());
    });
  });
}

async function readPrivateKey() {
  const key = await runPowerShell(['-ReadKey']);
  if (!PRIVATE_KEY.test(key)) throw new Error('The decrypted local wallet key is invalid.');
  return key;
}

export async function localSignerStatus() {
  try {
    const key = await readPrivateKey();
    const wallet = new ethers.Wallet(key);
    return { configured: true, address: wallet.address };
  } catch (error) {
    return { configured: false, reason: error?.message || 'Local wallet is not configured.' };
  }
}

export async function createLocalSigner(network) {
  if (!network || typeof network.rpcUrl !== 'string' || !/^https?:\/\//i.test(network.rpcUrl)) {
    throw new Error('The selected network does not have a valid RPC endpoint.');
  }
  const key = await readPrivateKey();
  const provider = new ethers.JsonRpcProvider(network.rpcUrl, {
    name: network.key,
    chainId: network.chainId
  });
  const remoteChainId = Number((await provider.getNetwork()).chainId);
  if (!Number.isSafeInteger(remoteChainId) || remoteChainId !== network.chainId) {
    throw new Error(`The local RPC returned chain ID ${remoteChainId}, expected ${network.chainId}.`);
  }
  const wallet = new ethers.Wallet(key, provider);
  return { wallet, provider, address: wallet.address, network };
}

export function rpcAdapter(provider) {
  return {
    request: ({ method, params = [] }) => provider.send(method, params)
  };
}

export async function sendLocalTransaction(signer, transaction) {
  if (!signer?.wallet || !signer?.provider) throw new Error('The local signer is not initialized.');
  if (typeof transaction?.to !== 'string' || !ADDRESS.test(transaction.to)) {
    throw new Error('The local transaction destination is invalid.');
  }
  if (typeof transaction.data !== 'string' || !/^0x(?:[0-9a-fA-F]{2})*$/.test(transaction.data)) {
    throw new Error('The local transaction calldata is invalid.');
  }
  const tx = {
    to: transaction.to,
    data: transaction.data || '0x',
    value: transaction.value || 0n
  };
  if (transaction.feeTokenID || transaction.feeLimit) {
    throw new Error('The local EVM signer does not support Bitget fee-token fields.');
  }
  const submitted = await signer.wallet.sendTransaction(tx);
  let receipt;
  try {
    receipt = await submitted.wait();
  } catch (error) {
    error.submittedHash = submitted.hash;
    throw error;
  }
  if (!receipt || receipt.status !== 1) throw new Error(`Local transaction reverted. Hash: ${submitted.hash}`);
  return { hash: submitted.hash, receipt };
}

export async function planLocalContractDeployment(signer, { bytecode, constructorData = '0x', value = 0n }) {
  if (!signer?.wallet || !signer?.provider || !signer?.network) throw new Error('The local signer is not initialized.');
  if (typeof bytecode !== 'string' || !/^0x(?:[0-9a-fA-F]{2})+$/.test(bytecode)) {
    throw new Error('The contract creation bytecode is invalid.');
  }
  if (typeof constructorData !== 'string' || !/^0x(?:[0-9a-fA-F]{2})*$/.test(constructorData)) {
    throw new Error('The constructor data is invalid.');
  }

  const deploymentValue = BigInt(value);
  if (deploymentValue < 0n) throw new Error('The deployment value cannot be negative.');
  const initCode = `${bytecode}${constructorData.slice(2)}`;
  const remoteNetwork = await signer.provider.getNetwork();
  if (Number(remoteNetwork.chainId) !== signer.network.chainId) {
    throw new Error(`The deployment RPC returned chain ID ${remoteNetwork.chainId}, expected ${signer.network.chainId}.`);
  }

  const [nonce, feeData] = await Promise.all([
    signer.provider.getTransactionCount(signer.address, 'pending'),
    signer.provider.getFeeData()
  ]);
  const feeFields = feeData.maxFeePerGas !== null && feeData.maxPriorityFeePerGas !== null
    ? { maxFeePerGas: feeData.maxFeePerGas, maxPriorityFeePerGas: feeData.maxPriorityFeePerGas }
    : feeData.gasPrice !== null
      ? { gasPrice: feeData.gasPrice }
      : null;
  if (!feeFields) throw new Error(`The ${signer.network.name} RPC did not return usable transaction fee data.`);

  const estimate = await signer.provider.estimateGas({ data: initCode, value: deploymentValue, ...feeFields });
  const gasLimit = (estimate * 120n + 99n) / 100n;
  const maximumFeePerGas = feeFields.maxFeePerGas ?? feeFields.gasPrice;
  const maxTotalCost = deploymentValue + gasLimit * maximumFeePerGas;
  const balance = await signer.provider.getBalance(signer.address);
  if (balance < maxTotalCost) {
    throw new Error(`Insufficient ${signer.network.nativeSymbol} for deployment. Required maximum: ${ethers.formatEther(maxTotalCost)} ${signer.network.nativeSymbol}.`);
  }

  const expectedContractAddress = ethers.getCreateAddress({ from: signer.address, nonce });
  const plan = {
    network: signer.network.name,
    networkKey: signer.network.key,
    chainId: signer.network.chainId,
    deployer: signer.address,
    expectedContractAddress,
    valueWei: deploymentValue.toString(),
    initCodeHash: ethers.keccak256(initCode),
    nonce,
    estimatedGas: estimate.toString(),
    gasLimit: gasLimit.toString(),
    maxFeePerGas: maximumFeePerGas.toString(),
    maxTotalCostWei: maxTotalCost.toString(),
    maximumCostNative: ethers.formatEther(maxTotalCost),
    nativeSymbol: signer.network.nativeSymbol
  };
  const digest = ethers.keccak256(ethers.toUtf8Bytes(JSON.stringify(plan)));
  const confirmationCode = `EVM-DEPLOY-${signer.network.chainId}-${digest.slice(2, 10).toUpperCase()}`;

  return { plan, confirmationCode, transaction: { data: initCode, value: deploymentValue, nonce, gasLimit, ...feeFields } };
}

export async function deployPlannedLocalContract(signer, options, confirmationCode) {
  const prepared = await planLocalContractDeployment(signer, options);
  if (!confirmationCode) return { prepared: true, ...prepared };
  if (confirmationCode !== prepared.confirmationCode) {
    throw new Error('Deployment plan changed or confirmation code does not match. Nothing was broadcast. Request a fresh plan and re-confirm it.');
  }

  const submitted = await signer.wallet.sendTransaction(prepared.transaction);
  let receipt;
  try {
    receipt = await submitted.wait();
  } catch (error) {
    error.submittedHash = submitted.hash;
    throw error;
  }
  if (!receipt || receipt.status !== 1 || !receipt.contractAddress) {
    throw new Error(`Local contract deployment failed. Hash: ${submitted.hash}`);
  }
  if (receipt.contractAddress.toLowerCase() !== prepared.plan.expectedContractAddress.toLowerCase()) {
    throw new Error(`Deployment address mismatch. Expected ${prepared.plan.expectedContractAddress}, received ${receipt.contractAddress}.`);
  }
  const code = await signer.provider.getCode(receipt.contractAddress);
  if (code === '0x') throw new Error(`Deployment receipt succeeded but no code exists at ${receipt.contractAddress}.`);
  return {
    prepared: false,
    submitted: true,
    hash: submitted.hash,
    plan: prepared.plan,
    contractAddress: receipt.contractAddress,
    codeVerified: true,
    receipt,
    bitgetWalletApprovalRequired: false
  };
}

export async function signLocalEip712(signer, signatureRequest) {
  const data = signatureRequest?.data;
  const hash = signatureRequest?.hash;
  if (!data || data.signType !== 'eip712' || !/^0x[0-9a-fA-F]{64}$/.test(hash || '')) {
    throw new Error('Bitget Wallet NoGas did not return complete EIP-712 typed data for local signing.');
  }
  const requestChainId = Number(signatureRequest?.chainId ?? data.domain?.chainId);
  if (Number.isFinite(requestChainId) && requestChainId !== signer.network.chainId) {
    throw new Error('The local NoGas signature request targets a different EVM network.');
  }
  if (!data.domain || !data.message || !data.types || typeof data.types !== 'object') {
    throw new Error('Bitget Wallet NoGas omitted the EIP-712 domain, types, or message.');
  }
  const types = { ...data.types };
  delete types.EIP712Domain;
  let typedHash;
  try {
    typedHash = ethers.TypedDataEncoder.hash(data.domain, types, data.message);
  } catch (error) {
    throw new Error(error?.message || 'The NoGas typed-data payload is invalid.');
  }
  if (typedHash.toLowerCase() !== hash.toLowerCase()) {
    throw new Error('The NoGas typed-data hash does not match the returned signing hash.');
  }
  // The established Bitget Wallet flow invokes eth_sign(hash). signMessage
  // reproduces that EIP-191 envelope while keeping the private key local.
  const signature = await signer.wallet.signMessage(ethers.getBytes(hash));
  if (!/^0x[0-9a-fA-F]{130}$/.test(signature)) throw new Error('The local signer returned an invalid EIP-712 signature.');
  return signature;
}
