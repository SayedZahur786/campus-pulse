// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// Records Merkle roots of each game round's vote/answer commitments. No tokens, no value transfer.
contract PulseAnchor {
    address public owner;
    address public relayer;

    event Anchored(bytes32 indexed roundId, bytes32 indexed roomId, uint32 roundIdx, bytes32 root, uint16 leaves);
    event RelayerSet(address relayer);

    error NotOwner();
    error NotRelayer();

    constructor(address _relayer) {
        owner = msg.sender;
        relayer = _relayer;
        emit RelayerSet(_relayer);
    }

    function setRelayer(address r) external {
        if (msg.sender != owner) revert NotOwner();
        relayer = r;
        emit RelayerSet(r);
    }

    function anchor(bytes32 roundId, bytes32 roomId, uint32 roundIdx, bytes32 root, uint16 leaves) external {
        if (msg.sender != relayer) revert NotRelayer();
        emit Anchored(roundId, roomId, roundIdx, root, leaves);
    }
}
