const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("OrderBookDEX", function () {
  let token, dex, owner, buyer, seller, engine;

  beforeEach(async () => {
    [owner, buyer, seller, engine] = await ethers.getSigners();

    // Deploy token
    const MockToken = await ethers.getContractFactory("MockToken");
    token = await MockToken.deploy("TradeToken", "TKN", 1_000_000);
    await token.waitForDeployment();

    // Deploy DEX
    const DEX = await ethers.getContractFactory("OrderBookDEX");
    dex = await DEX.deploy(await token.getAddress());
    await dex.waitForDeployment();

    // Authorize engine
    await dex.setEngine(engine.address, true);

    // Mint and distribute tokens
    const mintAmt = ethers.parseEther("10000");
    await token.mint(buyer.address,  mintAmt);
    await token.mint(seller.address, mintAmt);
  });

  describe("Deposits", () => {
    it("should deposit base tokens", async () => {
      const amount = ethers.parseEther("100");
      await token.connect(seller).approve(await dex.getAddress(), amount);
      await dex.connect(seller).depositBase(amount);

      const [base] = await dex.getBalances(seller.address);
      expect(base).to.equal(amount);
    });

    it("should deposit ETH (quote)", async () => {
      const amount = ethers.parseEther("1");
      await dex.connect(buyer).depositQuote({ value: amount });

      const [, quote] = await dex.getBalances(buyer.address);
      expect(quote).to.equal(amount);
    });

    it("should emit Deposit event", async () => {
      const amount = ethers.parseEther("1");
      await expect(dex.connect(buyer).depositQuote({ value: amount }))
        .to.emit(dex, "Deposit")
        .withArgs(buyer.address, 1, amount);
    });
  });

  describe("Trade Execution", () => {
    beforeEach(async () => {
      // Seller deposits 100 TKN
      const tkn = ethers.parseEther("100");
      await token.connect(seller).approve(await dex.getAddress(), tkn);
      await dex.connect(seller).depositBase(tkn);

      // Buyer deposits 10 ETH
      const eth = ethers.parseEther("10");
      await dex.connect(buyer).depositQuote({ value: eth });
    });

    it("should execute trade and update balances", async () => {
      const price  = ethers.parseEther("0.1");  // 0.1 ETH per TKN
      const amount = ethers.parseEther("10");   // 10 TKN

      const buyId  = ethers.encodeBytes32String("buy-order-01234");
      const sellId = ethers.encodeBytes32String("sell-order-01234");

      await dex.connect(engine).executeTrade(
        buyer.address, seller.address,
        buyId, sellId,
        price, amount
      );

      // Buyer should have received ~10 TKN minus fee
      const [buyerBase] = await dex.getBalances(buyer.address);
      expect(buyerBase).to.be.gt(0n);

      // Seller should have received ~1 ETH minus fee
      const [, sellerQuote] = await dex.getBalances(seller.address);
      expect(sellerQuote).to.be.gt(0n);
    });

    it("should emit TradeExecuted event", async () => {
      const price  = ethers.parseEther("0.1");
      const amount = ethers.parseEther("10");
      const buyId  = ethers.encodeBytes32String("buy-order-01234");
      const sellId = ethers.encodeBytes32String("sell-order-01234");

      await expect(
        dex.connect(engine).executeTrade(buyer.address, seller.address, buyId, sellId, price, amount)
      ).to.emit(dex, "TradeExecuted");
    });

    it("should reject trade if buyer has insufficient quote", async () => {
      const price  = ethers.parseEther("100");  // 100 ETH per TKN — more than buyer has
      const amount = ethers.parseEther("10");
      const buyId  = ethers.encodeBytes32String("buy-order-01234");
      const sellId = ethers.encodeBytes32String("sell-order-01234");

      await expect(
        dex.connect(engine).executeTrade(buyer.address, seller.address, buyId, sellId, price, amount)
      ).to.be.revertedWith("Buyer: insufficient quote");
    });
  });

  describe("Withdrawals", () => {
    it("should withdraw base tokens", async () => {
      const amount = ethers.parseEther("50");
      await token.connect(seller).approve(await dex.getAddress(), amount);
      await dex.connect(seller).depositBase(amount);
      await dex.connect(seller).withdrawBase(amount);

      const [base] = await dex.getBalances(seller.address);
      expect(base).to.equal(0n);
    });
  });

  describe("Faucet", () => {
    it("should mint tokens from faucet", async () => {
      const balBefore = await token.balanceOf(buyer.address);
      await token.connect(buyer).faucet();
      const balAfter = await token.balanceOf(buyer.address);
      expect(balAfter - balBefore).to.equal(ethers.parseEther("10000"));
    });
  });
});
