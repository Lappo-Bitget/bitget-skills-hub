const STABLECOINS = Object.freeze({
  morph: Object.freeze({
    '0xcfb1186f4e93d60e60a8bdd997427d1f33bc372b': Object.freeze({ symbol: 'USDC', decimals: 6 }),
    '0xe7cd86e13ac4309349f30b3435a9d337750fc82d': Object.freeze({ symbol: 'USDT0', decimals: 6 }),
    '0x111111d2bf19e43c34263401e0cad979ed1cdb61': Object.freeze({ symbol: 'USD1', decimals: 18 })
  }),
  bsc: Object.freeze({
    '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d': Object.freeze({ symbol: 'USDC', decimals: 18 }),
    '0x55d398326f99059ff775485246999027b3197955': Object.freeze({ symbol: 'USDT', decimals: 18 })
  }),
  arbitrum: Object.freeze({
    '0xaf88d065e77c8cc2239327c5edb3a432268e5831': Object.freeze({ symbol: 'USDC', decimals: 6 }),
    '0xff970a61a04b1ca14834a43f5de4533ebddb5cc8': Object.freeze({ symbol: 'USDC.e', decimals: 6 }),
    '0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9': Object.freeze({ symbol: 'USDT', decimals: 6 })
  }),
  ethereum: Object.freeze({
    '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48': Object.freeze({ symbol: 'USDC', decimals: 6 }),
    '0xdac17f958d2ee523a2206206994597c13d831ec7': Object.freeze({ symbol: 'USDT', decimals: 6 })
  }),
  polygon: Object.freeze({
    '0x3c499c542cef5e3811e1192ce70d8cc03d5c3359': Object.freeze({ symbol: 'USDC', decimals: 6 }),
    '0x2791bca1f2de4661ed88a30c99a7a9449aa84174': Object.freeze({ symbol: 'USDC.e', decimals: 6 }),
    '0xc2132d05d31c914a87c6611c10748aeb04b58e8f': Object.freeze({ symbol: 'USDT', decimals: 6 })
  }),
  base: Object.freeze({
    '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913': Object.freeze({ symbol: 'USDC', decimals: 6 }),
    '0xd9aaec86b65d86f6a7b5b1b0c42ffa531710b6ca': Object.freeze({ symbol: 'USDbC', decimals: 6 })
  })
});

function amountToRaw(amount, decimals) {
  if (typeof amount !== 'string' || !/^(?:0|[1-9][0-9]*)(?:\.[0-9]+)?$/.test(amount)) {
    throw new Error('The stablecoin amount is invalid.');
  }
  const [whole, fraction = ''] = amount.split('.');
  if (fraction.length > decimals) throw new Error('The stablecoin amount exceeds its token precision.');
  return BigInt(whole + fraction.padEnd(decimals, '0'));
}

export function stablecoinInfo(network, tokenAddress) {
  if (typeof tokenAddress !== 'string' || !/^0x[0-9a-fA-F]{40}$/.test(tokenAddress)) return null;
  return STABLECOINS[network]?.[tokenAddress.toLowerCase()] || null;
}

export function stablecoinAmountUsdcMicros(network, tokenAddress, tokenDecimals, amount) {
  const asset = stablecoinInfo(network, tokenAddress);
  if (!asset) return null;
  if (tokenDecimals !== asset.decimals) throw new Error(`The verified ${asset.symbol} token must use ${asset.decimals} decimals.`);
  const raw = amountToRaw(amount, asset.decimals);
  if (raw <= 0n) throw new Error('The stablecoin amount must be greater than zero.');
  if (asset.decimals === 6) return raw;
  if (asset.decimals < 6) return raw * (10n ** BigInt(6 - asset.decimals));
  const divisor = 10n ** BigInt(asset.decimals - 6);
  return (raw + divisor - 1n) / divisor;
}
