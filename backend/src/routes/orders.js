const express = require("express");
const router = express.Router();
const { matchingEngine } = require("../engine/matchingEngine");
const { blockchain } = require("../engine/blockchain");

/**
 * POST /api/orders
 * Place a new limit order
 *
 * Body: { trader, side, price, quantity }
 */
router.post("/", async (req, res) => {
  try {
    const { trader, side, price, quantity } = req.body;

    if (!trader) return res.status(400).json({ error: "trader address required" });
    if (!side)   return res.status(400).json({ error: "side (buy|sell) required" });
    if (!price)  return res.status(400).json({ error: "price required" });
    if (!quantity) return res.status(400).json({ error: "quantity required" });

    // Optionally verify on-chain balance before accepting order
    try {
      const balances = await blockchain.getBalances(trader);
      const priceN = parseFloat(price);
      const qtyN   = parseFloat(quantity);

      if (side === "buy") {
        const requiredQuote = priceN * qtyN;
        const availableQuote = parseFloat(balances.quote);
        if (availableQuote < requiredQuote) {
          return res.status(400).json({
            error: `Insufficient ETH balance. Need ${requiredQuote.toFixed(4)} ETH, have ${availableQuote.toFixed(4)} ETH. Please deposit first.`,
            required: requiredQuote,
            available: availableQuote
          });
        }
      } else {
        const availableBase = parseFloat(balances.base);
        if (availableBase < qtyN) {
          return res.status(400).json({
            error: `Insufficient TKN balance. Need ${qtyN} TKN, have ${availableBase.toFixed(4)} TKN. Please deposit first.`,
            required: qtyN,
            available: availableBase
          });
        }
      }
    } catch (balErr) {
      // Non-fatal: continue without balance check if blockchain unavailable
      console.warn("Balance check skipped:", balErr.message);
    }

    const order = matchingEngine.placeOrder({ trader, side, price, quantity });

    res.status(201).json({
      success: true,
      order,
      orderbook: matchingEngine.getOrderBook()
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

/**
 * DELETE /api/orders/:id
 * Cancel an open order
 *
 * Body: { trader }
 */
router.delete("/:id", (req, res) => {
  try {
    const { trader } = req.body;
    if (!trader) return res.status(400).json({ error: "trader address required" });

    const result = matchingEngine.cancelOrder(req.params.id, trader);
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

/**
 * GET /api/orders/trader/:address
 * Get open orders for a specific trader
 */
router.get("/trader/:address", (req, res) => {
  const orders = matchingEngine.getOrdersByTrader(req.params.address);
  res.json(orders);
});

/**
 * GET /api/orders
 * Get full order book
 */
router.get("/", (req, res) => {
  res.json(matchingEngine.getOrderBook());
});

/**
 * GET /api/orders/balances/:address
 * Get on-chain balances for a user
 */
router.get("/balances/:address", async (req, res) => {
  try {
    const balances = await blockchain.getBalances(req.params.address);
    res.json(balances);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
