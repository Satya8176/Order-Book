const { v4: uuidv4 } = require("uuid");
const { blockchain } = require("./blockchain");

/**
 * MatchingEngine
 *
 * In-memory order book with price-time priority matching.
 * Supports:
 *  - Limit orders (BUY / SELL)
 *  - Partial fills
 *  - Order cancellation
 *  - Fee calculation
 *  - Real-time Socket.IO broadcasts
 *
 * Buy side:  sorted descending by price (highest bid first)
 * Sell side: sorted ascending  by price (lowest ask first)
 *
 * Match condition: bestBid.price >= bestAsk.price
 */
class MatchingEngine {
  constructor() {
    this.buyOrders  = [];  // [{id, trader, price, quantity, filled, side, ts}]
    this.sellOrders = [];
    this.trades     = [];  // recent trade history (last 100)
    this.io         = null;
  }

  setIO(io) {
    this.io = io;
  }

  // ─── Order Management ──────────────────────────────────────────────────────

  /**
   * Place a new limit order. Returns the order object.
   */
  placeOrder({ trader, side, price, quantity }) {
    // Validate
    if (!trader || !["buy", "sell"].includes(side)) throw new Error("Invalid order params");
    const priceN = parseFloat(price);
    const qtyN   = parseFloat(quantity);
    if (isNaN(priceN) || priceN <= 0) throw new Error("Invalid price");
    if (isNaN(qtyN)   || qtyN   <= 0) throw new Error("Invalid quantity");

    const order = {
      id:        uuidv4(),
      trader:    trader.toLowerCase(),
      side,
      price:     priceN,
      quantity:  qtyN,
      filled:    0,
      remaining: qtyN,
      status:    "open",   // open | partial | filled | cancelled
      createdAt: Date.now(),
    };

    if (side === "buy") {
      this.buyOrders.push(order);
      this._sortBuys();
    } else {
      this.sellOrders.push(order);
      this._sortSells();
    }

    console.log(`📋 New ${side.toUpperCase()} order: ${qtyN} @ ${priceN} by ${trader.slice(0,8)}...`);

    // Attempt matching immediately after placement
    this._matchOrders();

    return order;
  }

  /**
   * Cancel an open order by ID and trader address.
   */
  cancelOrder(orderId, trader) {
    const cancel = (list) => {
      const idx = list.findIndex(
        (o) => o.id === orderId && o.trader === trader.toLowerCase()
      );
      if (idx === -1) return false;
      if (list[idx].status === "filled") throw new Error("Order already filled");
      list[idx].status = "cancelled";
      list.splice(idx, 1);
      return true;
    };

    const cancelled = cancel(this.buyOrders) || cancel(this.sellOrders);
    if (!cancelled) throw new Error("Order not found or not yours");

    this._broadcast("orderbook:update", this.getOrderBook());
    return { orderId, status: "cancelled" };
  }

  // ─── Matching Logic ────────────────────────────────────────────────────────

  /**
   * Core price-time priority matching loop.
   * Runs until no more matches are possible.
   */
  _matchOrders() {
    let matched = false;

    while (this.buyOrders.length > 0 && this.sellOrders.length > 0) {
      const bestBid = this.buyOrders[0];   // highest buy price
      const bestAsk = this.sellOrders[0];  // lowest sell price

      // No match possible
      if (bestBid.price < bestAsk.price) break;

      // Execution price: use the resting order's price (sell order was first)
      const execPrice = bestAsk.price;

      // Trade size = minimum of remaining quantities
      const tradeQty = Math.min(bestBid.remaining, bestAsk.remaining);

      console.log(
        `⚡ MATCH: ${tradeQty} @ ${execPrice} | ` +
        `Buyer: ${bestBid.trader.slice(0,8)} | Seller: ${bestAsk.trader.slice(0,8)}`
      );

      // Record trade
      const trade = {
        id:         uuidv4(),
        buyOrderId: bestBid.id,
        sellOrderId: bestAsk.id,
        buyer:      bestBid.trader,
        seller:     bestAsk.trader,
        price:      execPrice,
        quantity:   tradeQty,
        total:      execPrice * tradeQty,
        timestamp:  Date.now(),
      };

      // Update orders
      bestBid.filled    += tradeQty;
      bestBid.remaining -= tradeQty;
      bestAsk.filled    += tradeQty;
      bestAsk.remaining -= tradeQty;

      bestBid.status = bestBid.remaining === 0 ? "filled" : "partial";
      bestAsk.status = bestAsk.remaining === 0 ? "filled" : "partial";

      // Remove fully filled orders from book
      if (bestBid.remaining === 0) this.buyOrders.shift();
      if (bestAsk.remaining === 0) this.sellOrders.shift();

      // Store trade
      this.trades.unshift(trade);
      if (this.trades.length > 100) this.trades.pop();

      matched = true;

      // Broadcast trade event
      this._broadcast("trade:executed", trade);
      this._broadcast("orderbook:update", this.getOrderBook());

      // Settle on blockchain asynchronously (non-blocking)
      blockchain
        .executeTrade(trade)
        .then((txHash) => {
          if (txHash) {
            trade.txHash = txHash;
            this._broadcast("trade:settled", { ...trade, txHash });
            console.log(`✅ On-chain settlement: ${txHash}`);
          }
        })
        .catch((err) => {
          console.error("❌ On-chain settlement failed:", err.message);
          this._broadcast("trade:settlementFailed", {
            tradeId: trade.id,
            error: err.message
          });
        });
    }

    if (matched) {
      this._broadcast("orderbook:update", this.getOrderBook());
    }
  }

  // ─── Sorting ───────────────────────────────────────────────────────────────

  /** Buy orders: highest price first; same price → earliest timestamp first */
  _sortBuys() {
    this.buyOrders.sort((a, b) =>
      b.price !== a.price ? b.price - a.price : a.createdAt - b.createdAt
    );
  }

  /** Sell orders: lowest price first; same price → earliest timestamp first */
  _sortSells() {
    this.sellOrders.sort((a, b) =>
      a.price !== b.price ? a.price - b.price : a.createdAt - b.createdAt
    );
  }

  // ─── Queries ───────────────────────────────────────────────────────────────

  getOrderBook() {
    return {
      bids: this.buyOrders.map(this._publicOrder),
      asks: this.sellOrders.map(this._publicOrder),
      spread: this._spread(),
      timestamp: Date.now(),
    };
  }

  getRecentTrades(limit = 50) {
    return this.trades.slice(0, limit);
  }

  getOrdersByTrader(trader) {
    const addr = trader.toLowerCase();
    return {
      bids: this.buyOrders.filter((o) => o.trader === addr).map(this._publicOrder),
      asks: this.sellOrders.filter((o) => o.trader === addr).map(this._publicOrder),
    };
  }

  _publicOrder(o) {
    return {
      id:        o.id,
      trader:    o.trader,
      side:      o.side,
      price:     o.price,
      quantity:  o.quantity,
      filled:    o.filled,
      remaining: o.remaining,
      status:    o.status,
      total:     o.price * o.quantity,
      createdAt: o.createdAt,
    };
  }

  _spread() {
    if (this.buyOrders.length === 0 || this.sellOrders.length === 0) return null;
    return {
      bid: this.buyOrders[0].price,
      ask: this.sellOrders[0].price,
      spread: this.sellOrders[0].price - this.buyOrders[0].price,
    };
  }

  // ─── Broadcast ────────────────────────────────────────────────────────────

  _broadcast(event, data) {
    if (this.io) {
      this.io.emit(event, data);
    }
  }
}

// Singleton
const matchingEngine = new MatchingEngine();
module.exports = { matchingEngine };
