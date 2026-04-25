import React, { useState } from "react";
import { useDEX } from "../context/DEXContext";
import styles from "./MyOrders.module.css";

export default function MyOrders() {
  const { myOrders, cancelOrder } = useDEX();
  const [cancelling, setCancelling] = useState(null);

  const allOrders = [
    ...myOrders.bids.map((o) => ({ ...o, side: "buy" })),
    ...myOrders.asks.map((o) => ({ ...o, side: "sell" })),
  ].sort((a, b) => b.createdAt - a.createdAt);

  const handleCancel = async (orderId) => {
    setCancelling(orderId);
    try {
      await cancelOrder(orderId);
    } catch (err) {
      alert(err.message);
    } finally {
      setCancelling(null);
    }
  };

  if (allOrders.length === 0) {
    return (
      <div className={styles.empty}>
        <div className={styles.emptyIcon}>📋</div>
        <p>No open orders</p>
        <small>Place a limit order to get started</small>
      </div>
    );
  }

  return (
    <div className={styles.orders}>
      <div className={styles.header}>
        Open Orders
        <span className={styles.badge}>{allOrders.length}</span>
      </div>

      <div className={styles.list}>
        {allOrders.map((order) => (
          <div key={order.id} className={`${styles.order} ${styles[order.side]}`}>
            <div className={styles.orderTop}>
              <span className={`${styles.side} ${order.side === "buy" ? styles.buyTag : styles.sellTag}`}>
                {order.side.toUpperCase()}
              </span>
              <span className={styles.price}>{Number(order.price).toFixed(4)} ETH</span>
              <button
                className={styles.cancelBtn}
                onClick={() => handleCancel(order.id)}
                disabled={cancelling === order.id}
              >
                {cancelling === order.id ? "..." : "✕"}
              </button>
            </div>
            <div className={styles.orderDetails}>
              <div className={styles.detail}>
                <span>Qty</span><span>{Number(order.quantity).toFixed(4)}</span>
              </div>
              <div className={styles.detail}>
                <span>Filled</span>
                <span style={{ color: order.filled > 0 ? "var(--green)" : "var(--text-2)" }}>
                  {Number(order.filled).toFixed(4)}
                </span>
              </div>
              <div className={styles.detail}>
                <span>Remaining</span><span>{Number(order.remaining).toFixed(4)}</span>
              </div>
            </div>
            {/* Fill progress bar */}
            <div className={styles.progress}>
              <div
                className={styles.progressFill}
                style={{
                  width: `${(order.filled / order.quantity) * 100}%`,
                  background: order.side === "buy" ? "var(--green)" : "var(--red)"
                }}
              />
            </div>
            <div className={styles.status}>
              <span className={`${styles.statusBadge} ${styles[order.status]}`}>
                {order.status}
              </span>
              <span className={styles.orderId}>{order.id.slice(0, 8)}...</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
