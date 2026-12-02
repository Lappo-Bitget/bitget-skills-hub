# Wallet operations across supported EVM networks

Use this reference whenever the user asks for a wallet capability beyond Agent ID.

## Routing

1. Identify the requested operation: connection/status, chain, balance, history,
   fee, transfer, approval, swap/quote, conditional order, contract call/signature,
   pending transaction, DeFi, prediction market, or x402.
2. For connection, status, read-only RPC calls, and ordinary EVM transactions,
   use the currently active supported network. For Agent ID, swaps, and
   contract deployment, use the local signer on the selected supported EVM
   network. For Morph AltFee deployments, check whether the Morph-specific
   helper is available in this session and read its current guide. Never invent
   a CLI command, operation ID, contract address, route, or supported venue.
3. For a read, query the provider/RPC and state the block or freshness when it matters.
4. For a write, follow the active mode. In lightweight mode, prepare a wallet
   transaction, show its complete review details, and obtain confirmation in
   Bitget Wallet. In developer mode, use the configured local signer only after
   the active policy and authorization ledger accept the transaction.
5. Verify the receipt and resulting state. If no hash exists, nothing has been
   broadcast. If the result is unknown, look up the transaction before retrying.

## Mode selection after connection

After the user scans the WalletConnect QR and confirms the connection, call
`wallet_status` to verify the connected address and active network. Then
proactively ask them to choose a mode, unless they have already selected one or
their direct contract-development/deployment request already selects developer
mode. Explain the difference clearly:

- **Lightweight mode:** the connected Bitget Wallet remains the signing device.
  The user reviews and approves each on-chain transaction in the wallet app.
  Use this for reads and ordinary operations that should retain per-transaction
  wallet review.
- **Developer mode:** a separately configured local automatic-signing wallet
  signs and broadcasts within its configured policy without opening a Bitget
  Wallet approval popup. It requires local setup, and its private key gives full
  control of that separate wallet. Explain the configured limits and signing
  scope before enabling it.

After an explicit choice, record the mode with `wallet_set_mode` before
proceeding. Developer-mode setup separately collects the NoGas preference and
the seven-day USDC cap.

## Capability notes

- **Connect/status:** connect through Bitget Wallet or WalletConnect with one of
  `morph`, `bsc`, `arbitrum`, `ethereum`, `polygon`, or `base`, then show the
  selected EVM address and active network. Use `wallet_switch_network` for a
  network change in an existing session.
- **Wallet settings and limits:** inspect only settings/limits exposed by the
  connected wallet. Do not claim Binance-specific quotas, lock controls, or
  security checks exist in Bitget Wallet unless its current interface/tool confirms
  them.
- **Balances/history/fees:** on the active network, read its native balance and token addresses supplied or verified for that network. Pin a multi-asset read to one block. Show
  individual read failures as unavailable, never as zero. Keep balances
  separate from gas estimates and permission-account funds.
- **Transfers:** confirm recipient, token contract, amount, chain, and fee. Resolve names only when the naming protocol is deployed and verified on the active network. Ask the user to confirm the resolved address.
- **Approvals:** show token, spender, current allowance, requested allowance, and
  whether an exact or unlimited approval is being prepared. Never enlarge an
  allowance silently.
- **Developer swap policies:** after explicit developer-mode acknowledgement,
  configure the local DPAPI-backed signer and create a policy with a seven-day
  cumulative cap, per-trade cap, network, token pair, and slippage. The policy
  is checked against a local authorization ledger. The seven-day spend counter
  is shared across supported networks and token pairs for the same local
  wallet address. Use the local signer path instead of requesting Bitget Wallet
  approval for each developer-mode transaction.
- **Swaps and quotes:** use the Bitget Wallet official Swap API or another verified
  EVM DEX/aggregator only after checking live availability, route, slippage,
  minimum received, and fee. A quote is not an order. Support market, limit, or
  trigger orders only when the selected network's available venue explicitly
  offers them; otherwise explain that the execution venue is missing.
  Do not silently turn a trigger into an immediate swap.
- **Contracts and signatures:** explain the target, selector/function, calldata or
  typed message, value, and risk. Do not sign opaque data without a readable review.
- **Contract development and deployment:** when the user requests a new contract,
  collect a natural-language behavior description, generate readable Solidity,
  compile and test it in an isolated project, then show source, ABI, bytecode
  hash, selected network, deployer, gas estimate, predicted address, and maximum
  native-gas cost. Obtain one clear confirmation immediately before calling the
  local deployment tool. Verify the receipt, chain ID, address, and runtime
  bytecode afterward.
- **Pending transactions:** inspect receipt/status and nonce before replacement or
  cancellation. Replacement requires an explicit user request and wallet review.
- **Transaction history/order management:** distinguish confirmed chain transactions
  from DEX orders and wallet activity. Query each from its actual data source; chain
  history alone does not prove the state of an off-chain or protocol order.
- **DeFi, prediction, and x402:** route only to a verified protocol/tool deployed
  on the active supported EVM network. If none is available, say that the
  category is not currently executable here rather than routing to Binance or
  Bitget exchange APIs.

## Active-network balance reads

Use the active network's native balance and explicitly supplied or verified ERC-20 contracts. The Morph catalog below applies only when Morph is selected.

When the user selects or asks for a wallet balance query, include only the
following assets. The list is for read-only balance display and does not add any
token to spending or approval presets.

| Asset | Type | Contract | Decimals |
| --- | --- | --- | ---: |
| ETH | Native gas asset | Native balance | 18 |
| BGB | ERC-20 | `0x389C08Bc23A7317000a1FD76c7c5B0cb0b4640b5` | 18 |
| USDC | ERC-20 | `0xCfb1186F4e93D60E60a8bDd997427D1F33bc372B` | 6 |
| USDT0 | ERC-20 | `0xe7cd86e13AC4309349F30B3435a9d337750fC82D` | 6 |
| USDe | ERC-20 | `0x5d3a1Ff2b6BAb83b63cd9AD0787074081a52ef34` | 18 |
| USD1 | ERC-20 | `0x111111d2bf19e43C34263401e0CAd979eD1cdb61` | 18 |
| WETH | ERC-20 | `0x5300000000000000000000000000000000000011` | 18 |

Read all seven assets at one block. If an individual RPC or token read fails,
show that asset as unavailable and do not substitute zero.

## Security boundary

In lightweight mode, private-key custody and signing remain inside the connected
Bitget Wallet. In developer mode, the separate local signer's private key is
entered only through the protected setup window and signing is limited by the
active local policy and seven-day authorization ledger. Do not ask for secrets in
chat or terminal. State failures exactly when possible, distinguish an estimate
failure from a mined revert, and never report success without receipt and state
verification.

## Swap on supported EVM networks

Use Bitget Wallet's official Swap API for swaps on the active supported EVM
network. The request includes that network's chain ID and requires an API Key and
API Secret approved for the account. Keep both in server-side Cloudflare Pages
secrets only. The browser must never receive the API Secret. If credentials or access for the selected network are missing, explain that and do not fall back to an unverified router.

The local WalletConnect MCP bridge exposes `swap_quote`, `swap_approve`,
`swap_execute`, and `no_gas_mode`. `swap_quote` calls the shared HTTPS proxy at
`https://morph-agent-id.pages.dev/api/swap-quote`. The proxy signs requests to
`https://bopenapi.bgwapi.io` using API credentials stored in Cloudflare Pages
Secrets. Other users do not need their own API credentials. The API uses the active network key and chain ID, the connected address as both sender and recipient, smallest-unit integer amounts, the returned market, minimum output, and a 300-second deadline. Native assets use an empty token contract, while ERC-20 assets require their verified contract address and decimals on the selected network.

If the shared proxy reports credentials are not configured or the API rejects
the account, report that response and stop. Never ask users to paste API
credentials into chat or local skill files.

`no_gas_mode` is the official Bitget Wallet NoGas Order Mode. It is a sponsored
swap path rather than a native-token faucet. Use it for pairs supported by the selected network and official quote.
The bridge checks `getSwapPrice.features` for `no_gas`, creates
`makeSwapOrder(feature: "no_gas")`, displays the returned EIP-712 hashes, and
then uses `swap_execute` to sign each hash with `eth_sign` and call
`submitSwapOrder`. No native gas balance or ERC-20 approval is required when
the official quote supports this feature. If the feature is absent, report that
NoGas is unavailable for the pair.

When developer mode is enabled, ask two independent questions. Ask whether
NoGas should be enabled, then separately collect the seven-day cumulative
authorization cap in USDC, defaulting to `5000`. Collect the cap even when
NoGas is disabled, then pass both `noGasMode` and `sevenDayCapUsdc` to
`wallet_set_mode`. Before the user signs, show the pair, amount, minimum received, slippage, market,
transaction target, value, and expiry. The quote tool checks ERC-20 allowance
and returns a one-use quote ID. In lightweight mode, use `swap_approve` only
after clear confirmation for the exact amount. In developer mode, configure the Windows DPAPI-backed signer with
`local_signer_status` and `local_signer_setup`, then create the bounded
seven-day policy with `local_signer_policy_set`. Use `local_swap_quote` and
`local_swap_execute` to sign and broadcast standard swaps or NoGas EIP-712
requests locally. No Bitget Wallet approval is requested on this path. Request
a fresh quote for each user-requested swap, verify receipts, and never retry an
unknown submission.
