// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {PulseAnchor} from "../src/PulseAnchor.sol";

contract PulseAnchorTest is Test {
    PulseAnchor a;
    address relayer = address(0xBEEF);

    function setUp() public {
        a = new PulseAnchor(relayer);
    }

    function testAnchorEmits() public {
        vm.expectEmit(true, true, false, true);
        emit PulseAnchor.Anchored(bytes32("r"), bytes32("m"), 1, bytes32("root"), 4);
        vm.prank(relayer);
        a.anchor(bytes32("r"), bytes32("m"), 1, bytes32("root"), 4);
    }

    function testOnlyRelayer() public {
        vm.expectRevert(PulseAnchor.NotRelayer.selector);
        a.anchor(bytes32(0), bytes32(0), 0, bytes32(0), 0);
    }

    function testSetRelayerOnlyOwner() public {
        vm.prank(address(1));
        vm.expectRevert(PulseAnchor.NotOwner.selector);
        a.setRelayer(address(2));
    }
}
