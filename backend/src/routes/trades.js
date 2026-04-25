const express = require("express");
const router = express.Router();
const { matchingEngine } = require("../engine/matchingEngine");
const { blockchain } = require("../engine/blockchain");

/**
 * GET /api/trades
 * Get recent trade history
 */
router.get("/", (req, res) => {
  const limit = parseInt(req.query.limit) || 50;
  res.json(matchingEngine.getRecentTrades(limit));
});

/**
 * GET /api/trades/contracts
 * Get deployed contract addresses
 */
router.get("/contracts", (req, res) => {
  const addresses = blockchain.getContractAddresses();
  res.json(addresses || { error: "Contracts not deployed" });
});

module.exports = router;
