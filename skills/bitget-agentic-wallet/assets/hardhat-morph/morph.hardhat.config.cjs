const path = require('node:path');
require('@nomicfoundation/hardhat-ethers');
require('@nomicfoundation/hardhat-chai-matchers');

module.exports = {
  solidity: {
    version: '0.8.28',
    settings: {
      optimizer: { enabled: true, runs: 300 },
      viaIR: true
    }
  },
  networks: {
    morphMainnet: {
      url: process.env.MORPH_RPC_URL || 'https://rpc-bgw.morph.network',
      chainId: 2818
    },
    bsc: {
      url: process.env.BITGET_RPC_BSC || 'https://bsc.publicnode.com',
      chainId: 56
    },
    arbitrum: {
      url: process.env.BITGET_RPC_ARBITRUM || 'https://arb1.arbitrum.io/rpc',
      chainId: 42161
    },
    ethereum: {
      url: process.env.BITGET_RPC_ETHEREUM || 'https://cloudflare-eth.com',
      chainId: 1
    },
    polygon: {
      url: process.env.BITGET_RPC_POLYGON || 'https://polygon.drpc.org',
      chainId: 137
    },
    base: {
      url: process.env.BITGET_RPC_BASE || 'https://mainnet.base.org',
      chainId: 8453
    },
    morphHoodi: {
      url: process.env.MORPH_HOODI_RPC_URL || 'https://rpc-hoodi-bgw.morph.network',
      chainId: 2910
    }
  },
  paths: {
    sources: path.resolve(__dirname, 'morph-hardhat-contracts'),
    tests: path.resolve(__dirname, 'morph-hardhat-test'),
    cache: path.resolve(__dirname, 'cache/morph-hardhat'),
    artifacts: path.resolve(__dirname, 'artifacts/morph-hardhat')
  },
  mocha: { timeout: 60000 }
};
