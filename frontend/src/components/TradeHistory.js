import React from "react";
import { useDEX } from "../context/DEXContext";
import styles from "./TradeHistory.module.css";

function timeAgo(ts) {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60)  return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s/60)}m ago`;
  return `${Math.floor(s/3600)}h ago`;
}

export default function TradeHistory() {
  const { trades } = useDEX();

  return (
    <div className={styles.history}>
      <div className={styles.header}>
        <span>Trade History</span>
        <span className={styles.count}>{trades.length}</span>
      </div>

      <div className={styles.colHeaders}>
        <span>Price</span>
        <span>Qty</span>
        <span>Time</span>
      </div>

      <div className={styles.list}>
        {trades.length === 0 ? (
          <div className={styles.empty}>
            No trades yet.<br />Place matching orders to execute a trade.
          </div>
        ) : (
          trades.map((trade, i) => (
            <div key={trade.id} className={`${styles.row} new-trade`}>
              <span className={styles.price} style={{ color: i % 2 === 0 ? "var(--green)" : "var(--red)" }}>
                {Number(trade.price).toFixed(4)}
              </span>
              <span className={styles.qty}>{Number(trade.quantity).toFixed(4)}</span>
              <span className={styles.time}>{timeAgo(trade.timestamp)}</span>
              {trade.txHash && (
                <div className={styles.txRow}>
                  <span className={styles.txLabel}>⛓</span>
                  <span className={styles.tx}>{trade.txHash.slice(0, 10)}...</span>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
