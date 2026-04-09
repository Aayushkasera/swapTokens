const { expect } = require("chai");
const { ethers } = require("hardhat");

// Off-chain AMM formula for expected values
function getAmountOut(amountIn, reserveIn, reserveOut) {
  return (amountIn * reserveOut) / (reserveIn + amountIn);
}

describe("TokenSwap", function () {
  let pool;
  let owner, user;

  const RESERVE_A = ethers.parseUnits("1000", 18);
  const RESERVE_B = ethers.parseUnits("2000", 18);

  beforeEach(async function () {
    [owner, user] = await ethers.getSigners();
    const TokenSwap = await ethers.getContractFactory("TokenSwap");
    pool = await TokenSwap.deploy();
    await pool.waitForDeployment();
  });

  // ─── Initialization ───────────────────────────────────────────────────────

  describe("initialize()", function () {
    it("sets reserves correctly", async function () {
      await pool.initialize(RESERVE_A, RESERVE_B);
      const [rA, rB] = await pool.getReserves();
      expect(rA).to.equal(RESERVE_A);
      expect(rB).to.equal(RESERVE_B);
    });

    it("emits Initialized event", async function () {
      await expect(pool.initialize(RESERVE_A, RESERVE_B))
        .to.emit(pool, "Initialized")
        .withArgs(RESERVE_A, RESERVE_B);
    });

    it("reverts if already initialized", async function () {
      await pool.initialize(RESERVE_A, RESERVE_B);
      await expect(pool.initialize(RESERVE_A, RESERVE_B)).to.be.revertedWith(
        "Pool: already initialized"
      );
    });

    it("reverts if reserveA is 0", async function () {
      await expect(pool.initialize(0, RESERVE_B)).to.be.revertedWith(
        "Pool: reserves must be > 0"
      );
    });

    it("reverts if reserveB is 0", async function () {
      await expect(pool.initialize(RESERVE_A, 0)).to.be.revertedWith(
        "Pool: reserves must be > 0"
      );
    });
  });

  // ─── swapAForB ────────────────────────────────────────────────────────────

  describe("swapAForB()", function () {
    beforeEach(async function () {
      await pool.initialize(RESERVE_A, RESERVE_B);
    });

    it("returns correct amountOut using AMM formula", async function () {
      const amountIn = ethers.parseUnits("100", 18);
      const expected = getAmountOut(amountIn, RESERVE_A, RESERVE_B);
      const actual = await pool.getAmountOutAForB(amountIn);
      expect(actual).to.equal(expected);
    });

    it("updates reserves after swap", async function () {
      const amountIn = ethers.parseUnits("100", 18);
      const amountOut = await pool.getAmountOutAForB(amountIn);

      await pool.connect(user).swapAForB(amountIn);

      const [rA, rB] = await pool.getReserves();
      expect(rA).to.equal(RESERVE_A + amountIn);
      expect(rB).to.equal(RESERVE_B - amountOut);
    });

    it("emits SwapAForB event", async function () {
      const amountIn = ethers.parseUnits("100", 18);
      const amountOut = await pool.getAmountOutAForB(amountIn);

      await expect(pool.connect(user).swapAForB(amountIn))
        .to.emit(pool, "SwapAForB")
        .withArgs(user.address, amountIn, amountOut);
    });

    it("constant product k only grows due to integer rounding", async function () {
      const [rA0, rB0] = await pool.getReserves();
      const k0 = rA0 * rB0;

      await pool.swapAForB(ethers.parseUnits("50", 18));

      const [rA1, rB1] = await pool.getReserves();
      expect(rA1 * rB1).to.be.greaterThanOrEqual(k0);
    });

    it("reverts on zero input", async function () {
      await expect(pool.swapAForB(0)).to.be.revertedWith(
        "Swap: amountIn must be > 0"
      );
    });

    it("reverts if pool not initialized", async function () {
      const fresh = await (
        await ethers.getContractFactory("TokenSwap")
      ).deploy();
      await expect(
        fresh.swapAForB(ethers.parseUnits("1", 18))
      ).to.be.revertedWith("Pool: not initialized");
    });

    it("multiple sequential swaps maintain invariant", async function () {
      const [rA0, rB0] = await pool.getReserves();
      const k0 = rA0 * rB0;

      for (const amt of [
        ethers.parseUnits("10", 18),
        ethers.parseUnits("50", 18),
        ethers.parseUnits("200", 18),
      ]) {
        await pool.swapAForB(amt);
      }

      const [rA1, rB1] = await pool.getReserves();
      expect(rA1 * rB1).to.be.greaterThanOrEqual(k0);
    });
  });

  // ─── swapBForA ────────────────────────────────────────────────────────────

  describe("swapBForA()", function () {
    beforeEach(async function () {
      await pool.initialize(RESERVE_A, RESERVE_B);
    });

    it("returns correct amountOut using AMM formula", async function () {
      const amountIn = ethers.parseUnits("100", 18);
      const expected = getAmountOut(amountIn, RESERVE_B, RESERVE_A);
      const actual = await pool.getAmountOutBForA(amountIn);
      expect(actual).to.equal(expected);
    });

    it("updates reserves after swap", async function () {
      const amountIn = ethers.parseUnits("100", 18);
      const amountOut = await pool.getAmountOutBForA(amountIn);

      await pool.connect(user).swapBForA(amountIn);

      const [rA, rB] = await pool.getReserves();
      expect(rB).to.equal(RESERVE_B + amountIn);
      expect(rA).to.equal(RESERVE_A - amountOut);
    });

    it("emits SwapBForA event", async function () {
      const amountIn = ethers.parseUnits("100", 18);
      const amountOut = await pool.getAmountOutBForA(amountIn);

      await expect(pool.connect(user).swapBForA(amountIn))
        .to.emit(pool, "SwapBForA")
        .withArgs(user.address, amountIn, amountOut);
    });

    it("reverts on zero input", async function () {
      await expect(pool.swapBForA(0)).to.be.revertedWith(
        "Swap: amountIn must be > 0"
      );
    });

    it("reverts if pool not initialized", async function () {
      const fresh = await (
        await ethers.getContractFactory("TokenSwap")
      ).deploy();
      await expect(
        fresh.swapBForA(ethers.parseUnits("1", 18))
      ).to.be.revertedWith("Pool: not initialized");
    });
  });

  // ─── Price impact & edge cases ────────────────────────────────────────────

  describe("Price impact & edge cases", function () {
    beforeEach(async function () {
      await pool.initialize(RESERVE_A, RESERVE_B);
    });

    it("larger swaps have worse price (slippage increases)", async function () {
      const small = ethers.parseUnits("1", 18);
      const large = ethers.parseUnits("500", 18);

      const outSmall = await pool.getAmountOutAForB(small);
      const outLarge = await pool.getAmountOutAForB(large);

      // outSmall/small > outLarge/large  →  outSmall * large > outLarge * small
      expect(outSmall * large).to.be.greaterThan(outLarge * small);
    });

    it("reverts when amountIn is too small and rounds to zero output", async function () {
      // Deploy a skewed pool: 1e36 tokenA vs 1 wei tokenB.
      // Any amountIn small enough will have amountOut = 0 due to integer division.
      const skewed = await (await ethers.getContractFactory("TokenSwap")).deploy();
      await skewed.initialize(ethers.parseUnits("1000000000000000000", 18), 1n);
      await expect(skewed.swapAForB(1n)).to.be.revertedWith("Swap: amountOut is 0");
    });

    it("bidirectional round-trip leaves k >= initial k", async function () {
      const [rA0, rB0] = await pool.getReserves();
      const k0 = rA0 * rB0;

      const amtIn = ethers.parseUnits("100", 18);
      const bOut = await pool.getAmountOutAForB(amtIn);
      await pool.swapAForB(amtIn);
      await pool.swapBForA(bOut);

      const [rA1, rB1] = await pool.getReserves();
      expect(rA1 * rB1).to.be.greaterThanOrEqual(k0);
    });
  });

  // ─── View helpers ─────────────────────────────────────────────────────────

  describe("View helpers", function () {
    it("getAmountOutAForB reverts if not initialized", async function () {
      await expect(
        pool.getAmountOutAForB(ethers.parseUnits("1", 18))
      ).to.be.revertedWith("Pool: not initialized");
    });

    it("getAmountOutBForA reverts if not initialized", async function () {
      await expect(
        pool.getAmountOutBForA(ethers.parseUnits("1", 18))
      ).to.be.revertedWith("Pool: not initialized");
    });

    it("getReserves returns correct values after init", async function () {
      await pool.initialize(RESERVE_A, RESERVE_B);
      const [rA, rB] = await pool.getReserves();
      expect(rA).to.equal(RESERVE_A);
      expect(rB).to.equal(RESERVE_B);
    });
  });
});
