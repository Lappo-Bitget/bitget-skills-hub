# Bitget Skills Hub

Codex Skill for connecting Bitget Wallet to Morph Mainnet, BNB Smart Chain,
Arbitrum One, Ethereum Mainnet, Polygon PoS, and Base through WalletConnect.
It supports multi-network EVM connection/status/read operations and
user-approved wallet transactions plus bounded local-signer operations in
developer mode. Morph-specific capabilities include an explicitly selected local
Hardhat build/deploy workflow. WalletConnect keeps keys and signatures inside
Bitget Wallet. Developer mode uses a separate local signer whose key is entered
only in the Windows setup window and protected with DPAPI. The Hardhat path is
separate and requires a host-configured secret provider. No key is entered into
this repository or chat.

## Install the skill

```bash
npx --yes github:Lappo-Bitget/bitget-skills-hub
```

Use the installed skill with any agent that supports Agent Skills. It can
prepare, compile, test, and review deployments on six supported EVM networks.
When asked to create a contract, it gathers the behavior in natural language,
generates Solidity, compiles/tests it, presents a deployment plan, and waits
for one conversation confirmation before local signing. On the first
deployment it initializes the current project automatically. Restart the agent
after installation.

The WalletConnect MCP server source is included in this repository. One
WalletConnect approval requests all six supported EVM networks, so switching
between them does not require a second wallet connection. The one-step
installer copies the skill and server, installs the server's locked
dependencies, then registers `bitget-agentic-wallet` in detected local clients.
It handles Codex, Claude Code, Claude Desktop, Cursor, Windsurf, Gemini CLI,
and Cline when their local configuration directories are present. Restart the
client after installation, then ask it to connect Bitget Wallet. The client
loads `connect_wallet` from the registered MCP server and displays its returned
QR image. The bridge also saves the current QR as `walletconnect-qr.png` beside
the server and returns its absolute path as a client-rendering fallback. Codex
opens that saved PNG in the right panel when the local file viewer is available.
Use
`--agent=codex`, `--agent=claude-code`, or another supported name
to target one client explicitly.

This installs a local stdio MCP process. It works with clients that support
local MCP servers and Agent Skills. A hosted agent that cannot launch local MCP
processes must provide its own MCP hosting mechanism before it can call the
wallet tools.

The original skill-only command remains available for hosts that manage MCP
servers themselves:

```bash
npx skills add Lappo-Bitget/bitget-skills-hub --skill bitget-agentic-wallet -g -y
```

## Bitget Wallet official EVM Swap API

The local bridge exposes `swap_quote`, `swap_approve`, and `swap_execute` for
the official Bitget Wallet Swap API on the active supported EVM network. The bridge calls the shared proxy at
`https://morph-agent-id.pages.dev/api/swap-quote`, so users installing this
repository do not need their own BGW API credentials. The owner configures the
shared API credentials once as Cloudflare Pages Secrets on the `morph-agent-id`
project:

```text
BGW_API_KEY=your_api_key
BGW_API_SECRET=your_api_secret
```

From the repository's `deployment/morph-agent-id` directory, run these commands in a
local terminal. Wrangler prompts for each value; enter it directly at the
terminal prompt. Do not paste it into chat, commit it, or put it in the skill
files:

```powershell
npx wrangler pages secret put BGW_API_KEY --project-name morph-agent-id
npx wrangler pages secret put BGW_API_SECRET --project-name morph-agent-id
```

If either secret is missing, the proxy returns a configuration error and
`swap_quote` stops. The quote is one-use and expires. In lightweight mode,
ERC-20 approval and Swap are separate wallet confirmations. Developer mode uses
the separate DPAPI-backed local signer path described below.

For repeated swaps, developer mode asks two independent setup questions. It
asks whether to enable NoGas mode, then separately collects a seven-day
cumulative authorization cap in USDC, defaulting to 5000 USDC. It collects the
cap even when NoGas is disabled. The local DPAPI-backed signer enforces the
same seven-day authorization window and cumulative USDC-equivalent cap across
supported networks and token pairs. In developer mode it signs and broadcasts
standard or NoGas swaps without a Bitget Wallet approval popup. The local
private key remains protected by Windows DPAPI at rest. The authorization
ledger stores only the wallet address, mode, window, cap, and spend counters.

## Network proxy

The installer and bridge detect a configured Windows system HTTP proxy automatically and use it for WalletConnect's WebSocket relay. This keeps the MCP bridge aligned with the proxy used by the desktop wallet and browser.

On restricted networks, set `WALLETCONNECT_PROXY` to an HTTP(S) proxy URL or pass `--proxy=http://127.0.0.1:7890` to the installer. `HTTPS_PROXY`, `HTTP_PROXY`, and `ALL_PROXY` are also supported. Explicit environment variables and the `--proxy` option take precedence over the system setting.

The bridge validates the proxy scheme before starting. It routes only
WalletConnect WebSocket traffic through the proxy and keeps chain RPC requests
on their configured endpoints. After changing the proxy or MCP configuration,
restart the client so it launches a fresh bridge process.

## GitHub automatic sync

This checkout uses the tracked `.githooks/post-commit` hook. After each local
commit on a named branch, it pushes that branch to the `origin` remote. A
network failure leaves the commit local and prints a retry command. The hook
does not add or commit files automatically. To enable the same hook after
cloning this repository, run:

```powershell
git config core.hooksPath .githooks
```

## Security

The bridge never accepts wallet keys in chat, command-line arguments, or
plaintext environment variables. Developer-wallet keys are entered in the
local Windows setup window and protected at rest with DPAPI. Lightweight
WalletConnect transactions remain reviewed and signed in Bitget Wallet.
Hardhat deployment is available only when the host supplies
`MORPH_DEPLOYER_PRIVATE_KEY` through a trusted secret provider. The value is
never printed, persisted, or committed. See
`skills/bitget-agentic-wallet/references/hardhat-morph.md`.
