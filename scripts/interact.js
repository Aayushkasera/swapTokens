const { ethers, network } = require("hardhat");

const AMOY_CONTRACT = "0x71111FEcADF2C8AfFD0DBAf170D3e4CD5f6F74C7";

// ─── Helpers ───────────────────────────────────────────────────────────────

function fmt(val) {
  return ethers.formatUnits(val, 18);
}

function parse(val) {
  return ethers.parseUnits(String(val), 18);
}

async function printReserves(pool, label) {
  const [rA, rB] = await pool.getReserves();
  const k = rA * rB;
  console.log(`\n[${label}]`);
  console.log(`  Reserve A : ${fmt(rA)}`);
  console.log(`  Reserve B : ${fmt(rB)}`);
  console.log(`  k (A × B) : ${fmt(k)}`);
}

// ─── Main ──────────────────────────────────────────────────────────────────

async function main() {
  const [signer] = await ethers.getSigners();
  const isLocal = network.name === "hardhat" || network.name === "localhost";

  console.log("Network :", network.name);
  console.log("Wallet  :", signer.address);

  let pool;

  // ── Resolve contract ──────────────────────────────────────────────────────
  if (isLocal) {
    console.log("\nLocal network — deploying a fresh TokenSwap contract...");
    const TokenSwap = await ethers.getContractFactory("TokenSwap");
    pool = await TokenSwap.deploy();
    await pool.waitForDeployment();
    console.log("Deployed to:", await pool.getAddress());
  } else {
    console.log("Contract :", AMOY_CONTRACT);
    pool = await ethers.getContractAt("TokenSwap", AMOY_CONTRACT, signer);
  }

  // ── 1. Initialize ─────────────────────────────────────────────────────────
  console.log("\n──────────────────────────────────────────");
  console.log("STEP 1 — Initialize pool");
  console.log("──────────────────────────────────────────");

  let alreadyInit = false;
  try {
    const [rA] = await pool.getReserves();
    alreadyInit = rA > 0n;
  } catch (_) {}

  if (!alreadyInit) {
    console.log("\n  Initializing with 1000 Token A / 2000 Token B...");
    const tx = await pool.initialize(parse(1000), parse(2000));
    await tx.wait();
    console.log("  Tx:", tx.hash);
  } else {
    console.log("\n  Pool already initialized — skipping.");
  }

  await printReserves(pool, "Initial State");

  // ── 2. Preview swaps (read-only, no gas) ──────────────────────────────────
  console.log("\n──────────────────────────────────────────");
  console.log("STEP 2 — Preview swaps (view calls, no gas)");
  console.log("──────────────────────────────────────────");

  const previewAmounts = [1, 10, 100, 500];

  console.log("\n  Swap A → B:");
  for (const amount of previewAmounts) {
    const out = await pool.getAmountOutAForB(parse(amount));
    console.log(`    Send ${String(amount).padStart(4)} Token A  →  receive ${fmt(out).padEnd(22)} Token B`);
  }

  console.log("\n  Swap B → A:");
  for (const amount of previewAmounts) {
    const out = await pool.getAmountOutBForA(parse(amount));
    console.log(`    Send ${String(amount).padStart(4)} Token B  →  receive ${fmt(out).padEnd(22)} Token A`);
  }

  // ── 3. Swap A → B ─────────────────────────────────────────────────────────
  console.log("\n──────────────────────────────────────────");
  console.log("STEP 3 — Execute swapAForB(100 Token A)");
  console.log("──────────────────────────────────────────");

  const swapAIn = parse(100);
  const previewAtoB = await pool.getAmountOutAForB(swapAIn);
  console.log(`\n  Expected output : ${fmt(previewAtoB)} Token B`);

  const tx1 = await pool.swapAForB(swapAIn);
  const receipt1 = await tx1.wait();

  const event1 = receipt1.logs
    .map((log) => { try { return pool.interface.parseLog(log); } catch { return null; } })
    .find((e) => e?.name === "SwapAForB");

  console.log(`  Tx hash         : ${tx1.hash}`);
  console.log(`  Actual output   : ${fmt(event1.args.amountOut)} Token B`);

  await printReserves(pool, "After swapAForB(100)");

  // ── 4. Swap B → A ─────────────────────────────────────────────────────────
  console.log("\n──────────────────────────────────────────");
  console.log("STEP 4 — Execute swapBForA(200 Token B)");
  console.log("──────────────────────────────────────────");

  const swapBIn = parse(200);
  const previewBtoA = await pool.getAmountOutBForA(swapBIn);
  console.log(`\n  Expected output : ${fmt(previewBtoA)} Token A`);

  const tx2 = await pool.swapBForA(swapBIn);
  const receipt2 = await tx2.wait();

  const event2 = receipt2.logs
    .map((log) => { try { return pool.interface.parseLog(log); } catch { return null; } })
    .find((e) => e?.name === "SwapBForA");

  console.log(`  Tx hash         : ${tx2.hash}`);
  console.log(`  Actual output   : ${fmt(event2.args.amountOut)} Token A`);

  await printReserves(pool, "After swapBForA(200)");

  // ── 5. Verify k invariant ─────────────────────────────────────────────────
  console.log("\n──────────────────────────────────────────");
  console.log("STEP 5 — Verify constant product invariant");
  console.log("──────────────────────────────────────────");

  const [rA, rB] = await pool.getReserves();
  const kNow = rA * rB;
  const kInit = parse(1000) * parse(2000);

  console.log(`\n  k at initialize : ${fmt(kInit)}`);
  console.log(`  k now           : ${fmt(kNow)}`);
  console.log(`  k grew by       : ${fmt(kNow - kInit)} (integer rounding surplus)`);
  console.log(`  Invariant holds : ${kNow >= kInit ? "YES ✓" : "NO ✗"}`);

  // ── 6. Edge case: zero input ──────────────────────────────────────────────
  console.log("\n──────────────────────────────────────────");
  console.log("STEP 6 — Edge case: zero input (expect revert)");
  console.log("──────────────────────────────────────────");

  try {
    await pool.swapAForB.staticCall(0n);
    console.log("\n  ERROR: should have reverted!");
  } catch (err) {
    console.log(`\n  swapAForB(0) reverted as expected`);
    console.log(`  Reason: ${err.reason ?? err.shortMessage ?? err.message}`);
  }

  // ── 7. Edge case: dust input ──────────────────────────────────────────────
  console.log("\n──────────────────────────────────────────");
  console.log("STEP 7 — Edge case: dust input (expect revert)");
  console.log("──────────────────────────────────────────");

  try {
    // 1 wei against large reserves rounds amountOut to 0
    await pool.swapAForB.staticCall(1n);
    console.log("\n  Did not revert (pool reserves too small for this to trigger)");
  } catch (err) {
    console.log(`\n  swapAForB(1 wei) reverted as expected`);
    console.log(`  Reason: ${err.reason ?? err.shortMessage ?? err.message}`);
  }

  console.log("\n══════════════════════════════════════════");
  console.log(" All steps completed.");
  console.log("══════════════════════════════════════════\n");
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
