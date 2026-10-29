// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {PulseAnchor} from "../src/PulseAnchor.sol";

contract Deploy is Script {
    function run() external returns (PulseAnchor a) {
        uint256 pk = vm.envUint("RELAYER_PRIVATE_KEY");
        vm.startBroadcast(pk);
        a = new PulseAnchor(vm.addr(pk));
        vm.stopBroadcast();
        console2.log("PulseAnchor", address(a));
    }
}
