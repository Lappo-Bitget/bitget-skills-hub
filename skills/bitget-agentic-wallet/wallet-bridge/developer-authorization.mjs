import { mkdir, open, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const DEVELOPER_AUTHORIZATION_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

const MAX_LOCK_ATTEMPTS = 120;
const LOCK_RETRY_MS = 25;
const STALE_LOCK_MS = 30_000;

function authorizationDirectory() {
  const localAppData = process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local');
  return join(localAppData, 'Bitget Wallet');
}

function authorizationPath(directory = authorizationDirectory()) {
  return join(directory, 'developer-authorization.json');
}

function lockPath(directory = authorizationDirectory()) {
  return join(directory, 'developer-authorization.lock');
}

function normalizeAddress(address) {
  if (typeof address !== 'string' || !/^0x[0-9a-fA-F]{40}$/.test(address)) {
    throw new Error('The local developer wallet address is invalid.');
  }
  return address.toLowerCase();
}

export function usdcToMicros(value) {
  if (typeof value !== 'string' || !/^(?:0|[1-9][0-9]*)(?:\.[0-9]{1,6})?$/.test(value)) {
    throw new Error('The seven-day authorization cap must be a positive USDC amount with at most 6 decimal places.');
  }
  const [whole, fraction = ''] = value.split('.');
  const micros = BigInt(whole + fraction.padEnd(6, '0'));
  if (micros <= 0n) throw new Error('The seven-day authorization cap must be greater than zero.');
  return micros;
}

function validateAuthorization(value, walletAddress) {
  if (!value || value.version !== 1 || value.walletAddress !== walletAddress ||
      typeof value.capUsdcMicros !== 'string' || !/^\d+$/.test(value.capUsdcMicros) ||
      typeof value.spentUsdcMicros !== 'string' || !/^\d+$/.test(value.spentUsdcMicros) ||
      typeof value.noGasEnabled !== 'boolean' || !Number.isSafeInteger(value.startedAt) ||
      !Number.isSafeInteger(value.expiresAt) || value.expiresAt <= value.startedAt ||
      BigInt(value.spentUsdcMicros) > BigInt(value.capUsdcMicros)) {
    throw new Error('The saved developer authorization is invalid. Remove it and configure a new authorization.');
  }
  return value;
}

async function readLedger(directory) {
  try {
    const text = await readFile(authorizationPath(directory), 'utf8');
    const ledger = JSON.parse(text);
    if (!ledger || ledger.version !== 1 || !Array.isArray(ledger.authorizations)) {
      throw new Error('The saved developer authorization ledger is invalid.');
    }
    return ledger;
  } catch (error) {
    if (error?.code === 'ENOENT') return { version: 1, authorizations: [] };
    throw error;
  }
}

async function acquireLock(directory) {
  const path = lockPath(directory);
  for (let attempt = 0; attempt < MAX_LOCK_ATTEMPTS; attempt += 1) {
    try {
      const handle = await open(path, 'wx', 0o600);
      return async () => {
        await handle.close();
        try { await unlink(path); } catch (error) { if (error?.code !== 'ENOENT') throw error; }
      };
    } catch (error) {
      if (error?.code !== 'EEXIST') throw error;
      try {
        const lockStats = await stat(path);
        if (Date.now() - lockStats.mtimeMs > STALE_LOCK_MS) {
          await unlink(path);
          continue;
        }
      } catch (statError) {
        if (statError?.code === 'ENOENT') continue;
        throw statError;
      }
      await new Promise(resolve => setTimeout(resolve, LOCK_RETRY_MS));
    }
  }
  throw new Error('Another Bitget Wallet process is updating the developer authorization. Retry shortly.');
}

async function withLedgerLock(directory, operation) {
  await mkdir(directory, { recursive: true });
  const release = await acquireLock(directory);
  try {
    return await operation();
  } finally {
    await release();
  }
}

async function writeLedger(directory, ledger) {
  const path = authorizationPath(directory);
  const temporaryPath = `${path}.${process.pid}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporaryPath, `${JSON.stringify(ledger, null, 2)}\n`, { encoding: 'utf8', mode: 0o600, flag: 'wx' });
    await rename(temporaryPath, path);
  } catch (error) {
    try { await unlink(temporaryPath); } catch { /* the temporary file may not exist */ }
    throw error;
  }
}

export async function getDeveloperAuthorization(address, { directory = authorizationDirectory() } = {}) {
  const walletAddress = normalizeAddress(address);
  const ledger = await readLedger(directory);
  const saved = ledger.authorizations.find(item => item.walletAddress === walletAddress) || null;
  return saved ? validateAuthorization(saved, walletAddress) : null;
}

export async function activateDeveloperAuthorization(address, { noGasEnabled, capUsdc, now = Date.now(), directory = authorizationDirectory() }) {
  const walletAddress = normalizeAddress(address);
  if (typeof noGasEnabled !== 'boolean') throw new Error('The NoGas preference must be explicitly selected.');
  const requestedCap = usdcToMicros(capUsdc);

  return withLedgerLock(directory, async () => {
    const ledger = await readLedger(directory);
    const index = ledger.authorizations.findIndex(item => item.walletAddress === walletAddress);
    const existing = index >= 0 ? validateAuthorization(ledger.authorizations[index], walletAddress) : null;
    let authorization;

    if (existing && existing.expiresAt > now) {
      if (requestedCap > BigInt(existing.capUsdcMicros)) {
        throw new Error('The seven-day authorization cap cannot be increased before the current window expires.');
      }
      if (noGasEnabled && !existing.noGasEnabled) {
        throw new Error('NoGas cannot be enabled within an active authorization window that began with NoGas disabled.');
      }
      if (requestedCap < BigInt(existing.spentUsdcMicros)) {
        throw new Error('The new authorization cap cannot be lower than the amount already spent in this window.');
      }
      authorization = {
        ...existing,
        capUsdcMicros: requestedCap.toString(),
        noGasEnabled: existing.noGasEnabled && noGasEnabled
      };
    } else {
      authorization = {
        version: 1,
        walletAddress,
        noGasEnabled,
        capUsdcMicros: requestedCap.toString(),
        spentUsdcMicros: '0',
        startedAt: now,
        expiresAt: now + DEVELOPER_AUTHORIZATION_WINDOW_MS
      };
    }

    if (index >= 0) ledger.authorizations[index] = authorization;
    else ledger.authorizations.push(authorization);
    await writeLedger(directory, ledger);
    return authorization;
  });
}

export async function reserveDeveloperAuthorizationSpend(address, amountMicros, { noGas = false, now = Date.now(), directory = authorizationDirectory() } = {}) {
  const walletAddress = normalizeAddress(address);
  const amount = BigInt(amountMicros);
  if (amount <= 0n) throw new Error('The developer authorization spend must be greater than zero.');

  return withLedgerLock(directory, async () => {
    const ledger = await readLedger(directory);
    const index = ledger.authorizations.findIndex(item => item.walletAddress === walletAddress);
    if (index < 0) throw new Error('No saved seven-day developer authorization exists for this local wallet.');
    const authorization = validateAuthorization(ledger.authorizations[index], walletAddress);
    if (authorization.expiresAt <= now) throw new Error('The seven-day developer authorization has expired. Configure a new authorization.');
    if (noGas && !authorization.noGasEnabled) throw new Error('NoGas mode is disabled in the active developer authorization.');
    const spent = BigInt(authorization.spentUsdcMicros);
    const cap = BigInt(authorization.capUsdcMicros);
    if (amount > cap - spent) throw new Error('The swap exceeds the remaining seven-day developer authorization cap.');

    const updated = { ...authorization, spentUsdcMicros: (spent + amount).toString() };
    ledger.authorizations[index] = updated;
    await writeLedger(directory, ledger);
    return updated;
  });
}
