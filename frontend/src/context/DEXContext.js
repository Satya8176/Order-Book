import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import { io } from "socket.io-client";
import { ethers } from "ethers";
import { useWallet } from "./WalletContext";
import contractsData from "../utils/contracts.json";

const DEXContext = createContext(null);
const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || "http://localhost:4000";

export function DEXProvider({ children }) {
  const { account, signer } = useWallet();
  const socketRef = useRef(null);

  const [orderBook, setOrderBook] = useState({ bids: [], asks: [], spread: null });
  const [trades, setTrades]       = useState([]);
  const [balances, setBalances]   = useState({ base: "0.0000", quote: "0.0000" });
  const [myOrders, setMyOrders]   = useState({ bids: [], asks: [] });
  const [connected, setConnected] = useState(false);
  const [notifications, setNotifications] = useState([]);

  const contracts = contractsData || {};

  // ── Helpers ─────────────────────────────────────────────────────────────────

  const addNotification = useCallback((msg, type = "info") => {
    const id = Date.now();
    setNotifications((prev) => [{ id, msg, type, ts: Date.now() }, ...prev.slice(0, 9)]);
    setTimeout(() => {
      setNotifications((prev) => prev.filter((n) => n.id !== id));
    }, 6000);
  }, []);

  // ── Fetch on-chain balances ──────────────────────────────────────────────────

  const fetchBalances = useCallback(async () => {
    if (!account) return;
    try {
      const res = await fetch(`${BACKEND_URL}/api/orders/balances/${account}`);
      const data = await res.json();
      setBalances({
        base:  parseFloat(data.base  || 0).toFixed(4),
        quote: parseFloat(data.quote || 0).toFixed(4),
      });
    } catch {
      // silent
    }
  }, [account]);

  // ── Fetch my open orders ─────────────────────────────────────────────────────

  const fetchMyOrders = useCallback(async () => {
    if (!account) return;
    try {
      const res = await fetch(`${BACKEND_URL}/api/orders/trader/${account}`);
      const data = await res.json();
      setMyOrders(data);
    } catch {
      // silent
    }
  }, [account]);

  // ── Socket.IO setup ──────────────────────────────────────────────────────────

  useEffect(() => {
    const socket = io(BACKEND_URL, { transports: ["websocket", "polling"] });
    socketRef.current = socket;

    socket.on("connect",    () => setConnected(true));
    socket.on("disconnect", () => setConnected(false));

    socket.on("orderbook:snapshot", (data) => setOrderBook(data));
    socket.on("orderbook:update",   (data) => setOrderBook(data));

    socket.on("trades:recent", (data) => setTrades(data));
    socket.on("trade:executed", (trade) => {
      setTrades((prev) => [trade, ...prev.slice(0, 49)]);
      addNotification(
        `⚡ Trade: ${trade.quantity.toFixed ? trade.quantity.toFixed(4) : trade.quantity} TKN @ ${trade.price}`,
        "success"
      );
      fetchBalances();
      fetchMyOrders();
    });

    socket.on("trade:settled", (trade) => {
      addNotification(`✅ On-chain settled: ${trade.txHash?.slice(0, 10)}...`, "success");
      fetchBalances();
    });

    socket.on("trade:settlementFailed", ({ error }) => {
      addNotification(`❌ Settlement failed: ${error}`, "error");
    });

    socket.on("chain:deposit",  () => { fetchBalances(); addNotification("💰 Deposit confirmed", "success"); });
    socket.on("chain:withdraw", () => { fetchBalances(); addNotification("💸 Withdrawal confirmed", "success"); });

    return () => socket.disconnect();
  }, [addNotification, fetchBalances, fetchMyOrders]);

  // Refresh balances & orders when account changes
  useEffect(() => {
    fetchBalances();
    fetchMyOrders();
  }, [account, fetchBalances, fetchMyOrders]);

  // ── DEX Actions ──────────────────────────────────────────────────────────────

  /**
   * Place a limit order
   */
  const placeOrder = useCallback(async ({ side, price, quantity }) => {
    if (!account) throw new Error("Wallet not connected");

    const res = await fetch(`${BACKEND_URL}/api/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ trader: account, side, price, quantity }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Order failed");

    addNotification(`📋 ${side.toUpperCase()} order placed: ${quantity} TKN @ ${price}`, "info");
    fetchMyOrders();
    return data;
  }, [account, addNotification, fetchMyOrders]);

  /**
   * Cancel an order
   */
  const cancelOrder = useCallback(async (orderId) => {
    if (!account) return;
    const res = await fetch(`${BACKEND_URL}/api/orders/${orderId}`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ trader: account }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Cancel failed");
    addNotification("🗑️ Order cancelled", "info");
    fetchMyOrders();
    return data;
  }, [account, addNotification, fetchMyOrders]);

  /**
   * Deposit base tokens (TKN) into the DEX contract
   */
  const depositBase = useCallback(async (amount) => {
    if (!signer || !contracts.token || !contracts.dex) throw new Error("Not ready");

    const token = new ethers.Contract(contracts.token.address, contracts.token.abi, signer);
    const dex   = new ethers.Contract(contracts.dex.address,   contracts.dex.abi,   signer);
    const amt   = ethers.parseEther(amount.toString());

    addNotification("⏳ Approving token transfer...", "info");
    const approveTx = await token.approve(contracts.dex.address, amt);
    await approveTx.wait();

    addNotification("⏳ Depositing TKN...", "info");
    const depositTx = await dex.depositBase(amt);
    await depositTx.wait();
    fetchBalances();
  }, [signer, contracts, addNotification, fetchBalances]);

  /**
   * Deposit ETH into the DEX contract
   */
  const depositQuote = useCallback(async (amount) => {
    if (!signer || !contracts.dex) throw new Error("Not ready");
    const dex = new ethers.Contract(contracts.dex.address, contracts.dex.abi, signer);
    const amt = ethers.parseEther(amount.toString());

    addNotification("⏳ Depositing ETH...", "info");
    const tx = await dex.depositQuote({ value: amt });
    await tx.wait();
    fetchBalances();
  }, [signer, contracts, addNotification, fetchBalances]);

  /**
   * Withdraw base tokens
   */
  const withdrawBase = useCallback(async (amount) => {
    if (!signer || !contracts.dex) throw new Error("Not ready");
    const dex = new ethers.Contract(contracts.dex.address, contracts.dex.abi, signer);
    const tx = await dex.withdrawBase(ethers.parseEther(amount.toString()));
    await tx.wait();
    fetchBalances();
  }, [signer, contracts, addNotification, fetchBalances]);

  /**
   * Withdraw ETH
   */
  const withdrawQuote = useCallback(async (amount) => {
    if (!signer || !contracts.dex) throw new Error("Not ready");
    const dex = new ethers.Contract(contracts.dex.address, contracts.dex.abi, signer);
    const tx = await dex.withdrawQuote(ethers.parseEther(amount.toString()));
    await tx.wait();
    fetchBalances();
  }, [signer, contracts, addNotification, fetchBalances]);

  /**
   * Claim tokens from faucet
   */
  const claimFaucet = useCallback(async () => {
    if (!signer || !contracts.token) throw new Error("Not ready");
    addNotification("⏳ Claiming tokens from faucet...", "info");
    const token = new ethers.Contract(contracts.token.address, contracts.token.abi, signer);
    const tx = await token.faucet();
    await tx.wait();
    addNotification("🚰 10,000 TKN claimed from faucet!", "success");
  }, [signer, contracts, addNotification]);

  return (
    <DEXContext.Provider value={{
      orderBook, trades, balances, myOrders,
      connected, notifications,
      contracts,
      placeOrder, cancelOrder,
      depositBase, depositQuote, withdrawBase, withdrawQuote,
      claimFaucet, fetchBalances,
    }}>
      {children}
    </DEXContext.Provider>
  );
}

export function useDEX() {
  const ctx = useContext(DEXContext);
  if (!ctx) throw new Error("useDEX must be inside DEXProvider");
  return ctx;
}
