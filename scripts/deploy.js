const { ethers } = require("hardhat");

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying with:", deployer.address);

  const TokenSwap = await ethers.getContractFactory("TokenSwap");
  const pool = await TokenSwap.deploy();
  await pool.waitForDeployment();

  const address = await pool.getAddress();
  console.log("TokenSwap deployed to:", address);

  const reserveA = ethers.parseUnits("1000", 18);
  const reserveB = ethers.parseUnits("2000", 18);
  const tx = await pool.initialize(reserveA, reserveB);
  await tx.wait();
  console.log(
    "Pool initialized: reserveA =",
    ethers.formatUnits(reserveA, 18),
    "| reserveB =",
    ethers.formatUnits(reserveB, 18)
  );

  const [rA, rB] = await pool.getReserves();
  console.log(
    "On-chain reserves:",
    ethers.formatUnits(rA, 18),
    "/",
    ethers.formatUnits(rB, 18)
  );
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
