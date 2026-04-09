// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

/**
 * @title TokenSwap
 * @notice A simplified AMM pool using the constant product formula (x * y = k).
 *         Supports swapping between two abstract token balances (no ERC20 transfer).
 */
contract TokenSwap {
    uint256 public reserveA;
    uint256 public reserveB;

    bool private initialized;

    // ─── Events ────────────────────────────────────────────────────────────────

    event Initialized(uint256 reserveA, uint256 reserveB);
    event SwapAForB(address indexed sender, uint256 amountIn, uint256 amountOut);
    event SwapBForA(address indexed sender, uint256 amountIn, uint256 amountOut);

    // ─── Modifiers ─────────────────────────────────────────────────────────────

    modifier onlyInitialized() {
        require(initialized, "Pool: not initialized");
        _;
    }

    // ─── Initialization ────────────────────────────────────────────────────────

    /**
     * @notice Set initial reserves. Can only be called once.
     * @param _reserveA Initial amount of token A in the pool.
     * @param _reserveB Initial amount of token B in the pool.
     */
    function initialize(uint256 _reserveA, uint256 _reserveB) external {
        require(!initialized, "Pool: already initialized");
        require(_reserveA > 0 && _reserveB > 0, "Pool: reserves must be > 0");

        reserveA = _reserveA;
        reserveB = _reserveB;
        initialized = true;

        emit Initialized(_reserveA, _reserveB);
    }

    // ─── Core Swap Logic ───────────────────────────────────────────────────────

    /**
     * @dev Pure constant-product calculation.
     *      amountOut = (amountIn * reserveOut) / (reserveIn + amountIn)
     *
     * @param amountIn   Tokens being sent into the pool.
     * @param reserveIn  Current reserve of the input token.
     * @param reserveOut Current reserve of the output token.
     * @return amountOut Tokens to be received.
     */
    function _getAmountOut(
        uint256 amountIn,
        uint256 reserveIn,
        uint256 reserveOut
    ) internal pure returns (uint256 amountOut) {
        require(amountIn > 0, "Swap: amountIn must be > 0");
        require(reserveIn > 0 && reserveOut > 0, "Swap: insufficient liquidity");

        // Solidity ^0.8 reverts on overflow automatically.
        uint256 numerator = amountIn * reserveOut;
        uint256 denominator = reserveIn + amountIn;

        amountOut = numerator / denominator;

        // The AMM formula guarantees amountOut < reserveOut mathematically,
        // so no explicit drain guard is needed. We only guard against rounding
        // to zero, which happens when amountIn is too small relative to reserveIn.
        require(amountOut > 0, "Swap: amountOut is 0");
    }

    // ─── Public Swap Functions ─────────────────────────────────────────────────

    /**
     * @notice Swap token A for token B.
     * @param amountIn Amount of token A to swap.
     * @return amountOut Amount of token B received.
     */
    function swapAForB(uint256 amountIn)
        external
        onlyInitialized
        returns (uint256 amountOut)
    {
        // CHECKS
        amountOut = _getAmountOut(amountIn, reserveA, reserveB);

        // EFFECTS
        reserveA += amountIn;
        reserveB -= amountOut;

        // INTERACTIONS (no external calls in this simplified version)

        emit SwapAForB(msg.sender, amountIn, amountOut);
    }

    /**
     * @notice Swap token B for token A.
     * @param amountIn Amount of token B to swap.
     * @return amountOut Amount of token A received.
     */
    function swapBForA(uint256 amountIn)
        external
        onlyInitialized
        returns (uint256 amountOut)
    {
        // CHECKS
        amountOut = _getAmountOut(amountIn, reserveB, reserveA);

        // EFFECTS
        reserveB += amountIn;
        reserveA -= amountOut;

        // INTERACTIONS (no external calls in this simplified version)

        emit SwapBForA(msg.sender, amountIn, amountOut);
    }

    // ─── View Helpers ──────────────────────────────────────────────────────────

    /**
     * @notice Preview how much token B you get for a given token A input.
     */
    function getAmountOutAForB(uint256 amountIn) external view onlyInitialized returns (uint256) {
        return _getAmountOut(amountIn, reserveA, reserveB);
    }

    /**
     * @notice Preview how much token A you get for a given token B input.
     */
    function getAmountOutBForA(uint256 amountIn) external view onlyInitialized returns (uint256) {
        return _getAmountOut(amountIn, reserveB, reserveA);
    }

    /**
     * @notice Returns both current reserves.
     */
    function getReserves() external view returns (uint256, uint256) {
        return (reserveA, reserveB);
    }
}
