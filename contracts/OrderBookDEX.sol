// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title OrderBookDEX
 * @dev On-chain settlement layer for the hybrid order book DEX.
 *      - Users deposit ERC20 tokens (BASE token, e.g. TKN) and ETH (QUOTE)
 *      - Off-chain matching engine calls executeTrade() to settle matched orders
 *      - Users can withdraw their balances at any time
 *      - Trading fee: 0.1% per side (configurable by owner)
 */
contract OrderBookDEX is Ownable, ReentrancyGuard {
    // ─── State ────────────────────────────────────────────────────────────────

    IERC20 public immutable baseToken;  // e.g. TKN — the asset being traded

    // balances[user][0] = base token balance (18 decimals)
    // balances[user][1] = quote (ETH) balance (18 decimals = wei)
    mapping(address => mapping(uint8 => uint256)) public balances;

    // fee in basis points (10 = 0.1%)
    uint256 public feeBps = 10;

    // Collected fees
    uint256 public collectedBaseFees;
    uint256 public collectedQuoteFees;

    // Authorized matching engine addresses
    mapping(address => bool) public isEngine;

    // ─── Events ───────────────────────────────────────────────────────────────

    event Deposit(address indexed user, uint8 asset, uint256 amount);
    event Withdraw(address indexed user, uint8 asset, uint256 amount);
    event TradeExecuted(
        bytes32 indexed buyOrderId,
        bytes32 indexed sellOrderId,
        address indexed buyer,
        address seller,
        uint256 price,       // price in quote per base (18 dec)
        uint256 amount,      // base amount traded (18 dec)
        uint256 quoteAmount, // quote amount paid (18 dec)
        uint256 buyerFee,
        uint256 sellerFee,
        uint256 timestamp
    );
    event EngineUpdated(address engine, bool authorized);
    event FeeUpdated(uint256 newFeeBps);

    // ─── Modifiers ────────────────────────────────────────────────────────────

    modifier onlyEngine() {
        require(isEngine[msg.sender] || msg.sender == owner(), "Not authorized engine");
        _;
    }

    // ─── Constructor ──────────────────────────────────────────────────────────

    constructor(address _baseToken) Ownable(msg.sender) {
        baseToken = IERC20(_baseToken);
        isEngine[msg.sender] = true; // deployer is initial engine
    }

    // ─── Deposit / Withdraw ───────────────────────────────────────────────────

    /**
     * @dev Deposit base tokens (TKN) into the DEX.
     *      Caller must approve this contract first.
     * @param amount Amount of base tokens to deposit (18 dec)
     */
    function depositBase(uint256 amount) external nonReentrant {
        require(amount > 0, "Amount must be > 0");
        require(baseToken.transferFrom(msg.sender, address(this), amount), "Transfer failed");
        balances[msg.sender][0] += amount;
        emit Deposit(msg.sender, 0, amount);
    }

    /**
     * @dev Deposit ETH (quote asset) into the DEX.
     */
    function depositQuote() external payable nonReentrant {
        require(msg.value > 0, "Must send ETH");
        balances[msg.sender][1] += msg.value;
        emit Deposit(msg.sender, 1, msg.value);
    }

    /**
     * @dev Withdraw base tokens from the DEX.
     * @param amount Amount of base tokens to withdraw
     */
    function withdrawBase(uint256 amount) external nonReentrant {
        require(balances[msg.sender][0] >= amount, "Insufficient base balance");
        balances[msg.sender][0] -= amount;
        require(baseToken.transfer(msg.sender, amount), "Transfer failed");
        emit Withdraw(msg.sender, 0, amount);
    }

    /**
     * @dev Withdraw ETH (quote) from the DEX.
     * @param amount Amount of ETH to withdraw (in wei)
     */
    function withdrawQuote(uint256 amount) external nonReentrant {
        require(balances[msg.sender][1] >= amount, "Insufficient quote balance");
        balances[msg.sender][1] -= amount;
        (bool success, ) = payable(msg.sender).call{value: amount}("");
        require(success, "ETH transfer failed");
        emit Withdraw(msg.sender, 1, amount);
    }

    // ─── Trade Execution ──────────────────────────────────────────────────────

    /**
     * @dev Called by the off-chain matching engine to settle a matched trade.
     *      - Buyer pays quote (ETH), receives base (TKN)
     *      - Seller pays base (TKN), receives quote (ETH)
     *      - Both sides pay a fee deducted from received amount
     *
     * @param buyer         Address of the buyer
     * @param seller        Address of the seller
     * @param buyOrderId    Off-chain buy order ID (for event tracking)
     * @param sellOrderId   Off-chain sell order ID (for event tracking)
     * @param price         Execution price (quote per base, 18 decimals)
     * @param baseAmount    Amount of base token being traded (18 decimals)
     */
    function executeTrade(
        address buyer,
        address seller,
        bytes32 buyOrderId,
        bytes32 sellOrderId,
        uint256 price,
        uint256 baseAmount
    ) external onlyEngine nonReentrant {
        require(buyer != address(0) && seller != address(0), "Invalid addresses");
        require(buyer != seller, "Self-trade not allowed");
        require(baseAmount > 0 && price > 0, "Invalid trade params");

        // Calculate quote amount: price * baseAmount / 1e18
        uint256 quoteAmount = (price * baseAmount) / 1e18;
        require(quoteAmount > 0, "Quote amount too small");

        // Verify buyer has enough quote balance
        require(balances[buyer][1] >= quoteAmount, "Buyer: insufficient quote");
        // Verify seller has enough base balance
        require(balances[seller][0] >= baseAmount, "Seller: insufficient base");

        // Calculate fees (deducted from what each party RECEIVES)
        uint256 buyerFee  = (baseAmount  * feeBps) / 10_000; // fee on base received by buyer
        uint256 sellerFee = (quoteAmount * feeBps) / 10_000; // fee on quote received by seller

        // Settle: debit buyer quote → credit seller quote (minus fee)
        balances[buyer][1]  -= quoteAmount;
        balances[seller][1] += (quoteAmount - sellerFee);
        collectedQuoteFees  += sellerFee;

        // Settle: debit seller base → credit buyer base (minus fee)
        balances[seller][0] -= baseAmount;
        balances[buyer][0]  += (baseAmount - buyerFee);
        collectedBaseFees   += buyerFee;

        emit TradeExecuted(
            buyOrderId,
            sellOrderId,
            buyer,
            seller,
            price,
            baseAmount,
            quoteAmount,
            buyerFee,
            sellerFee,
            block.timestamp
        );
    }

    // ─── View Functions ───────────────────────────────────────────────────────

    /**
     * @dev Get both balances for a user in a single call.
     * @return baseBalance  User's base token balance
     * @return quoteBalance User's ETH (quote) balance
     */
    function getBalances(address user)
        external
        view
        returns (uint256 baseBalance, uint256 quoteBalance)
    {
        return (balances[user][0], balances[user][1]);
    }

    // ─── Admin ────────────────────────────────────────────────────────────────

    function setEngine(address engine, bool authorized) external onlyOwner {
        isEngine[engine] = authorized;
        emit EngineUpdated(engine, authorized);
    }

    function setFee(uint256 _feeBps) external onlyOwner {
        require(_feeBps <= 100, "Fee too high"); // max 1%
        feeBps = _feeBps;
        emit FeeUpdated(_feeBps);
    }

    /**
     * @dev Withdraw collected fees
     */
    function withdrawFees() external onlyOwner {
        uint256 qFees = collectedQuoteFees;
        uint256 bFees = collectedBaseFees;
        collectedQuoteFees = 0;
        collectedBaseFees = 0;
        if (qFees > 0) {
            (bool ok, ) = payable(owner()).call{value: qFees}("");
            require(ok, "ETH fee withdraw failed");
        }
        if (bFees > 0) {
            baseToken.transfer(owner(), bFees);
        }
    }

    receive() external payable {
        balances[msg.sender][1] += msg.value;
        emit Deposit(msg.sender, 1, msg.value);
    }
}
