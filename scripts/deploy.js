const { ethers } = require("hardhat");
const fs = require("fs");
const path = require("path");

/**
 * Deployment Script for OrderBook DEX
 *
 * Deploys:
 *  1. MockToken (TKN) — base asset
 *  2. OrderBookDEX  — settlement contract
 *
 * Then writes contract addresses + ABIs to:
 *  - frontend/src/utils/contracts.json
 *  - backend/src/contracts.json
 */
async function main() {
  const [deployer, engine] = await ethers.getSigners();
  console.log("\n🚀 Deploying DEX contracts...");
  console.log("Deployer:", deployer.address);

  // ── 1. Deploy MockToken ──────────────────────────────────────────────────
  const MockToken = await ethers.getContractFactory("MockToken");
  const token = await MockToken.deploy("TradeToken", "TKN", 1_000_000);
  await token.waitForDeployment();
  const tokenAddress = await token.getAddress();
  console.log("✅ MockToken (TKN) deployed at:", tokenAddress);

  // ── 2. Deploy OrderBookDEX ───────────────────────────────────────────────
  const DEX = await ethers.getContractFactory("OrderBookDEX");
  const dex = await DEX.deploy(tokenAddress);
  await dex.waitForDeployment();
  const dexAddress = await dex.getAddress();
  console.log("✅ OrderBookDEX deployed at:", dexAddress);

  // ── 3. Authorize engine signer (account[1]) ──────────────────────────────
  if (engine) {
    await dex.setEngine(engine.address, true);
    console.log("✅ Engine authorized:", engine.address);
  }

  // ── 4. Mint tokens to test accounts ──────────────────────────────────────
  const signers = await ethers.getSigners();
  const mintAmount = ethers.parseEther("100000"); // 100k TKN each
  for (let i = 0; i < Math.min(signers.length, 5); i++) {
    await token.mint(signers[i].address, mintAmount);
    console.log(`   Minted 100k TKN → ${signers[i].address}`);
  }

  // ── 5. Write deployment info ──────────────────────────────────────────────
  const tokenArtifact = await ethers.getContractFactory("MockToken");
  const dexArtifact = await ethers.getContractFactory("OrderBookDEX");

  // Read actual ABIs from artifacts
  const tokenAbi = JSON.parse(
    fs.readFileSync(
      path.join(__dirname, "../artifacts/contracts/MockToken.sol/MockToken.json")
    )
  ).abi;

  const dexAbi = JSON.parse(
    fs.readFileSync(
      path.join(__dirname, "../artifacts/contracts/OrderBookDEX.sol/OrderBookDEX.json")
    )
  ).abi;

  const deployment = {
    chainId: 31337,
    networkName: "localhost",
    token: { address: tokenAddress, abi: tokenAbi },
    dex: { address: dexAddress, abi: dexAbi },
    engineAddress: engine ? engine.address : deployer.address,
    enginePrivateKey: engine
      ? "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d" // hardhat account[1]
      : null,
    deployedAt: new Date().toISOString()
  };

  // Write to frontend
  const frontendPath = path.join(__dirname, "../frontend/src/utils/contracts.json");
  fs.mkdirSync(path.dirname(frontendPath), { recursive: true });
  fs.writeFileSync(frontendPath, JSON.stringify(deployment, null, 2));
  console.log("📝 Frontend contracts.json written");

  // Write to backend
  const backendPath = path.join(__dirname, "../backend/src/contracts.json");
  fs.mkdirSync(path.dirname(backendPath), { recursive: true });
  fs.writeFileSync(backendPath, JSON.stringify(deployment, null, 2));
  console.log("📝 Backend contracts.json written");

  console.log("\n✨ Deployment complete!\n");
  console.log("─────────────────────────────────────────");
  console.log("  Token (TKN):   ", tokenAddress);
  console.log("  DEX:           ", dexAddress);
  console.log("─────────────────────────────────────────");
  console.log("\nNext steps:");
  console.log("  cd backend && npm install && npm start");
  console.log("  cd frontend && npm install && npm start");
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
