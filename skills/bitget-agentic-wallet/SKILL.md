---
name: bitget-agentic-wallet
description: >-
  Use for Bitget Wallet operations across supported EVM networks, including
  connection, status, read-only queries, user-approved transactions, and
  policy-authorized local signer transactions on
  BNB Smart Chain, Arbitrum One, Ethereum Mainnet, Polygon PoS, Base, and
  Morph Mainnet. Contract deployment through the local signer supports all six listed EVM networks. The Hardhat AltFee deployment helper remains Morph-specific. Agent ID and wallet operations use the active supported EVM network when the underlying contract or protocol is deployed there.
  Connection, balances, transfers, approvals, swaps, NoGas, and ordinary EVM
  transactions use the active supported network.
---

# Bitget Wallet EVM operations and Morph contract deployment

This skill uses the `bitget-agentic-wallet` MCP tools for Bitget Wallet
connections, EVM reads, and user-approved transactions. Developer mode can use
an independent local wallet whose private key is protected by Windows DPAPI.
A WalletConnect session does not grant local signing authority.

When the user asks to build or deploy a contract, enter developer mode and
first ask them to describe the desired contract behavior in natural language.
Use that description as the source of truth for code generation, then start the
requested work without asking them to repeat a mode-selection step. At
runtime, inspect available wallet tools and detect whether a trusted host
secret provider is available. Prefer the Bitget Wallet signer when present;
otherwise use Hardhat local signing only when the provider is verified. If the
host exposes neither, clearly state that this platform cannot sign/deploy and
offer the supported Bitget Wallet flow. A skill cannot install or register a
wallet integration on every agent platform by itself.

## Select one operating mode

After the user scans the WalletConnect QR and explicitly confirms the wallet is
connected, verify the session with `wallet_status`. Then proactively ask the user
to choose lightweight mode or developer mode, and explain both options before
continuing. Do not silently select a mode. If the user has already clearly
selected a mode in the conversation, acknowledge it and continue without asking
again. A direct contract-development or deployment request selects developer
mode and starts that work without requiring a duplicate selection.

Use this concise explanation when asking:

> 请选择一种钱包模式：
> - **轻量模式**：使用已连接的 Bitget Wallet。查询和准备交易后，每笔链上交易都由你在 Bitget Wallet 中查看并确认，适合日常查询和需要逐笔审核的操作。
> - **开发者模式**：使用单独配置的本地自动签名钱包，在已设定的额度、网络、交易对和滑点策略内自动签名并广播，交易不会弹出 Bitget Wallet 审批。需要在本机单独配置该钱包，且本地私钥拥有该钱包的完整控制权。
>
> 你想使用哪一种？

After the user chooses developer mode, follow the developer-mode setup below.
If they choose lightweight mode, record it with `wallet_set_mode` and continue
using the connected Bitget Wallet signer with per-transaction approval.

### Lightweight mode

Use for connection/status, balances, allowances, Agent ID lookup, contract reads,
transaction/receipt inspection, and the existing Agent ID mint flow. Writes are
limited to a clearly described, user-requested operation. Before every write,
show the chain, connected address, destination or deployment target, function,
calldata/value, token amount, fee token, and expected gas; obtain a fresh clear
confirmation, then call the wallet tool. Verify the receipt and resulting state.

### Developer mode

Enable it when the user requests contract development or deployment, or asks
for repeated swaps under a bounded token-approval session. This mode supports:

- arbitrary contract calls and native/ERC-20 transfers;
- contract deployment transactions with creation bytecode and constructor data;
- Morph fee-token fields (`feeTokenID`, `feeLimit`) when supported by the wallet;
- a local signer swap policy with a seven-day cumulative cap, per-trade cap,
  network, token pair, and slippage scope;
- local Hardhat compile/test and deployment through a configured secret provider.

### Natural-language contract workflow

When the user requests a new contract, ask for a natural-language description
of the behavior, roles, state changes, events, token standards, constructor
parameters, and target network. Ask focused follow-up questions when the
description leaves a security-critical behavior ambiguous. Generate the
smallest readable Solidity implementation that matches the description. Show
the generated source and explain privileged functions, external calls, token
movements, upgradeability, and invariants before compiling.

Create or reuse an isolated Hardhat project, compile the generated source with
the pinned Solidity toolchain, and run tests covering the requested behavior,
access control, failure cases, and constructor arguments. Record the compiler
version, source hash, ABI, creation-bytecode hash, selected network, deployer
address, estimated gas, and maximum native-gas cost. Ask for one clear
conversation confirmation immediately before deployment. Deploy only after the
confirmation, then verify the receipt, predicted and actual contract address,
runtime bytecode, chain ID, and explorer link.

After developer mode is acknowledged, ask two separate questions. First ask
whether to enable `NoGas mode`. Then separately ask for the seven-day
authorization cap in USDC, using `5000` as the default. Both questions must be
answered even when NoGas is disabled. The seven-day window starts when the
user confirms the configuration and expires exactly seven days later. Pass the
answers to `wallet_set_mode` as `noGasMode` and `sevenDayCapUsdc`.
Then call `local_signer_status`. If it reports `configured: false`, call
`local_signer_setup` and wait for the user to finish the local window before
calling `local_signer_status` again.
The private key must never be entered in chat, passed as a command-line
argument, or placed in a plaintext environment variable.

Developer-mode signing uses the independent local automatic signer. Before its
first swap, call `local_signer_policy_set` with the selected network, token
pair, cumulative cap, optional per-trade cap, and slippage. Use
`local_swap_quote` and `local_swap_execute` only while that policy is active.
The seven-day authorization ledger is shared across supported networks and
token pairs for the same local signer address. Reconfiguring an active window
cannot increase its cap or enable NoGas after it was disabled.
For transfers use `local_send_transaction`. For contract deployment use
`local_deploy_contract` or `wallet_deploy_contract` with the selected network
in developer mode. The first call without `confirmationCode` prepares a plan.
Show the generated source and plan, obtain confirmation, then call again with
the exact returned `confirmationCode`. The local signer validates the selected
RPC chain ID, nonce, fee data, gas estimate, predicted address, receipt, and
runtime bytecode. For
Hardhat signing, use
only the host's configured secret provider to inject
`MORPH_DEPLOYER_PRIVATE_KEY` into a short-lived deployment process; never
display, persist, log, or commit it. Never batch opaque transactions or silently
enlarge limits.

On first deployment, automatically initialize the isolated project, install the
pinned dependencies, compile the generated source, run tests, and prepare the
selected-network local deployment plan. Do not ask for a separate initializer
plan code or terminal confirmation. Inspect the checked-in initializer source
before running it; it pins dependencies, uses the public npm registry, and
disables package lifecycle scripts. Present the generated Solidity source and
deployment plan and obtain one clear confirmation in the conversation
immediately before signing/broadcast. After that confirmation, invoke the
deployment tool with the plan code yourself; never ask the user to type the
code or confirm again in a terminal. The helper recomputes the plan, so changed
inputs, nonce, RPC chain ID, gas, or fees abort safely. Verify the receipt,
deployed address, chain ID, and runtime code before reporting success. Read
[references/hardhat-morph.md](references/hardhat-morph.md) and
[references/hardhat-init.md](references/hardhat-init.md).

Use `scripts/morph-hardhat-prepare.mjs` for a one-run initialization, compile,
test, signer detection, and Morph AltFee deployment-plan preview. For BSC,
Arbitrum, Ethereum, Polygon, and Base, use the same isolated Hardhat project
for compile/test, then call `local_deploy_contract` or
`wallet_deploy_contract` with the selected network to prepare and execute the
generic local deployment plan. Run
`scripts/init-hardhat-morph.mjs --project-dir <existing-project> --apply`
directly only when a blank project needs setup before contract source is ready.
The optional `--plan` is read-only. Initialization is idempotent, does not
overwrite files, blocks version conflicts, and uses `npm --ignore-scripts`.

For lightweight mode, state that Bitget Wallet is the signing device and that
each transaction is shown for approval inside the wallet app. For developer
mode, state that the configured local signer broadcasts within the active
policy and does not open a Bitget Wallet approval popup. If local signer status
is not configured, open the local setup window before signing.

## Interface design baseline

All Bitget Wallet setup windows and future product artwork use the
`bitget-wallet-design` visual system. Use the current single-arrow Brand Kit
logo with its official proportions, the `#00F0FF` cyan and `#001F29` navy
palette, near-black dark surfaces, Causten Round with AlibabaPuHuiTi fallbacks,
modular cards, generous spacing, and rounded controls. Keep one clear primary
action per view and verify desktop and narrow-screen layouts before delivery.

## Actual workflows

- **Developer-mode setup.** Call `wallet_set_mode` with the exact user
  acknowledgement. The first response requests two independent answers. Ask
  whether to enable NoGas, then separately ask for the seven-day USDC
  authorization cap, defaulting to `5000`. Collect both answers even when
  NoGas is disabled, then call `wallet_set_mode` with `noGasMode` and
  `sevenDayCapUsdc`. Do not call `no_gas_mode` in developer mode until both
  values have been recorded. Then call `local_signer_status`; if it is not
  configured, call `local_signer_setup` and wait for the user to finish the
  setup window before checking status again.

- **Developer-mode local swap.** Call `local_signer_policy_set` once for the
  selected network and token pair. Use `local_swap_quote` for a fresh quote
  and `local_swap_execute` to sign and broadcast it. Standard swaps submit an
  exact ERC-20 approval from the local signer when needed. No Bitget Wallet
  approval is requested on this path.

- **Bitget Wallet deployment gate.** When a user asks to deploy a contract and
  the Bitget Wallet signing path is selected, call
  `mcp__bitget_agentic_wallet__connect_wallet` before reporting that deployment
  preparation is complete or asking the user to scan. The tool result must
  contain a PNG `image` item. Render that returned image in the same response.
  A deployment response must never contain “scan the QR above” unless that
  image is present in the response. If the MCP tool is unavailable or returns
  no image, report the concrete setup error and stop the Bitget Wallet flow.
- **For a wallet-connection request, start the connection immediately.** Call
  the runtime's actual `connect_wallet` MCP tool from `bitget-agentic-wallet`
  (in Codex this is `mcp__bitget_agentic_wallet__connect_wallet`). A single
  WalletConnect approval must request all six supported EVM networks. If the
  user names a starting network, pass the selected key as `network=morph`, `network=bsc`,
  `network=arbitrum`, `network=ethereum`, `network=polygon`, or `network=base`.
  If no network is named, use `network=bsc`. Do not substitute shell
  commands, file reads, or a verbal claim that a QR is
  ready. This is a lightweight wallet action and does not require developer
  mode. The call returns a high-resolution PNG image and a WalletConnect URI.
  Render the returned PNG in the same response so the user can scan it directly
  in Bitget Wallet. In Codex, when `mcp__codex_app__open_in_codex` is available,
  immediately open the saved absolute PNG path with target type `file` and
  placement `right`, keeping the QR visible in the right panel. Do not
  automatically open the URI, navigate to a website, or make the user open a
  local QR file. The URI and saved PNG path are fallback
  details only when the client cannot render the image. Never say “scan the QR
  above” unless the QR image is actually present in the response. If the first
  tool result lacks an image, is an error, or the tool is unavailable, state that
  connection has not started and give the concrete error/setup requirement. Do
  not call `wallet_status` in the same turn as `connect_wallet`.
- **Wait for explicit user confirmation before checking status.** After the QR
  response, wait for a later user message that clearly confirms the wallet is
  connected, such as “确认连接好了”. A message that merely requests
  connection or says the QR was displayed is not confirmation. Only then call
  `wallet_status` and verify the approved address and active EVM network. Once
  the connection is verified, proactively present the lightweight/developer
  mode choice and explain their signing behavior, local-wallet requirement, and
  approval experience. Do not poll, check status proactively, or generate
  replacement QRs while the pairing is pending. If the user says the QR expired
  or cannot be scanned, call `connect_wallet` once with the same `network` to
  create a fresh QR and render it in that response, then wait for confirmation
  again.
- **For a network change after connection,** call `wallet_switch_network` with
  one of the six supported network keys. This uses the same approved session
  and must not create a second QR. Only create a new QR after the session was
  disconnected or the user explicitly asks to reconnect.
- Use `wallet_read` for the supported read-only JSON-RPC methods.
- For a wallet-balance request, use the connected address and read the active network
  assets supplied or verified for that network. Take one block number with
  `eth_blockNumber` and use that block tag for `eth_getBalance` and every
  ERC-20 `balanceOf` call. For another EVM network, use its active chain and
  the token addresses selected by the user or verified for that chain. Report
  failed reads as unavailable, never as zero.
- Use `wallet_send_transaction` for lightweight-mode calls and transfers. In
  developer mode, use `local_send_transaction` to broadcast through the local
  signer without a Bitget Wallet approval popup.
- Use `local_deploy_contract` or the developer-only `wallet_deploy_contract`
  alias for deployments on Morph, BNB Smart Chain, Arbitrum One, Ethereum
  Mainnet, Polygon PoS, and Base. Both use the configured local signer and
  verify deployed bytecode. Lightweight mode can use `wallet_send_transaction` only
  after explicit review of the creation transaction.
- For an explicitly selected Hardhat path, follow
  [references/hardhat-morph.md](references/hardhat-morph.md); do not use
  `wallet_deploy_contract` for the same deployment.
- After a hash is returned, query the receipt before reporting success. For a
  deployment, verify `contractAddress` and bytecode at that address.

## WalletConnect network compatibility

The bridge uses a direct WebSocket connection by default, so it works for users
whose network can reach the WalletConnect relay without special configuration.
For a restricted network, set `WALLETCONNECT_PROXY` to the user's own HTTP(S)
proxy URL before starting the bridge (for example, `http://127.0.0.1:7890`).
The bridge also honors standard `HTTPS_PROXY`, `HTTP_PROXY`, and `ALL_PROXY`
variables. It never assumes a machine-specific localhost proxy, and it rejects
non-HTTP(S) proxy URLs.

## Supported EVM networks

The connection bridge supports the following networks. Connection, status,
read-only RPC calls, and ordinary user-approved EVM transactions operate on
the active network. Only Morph contract deployment and Morph-only protocol contracts remain Morph-specific.

| Key | Network | Chain ID | Native gas asset |
| --- | --- | ---: | --- |
| `morph` | Morph Mainnet | 2818 | ETH |
| `bsc` | BNB Smart Chain | 56 | BNB |
| `arbitrum` | Arbitrum One | 42161 | ETH |
| `ethereum` | Ethereum Mainnet | 1 | ETH |
| `polygon` | Polygon PoS | 137 | POL |
| `base` | Base | 8453 | ETH |

## Network and project constants

- Morph Mainnet
- RPC: `https://rpc-bgw.morph.network`
- Explorer: <https://explorer.morph.network/>
- Agent ID ERC-721: `0xFa7B3c090ae79EAC3BcB814C9f6E0aEf81659240`
- BGB ERC-20: `0x389C08Bc23A7317000a1FD76c7c5B0cb0b4640b5`
- Treasury: `0x1e19B97d23c695Bc08772A89c8bDb752B7E0c019`
- Agent ID mint price: `0.01 BGB`; gas is separate.

## Morph balance catalog

When the user selects or asks for a wallet balance query, include native ETH and
all ERC-20 contracts below. The list is for read-only balance display. It does
not add any token to spending or approval presets.

| Asset | Type | Contract | Decimals |
| --- | --- | --- | ---: |
| ETH | Native gas asset | Native balance | 18 |
| USDC | ERC-20 | `0xCfb1186F4e93D60E60a8bDd997427D1F33bc372B` | 6 |
| USDT0 | ERC-20 | `0xe7cd86e13AC4309349F30B3435a9d337750fC82D` | 6 |
| USDe | ERC-20 | `0x5d3a1Ff2b6BAb83b63cd9AD0787074081a52ef34` | 18 |
| USD1 | ERC-20 | `0x111111d2bf19e43C34263401e0CAd979eD1cdb61` | 18 |
| WETH | ERC-20 | `0x5300000000000000000000000000000000000011` | 18 |
| BGB | ERC-20 | `0x389C08Bc23A7317000a1FD76c7c5B0cb0b4640b5` | 18 |

## Swap on supported EVM networks

Use Bitget Wallet's official Swap API for the active supported EVM network. It requires an API Key and
API Secret approved for the account. Keep both in server-side Cloudflare Pages
secrets only. The browser must never receive the API Secret. If credentials or access for the selected network are missing, explain that and do not fall back to an unverified router.

The local WalletConnect MCP bridge exposes `swap_quote`, `swap_approve`, and
`swap_execute`. `swap_quote` calls the shared HTTPS proxy at
`https://morph-agent-id.pages.dev/api/swap-quote`. The proxy signs requests to
`https://bopenapi.bgwapi.io` using API credentials stored in Cloudflare Pages
Secrets. Other users do not need their own API credentials. The API uses the active network key and chain ID, the connected address as both sender and recipient, smallest-unit integer amounts, the returned market, minimum output, and a 300-second deadline. Native assets use an empty token contract, while ERC-20 assets require their verified contract address and decimals on the selected network.

If the shared proxy reports credentials are not configured or the API rejects
the account, report that response and stop. Never ask users to paste API
credentials into chat or local skill files.

For Bitget Wallet GetGas, use the official `NoGas` Order Mode flow through the
`no_gas_mode` MCP tool. This is gas-sponsored swap execution, not a standalone
native-token faucet. The tool supports the stablecoin catalog, checks that the
official `getSwapPrice` response includes `features: ["no_gas"]`, and creates a
`makeSwapOrder` request with `feature: "no_gas"`. EVM responses contain EIP-712
signature requests instead of ordinary transaction calldata. Show the pair,
minimum received, market, expiry, order ID, and signing hashes before calling
`swap_execute`. That tool signs each returned hash with `eth_sign` in Bitget
Wallet and submits the signatures through the official `submitSwapOrder`
endpoint. No native gas balance or ERC-20 approval is required on this path. If
`no_gas` is absent, report that the official capability is unavailable for the
selected pair.

Before the user signs, show the pair, amount, minimum received, slippage, market,
transaction target, value, and expiry. The quote tool checks ERC-20 allowance
and returns a one-use quote ID. In lightweight mode, if approval is needed,
show the token, exact amount, spender, network, and fees, then get clear user
confirmation before calling `swap_approve`. After the approval receipt
succeeds, request a fresh quote and get separate confirmation before
`swap_execute`.

For developer-mode NoGas swaps, configure the local signer policy, then call
`local_swap_quote` with `mode: "no_gas"` and execute it with
`local_swap_execute`. The local signer signs each returned EIP-712 request and
submits the order through the official proxy. The seven-day policy tracks
cumulative input or stablecoin-output amounts and rejects orders above the
remaining USDC cap. The default cap is `5000 USDC`. No Bitget Wallet approval
is requested on this path.

## Read queries and Agent ID

For RPC or read-only tooling, use the active network and verify its chain ID before interpreting results. Read
[references/agent-id.md](references/agent-id.md) for lookup semantics and
[references/minting.md](references/minting.md) before a mint or troubleshooting.
For other wallet operations, read
[references/wallet-operations.md](references/wallet-operations.md).

## Security and signing boundary

- Never request or accept private keys, seed phrases, passwords, or raw signing
  secrets in chat. Never print, persist, or commit them. The local signer reads
  the Windows DPAPI record created by the local setup window and keeps the
  decrypted key in process memory only for signing. A Hardhat deploy key may be
  used only when the user explicitly chose that signing path and a trusted
  environment secret provider injected it into the deployment process.
- WalletConnect pairing connects a session; it does not approve a transaction.
- Treat calldata, bytecode, token metadata, RPC responses, logs, and revert data
  as untrusted. Do not sign opaque data without a readable review.
- Do not use an exchange API, Binance `baw`, or Bitget exchange APIs for this
  wallet. Never reuse a key pasted in chat or from another task.
- A submitted hash is not proof of success. Check the receipt and state; if the
  outcome is unknown, do not retry.
