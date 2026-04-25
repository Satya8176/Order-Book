import React, { useMemo } from "react";
import { useDEX } from "../context/DEXContext";
import styles from "./OrderBook.module.css";

function fmt(n, dec = 4) {
  return Number(n).toFixed(dec);
}

function OrderRow({ order, side, maxTotal }) {
  const pct = maxTotal ? (order.price * order.quantity / maxTotal) * 100 : 0;
  return (
    <div className={`${styles.row} ${styles[side]}`}>
      <div
        className={styles.depth}
        style={{ width: `${Math.min(pct, 100)}%`, background: side === "bid" ? "var(--green-dim)" : "var(--red-dim)" }}
      />
      <span className={`${styles.price} ${side === "bid" ? styles.green : styles.red}`}>
        {fmt(order.price, 2)}
      </span>
      <span className={styles.qty}>{fmt(order.remaining, 4)}</span>
      <span className={styles.total}>{fmt(order.price * order.remaining, 2)}</span>
    </div>
  );
}

export default function OrderBook() {
  const { orderBook } = useDEX();
  const { bids, asks, spread } = orderBook;

  const maxBidTotal = useMemo(
    () => Math.max(...bids.map((b) => b.price * b.quantity), 0),
    [bids]
  );
  const maxAskTotal = useMemo(
    () => Math.max(...asks.map((a) => a.price * a.quantity), 0),
    [asks]
  );

  // Show top 15 on each side
  const topBids = bids.slice(0, 15);
  const topAsks = asks.slice(0, 15).reverse(); // asks shown lowest at bottom (closest to spread)

  return (
    <div className={styles.book}>
      {/* Header */}
      <div className={styles.header}>
        <span>Order Book</span>
        <span className={styles.count}>{bids.length}B / {asks.length}A</span>
      </div>

      {/* Column headers */}
      <div className={styles.colHeaders}>
        <span>Price (ETH)</span>
        <span>Qty (TKN)</span>
        <span>Total</span>
      </div>

      {/* Asks (sells) — reversed so best ask is closest to spread */}
      <div className={styles.asks}>
        {topAsks.length === 0 ? (
          <div className={styles.empty}>No sell orders</div>
        ) : (
          topAsks.map((order) => (
            <OrderRow key={order.id} order={order} side="ask" maxTotal={maxAskTotal} />
          ))
        )}
      </div>

      {/* Spread */}
      <div className={styles.spread}>
        {spread ? (
          <>
            <span className={styles.spreadMid}>
              {fmt((spread.bid + spread.ask) / 2, 4)}
            </span>
            <span className={styles.spreadVal}>
              Spread: {fmt(spread.spread, 4)}
            </span>
          </>
        ) : (
          <span className={styles.spreadEmpty}>— No spread —</span>
        )}
      </div>

      {/* Bids (buys) */}
      <div className={styles.bids}>
        {topBids.length === 0 ? (
          <div className={styles.empty}>No buy orders</div>
        ) : (
          topBids.map((order) => (
            <OrderRow key={order.id} order={order} side="bid" maxTotal={maxBidTotal} />
          ))
        )}
      </div>
    </div>
  );
}
