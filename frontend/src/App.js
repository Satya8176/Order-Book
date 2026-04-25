import React from "react";
import { WalletProvider } from "./context/WalletContext";
import { DEXProvider } from "./context/DEXContext";
import TradingTerminal from "./components/TradingTerminal";
import "./styles/global.css";

function App() {
  return (
    <WalletProvider>
      <DEXProvider>
        <TradingTerminal />
      </DEXProvider>
    </WalletProvider>
  );
}

export default App;
