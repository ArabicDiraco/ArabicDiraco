// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;
/// Minimal ERC-20 / TRC-20 used ONLY on local test chains (6 decimals, like USDT/USDC).
contract TestToken {
    string public name; string public symbol; uint8 public constant decimals = 6; uint256 public totalSupply;
    mapping(address => uint256) public balanceOf; mapping(address => mapping(address => uint256)) public allowance;
    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);
    constructor(string memory n, string memory s, uint256 supply) { name = n; symbol = s; totalSupply = supply; balanceOf[msg.sender] = supply; emit Transfer(address(0), msg.sender, supply); }
    function transfer(address to, uint256 v) external returns (bool) { _t(msg.sender, to, v); return true; }
    function approve(address sp, uint256 v) external returns (bool) { allowance[msg.sender][sp] = v; emit Approval(msg.sender, sp, v); return true; }
    function transferFrom(address f, address to, uint256 v) external returns (bool) { uint256 a = allowance[f][msg.sender]; require(a >= v, "allowance"); allowance[f][msg.sender] = a - v; _t(f, to, v); return true; }
    function _t(address f, address to, uint256 v) internal { require(balanceOf[f] >= v, "balance"); balanceOf[f] -= v; balanceOf[to] += v; emit Transfer(f, to, v); }
}
