require("dotenv").config();
const express = require("express");
const { createServer } = require("http");
const { Server } = require("socket.io");
const cors = require("cors");

const orderRoutes = require("./routes/orders");
const tradeRoutes = require("./routes/trades");
const { matchingEngine } = require("./engine/matchingEngine");
const { blockchain } = require("./engine/blockchain");

const app = express();
const httpServer = createServer(app);

// ── Socket.IO Setup ──────────────────────────────────────────────────────────
const io = new Server(httpServer, {
  cors: {
    origin: process.env.FRONTEND_URL || "http://localhost:3000",
    methods: ["GET", "POST"]
  }
});

// Make io accessible to routes & engine
app.set("io", io);
matchingEngine.setIO(io);
blockchain.setIO(io);

// ── Middleware ───────────────────────────────────────────────────────────────
app.use(cors({
  origin: process.env.FRONTEND_URL || "http://localhost:3000"
}));
app.use(express.json());

// ── Routes ───────────────────────────────────────────────────────────────────
app.use("/api/orders", orderRoutes);
app.use("/api/trades", tradeRoutes);

app.get("/api/orderbook", (req, res) => {
  res.json(matchingEngine.getOrderBook());
});

app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    timestamp: Date.now(),
    orders: matchingEngine.getOrderBook()
  });
});

// ── Socket Events ────────────────────────────────────────────────────────────
io.on("connection", (socket) => {
  console.log(`🔌 Client connected: ${socket.id}`);

  // Send current state on connect
  socket.emit("orderbook:snapshot", matchingEngine.getOrderBook());
  socket.emit("trades:recent", matchingEngine.getRecentTrades());

  socket.on("disconnect", () => {
    console.log(`❌ Client disconnected: ${socket.id}`);
  });
});

// ── Start ────────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 4000;
httpServer.listen(PORT, async () => {
  console.log(`\n🚀 DEX Backend running on http://localhost:${PORT}`);
  console.log(`📡 Socket.IO ready`);

  // Initialize blockchain connection
  await blockchain.initialize();
});
