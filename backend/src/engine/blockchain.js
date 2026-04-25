const { ethers } = require("ethers");
const path = require("path");
const fs = require("fs");

/**
 * Blockchain
 *
 * Handles all on-chain interactions for the matching engine:
 *  - Connects to local Hardhat node (or any EVM)
 *  - Signs transactions with engine private key
 *  - Calls OrderBookDEX.executeTrade() on matched orders
 *  - Listens for on-chain events and broadcasts via Socket.IO
 */
class Blockchain {
  constructor() {
    this.provider  = null;
    this.signer    = null;
    this.dex       = null;
    this.token     = null;
    this.io        = null;
    this.contracts = null;
    this.initialized = false;
  }

  setIO(io) {
    this.io = io;
  }

  async initialize() {
    try {
      const contractsPath = path.join(__dirname, "../contracts.json");
      if (!fs.existsSync(contractsPath)) {
        console.warn("⚠️  contracts.json not found. Run `npx hardhat run scripts/deploy.js` first.");
        console.warn("   Blockchain settlement will be skipped until contracts are deployed.");
        return;
      }

      this.contracts = JSON.parse(fs.readFileSync(contractsPath, "utf-8"));

      const rpcUrl = process.env.RPC_URL || "http://127.0.0.1:8545";
      this.provider = new ethers.JsonRpcProvider(rpcUrl);

      // Verify connection
      const network = await this.provider.getNetwork();
      console.log(`🔗 Connected to chain: ${network.name} (chainId: ${network.chainId})`);

      // Engine signer — account[1] from Hardhat by default
      const privateKey = process.env.ENGINE_PRIVATE_KEY || this.contracts.enginePrivateKey;
      if (!privateKey) {
        console.warn("⚠️  ENGINE_PRIVATE_KEY not set. Using deployer account.");
        return;
      }

      this.signer = new ethers.Wallet(privateKey, this.provider);
      console.log(`🔑 Engine signer: ${this.signer.address}`);

      // Connect contracts
      this.dex = new ethers.Contract(
        this.contracts.dex.address,
        this.contracts.dex.abi,
        this.signer
      );
      this.token = new ethers.Contract(
        this.contracts.token.address,
        this.contracts.token.abi,
        this.provider
      );

      this.initialized = true;
      console.log(`✅ Blockchain layer initialized`);
      console.log(`   DEX:   ${this.contracts.dex.address}`);
      console.log(`   Token: ${this.contracts.token.address}`);

      // Listen for on-chain events
      this._subscribeToEvents();

    } catch (err) {
      console.error("❌ Blockchain init error:", err.message);
      console.warn("   Settlement calls will be no-ops until blockchain is running.");
    }
  }

  /**
   * Execute trade on-chain.
   * Called by the matching engine after a match is found.
   *
   * @param {Object} trade - { buyer, seller, buyOrderId, sellOrderId, price, quantity }
   * @returns {string|null} transaction hash or null if not initialized
   */
  async executeTrade(trade) {
    if (!this.initialized || !this.dex) {
      console.warn("⚠️  Blockchain not initialized — skipping on-chain settlement");
      return null;
    }

    try {
      // Convert IDs to bytes32
      const buyOrderId  = ethers.encodeBytes32String(trade.buyOrderId.slice(0, 31));
      const sellOrderId = ethers.encodeBytes32String(trade.sellOrderId.slice(0, 31));

      // Convert price and amount to 18-decimal wei values
      const priceWei  = ethers.parseEther(trade.price.toString());
      const amountWei = ethers.parseEther(trade.quantity.toString());

      console.log(`📡 Calling executeTrade on-chain...`);
      console.log(`   Buyer:  ${trade.buyer}`);
      console.log(`   Seller: ${trade.seller}`);
      console.log(`   Price:  ${trade.price} ETH/TKN`);
      console.log(`   Amount: ${trade.quantity} TKN`);

      const tx = await this.dex.executeTrade(
        trade.buyer,
        trade.seller,
        buyOrderId,
        sellOrderId,
        priceWei,
        amountWei,
        { gasLimit: 300_000 }
      );

      const receipt = await tx.wait();
      console.log(`✅ Trade settled in block ${receipt.blockNumber} | tx: ${tx.hash}`);
      return tx.hash;

    } catch (err) {
      // Common cause: insufficient balance in contract (user didn't deposit)
      console.error(`❌ executeTrade failed: ${err.message}`);
      throw err;
    }
  }

  /**
   * Subscribe to DEX contract events and broadcast to frontend
   */
  _subscribeToEvents() {
    if (!this.dex) return;

    this.dex.on("TradeExecuted", (
      buyOrderId, sellOrderId, buyer, seller,
      price, amount, quoteAmount, buyerFee, sellerFee, timestamp, event
    ) => {
      const tradeEvent = {
        type: "TradeExecuted",
        buyOrderId,
        sellOrderId,
        buyer,
        seller,
        price:       ethers.formatEther(price),
        amount:      ethers.formatEther(amount),
        quoteAmount: ethers.formatEther(quoteAmount),
        buyerFee:    ethers.formatEther(buyerFee),
        sellerFee:   ethers.formatEther(sellerFee),
        timestamp:   Number(timestamp),
        txHash:      event.log.transactionHash,
        blockNumber: event.log.blockNumber,
      };
      if (this.io) this.io.emit("chain:tradeExecuted", tradeEvent);
    });

    this.dex.on("Deposit", (user, asset, amount, event) => {
      if (this.io) {
        this.io.emit("chain:deposit", {
          user,
          asset: Number(asset),
          amount: ethers.formatEther(amount),
          txHash: event.log.transactionHash,
        });
      }
    });

    this.dex.on("Withdraw", (user, asset, amount, event) => {
      if (this.io) {
        this.io.emit("chain:withdraw", {
          user,
          asset: Number(asset),
          amount: ethers.formatEther(amount),
          txHash: event.log.transactionHash,
        });
      }
    });

    console.log("👂 Listening for on-chain events...");
  }

  /**
   * Get on-chain balances for a user
   */
  async getBalances(address) {
    if (!this.initialized || !this.dex) return { base: "0", quote: "0" };
    try {
      const [base, quote] = await this.dex.getBalances(address);
      return {
        base:  ethers.formatEther(base),
        quote: ethers.formatEther(quote),
      };
    } catch {
      return { base: "0", quote: "0" };
    }
  }

  getContractAddresses() {
    if (!this.contracts) return null;
    return {
      dex:   this.contracts.dex.address,
      token: this.contracts.token.address,
    };
  }
}

const blockchain = new Blockchain();
module.exports = { blockchain };
