import React, { useState } from "react";
import { useWallet } from "../context/WalletContext";
import { useDEX }    from "../context/DEXContext";
import styles from "./Balances.module.css";

function DepositPanel({ onSuccess }) {
  const { account, chainId, switchNetwork } = useWallet();
  const { depositBase, depositQuote, claimFaucet } = useDEX();
  const [loading, setLoading] = useState(null);
  const [error, setError]     = useState("");
  const [tknAmt, setTknAmt]   = useState("");
  const [ethAmt, setEthAmt]   = useState("");

  const isHardhat = chainId === 31337;

  const run = async (fn, label) => {
    setError("");
    setLoading(label);
    try { await fn(); onSuccess?.(); }
    catch (e) { setError(e.message); }
    finally { setLoading(null); }
  };

  if (!isHardhat) {
    return (
      <div className={styles.networkError}>
        <h3>⚠️ Wrong Network Detected</h3>
        <p>You must be on the <strong>Hardhat Local</strong> network to interact with the DEX.</p>
        <button className={styles.switchBigBtn} onClick={switchNetwork}>
          Switch to Hardhat (31337)
        </button>
      </div>
    );
  }

  return (
    <div className={styles.panel}>
      <div className={styles.sectionTitle}>Deposit TKN (Base Token)</div>
      <div className={styles.inputRow}>
        <input
          type="number"
          placeholder="Amount (TKN)"
          value={tknAmt}
          onChange={(e) => setTknAmt(e.target.value)}
        />
        <button
          className={styles.actionBtn}
          disabled={!!loading || !tknAmt}
          onClick={() => run(() => depositBase(tknAmt), "depositTKN")}
        >
          {loading === "depositTKN" ? "…" : "Deposit"}
        </button>
      </div>

      <div className={styles.sectionTitle} style={{ marginTop: 16 }}>Deposit ETH (Quote)</div>
      <div className={styles.inputRow}>
        <input
          type="number"
          placeholder="Amount (ETH)"
          value={ethAmt}
          onChange={(e) => setEthAmt(e.target.value)}
        />
        <button
          className={styles.actionBtn}
          disabled={!!loading || !ethAmt}
          onClick={() => run(() => depositQuote(ethAmt), "depositETH")}
        >
          {loading === "depositETH" ? "…" : "Deposit"}
        </button>
      </div>

      <div className={styles.faucetRow}>
        <button
          className={styles.faucetBtn}
          disabled={loading === "faucet"}
          onClick={() => run(claimFaucet, "faucet")}
        >
          🚰 {loading === "faucet" ? "Claiming…" : "Claim 10,000 TKN from Faucet"}
        </button>
      </div>

      {error && <div className={styles.error}>{error}</div>}
    </div>
  );
}

function WithdrawPanel() {
  const { chainId, switchNetwork } = useWallet();
  const { withdrawBase, withdrawQuote, balances } = useDEX();
  const [loading, setLoading] = useState(null);
  const [error, setError]     = useState("");
  const [tknAmt, setTknAmt]   = useState("");
  const [ethAmt, setEthAmt]   = useState("");

  const isHardhat = chainId === 31337;

  const run = async (fn, label) => {
    setError("");
    setLoading(label);
    try { await fn(); }
    catch (e) { setError(e.message); }
    finally { setLoading(null); }
  };

  if (!isHardhat) {
    return (
      <div className={styles.networkError}>
        <h3>⚠️ Wrong Network Detected</h3>
        <p>Switch to Hardhat Local to withdraw your funds.</p>
        <button className={styles.switchBigBtn} onClick={switchNetwork}>
          Switch to Hardhat
        </button>
      </div>
    );
  }

  return (
    <div className={styles.panel}>
      <div className={styles.sectionTitle}>Withdraw TKN (Available: {balances.base})</div>
      <div className={styles.inputRow}>
        <input
          type="number"
          placeholder="Amount (TKN)"
          value={tknAmt}
          onChange={(e) => setTknAmt(e.target.value)}
        />
        <button
          className={`${styles.actionBtn} ${styles.withdraw}`}
          disabled={!!loading || !tknAmt}
          onClick={() => run(() => withdrawBase(tknAmt), "wdTKN")}
        >
          {loading === "wdTKN" ? "…" : "Withdraw"}
        </button>
      </div>

      <div className={styles.sectionTitle} style={{ marginTop: 16 }}>Withdraw ETH (Available: {balances.quote})</div>
      <div className={styles.inputRow}>
        <input
          type="number"
          placeholder="Amount (ETH)"
          value={ethAmt}
          onChange={(e) => setEthAmt(e.target.value)}
        />
        <button
          className={`${styles.actionBtn} ${styles.withdraw}`}
          disabled={!!loading || !ethAmt}
          onClick={() => run(() => withdrawQuote(ethAmt), "wdETH")}
        >
          {loading === "wdETH" ? "…" : "Withdraw"}
        </button>
      </div>

      {error && <div className={styles.error}>{error}</div>}
    </div>
  );
}

export default function Balances() {
  const { account } = useWallet();
  const { balances, contracts, fetchBalances } = useDEX();
  const [tab, setTab] = useState("deposit");

  if (!account) {
    return (
      <div className={styles.noWallet}>Connect wallet to manage funds</div>
    );
  }

  return (
    <div className={styles.balances}>
      {/* On-chain balance summary */}
      <div className={styles.summary}>
        <div className={styles.summaryItem}>
          <span className={styles.summaryLabel}>TKN in DEX</span>
          <span className={styles.summaryValue}>{balances.base}</span>
        </div>
        <div className={styles.summaryItem}>
          <span className={styles.summaryLabel}>ETH in DEX</span>
          <span className={styles.summaryValue}>{balances.quote}</span>
        </div>
        <button className={styles.refreshBtn} onClick={fetchBalances}>↻</button>
      </div>

      {/* Contract info */}
      {contracts?.dex && (
        <div className={styles.contractInfo}>
          <span className={styles.contractLabel}>DEX Contract</span>
          <span className={styles.contractAddr}>
            {contracts.dex.address.slice(0, 10)}...{contracts.dex.address.slice(-8)}
          </span>
        </div>
      )}

      {/* Deposit / Withdraw tabs */}
      <div className={styles.subTabs}>
        <button
          className={`${styles.subTab} ${tab === "deposit" ? styles.subActive : ""}`}
          onClick={() => setTab("deposit")}
        >Deposit</button>
        <button
          className={`${styles.subTab} ${tab === "withdraw" ? styles.subActive : ""}`}
          onClick={() => setTab("withdraw")}
        >Withdraw</button>
      </div>

      {tab === "deposit"  && <DepositPanel onSuccess={fetchBalances} />}
      {tab === "withdraw" && <WithdrawPanel />}

      <div className={styles.note}>
        ⚠️ Funds must be deposited into the DEX contract before placing orders.
        The contract holds your funds and executes atomic swaps.
      </div>
    </div>
  );
}
