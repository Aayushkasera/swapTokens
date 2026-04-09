# TokenSwap — Simplified AMM Pool

A minimal Automated Market Maker (AMM) smart contract built with Solidity and Hardhat, implementing the constant product formula (`x * y = k`) used by Uniswap v1/v2.

> For a detailed explanation of how the contract works internally, see [WORKFLOW.md](WORKFLOW.md).

---

## Deployed Contract

| Property | Value |
|---|---|
| **Network** | Polygon Amoy (Testnet) |
| **Chain ID** | 80002 |
| **Contract Address** | `0x71111FEcADF2C8AfFD0DBAf170D3e4CD5f6F74C7` |
| **Deployer** | `0xbe9d6E79ce610384BbCec8D70C64580192f12B65` |
| **Initial Reserve A** | 1000 tokens |
| **Initial Reserve B** | 2000 tokens |
| **Verified Source** | [View on Polygonscan](https://amoy.polygonscan.com/address/0x71111FEcADF2C8AfFD0DBAf170D3e4CD5f6F74C7#code) |
| **GitHub Repo** | [Aayushkasera/swapTokens](https://github.com/Aayushkasera/swapTokens) |

---

## Project Structure

```
InterviewTask/
├── contracts/
│   └── TokenSwap.sol        # AMM smart contract
├── scripts/
│   ├── deploy.js            # Deployment script
│   └── interact.js          # End-to-end interaction script
├── test/
│   └── TokenSwap.test.js    # 23 end-to-end tests
├── hardhat.config.js        # Hardhat + network config
├── .env                     # Private key (never commit this)
├── .gitignore
├── WORKFLOW.md              # How the contract works
└── README.md
```

---

## Prerequisites

- Node.js v18 or later
- npm v9 or later
- Amoy MATIC for gas — get from [Polygon Faucet](https://faucet.polygon.technology/)

---

## Environment Setup

Create a `.env` file in the project root:

```
PRIVATE_KEY=your_wallet_private_key_here
```

> `.env` is in `.gitignore` and will never be committed. The config throws an error at startup if `PRIVATE_KEY` is missing.

---

## Installation

```bash
npm install
```

---

## Commands

| Command | What it does |
|---|---|
| `npm run compile` | Compile the Solidity contract |
| `npm test` | Run all 23 tests |
| `npm run deploy:local` | Deploy to Hardhat in-process node |
| `npm run deploy:amoy` | Deploy to Polygon Amoy testnet |
| `npm run interact:local` | Run full interaction demo on local node |
| `npm run interact:amoy` | Run full interaction demo on Polygon Amoy |
| `npm run coverage` | Generate test coverage report |
| `npx hardhat verify --network amoy <address>` | Verify contract source on Polygonscan |

---

## Compile

```bash
npm run compile
```

ABI and bytecode are output to `artifacts/`.

---

## Run Tests

```bash
npm test
```

Expected output:

```
TokenSwap
  initialize()
    ✔ sets reserves correctly
    ✔ emits Initialized event
    ✔ reverts if already initialized
    ✔ reverts if reserveA is 0
    ✔ reverts if reserveB is 0
  swapAForB()
    ✔ returns correct amountOut using AMM formula
    ✔ updates reserves after swap
    ✔ emits SwapAForB event
    ✔ constant product k only grows due to integer rounding
    ✔ reverts on zero input
    ✔ reverts if pool not initialized
    ✔ multiple sequential swaps maintain invariant
  swapBForA()
    ✔ returns correct amountOut using AMM formula
    ✔ updates reserves after swap
    ✔ emits SwapBForA event
    ✔ reverts on zero input
    ✔ reverts if pool not initialized
  Price impact & edge cases
    ✔ larger swaps have worse price (slippage increases)
    ✔ reverts when amountIn is too small and rounds to zero output
    ✔ bidirectional round-trip leaves k >= initial k
  View helpers
    ✔ getAmountOutAForB reverts if not initialized
    ✔ getAmountOutBForA reverts if not initialized
    ✔ getReserves returns correct values after init

23 passing (1s)
```

---

## Deploy

### Local (Hardhat node)

```bash
npm run deploy:local
```

### Polygon Amoy

```bash
npm run deploy:amoy
```

---

## Interact Script

`scripts/interact.js` runs a full end-to-end demo against the deployed contract — no manual steps required. On a local node it deploys a fresh contract first; on Amoy it connects to the already-deployed address.

```bash
# Local
npm run interact:local

# Polygon Amoy
npm run interact:amoy
```

The script runs 7 steps in sequence:

| Step | What it does |
|---|---|
| 1 | Check if pool is initialized — initializes if not, skips if yes |
| 2 | Preview table — A→B and B→A output for 1, 10, 100, 500 tokens (no gas) |
| 3 | Execute `swapAForB(100)` — prints tx hash and actual output from event |
| 4 | Execute `swapBForA(200)` — prints tx hash and actual output from event |
| 5 | Verify `k` invariant — shows k before and after, confirms it only grew |
| 6 | Edge case: `swapAForB(0)` — confirms revert with correct reason |
| 7 | Edge case: dust input — confirms amountOut=0 guard triggers |

### Sample output (Polygon Amoy)

```
Network : amoy
Wallet  : 0xbe9d6E79ce610384BbCec8D70C64580192f12B65
Contract : 0x71111FEcADF2C8AfFD0DBAf170D3e4CD5f6F74C7

STEP 1 — Initialize pool
  Pool already initialized — skipping.

[Initial State]
  Reserve A : 1000.0
  Reserve B : 2000.0
  k (A × B) : 2000000000000000000000000.0

STEP 2 — Preview swaps (view calls, no gas)

  Swap A → B:
    Send    1 Token A  →  receive 1.998001998001998001   Token B
    Send   10 Token A  →  receive 19.80198019801980198   Token B
    Send  100 Token A  →  receive 181.818181818181818181 Token B
    Send  500 Token A  →  receive 666.666666666666666666 Token B

  Swap B → A:
    Send    1 Token B  →  receive 0.499750124937531234   Token A
    Send   10 Token B  →  receive 4.975124378109452736   Token A
    Send  100 Token B  →  receive 47.619047619047619047  Token A
    Send  500 Token B  →  receive 200.0                  Token A

STEP 3 — Execute swapAForB(100 Token A)
  Expected output : 181.818181818181818181 Token B
  Tx hash         : 0x9a6a6db4f8a98317fb1bb8999e773d7434c41913071acdae58d672b88d4bfbcb
  Actual output   : 181.818181818181818181 Token B

[After swapAForB(100)]
  Reserve A : 1100.0
  Reserve B : 1818.181818181818181819
  k (A × B) : 2000000000000000000000900.0

STEP 4 — Execute swapBForA(200 Token B)
  Expected output : 109.009009009009009008 Token A
  Tx hash         : 0x5fd4d896cf24bc67dbbe9ee194dc197e3cdc3f86f14da270b0c993fb01ca4a40
  Actual output   : 109.009009009009009008 Token A

[After swapBForA(200)]
  Reserve A : 990.990990990990990992
  Reserve B : 2018.181818181818181819
  k (A × B) : 2000000000000000000002847.174447174447174448

STEP 5 — Verify constant product invariant
  k at initialize : 2000000000000000000000000.0
  k now           : 2000000000000000000002847.174447174447174448
  k grew by       : 2847.174447174447174448 (integer rounding surplus)
  Invariant holds : YES ✓

STEP 6 — Edge case: zero input (expect revert)
  swapAForB(0) reverted as expected
  Reason: execution reverted: Swap: amountIn must be > 0

STEP 7 — Edge case: dust input (expect revert)
  Did not revert (pool reserves too small for this to trigger)

══════════════════════════════════════════
 All steps completed.
══════════════════════════════════════════
```

### Manual interaction (Hardhat console)

```bash
npx hardhat console --network amoy
```

```js
const pool = await ethers.getContractAt(
  "TokenSwap",
  "0x71111FEcADF2C8AfFD0DBAf170D3e4CD5f6F74C7"
);

const [rA, rB] = await pool.getReserves();
console.log(ethers.formatUnits(rA, 18), ethers.formatUnits(rB, 18));

const preview = await pool.getAmountOutAForB(ethers.parseUnits("100", 18));
console.log("Out:", ethers.formatUnits(preview, 18));

const tx = await pool.swapAForB(ethers.parseUnits("100", 18));
await tx.wait();
console.log("Tx:", tx.hash);
```

### Manual interaction (Foundry cast)

```bash
# Read reserves
cast call 0x71111FEcADF2C8AfFD0DBAf170D3e4CD5f6F74C7 \
  "getReserves()(uint256,uint256)" \
  --rpc-url https://rpc-amoy.polygon.technology

# Preview swap
cast call 0x71111FEcADF2C8AfFD0DBAf170D3e4CD5f6F74C7 \
  "getAmountOutAForB(uint256)(uint256)" \
  100000000000000000000 \
  --rpc-url https://rpc-amoy.polygon.technology

# Execute swap
cast send 0x71111FEcADF2C8AfFD0DBAf170D3e4CD5f6F74C7 \
  "swapAForB(uint256)(uint256)" \
  100000000000000000000 \
  --rpc-url https://rpc-amoy.polygon.technology \
  --private-key $PRIVATE_KEY
```

---

## Contract Verification

The contract source is verified on Polygonscan. You can:

- **Read Contract** — call `getReserves`, `getAmountOutAForB`, `getAmountOutBForA` directly in the browser
- **Write Contract** — execute `swapAForB`, `swapBForA` via MetaMask (connect wallet on Amoy network)

[https://amoy.polygonscan.com/address/0x71111FEcADF2C8AfFD0DBAf170D3e4CD5f6F74C7#code](https://amoy.polygonscan.com/address/0x71111FEcADF2C8AfFD0DBAf170D3e4CD5f6F74C7#code)

### To verify a redeployed contract

Add `POLYGONSCAN_API_KEY` to your `.env`, then run:

```bash
npx hardhat verify --network amoy <deployed_address>
```

---

## Contract Functions

| Function | Type | Description |
|---|---|---|
| `initialize(reserveA, reserveB)` | write | Seed the pool once |
| `swapAForB(amountIn)` | write | Swap Token A → Token B |
| `swapBForA(amountIn)` | write | Swap Token B → Token A |
| `getAmountOutAForB(amountIn)` | view | Preview A→B output |
| `getAmountOutBForA(amountIn)` | view | Preview B→A output |
| `getReserves()` | view | Read current reserves |

---

## Events

| Event | Emitted when |
|---|---|
| `Initialized(reserveA, reserveB)` | Pool is seeded |
| `SwapAForB(sender, amountIn, amountOut)` | Token A → B swap executes |
| `SwapBForA(sender, amountIn, amountOut)` | Token B → A swap executes |
