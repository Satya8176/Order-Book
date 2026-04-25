// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title MockToken
 * @dev ERC20 token for DEX testing. Mints initial supply to deployer.
 *      Any user can call faucet() to get test tokens.
 */
contract MockToken is ERC20, Ownable {
    uint256 public constant FAUCET_AMOUNT = 10_000 * 10**18; // 10,000 tokens per claim

    event FaucetClaimed(address indexed user, uint256 amount);

    constructor(
        string memory name,
        string memory symbol,
        uint256 initialSupply
    ) ERC20(name, symbol) Ownable(msg.sender) {
        _mint(msg.sender, initialSupply * 10**18);
    }

    /**
     * @dev Allows any user to claim test tokens from the faucet
     */
    function faucet() external {
        _mint(msg.sender, FAUCET_AMOUNT);
        emit FaucetClaimed(msg.sender, FAUCET_AMOUNT);
    }

    /**
     * @dev Owner can mint tokens to any address
     */
    function mint(address to, uint256 amount) external onlyOwner {
        _mint(to, amount);
    }
}
