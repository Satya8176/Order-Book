import React from "react";
import { useWallet } from "../context/WalletContext";
import styles from "./Header.module.css";

export default function Header() {
  const { account, connecting, connect, disconnect, chainId, switchNetwork } = useWallet();

  const isHardhat = chainId === 31337;
  const networkName = isHardhat ? "Hardhat Local" : chainId ? `Chain ${chainId}` : "";

  return (
    <header className={styles.header}>
      <div className={styles.logo}>
        <div className={styles.logoIcon}>⬡</div>
        <div className={styles.logoText}>
          <span className={styles.logoName}>OrderBook</span>
          <span className={styles.logoDex}>DEX</span>
        </div>
        <div className={styles.badge}>HYBRID</div>
      </div>

      <div className={styles.right}>
        {account && !isHardhat && (
          <button className={styles.switchBtn} onClick={switchNetwork}>
            ⚠️ Switch to Hardhat
          </button>
        )}

        {networkName && (
          <div className={`${styles.network} ${isHardhat ? "" : styles.networkWarning}`}>
            <div className={styles.networkDot} />
            {networkName}
          </div>
        )}

        {account ? (
          <div className={styles.walletInfo}>
            <div className={styles.walletAddr}>
              <span className={styles.walletIcon}>◈</span>
              {account.slice(0, 6)}...{account.slice(-4)}
            </div>
            <button className={styles.disconnectBtn} onClick={disconnect}>
              Disconnect
            </button>
          </div>
        ) : (
          <button
            className={styles.connectBtn}
            onClick={connect}
            disabled={connecting}
          >
            {connecting ? (
              <span className={styles.spinner} />
            ) : (
              <>
                <span>🦊</span> Connect MetaMask
              </>
            )}
          </button>
        )}
      </div>
    </header>
  );
}
