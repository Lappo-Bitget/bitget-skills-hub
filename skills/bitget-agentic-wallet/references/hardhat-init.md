# Initialize a Morph Hardhat project

Use this when the user wants a Hardhat project created or the pinned Morph
toolchain added to an existing project. The initializer scopes generated files
so it can coexist with other contracts and configurations:

- `morph.hardhat.config.cjs` (Morph, BSC, Arbitrum, Ethereum, Polygon, Base, and Morph Hoodi)
- `morph-hardhat-contracts/MorphHello.sol`
- `morph-hardhat-test/MorphHello.test.cjs`
- Hardhat artifacts/cache under separate `artifacts/morph-hardhat` and
  `cache/morph-hardhat` paths

## Automatic setup

Use an existing user project directory. For a new project, ask for a project
location only when no working directory is already available. The normal
developer workflow runs the initializer automatically through
`morph-hardhat-prepare.mjs`; a separate plan step is optional, not a required
approval gate. Direct setup:

```sh
node "<skill-folder>/scripts/init-hardhat-morph.mjs" \
  --project-dir "<user-project-directory>" --apply
```

This creates only Morph-scoped files and installs pinned dependencies without a
setup confirmation code. Before executing, inspect this checked-in script and
confirm its dependency sources and behavior are trusted. It targets the public
npm registry, disables npm lifecycle scripts, and never handles signing keys.
The user has authorized project setup as part of the requested developer-mode
workflow; reserve the single conversation confirmation for the actual
deployment plan.

## Optional read-only preview

```sh
node "<skill-folder>/scripts/init-hardhat-morph.mjs" \
  --project-dir "<user-project-directory>" --plan
```

Use this only when you need to inspect exactly what the initializer will do.
There is no plan code or additional confirmation step. The apply operation
rechecks the target directory and refuses package/lock conflicts. It never
replaces an existing `package.json`, lockfile, source, or config file. The
generated config and source/test files use Morph-scoped names and paths, so an
unrelated Hardhat project config is left alone.

If `package.json` is missing, the script creates a minimal private package
manifest. If `package-lock.json` already exists, it checks root dependency pins
and preserves it through npm's normal update. An orphaned lockfile or a stale
pin for one of the required packages is a conflict and causes an abort.

## Package installation and offline behavior

The installer pins the following development dependencies:

| Package | Version |
| --- | --- |
| `hardhat` | `2.30.0` |
| `ethers` | `6.17.0` |
| `@nomicfoundation/hardhat-ethers` | `3.1.0` |
| `@nomicfoundation/hardhat-chai-matchers` | `2.1.0` |
| `chai` | `4.5.0` |

Packages come from the public npm registry at `https://registry.npmjs.org/`.
Before changing project files, the script checks that npm exists and can reach
that registry. It runs `npm install --save-dev --save-exact --ignore-scripts`
with the pinned package versions, so third-party lifecycle scripts are not
executed. If offline, npm is unavailable, a package conflicts with the project,
or installation fails, the script prints a specific error and stops. It never
switches registries or uses a project/global Hardhat version outside the pins.

## Dependency audit snapshot

The pinned toolchain is isolated to the generated Hardhat project. Its packages
are installed with lifecycle scripts disabled, and the initializer verifies the
exact versions before writing project files. In the current npm audit snapshot,
the generated development tree reports 19 advisories, while
`npm audit --omit=dev --audit-level=high` reports zero production findings.
These findings belong to the Hardhat 2 development toolchain and are not loaded
by the wallet bridge runtime. Hardhat 3 removes most of this legacy chain but
requires a separate, verified ESM/config migration, so this workflow keeps the
tested Hardhat 2 pins and discloses the development-only audit boundary.

## Compile and test

Run these commands in the target project directory:

```sh
npx hardhat --config morph.hardhat.config.cjs compile
npx hardhat --config morph.hardhat.config.cjs test
```

The dedicated config routes only the generated sample contract and smoke test;
it does not alter `hardhat.config.*`, existing contracts, test folders, or
package scripts. RPCs can be overridden with `MORPH_RPC_URL`,
`BITGET_RPC_BSC`, `BITGET_RPC_ARBITRUM`, `BITGET_RPC_ETHEREUM`,
`BITGET_RPC_POLYGON`, `BITGET_RPC_BASE`, and `MORPH_HOODI_RPC_URL`. Network
configuration contains no signing keys. Use the local signer deployment tool
for any of the six supported EVM networks. Read
[hardhat-morph.md](hardhat-morph.md) only when using Morph's separate AltFee
deployment helper.
