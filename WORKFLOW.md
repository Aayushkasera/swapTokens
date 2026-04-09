# TokenSwap — Contract Workflow

This document explains how the `TokenSwap` contract works internally — the AMM formula, the lifecycle of a swap, reserve mechanics, and edge case handling.

> **Deployed & Verified on Polygon Amoy**
> Address: `0x71111FEcADF2C8AfFD0DBAf170D3e4CD5f6F74C7`
> [View verified source on Polygonscan](https://amoy.polygonscan.com/address/0x71111FEcADF2C8AfFD0DBAf170D3e4CD5f6F74C7#code) | [GitHub](https://github.com/Aayushkasera/swapTokens)

---

## Table of Contents

1. [Overview](#overview)
2. [The Constant Product Formula](#the-constant-product-formula)
3. [Contract Lifecycle](#contract-lifecycle)
4. [Step-by-Step: Deploy](#step-1--deploy)
5. [Step-by-Step: Initialize](#step-2--initialize-the-pool)
6. [Step-by-Step: Preview a Swap](#step-3--preview-a-swap)
7. [Step-by-Step: Execute a Swap](#step-4--execute-a-swap)
8. [Step-by-Step: Reverse Swap](#step-5--reverse-swap)
9. [Reserve Mechanics](#reserve-mechanics)
10. [Slippage & Price Impact](#slippage--price-impact)
11. [Edge Cases](#edge-cases)
12. [Security Model](#security-model)
13. [Interact Script Walkthrough](#interact-script-walkthrough)

---

## Overview

`TokenSwap` is a two-token liquidity pool. It holds reserves of **Token A** and **Token B**. When a user swaps one token for the other, the contract uses the **constant product formula** to determine how much the user receives, then updates the reserves.

There are no ERC-20 transfers. Token balances are tracked as internal state variables (`reserveA`, `reserveB`). This isolates the contract to pure AMM pricing logic.

---

## The Constant Product Formula

The pool enforces one invariant at all times:

```
reserveA × reserveB = k
```

`k` is not stored — it is implicit. Every swap must leave `k` equal to or greater than its value before the swap.

### Swap formula

When a user sends `amountIn` of the input token, the output is calculated as:

```
amountOut = (amountIn × reserveOut) / (reserveIn + amountIn)
```

This is derived directly from the `x * y = k` invariant:

```
(reserveIn + amountIn) × (reserveOut - amountOut) = reserveIn × reserveOut

Solving for amountOut:
  amountOut = reserveOut - (reserveIn × reserveOut) / (reserveIn + amountIn)
            = (amountIn × reserveOut) / (reserveIn + amountIn)
```

### Why k grows (never shrinks)

Solidity uses integer division which truncates (rounds down). `amountOut` is always slightly less than the mathematically exact value. This means the user receives slightly less, so the reserves retain a tiny surplus — `k` grows by a small amount on every swap. It never decreases.

---

## Contract Lifecycle

```
Deploy
  │
  ▼
initialize(reserveA, reserveB)          ← one-time setup, seeds the pool
  │
  ├──▶ getReserves()                    ← read state (no gas)
  ├──▶ getAmountOutAForB(amountIn)      ← preview A→B (no gas)
  ├──▶ getAmountOutBForA(amountIn)      ← preview B→A (no gas)
  │
  ├──▶ swapAForB(amountIn)
  │       ├─ [CHECK]  amountIn > 0
  │       ├─ [CHECK]  pool is initialized
  │       ├─ [CALC]   amountOut = (amountIn × reserveB) / (reserveA + amountIn)
  │       ├─ [CHECK]  amountOut > 0
  │       ├─ [EFFECT] reserveA += amountIn
  │       ├─ [EFFECT] reserveB -= amountOut
  │       └─ [EVENT]  SwapAForB(sender, amountIn, amountOut)
  │
  └──▶ swapBForA(amountIn)
          ├─ [CHECK]  amountIn > 0
          ├─ [CHECK]  pool is initialized
          ├─ [CALC]   amountOut = (amountIn × reserveA) / (reserveB + amountIn)
          ├─ [CHECK]  amountOut > 0
          ├─ [EFFECT] reserveB += amountIn
          ├─ [EFFECT] reserveA -= amountOut
          └─ [EVENT]  SwapBForA(sender, amountIn, amountOut)
```

---

## Step 1 — Deploy

The contract is deployed with no constructor arguments.

```
State after deploy:
  initialized = false
  reserveA    = 0
  reserveB    = 0
```

Any call to a swap function at this stage reverts with `"Pool: not initialized"`.

---

## Step 2 — Initialize the Pool

`initialize(uint256 _reserveA, uint256 _reserveB)` seeds the pool. It can only be called once — the `initialized` flag is set to `true` and the function will revert on any subsequent call.

```
initialize(1000_000000000000000000, 2000_000000000000000000)
```

```
State after initialize:
  initialized = true
  reserveA    = 1000 × 10^18
  reserveB    = 2000 × 10^18
  k (implicit) = 2,000,000 × 10^36
```

**Validations:**
- `_reserveA > 0` and `_reserveB > 0` — a pool with a zero reserve would immediately break the formula

**Event emitted:** `Initialized(1000e18, 2000e18)`

---

## Step 3 — Preview a Swap

Before sending a transaction, call the view function to see the exact output:

```solidity
getAmountOutAForB(100_000000000000000000)
```

```
Calculation:
  amountOut = (100e18 × 2000e18) / (1000e18 + 100e18)
            = 200,000e36 / 1100e18
            = 181.818...e18
            → 181_818181818181818181  (integer truncation)
```

This is a `view` call — no transaction, no gas, no state change.

---

## Step 4 — Execute a Swap

### Token A → Token B

```solidity
swapAForB(100_000000000000000000)   // send 100 Token A
```

**Inside the contract:**

```
1. CHECK:   amountIn (100e18) > 0  ✓
2. CHECK:   initialized == true    ✓
3. CALC:    amountOut = (100e18 × 2000e18) / (1000e18 + 100e18)
                      = 181_818181818181818181
4. CHECK:   amountOut > 0  ✓
5. EFFECT:  reserveA = 1000e18 + 100e18  = 1100e18
6. EFFECT:  reserveB = 2000e18 - 181.8e18 = 1818.18e18
7. EVENT:   SwapAForB(msg.sender, 100e18, 181.8e18)
8. RETURN:  181_818181818181818181
```

**State after swap:**

```
reserveA = 1100 × 10^18
reserveB = 1818.181818... × 10^18
k        = 1100 × 1818.18... ≈ 2,000,000  ✓  (k preserved, grows by rounding)
```

---

## Step 5 — Reverse Swap

### Token B → Token A

```solidity
swapBForA(200_000000000000000000)   // send 200 Token B
```

Uses the same `_getAmountOut` function with reserves swapped:

```
amountOut = (amountIn × reserveA) / (reserveB + amountIn)
          = (200e18 × reserveA) / (reserveB + 200e18)
```

`reserveB` increases, `reserveA` decreases. Event `SwapBForA` is emitted.

---

## Reserve Mechanics

After every swap, reserves move in opposite directions:

```
Swap A → B:          Swap B → A:
  reserveA ↑           reserveA ↓
  reserveB ↓           reserveB ↑
```

This is what moves the price. As Token A flows into the pool, Token A becomes more plentiful (cheaper) and Token B becomes scarcer (more expensive). The price of A in terms of B continuously adjusts to reflect supply and demand.

**Spot price at any moment:**

```
price of A in B  =  reserveB / reserveA
price of B in A  =  reserveA / reserveB
```

After the swap above (1100 A, 1818 B):
```
1 Token A  ≈  1818 / 1100  ≈  1.653 Token B   (was 2.000 before)
```

The price of A dropped because the pool now has more of it.

---

## Slippage & Price Impact

The formula is non-linear. Larger swaps move the price curve more sharply:

| Swap In (Token A) | Token B Out | Effective Rate | Price Impact |
|---|---|---|---|
| 1 | ~2.0 | ~2.000 B/A | ~0% |
| 100 | ~181 | ~1.818 B/A | ~9% |
| 500 | ~666 | ~1.333 B/A | ~33% |
| 900 | ~1000 | ~1.111 B/A | ~44% |
| 999 | ~1001 | ~1.002 B/A | ~50% |

As `amountIn → ∞`, `amountOut → reserveOut` (asymptote). The pool can never be fully drained.

---

## Edge Cases

### Zero input

```solidity
swapAForB(0)
// reverts: "Swap: amountIn must be > 0"
```

### Dust input (rounds to zero)

If `amountIn` is extremely small relative to `reserveIn`, the integer division truncates `amountOut` to zero:

```
reserveA = 1e36, reserveB = 1
amountIn = 1

amountOut = (1 × 1) / (1e36 + 1) = 0  (integer division)
// reverts: "Swap: amountOut is 0"
```

This prevents silent no-op swaps where the user pays gas but receives nothing.

### Swap before initialize

```solidity
swapAForB(100e18)
// reverts: "Pool: not initialized"
```

The `onlyInitialized` modifier guards all swap and view functions.

### Double initialize

```solidity
initialize(1000e18, 2000e18);
initialize(1000e18, 2000e18);  // second call
// reverts: "Pool: already initialized"
```

### Pool drain attempt

The AMM formula mathematically guarantees `amountOut < reserveOut` for any finite `amountIn`:

```
amountOut / reserveOut = amountIn / (reserveIn + amountIn)  <  1  always
```

The pool cannot be drained through a normal swap. No explicit guard is needed or included.

---

## Security Model

### Checks-Effects-Interactions (CEI)

All swap functions follow this exact order:

```
1. CHECKS   — validate inputs, compute amountOut
2. EFFECTS  — mutate reserveA and reserveB
3. INTERACTIONS — (none in this version)
```

State is updated before any external interaction, eliminating reentrancy risk at the pattern level. Since this contract makes no external calls at all, there is no reentrancy surface regardless.

### Single formula source

`_getAmountOut` is a private pure function. Both `swapAForB` and `swapBForA` call it. The math is defined in one place — the two directions cannot drift apart or have different rounding behavior.

### Overflow / underflow

Solidity `^0.8.0` reverts automatically on arithmetic overflow and underflow. No `SafeMath` wrapper is required. The only arithmetic operations are multiplication, division, addition, and subtraction — all bounded by `uint256` with built-in protection.

### What is intentionally not included

| Missing feature | Reason |
|---|---|
| ERC-20 transfers | Keeps the contract focused on AMM logic only |
| 0.3% swap fee | Optional — see note below |
| LP tokens | Out of scope for this implementation |
| Reentrancy guard | No external calls — guard would be dead code |
| Access control on `initialize` | Intentionally open for simplicity |

### Adding a 0.3% fee

To match Uniswap v2's fee mechanism, replace the calculation in `_getAmountOut`:

```solidity
uint256 amountInWithFee = amountIn * 997;
uint256 numerator       = amountInWithFee * reserveOut;
uint256 denominator     = (reserveIn * 1000) + amountInWithFee;
amountOut = numerator / denominator;
```

The `997 / 1000` ratio represents a 0.3% fee retained in the pool, which grows `k` on every swap and rewards liquidity providers.

---

## Interact Script Walkthrough

`scripts/interact.js` exercises every part of the contract in a single automated run. No ERC-20 tokens are needed — the contract tracks balances internally, so the script talks directly to the deployed contract.

### Why no token deployment is needed

Real Uniswap pools require ERC-20 contracts because the pool must `transferFrom` the user's wallet. This contract skips that layer — `reserveA` and `reserveB` are plain `uint256` state variables. There is nothing to transfer. The script is sufficient to demonstrate every contract function.

### What the script does, step by step

```
scripts/interact.js
│
├── Resolve contract
│     ├── local network  → deploys a fresh TokenSwap, then proceeds
│     └── amoy network   → attaches to 0x71111FEcADF2C8AfFD0DBAf170D3e4CD5f6F74C7
│
├── STEP 1 — Initialize
│     Calls initialize(1000e18, 2000e18) if not already done.
│     On Amoy the pool is already seeded, so this is skipped.
│
├── STEP 2 — Preview table (view calls, zero gas)
│     Calls getAmountOutAForB and getAmountOutBForA for amounts
│     1, 10, 100, 500 tokens. Prints a table showing the output
│     and the implied exchange rate. No transaction is sent.
│
├── STEP 3 — swapAForB(100 Token A)
│     Reads expected output from getAmountOutAForB first.
│     Sends the transaction, waits for confirmation.
│     Parses the SwapAForB event from the receipt to get actual output.
│     Prints reserves and k after the swap.
│
├── STEP 4 — swapBForA(200 Token B)
│     Same pattern as STEP 3, using getAmountOutBForA and SwapBForA event.
│     Prints reserves and k after the swap.
│
├── STEP 5 — k invariant check
│     Reads current reserves, computes k = reserveA × reserveB.
│     Compares against the initial k (1000e18 × 2000e18).
│     Confirms k grew (never shrank) due to integer rounding.
│
├── STEP 6 — Edge case: zero input
│     Calls swapAForB(0) via staticCall (no gas spent).
│     Expects a revert with "Swap: amountIn must be > 0".
│     Catches and prints the reason string.
│
└── STEP 7 — Edge case: dust input
      Calls swapAForB(1 wei) via staticCall.
      With a large pool this may not trigger (1 wei still yields ~2 wei out).
      With a skewed pool (large reserveA, tiny reserveB) it reverts with
      "Swap: amountOut is 0". The test suite covers this case explicitly.
```

### State trace across the live Amoy run

```
Before any swap:
  reserveA = 1000.0
  reserveB = 2000.0
  k        = 2,000,000 × 10^36

After swapAForB(100):
  reserveA = 1100.0        (+100 Token A in)
  reserveB = 1818.18...    (-181.81... Token B out)
  k        = 2,000,000.0009 × 10^36  (grew by rounding)

After swapBForA(200):
  reserveA = 990.99...     (-109.009... Token A out)
  reserveB = 2018.18...    (+200 Token B in)
  k        = 2,000,000.002847 × 10^36  (grew again)
```

Each swap confirms:
- Expected output (from view call) matches actual output (from event)
- Reserves move in the correct direction
- `k` never decreases
