"use strict";
Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
const IPC = {
  STATUS_GET: "status:get",
  STATUS_ON_CHANGE: "status:onChange",
  SETTINGS_GET: "settings:get",
  SETTINGS_UPDATE: "settings:update",
  SETTINGS_SET_MASTER_PASSWORD: "settings:setMasterPassword",
  SETTINGS_HAS_MASTER_PASSWORD: "settings:hasMasterPassword",
  SETTINGS_TEST_TURN: "settings:testTurn",
  HOST_GET_CODE: "host:getCode",
  HOST_RESET_CODE: "host:resetCode",
  HOST_IS_SETUP_COMPLETE: "host:isSetupComplete",
  HOST_COMPLETE_SETUP: "host:completeSetup",
  SESSION_DISCONNECT: "session:disconnect"
};
exports.IPC = IPC;
//# sourceMappingURL=ipc-channels.js.map
