import React, { useState } from "react";
import { useWallet } from "../context/WalletContext";
import { useDEX }    from "../context/DEXContext";
import styles from "./OrderForm.module.css";

export default function OrderForm() {
  const { account, connect } = useWallet();
  const { placeOrder, balances, orderBook } = useDEX();

  const [side,     setSide]     = useState("buy");
  const [price,    setPrice]    = useState("");
  const [quantity, setQuantity] = useState("");
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState("");

  const bestAsk = orderBook.asks[0]?.price;
  const bestBid = orderBook.bids[0]?.price;

  const total = price && quantity ? (parseFloat(price) * parseFloat(quantity)).toFixed(6) : "—";

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!price || !quantity) { setError("Price and quantity required"); return; }
    if (parseFloat(price) <= 0 || parseFloat(quantity) <= 0) { setError("Values must be > 0"); return; }

    setLoading(true);
    try {
      await placeOrder({ side, price: parseFloat(price), quantity: parseFloat(quantity) });
      setQuantity("");
      // keep price for convenience
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fillBestPrice = () => {
    if (side === "buy" && bestAsk)  setPrice(bestAsk.toFixed(4));
    if (side === "sell" && bestBid) setPrice(bestBid.toFixed(4));
  };

  if (!account) {
    return (
      <div className={styles.noWallet}>
        <div className={styles.noWalletIcon}>⬡</div>
        <p>Connect your wallet to trade</p>
        <button className={styles.connectBtn} onClick={connect}>
          🦊 Connect MetaMask
        </button>
      </div>
    );
  }

  return (
    <div className={styles.form}>
      {/* Balance display */}
      <div className={styles.balanceRow}>
        <div className={styles.balItem}>
          <span className={styles.balLabel}>TKN Balance</span>
          <span className={styles.balValue}>{balances.base}</span>
        </div>
        <div className={styles.balItem}>
          <span className={styles.balLabel}>ETH Balance</span>
          <span className={styles.balValue}>{balances.quote}</span>
        </div>
      </div>

      {/* Side toggle */}
      <div className={styles.sideToggle}>
        <button
          className={`${styles.sideBtn} ${side === "buy" ? styles.buyActive : ""}`}
          onClick={() => { setSide("buy"); setError(""); }}
        >
          BUY / LONG
        </button>
        <button
          className={`${styles.sideBtn} ${side === "sell" ? styles.sellActive : ""}`}
          onClick={() => { setSide("sell"); setError(""); }}
        >
          SELL / SHORT
        </button>
      </div>

      <form onSubmit={handleSubmit} className={styles.fields}>
        {/* Price */}
        <div className={styles.field}>
          <label className={styles.label}>
            Price (ETH / TKN)
            {(side === "buy" ? bestAsk : bestBid) && (
              <button type="button" className={styles.bestBtn} onClick={fillBestPrice}>
                Best: {(side === "buy" ? bestAsk : bestBid)?.toFixed(4)}
              </button>
            )}
          </label>
          <input
            type="number"
            placeholder="0.0000"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            step="0.0001"
            min="0"
          />
        </div>

        {/* Quantity */}
        <div className={styles.field}>
          <label className={styles.label}>
            Quantity (TKN)
            {side === "sell" && (
              <button
                type="button"
                className={styles.bestBtn}
                onClick={() => setQuantity(balances.base)}
              >
                Max: {balances.base}
              </button>
            )}
          </label>
          <input
            type="number"
            placeholder="0.0000"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            step="0.0001"
            min="0"
          />
        </div>

        {/* Order summary */}
        <div className={styles.summary}>
          <div className={styles.summaryRow}>
            <span>Order Type</span><span>Limit</span>
          </div>
          <div className={styles.summaryRow}>
            <span>Fee (0.1%)</span>
            <span>{total !== "—" ? (parseFloat(total) * 0.001).toFixed(6) + " ETH" : "—"}</span>
          </div>
          <div className={`${styles.summaryRow} ${styles.totalRow}`}>
            <span>Total</span>
            <span className={side === "buy" ? styles.greenText : styles.redText}>
              {total} ETH
            </span>
          </div>
        </div>

        {error && <div className={styles.error}>{error}</div>}

        <button
          type="submit"
          disabled={loading}
          className={`${styles.submit} ${side === "buy" ? styles.submitBuy : styles.submitSell}`}
        >
          {loading ? (
            <span className={styles.spinner} />
          ) : (
            `${side === "buy" ? "BUY" : "SELL"} TKN`
          )}
        </button>
      </form>
    </div>
  );
}
