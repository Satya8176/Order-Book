import React, { useState } from "react";
import { useWallet } from "../context/WalletContext";
import { useDEX }    from "../context/DEXContext";
import Header        from "./Header";
import OrderBook     from "./OrderBook";
import OrderForm     from "./OrderForm";
import TradeHistory  from "./TradeHistory";
import MyOrders      from "./MyOrders";
import Balances      from "./Balances";
import Notifications from "./Notifications";
import styles        from "./TradingTerminal.module.css";

export default function TradingTerminal() {
  const { account } = useWallet();
  const { connected } = useDEX();
  const [activePanel, setActivePanel] = useState("trade");

  return (
    <div className={styles.terminal}>
      <Header />
      <Notifications />

      {/* Status bar */}
      <div className={styles.statusBar}>
        <span className={styles.pair}>TKN / ETH</span>
        <div className={styles.statusRight}>
          <div className={`${styles.dot} ${connected ? styles.dotGreen : styles.dotRed}`} />
          <span className={styles.statusText}>
            {connected ? "Engine Online" : "Engine Offline"}
          </span>
          {account && (
            <span className={styles.address}>
              {account.slice(0, 6)}...{account.slice(-4)}
            </span>
          )}
        </div>
      </div>

      <div className={styles.grid}>
        {/* Left: Order Book */}
        <div className={styles.colLeft}>
          <OrderBook />
        </div>

        {/* Center: Order Form + Trade History */}
        <div className={styles.colCenter}>
          <div className={styles.tabs}>
            {["trade", "deposit", "orders"].map((p) => (
              <button
                key={p}
                className={`${styles.tab} ${activePanel === p ? styles.tabActive : ""}`}
                onClick={() => setActivePanel(p)}
              >
                {p === "trade" ? "Place Order" : p === "deposit" ? "Deposit / Withdraw" : "My Orders"}
              </button>
            ))}
          </div>
          {activePanel === "trade"   && <OrderForm />}
          {activePanel === "deposit" && <Balances />}
          {activePanel === "orders"  && <MyOrders />}
        </div>

        {/* Right: Trade History */}
        <div className={styles.colRight}>
          <TradeHistory />
        </div>
      </div>
    </div>
  );
}
