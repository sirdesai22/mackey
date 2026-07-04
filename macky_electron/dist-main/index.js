"use strict";
const electron = require("electron");
const path = require("path");
const os = require("os");
const crypto$1 = require("crypto");
const Store = require("electron-store");
const events = require("events");
const WebSocket = require("ws");
const pty = require("node-pty");
const fs = require("fs");
const ipcChannels = require("./ipc-channels.js");
function _interopNamespaceDefault(e) {
  const n = Object.create(null, { [Symbol.toStringTag]: { value: "Module" } });
  if (e) {
    for (const k in e) {
      if (k !== "default") {
        const d = Object.getOwnPropertyDescriptor(e, k);
        Object.defineProperty(n, k, d.get ? d : {
          enumerable: true,
          get: () => e[k]
        });
      }
    }
  }
  n.default = e;
  return Object.freeze(n);
}
const path__namespace = /* @__PURE__ */ _interopNamespaceDefault(path);
const os__namespace = /* @__PURE__ */ _interopNamespaceDefault(os);
const crypto__namespace = /* @__PURE__ */ _interopNamespaceDefault(crypto$1);
const pty__namespace = /* @__PURE__ */ _interopNamespaceDefault(pty);
const fs__namespace = /* @__PURE__ */ _interopNamespaceDefault(fs);
const defaultSettings = {
  shell: "auto",
  launchAtLogin: true,
  turnServer: null,
  theme: "dark"
};
function createElectronStore(encryptionKey) {
  return new Store({
    encryptionKey: encryptionKey || void 0,
    defaults: {
      hostCode: "",
      masterPasswordHash: "",
      masterPasswordSalt: "",
      deviceId: "",
      setupComplete: false,
      settings: defaultSettings
    }
  });
}
let getRandomValues;
const rnds8 = new Uint8Array(16);
function rng() {
  if (!getRandomValues) {
    getRandomValues = typeof crypto !== "undefined" && crypto.getRandomValues && crypto.getRandomValues.bind(crypto);
    if (!getRandomValues) {
      throw new Error("crypto.getRandomValues() not supported. See https://github.com/uuidjs/uuid#getrandomvalues-not-supported");
    }
  }
  return getRandomValues(rnds8);
}
const byteToHex = [];
for (let i = 0; i < 256; ++i) {
  byteToHex.push((i + 256).toString(16).slice(1));
}
function unsafeStringify(arr, offset = 0) {
  return byteToHex[arr[offset + 0]] + byteToHex[arr[offset + 1]] + byteToHex[arr[offset + 2]] + byteToHex[arr[offset + 3]] + "-" + byteToHex[arr[offset + 4]] + byteToHex[arr[offset + 5]] + "-" + byteToHex[arr[offset + 6]] + byteToHex[arr[offset + 7]] + "-" + byteToHex[arr[offset + 8]] + byteToHex[arr[offset + 9]] + "-" + byteToHex[arr[offset + 10]] + byteToHex[arr[offset + 11]] + byteToHex[arr[offset + 12]] + byteToHex[arr[offset + 13]] + byteToHex[arr[offset + 14]] + byteToHex[arr[offset + 15]];
}
const randomUUID = typeof crypto !== "undefined" && crypto.randomUUID && crypto.randomUUID.bind(crypto);
const native = {
  randomUUID
};
function v4(options, buf, offset) {
  if (native.randomUUID && true && !options) {
    return native.randomUUID();
  }
  options = options || {};
  const rnds = options.random || (options.rng || rng)();
  rnds[6] = rnds[6] & 15 | 64;
  rnds[8] = rnds[8] & 63 | 128;
  return unsafeStringify(rnds);
}
const KEY = "deviceId";
function getOrCreateDeviceID(store2) {
  let id = store2.get(KEY, "");
  if (!id) {
    id = v4();
    store2.set(KEY, id);
  }
  return id;
}
function getOrCreateHostCode(store2) {
  const existing = store2.get("hostCode", "");
  if (existing && /^\d{9}$/.test(existing)) {
    return existing;
  }
  const code = generateCode();
  store2.set("hostCode", code);
  return code;
}
function resetHostCode(store2) {
  const code = generateCode();
  store2.set("hostCode", code);
  return code;
}
function generateCode() {
  return Math.floor(1e8 + Math.random() * 9e8).toString();
}
function parseSignalingMessage(raw) {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
const HEARTBEAT_INTERVAL_MS = 6e4;
class SignalingClient extends events.EventEmitter {
  ws = null;
  url;
  code = "";
  deviceId = "";
  reconnectAttempts = 0;
  maxReconnectDelay = 3e4;
  reconnectTimer = null;
  heartbeatTimer = null;
  shouldReconnect = false;
  constructor(url) {
    super();
    this.url = url;
  }
  connect(code, deviceId) {
    this.code = code;
    this.deviceId = deviceId;
    this.shouldReconnect = true;
    this.doConnect();
  }
  getWsUrl() {
    let url = this.url;
    if (!url.includes("/ws")) {
      url = url.endsWith("/") ? `${url}ws` : `${url}/ws`;
    }
    return url;
  }
  doConnect() {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.stopHeartbeat();
    const wsUrl = this.getWsUrl();
    this.ws = new WebSocket(wsUrl);
    this.ws.on("open", () => {
      this.reconnectAttempts = 0;
      this.send({
        type: "register-host",
        code: this.code,
        deviceId: this.deviceId,
        os: process.platform,
        hostname: os__namespace.hostname()
      });
      this.startHeartbeat();
      this.emit("connected");
    });
    this.ws.on("message", (data) => {
      const raw = typeof data === "string" ? data : data.toString();
      const msg = parseSignalingMessage(raw);
      if (!msg) return;
      switch (msg.type) {
        case "offer":
          this.emit("offer", msg.sdp, msg.fromSessionId);
          break;
        case "ice":
          if ("candidate" in msg) this.emit("ice", msg.candidate);
          break;
        case "incoming-connection":
          this.emit("incomingConnection", msg.sessionId);
          break;
        case "mobile-disconnected":
          this.emit("mobileDisconnected");
          break;
      }
    });
    this.ws.on("close", (_code, reason) => {
      this.ws = null;
      this.stopHeartbeat();
      this.emit("disconnected", reason?.toString());
      if (this.shouldReconnect) this.scheduleReconnect();
    });
    this.ws.on("error", () => {
    });
  }
  startHeartbeat() {
    this.heartbeatTimer = setInterval(() => {
      this.send({ type: "heartbeat" });
    }, HEARTBEAT_INTERVAL_MS);
  }
  stopHeartbeat() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }
  scheduleReconnect() {
    if (this.reconnectTimer) return;
    const delay = Math.min(1e3 * 2 ** this.reconnectAttempts, this.maxReconnectDelay);
    this.reconnectAttempts++;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.shouldReconnect && this.code) this.doConnect();
    }, delay);
  }
  send(msg) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }
  sendAnswer(sdp, toSessionId) {
    this.send({ type: "answer", sdp, toSessionId });
  }
  sendICE(candidate, toSessionId) {
    this.send({ type: "ice", candidate, toSessionId });
  }
  disconnect() {
    this.shouldReconnect = false;
    this.stopHeartbeat();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
  get isConnected() {
    return this.ws?.readyState === WebSocket.OPEN;
  }
}
const DEFAULT_SIGNALING_URL = "ws://localhost:3000";
const STUN_SERVERS = [
  "stun:stun.l.google.com:19302",
  "stun:stun1.l.google.com:19302",
  "stun:stun2.l.google.com:19302"
];
const PBKDF2_ITERATIONS = 1e5;
const SALT_LENGTH = 32;
function getICEConfig(turn) {
  const iceServers = STUN_SERVERS.map((url) => ({ urls: url }));
  if (turn?.url) {
    iceServers.push({
      urls: turn.url,
      username: turn.username || void 0,
      credential: turn.credential || void 0
    });
  }
  return { iceServers };
}
class DataChannelBridge extends events.EventEmitter {
  channel = null;
  pty = null;
  bytesIn = 0;
  bytesOut = 0;
  getBytesIn() {
    return this.bytesIn;
  }
  getBytesOut() {
    return this.bytesOut;
  }
  attach(channel, pty2) {
    this.channel = channel;
    this.pty = pty2;
    this.channel.onmessage = (ev) => {
      const data = ev.data;
      if (data instanceof ArrayBuffer) {
        this.bytesIn += data.byteLength;
        const str = new TextDecoder().decode(data);
        this.pty?.write(str);
      } else if (typeof data === "string") {
        try {
          const msg = JSON.parse(data);
          if (msg?.type === "resize" && typeof msg.cols === "number" && typeof msg.rows === "number") {
            this.pty?.resize(msg.cols, msg.rows);
          }
        } catch {
        }
      }
    };
    this.pty.on("data", (chunk) => {
      if (this.channel?.readyState === "open") {
        const buf = new TextEncoder().encode(chunk);
        this.channel.send(buf);
        this.bytesOut += buf.byteLength;
      }
    });
  }
  sendJSON(obj) {
    if (this.channel?.readyState === "open") {
      this.channel.send(JSON.stringify(obj));
    }
  }
  sendTerminalData(data) {
    this.sendJSON({ type: "terminal-data", data });
  }
  detach() {
    this.channel = null;
    this.pty = null;
  }
  getChannel() {
    return this.channel;
  }
}
function detectShell(preference, customPath) {
  const plat = process.platform;
  if (preference === "custom" && customPath) {
    return {
      path: customPath,
      kind: plat === "win32" ? "powershell" : "bash",
      args: []
    };
  }
  if (plat === "win32") {
    if (preference === "powershell" || preference === "auto") {
      const ps = process.env.SystemRoot ? path__namespace.join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe") : "powershell.exe";
      return { path: ps, kind: "powershell", args: ["-NoLogo", "-NoProfile"] };
    }
    const cmd = process.env.comspec || "cmd.exe";
    return { path: cmd, kind: "cmd", args: [] };
  }
  os__namespace.homedir();
  if (preference === "zsh") {
    return { path: "/bin/zsh", kind: "zsh", args: [] };
  }
  if (preference === "bash") {
    return { path: "/bin/bash", kind: "bash", args: [] };
  }
  try {
    const zsh = "/bin/zsh";
    fs__namespace.accessSync(zsh);
    return { path: zsh, kind: "zsh", args: [] };
  } catch {
    return { path: "/bin/bash", kind: "bash", args: [] };
  }
}
class PTYService extends events.EventEmitter {
  pty = null;
  options;
  constructor(options) {
    super();
    this.options = options;
  }
  spawn(cols, rows) {
    if (this.pty) {
      this.pty.kill();
      this.pty = null;
    }
    const shell = detectShell(this.options.shellPreference, this.options.shellCustomPath);
    const cwd = os__namespace.homedir();
    const env = { ...process.env, TERM: "xterm-256color", COLORTERM: "truecolor" };
    this.pty = pty__namespace.spawn(shell.path, shell.args, {
      name: "xterm-256color",
      cols,
      rows,
      cwd,
      env
    });
    this.pty.onData((data) => this.emit("data", data));
    this.pty.onExit(({ exitCode, signal }) => this.emit("exit", exitCode, signal));
  }
  write(data) {
    if (this.pty) this.pty.write(data);
  }
  resize(cols, rows) {
    if (this.pty) this.pty.resize(cols, rows);
  }
  kill() {
    if (this.pty) {
      this.pty.kill();
      this.pty = null;
    }
  }
  get isActive() {
    return this.pty != null;
  }
}
/*! noble-hashes - MIT License (c) 2022 Paul Miller (paulmillr.com) */
function isBytes(a) {
  return a instanceof Uint8Array || ArrayBuffer.isView(a) && a.constructor.name === "Uint8Array";
}
function anumber(n) {
  if (!Number.isSafeInteger(n) || n < 0)
    throw new Error("positive integer expected, got " + n);
}
function abytes(b, ...lengths) {
  if (!isBytes(b))
    throw new Error("Uint8Array expected");
  if (lengths.length > 0 && !lengths.includes(b.length))
    throw new Error("Uint8Array expected of length " + lengths + ", got length=" + b.length);
}
function ahash(h) {
  if (typeof h !== "function" || typeof h.create !== "function")
    throw new Error("Hash should be wrapped by utils.createHasher");
  anumber(h.outputLen);
  anumber(h.blockLen);
}
function aexists(instance, checkFinished = true) {
  if (instance.destroyed)
    throw new Error("Hash instance has been destroyed");
  if (checkFinished && instance.finished)
    throw new Error("Hash#digest() has already been called");
}
function aoutput(out, instance) {
  abytes(out);
  const min = instance.outputLen;
  if (out.length < min) {
    throw new Error("digestInto() expects output buffer of length at least " + min);
  }
}
function clean(...arrays) {
  for (let i = 0; i < arrays.length; i++) {
    arrays[i].fill(0);
  }
}
function createView(arr) {
  return new DataView(arr.buffer, arr.byteOffset, arr.byteLength);
}
function rotr(word, shift) {
  return word << 32 - shift | word >>> shift;
}
const hasHexBuiltin = /* @__PURE__ */ (() => (
  // @ts-ignore
  typeof Uint8Array.from([]).toHex === "function" && typeof Uint8Array.fromHex === "function"
))();
const hexes = /* @__PURE__ */ Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, "0"));
function bytesToHex(bytes) {
  abytes(bytes);
  if (hasHexBuiltin)
    return bytes.toHex();
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += hexes[bytes[i]];
  }
  return hex;
}
const asciis = { _0: 48, _9: 57, A: 65, F: 70, a: 97, f: 102 };
function asciiToBase16(ch) {
  if (ch >= asciis._0 && ch <= asciis._9)
    return ch - asciis._0;
  if (ch >= asciis.A && ch <= asciis.F)
    return ch - (asciis.A - 10);
  if (ch >= asciis.a && ch <= asciis.f)
    return ch - (asciis.a - 10);
  return;
}
function hexToBytes(hex) {
  if (typeof hex !== "string")
    throw new Error("hex string expected, got " + typeof hex);
  if (hasHexBuiltin)
    return Uint8Array.fromHex(hex);
  const hl = hex.length;
  const al = hl / 2;
  if (hl % 2)
    throw new Error("hex string expected, got unpadded hex of length " + hl);
  const array = new Uint8Array(al);
  for (let ai = 0, hi = 0; ai < al; ai++, hi += 2) {
    const n1 = asciiToBase16(hex.charCodeAt(hi));
    const n2 = asciiToBase16(hex.charCodeAt(hi + 1));
    if (n1 === void 0 || n2 === void 0) {
      const char = hex[hi] + hex[hi + 1];
      throw new Error('hex string expected, got non-hex character "' + char + '" at index ' + hi);
    }
    array[ai] = n1 * 16 + n2;
  }
  return array;
}
function utf8ToBytes(str) {
  if (typeof str !== "string")
    throw new Error("string expected");
  return new Uint8Array(new TextEncoder().encode(str));
}
function toBytes(data) {
  if (typeof data === "string")
    data = utf8ToBytes(data);
  abytes(data);
  return data;
}
function kdfInputToBytes(data) {
  if (typeof data === "string")
    data = utf8ToBytes(data);
  abytes(data);
  return data;
}
function checkOpts(defaults, opts) {
  if (opts !== void 0 && {}.toString.call(opts) !== "[object Object]")
    throw new Error("options should be object or undefined");
  const merged = Object.assign(defaults, opts);
  return merged;
}
class Hash {
}
function createHasher(hashCons) {
  const hashC = (msg) => hashCons().update(toBytes(msg)).digest();
  const tmp = hashCons();
  hashC.outputLen = tmp.outputLen;
  hashC.blockLen = tmp.blockLen;
  hashC.create = () => hashCons();
  return hashC;
}
class HMAC extends Hash {
  constructor(hash, _key) {
    super();
    this.finished = false;
    this.destroyed = false;
    ahash(hash);
    const key = toBytes(_key);
    this.iHash = hash.create();
    if (typeof this.iHash.update !== "function")
      throw new Error("Expected instance of class which extends utils.Hash");
    this.blockLen = this.iHash.blockLen;
    this.outputLen = this.iHash.outputLen;
    const blockLen = this.blockLen;
    const pad = new Uint8Array(blockLen);
    pad.set(key.length > blockLen ? hash.create().update(key).digest() : key);
    for (let i = 0; i < pad.length; i++)
      pad[i] ^= 54;
    this.iHash.update(pad);
    this.oHash = hash.create();
    for (let i = 0; i < pad.length; i++)
      pad[i] ^= 54 ^ 92;
    this.oHash.update(pad);
    clean(pad);
  }
  update(buf) {
    aexists(this);
    this.iHash.update(buf);
    return this;
  }
  digestInto(out) {
    aexists(this);
    abytes(out, this.outputLen);
    this.finished = true;
    this.iHash.digestInto(out);
    this.oHash.update(out);
    this.oHash.digestInto(out);
    this.destroy();
  }
  digest() {
    const out = new Uint8Array(this.oHash.outputLen);
    this.digestInto(out);
    return out;
  }
  _cloneInto(to) {
    to || (to = Object.create(Object.getPrototypeOf(this), {}));
    const { oHash, iHash, finished, destroyed, blockLen, outputLen } = this;
    to = to;
    to.finished = finished;
    to.destroyed = destroyed;
    to.blockLen = blockLen;
    to.outputLen = outputLen;
    to.oHash = oHash._cloneInto(to.oHash);
    to.iHash = iHash._cloneInto(to.iHash);
    return to;
  }
  clone() {
    return this._cloneInto();
  }
  destroy() {
    this.destroyed = true;
    this.oHash.destroy();
    this.iHash.destroy();
  }
}
const hmac = (hash, key, message) => new HMAC(hash, key).update(message).digest();
hmac.create = (hash, key) => new HMAC(hash, key);
function pbkdf2Init(hash, _password, _salt, _opts) {
  ahash(hash);
  const opts = checkOpts({ dkLen: 32, asyncTick: 10 }, _opts);
  const { c, dkLen, asyncTick } = opts;
  anumber(c);
  anumber(dkLen);
  anumber(asyncTick);
  if (c < 1)
    throw new Error("iterations (c) should be >= 1");
  const password = kdfInputToBytes(_password);
  const salt = kdfInputToBytes(_salt);
  const DK = new Uint8Array(dkLen);
  const PRF = hmac.create(hash, password);
  const PRFSalt = PRF._cloneInto().update(salt);
  return { c, dkLen, asyncTick, DK, PRF, PRFSalt };
}
function pbkdf2Output(PRF, PRFSalt, DK, prfW, u) {
  PRF.destroy();
  PRFSalt.destroy();
  if (prfW)
    prfW.destroy();
  clean(u);
  return DK;
}
function pbkdf2(hash, password, salt, opts) {
  const { c, dkLen, DK, PRF, PRFSalt } = pbkdf2Init(hash, password, salt, opts);
  let prfW;
  const arr = new Uint8Array(4);
  const view = createView(arr);
  const u = new Uint8Array(PRF.outputLen);
  for (let ti = 1, pos = 0; pos < dkLen; ti++, pos += PRF.outputLen) {
    const Ti = DK.subarray(pos, pos + PRF.outputLen);
    view.setInt32(0, ti, false);
    (prfW = PRFSalt._cloneInto(prfW)).update(arr).digestInto(u);
    Ti.set(u.subarray(0, Ti.length));
    for (let ui = 1; ui < c; ui++) {
      PRF._cloneInto(prfW).update(u).digestInto(u);
      for (let i = 0; i < Ti.length; i++)
        Ti[i] ^= u[i];
    }
  }
  return pbkdf2Output(PRF, PRFSalt, DK, prfW, u);
}
function setBigUint64(view, byteOffset, value, isLE) {
  if (typeof view.setBigUint64 === "function")
    return view.setBigUint64(byteOffset, value, isLE);
  const _32n = BigInt(32);
  const _u32_max = BigInt(4294967295);
  const wh = Number(value >> _32n & _u32_max);
  const wl = Number(value & _u32_max);
  const h = isLE ? 4 : 0;
  const l = isLE ? 0 : 4;
  view.setUint32(byteOffset + h, wh, isLE);
  view.setUint32(byteOffset + l, wl, isLE);
}
function Chi(a, b, c) {
  return a & b ^ ~a & c;
}
function Maj(a, b, c) {
  return a & b ^ a & c ^ b & c;
}
class HashMD extends Hash {
  constructor(blockLen, outputLen, padOffset, isLE) {
    super();
    this.finished = false;
    this.length = 0;
    this.pos = 0;
    this.destroyed = false;
    this.blockLen = blockLen;
    this.outputLen = outputLen;
    this.padOffset = padOffset;
    this.isLE = isLE;
    this.buffer = new Uint8Array(blockLen);
    this.view = createView(this.buffer);
  }
  update(data) {
    aexists(this);
    data = toBytes(data);
    abytes(data);
    const { view, buffer, blockLen } = this;
    const len = data.length;
    for (let pos = 0; pos < len; ) {
      const take = Math.min(blockLen - this.pos, len - pos);
      if (take === blockLen) {
        const dataView = createView(data);
        for (; blockLen <= len - pos; pos += blockLen)
          this.process(dataView, pos);
        continue;
      }
      buffer.set(data.subarray(pos, pos + take), this.pos);
      this.pos += take;
      pos += take;
      if (this.pos === blockLen) {
        this.process(view, 0);
        this.pos = 0;
      }
    }
    this.length += data.length;
    this.roundClean();
    return this;
  }
  digestInto(out) {
    aexists(this);
    aoutput(out, this);
    this.finished = true;
    const { buffer, view, blockLen, isLE } = this;
    let { pos } = this;
    buffer[pos++] = 128;
    clean(this.buffer.subarray(pos));
    if (this.padOffset > blockLen - pos) {
      this.process(view, 0);
      pos = 0;
    }
    for (let i = pos; i < blockLen; i++)
      buffer[i] = 0;
    setBigUint64(view, blockLen - 8, BigInt(this.length * 8), isLE);
    this.process(view, 0);
    const oview = createView(out);
    const len = this.outputLen;
    if (len % 4)
      throw new Error("_sha2: outputLen should be aligned to 32bit");
    const outLen = len / 4;
    const state = this.get();
    if (outLen > state.length)
      throw new Error("_sha2: outputLen bigger than state");
    for (let i = 0; i < outLen; i++)
      oview.setUint32(4 * i, state[i], isLE);
  }
  digest() {
    const { buffer, outputLen } = this;
    this.digestInto(buffer);
    const res = buffer.slice(0, outputLen);
    this.destroy();
    return res;
  }
  _cloneInto(to) {
    to || (to = new this.constructor());
    to.set(...this.get());
    const { blockLen, buffer, length, finished, destroyed, pos } = this;
    to.destroyed = destroyed;
    to.finished = finished;
    to.length = length;
    to.pos = pos;
    if (length % blockLen)
      to.buffer.set(buffer);
    return to;
  }
  clone() {
    return this._cloneInto();
  }
}
const SHA256_IV = /* @__PURE__ */ Uint32Array.from([
  1779033703,
  3144134277,
  1013904242,
  2773480762,
  1359893119,
  2600822924,
  528734635,
  1541459225
]);
const SHA256_K = /* @__PURE__ */ Uint32Array.from([
  1116352408,
  1899447441,
  3049323471,
  3921009573,
  961987163,
  1508970993,
  2453635748,
  2870763221,
  3624381080,
  310598401,
  607225278,
  1426881987,
  1925078388,
  2162078206,
  2614888103,
  3248222580,
  3835390401,
  4022224774,
  264347078,
  604807628,
  770255983,
  1249150122,
  1555081692,
  1996064986,
  2554220882,
  2821834349,
  2952996808,
  3210313671,
  3336571891,
  3584528711,
  113926993,
  338241895,
  666307205,
  773529912,
  1294757372,
  1396182291,
  1695183700,
  1986661051,
  2177026350,
  2456956037,
  2730485921,
  2820302411,
  3259730800,
  3345764771,
  3516065817,
  3600352804,
  4094571909,
  275423344,
  430227734,
  506948616,
  659060556,
  883997877,
  958139571,
  1322822218,
  1537002063,
  1747873779,
  1955562222,
  2024104815,
  2227730452,
  2361852424,
  2428436474,
  2756734187,
  3204031479,
  3329325298
]);
const SHA256_W = /* @__PURE__ */ new Uint32Array(64);
class SHA256 extends HashMD {
  constructor(outputLen = 32) {
    super(64, outputLen, 8, false);
    this.A = SHA256_IV[0] | 0;
    this.B = SHA256_IV[1] | 0;
    this.C = SHA256_IV[2] | 0;
    this.D = SHA256_IV[3] | 0;
    this.E = SHA256_IV[4] | 0;
    this.F = SHA256_IV[5] | 0;
    this.G = SHA256_IV[6] | 0;
    this.H = SHA256_IV[7] | 0;
  }
  get() {
    const { A, B, C, D, E, F, G, H } = this;
    return [A, B, C, D, E, F, G, H];
  }
  // prettier-ignore
  set(A, B, C, D, E, F, G, H) {
    this.A = A | 0;
    this.B = B | 0;
    this.C = C | 0;
    this.D = D | 0;
    this.E = E | 0;
    this.F = F | 0;
    this.G = G | 0;
    this.H = H | 0;
  }
  process(view, offset) {
    for (let i = 0; i < 16; i++, offset += 4)
      SHA256_W[i] = view.getUint32(offset, false);
    for (let i = 16; i < 64; i++) {
      const W15 = SHA256_W[i - 15];
      const W2 = SHA256_W[i - 2];
      const s0 = rotr(W15, 7) ^ rotr(W15, 18) ^ W15 >>> 3;
      const s1 = rotr(W2, 17) ^ rotr(W2, 19) ^ W2 >>> 10;
      SHA256_W[i] = s1 + SHA256_W[i - 7] + s0 + SHA256_W[i - 16] | 0;
    }
    let { A, B, C, D, E, F, G, H } = this;
    for (let i = 0; i < 64; i++) {
      const sigma1 = rotr(E, 6) ^ rotr(E, 11) ^ rotr(E, 25);
      const T1 = H + sigma1 + Chi(E, F, G) + SHA256_K[i] + SHA256_W[i] | 0;
      const sigma0 = rotr(A, 2) ^ rotr(A, 13) ^ rotr(A, 22);
      const T2 = sigma0 + Maj(A, B, C) | 0;
      H = G;
      G = F;
      F = E;
      E = D + T1 | 0;
      D = C;
      C = B;
      B = A;
      A = T1 + T2 | 0;
    }
    A = A + this.A | 0;
    B = B + this.B | 0;
    C = C + this.C | 0;
    D = D + this.D | 0;
    E = E + this.E | 0;
    F = F + this.F | 0;
    G = G + this.G | 0;
    H = H + this.H | 0;
    this.set(A, B, C, D, E, F, G, H);
  }
  roundClean() {
    clean(SHA256_W);
  }
  destroy() {
    this.set(0, 0, 0, 0, 0, 0, 0, 0);
    clean(this.buffer);
  }
}
const sha256$1 = /* @__PURE__ */ createHasher(() => new SHA256());
const sha256 = sha256$1;
const HASH_KEY = "masterPasswordHash";
const SALT_KEY = "masterPasswordSalt";
function setPassword(store2, plaintext) {
  const salt = crypto$1.randomBytes(SALT_LENGTH);
  const hash = pbkdf2(sha256, plaintext, salt, { c: PBKDF2_ITERATIONS, dkLen: 32 });
  store2.set(SALT_KEY, bytesToHex(salt));
  store2.set(HASH_KEY, bytesToHex(hash));
}
function verify(store2, incomingHashHex, incomingSaltHex) {
  const storedHash = store2.get(HASH_KEY, "");
  const storedSalt = store2.get(SALT_KEY, "");
  if (!storedHash || !storedSalt) return false;
  try {
    const expectedHash = hexToBytes(storedHash);
    const actualHash = hexToBytes(incomingHashHex);
    if (expectedHash.length !== actualHash.length) return false;
    let diff = 0;
    for (let i = 0; i < expectedHash.length; i++) {
      diff |= expectedHash[i] ^ actualHash[i];
    }
    return diff === 0 && storedSalt === incomingSaltHex;
  } catch {
    return false;
  }
}
function hasPassword(store2) {
  return !!store2.get(HASH_KEY, "");
}
function getStoredSalt(store2) {
  return store2.get(SALT_KEY, "");
}
const { RTCPeerConnection } = require("@roamhq/wrtc");
class WebRTCService extends events.EventEmitter {
  pc = null;
  bridge = null;
  pty = null;
  store;
  ptyOptions;
  turnConfig;
  remoteDeviceId = null;
  remoteDeviceName = null;
  remoteSessionId = null;
  constructor(store2, ptyOptions, turnConfig) {
    super();
    this.store = store2;
    this.ptyOptions = ptyOptions;
    this.turnConfig = turnConfig;
  }
  async handleOffer(sdpOrDesc, fromDeviceId, fromDeviceName, fromSessionId) {
    if (this.pc) {
      this.cleanup();
    }
    this.remoteDeviceId = fromDeviceId;
    this.remoteDeviceName = fromDeviceName || "Unknown device";
    this.remoteSessionId = fromSessionId ?? fromDeviceId;
    this.emit("connectionState", "verifying");
    const config = getICEConfig(this.turnConfig);
    this.pc = new RTCPeerConnection(config);
    const bridge = new DataChannelBridge();
    this.bridge = bridge;
    this.pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.emit("ice", ev.candidate);
      }
    };
    this.pc.ondatachannel = (ev) => {
      const channel = ev.channel;
      if (channel.label !== "terminal") return;
      channel.binaryType = "arraybuffer";
      if (channel.readyState === "open") {
        this.onDataChannelOpen(channel);
      } else {
        channel.onopen = () => this.onDataChannelOpen(channel);
      }
    };
    let sdpStr;
    if (typeof sdpOrDesc === "string") {
      sdpStr = sdpOrDesc;
    } else {
      const obj = sdpOrDesc;
      sdpStr = typeof obj.sdp === "string" ? obj.sdp : "";
    }
    if (!sdpStr || !sdpStr.includes("v=")) {
      throw new Error("Invalid SDP: missing or malformed");
    }
    const desc = { type: "offer", sdp: sdpStr };
    await this.pc.setRemoteDescription(desc);
    const answer = await this.pc.createAnswer();
    await this.pc.setLocalDescription(answer);
    return answer.sdp;
  }
  onDataChannelOpen(channel) {
    const salt = getStoredSalt(this.store);
    const req = { type: "request-master-password", salt };
    channel.send(JSON.stringify(req));
    console.log("[WebRTC] Sent request-master-password, salt length:", salt?.length ?? 0);
    const handleMessage = async (ev) => {
      const data = ev.data;
      console.log("[WebRTC] DataChannel message received, type:", typeof data, data?.constructor?.name);
      let str;
      if (typeof data === "string") {
        str = data;
      } else if (data instanceof ArrayBuffer) {
        str = new TextDecoder().decode(data);
      } else if (typeof Buffer !== "undefined" && Buffer.isBuffer(data)) {
        str = data.toString("utf8");
      } else if (data instanceof Uint8Array) {
        str = new TextDecoder().decode(data);
      } else {
        console.log("[WebRTC] DataChannel message unhandled type:", typeof data, data?.constructor?.name);
        return;
      }
      try {
        const msg = JSON.parse(str);
        if (msg.type === "master-password") {
          console.log("[WebRTC] Received master-password, verifying...");
          channel.onmessage = null;
          const { hash: incomingHash, salt: incomingSalt } = msg;
          const ok = verify(this.store, incomingHash, incomingSalt);
          console.log("[WebRTC] Verify result:", ok);
          if (!ok) {
            channel.send(JSON.stringify({ type: "auth-failed" }));
            channel.close();
            this.emit("connectionState", "closed");
            this.cleanup();
            return;
          }
          this.startPTYAndBridge(channel);
        }
      } catch {
      }
    };
    channel.onmessage = handleMessage;
  }
  startPTYAndBridge(channel) {
    channel.binaryType = "arraybuffer";
    const pty2 = new PTYService(this.ptyOptions);
    this.pty = pty2;
    this.bridge.attach(channel, pty2);
    const cols = 80;
    const rows = 24;
    pty2.spawn(cols, rows);
    this.bridge.sendJSON({ type: "pty-ready", cols, rows });
    const bytesInterval = setInterval(() => {
      if (this.bridge) {
        this.emit("bytesUpdate", this.bridge.getBytesIn(), this.bridge.getBytesOut());
      }
    }, 1e3);
    channel.onclose = () => clearInterval(bytesInterval);
    this.emit("connectionState", "connected");
  }
  addICECandidate(candidate) {
    if (!this.pc) return Promise.resolve();
    let init;
    if (typeof candidate === "string") {
      try {
        const parsed = JSON.parse(candidate);
        init = parsed?.candidate != null ? parsed : { candidate, sdpMid: null, sdpMLineIndex: 0 };
      } catch {
        init = { candidate, sdpMid: null, sdpMLineIndex: 0 };
      }
    } else {
      init = candidate;
    }
    return this.pc.addIceCandidate(init).catch(() => {
    });
  }
  getRemoteDevice() {
    return { deviceId: this.remoteDeviceId, deviceName: this.remoteDeviceName };
  }
  getRemoteSessionId() {
    return this.remoteSessionId;
  }
  getBytes() {
    if (!this.bridge) return { in: 0, out: 0 };
    return { in: this.bridge.getBytesIn(), out: this.bridge.getBytesOut() };
  }
  disconnect() {
    this.cleanup();
    this.emit("connectionState", "closed");
  }
  cleanup() {
    if (this.bridge) {
      this.bridge.detach();
      this.bridge = null;
    }
    if (this.pty) {
      this.pty.kill();
      this.pty = null;
    }
    if (this.pc) {
      this.pc.close();
      this.pc = null;
    }
    this.remoteDeviceId = null;
    this.remoteDeviceName = null;
    this.remoteSessionId = null;
  }
  on(event, listener) {
    return super.on(event, listener);
  }
}
let tray = null;
let lastLaunchAtLogin = true;
let menuBuilder = null;
const TRAY_ICONS = {
  idle: "tray-icon.png",
  connected: "tray-icon-connected.png",
  waiting: "tray-icon-waiting.png"
};
function getIconPath(name) {
  const isDev2 = !electron.app.isPackaged;
  const base = isDev2 ? path__namespace.join(electron.app.getAppPath(), "resources") : path__namespace.join(process.resourcesPath, "resources");
  return path__namespace.join(base, name);
}
function createTray(mainWindow2, options = {}) {
  const { onLaunchAtLoginToggle } = options;
  const iconPath = getIconPath(TRAY_ICONS.idle);
  const image = electron.nativeImage.createFromPath(iconPath);
  if (image.isEmpty()) {
    tray = new electron.Tray(electron.nativeImage.createEmpty());
  } else {
    tray = new electron.Tray(image.resize({ width: 16, height: 16 }));
  }
  tray.setToolTip("Macky Host");
  const buildMenu = (statusLabel, launchAtLogin) => {
    const menu = electron.Menu.buildFromTemplate([
      { label: statusLabel, enabled: false },
      { type: "separator" },
      {
        label: "Open Dashboard",
        click: () => {
          mainWindow2?.show();
          mainWindow2?.focus();
        }
      },
      { label: "Manage Devices", click: () => {
        mainWindow2?.show();
        mainWindow2?.webContents.send("navigate", "/devices");
      } },
      { label: "Settings", click: () => {
        mainWindow2?.show();
        mainWindow2?.webContents.send("navigate", "/settings");
      } },
      { type: "separator" },
      {
        label: "Launch at Login",
        type: "checkbox",
        checked: launchAtLogin,
        click: (item) => {
          onLaunchAtLoginToggle?.(item.checked);
          mainWindow2?.webContents.send("toggle-launch-at-login", item.checked);
        }
      },
      { type: "separator" },
      { label: "Quit", role: "quit" }
    ]);
    tray?.setContextMenu(menu);
  };
  buildMenu("Idle — Waiting for connection", true);
  tray.on("click", () => {
    if (mainWindow2) {
      if (mainWindow2.isVisible()) mainWindow2.hide();
      else mainWindow2.show();
    }
  });
  menuBuilder = buildMenu;
  return tray;
}
function updateTrayStatus(status, statusLabel, launchAtLogin) {
  if (!tray) return;
  if (launchAtLogin !== void 0) lastLaunchAtLogin = launchAtLogin;
  const iconPath = getIconPath(TRAY_ICONS[status]);
  const img = electron.nativeImage.createFromPath(iconPath);
  if (!img.isEmpty()) tray.setImage(img.resize({ width: 16, height: 16 }));
  tray.setToolTip(statusLabel);
  menuBuilder?.(statusLabel, lastLaunchAtLogin);
}
function destroyTray() {
  if (tray) {
    tray.destroy();
    tray = null;
  }
}
const AutoLaunch = require("electron-auto-launch");
const appName = "Macky Host";
function getLauncher() {
  return new AutoLaunch({ name: appName, isHidden: true });
}
function enableLaunchAtLogin(store2) {
  const launchAtLogin = store2.get("settings.launchAtLogin", true);
  const launcher = getLauncher();
  launcher.isEnabled().then((enabled) => {
    if (launchAtLogin && !enabled) launcher.enable();
    if (!launchAtLogin && enabled) launcher.disable();
  });
}
function setLaunchAtLogin(store2, enable) {
  store2.set("settings.launchAtLogin", enable);
  const launcher = getLauncher();
  if (enable) launcher.enable();
  else launcher.disable();
}
function registerAllIPC(deps) {
  const { store: store2, getConnectionStatus: getConnectionStatus2, onDisconnect: onDisconnect2 } = deps;
  electron.ipcMain.handle(ipcChannels.IPC.STATUS_GET, async () => getConnectionStatus2());
  electron.ipcMain.handle(ipcChannels.IPC.HOST_GET_CODE, async () => getOrCreateHostCode(store2));
  electron.ipcMain.handle(ipcChannels.IPC.HOST_RESET_CODE, async () => resetHostCode(store2));
  electron.ipcMain.handle(ipcChannels.IPC.HOST_IS_SETUP_COMPLETE, async () => store2.get("setupComplete", false));
  electron.ipcMain.handle(
    ipcChannels.IPC.HOST_COMPLETE_SETUP,
    async (_, payload) => {
      try {
        setPassword(store2, payload.masterPassword);
        store2.set("setupComplete", true);
        store2.set("settings.launchAtLogin", payload.launchAtLogin);
        return { success: true };
      } catch {
        return { success: false };
      }
    }
  );
  electron.ipcMain.handle(ipcChannels.IPC.SETTINGS_GET, async () => store2.get("settings", {}));
  electron.ipcMain.handle(ipcChannels.IPC.SETTINGS_UPDATE, async (_, partial) => {
    const current = store2.get("settings", {});
    store2.set("settings", { ...current, ...partial });
  });
  electron.ipcMain.handle(ipcChannels.IPC.SETTINGS_SET_MASTER_PASSWORD, async (_, password) => {
    try {
      setPassword(store2, password);
      return { success: true };
    } catch {
      return { success: false };
    }
  });
  electron.ipcMain.handle(ipcChannels.IPC.SETTINGS_HAS_MASTER_PASSWORD, async () => hasPassword(store2));
  electron.ipcMain.handle(ipcChannels.IPC.SETTINGS_TEST_TURN, async (_, config) => {
    const start = Date.now();
    try {
      const RTCPeerConnection2 = require("@roamhq/wrtc").RTCPeerConnection;
      const pc = new RTCPeerConnection2({
        iceServers: [{ urls: config.url, username: config.username, credential: config.credential }]
      });
      await new Promise((resolve, reject) => {
        pc.onicecandidate = (e) => {
          if (e.candidate) {
            pc.close();
            resolve();
          }
        };
        pc.createDataChannel("test");
        pc.createOffer().then((offer) => pc.setLocalDescription(offer)).catch(reject);
        setTimeout(() => reject(new Error("Timeout")), 1e4);
      });
      pc.close();
      return { success: true, latencyMs: Date.now() - start };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });
  electron.ipcMain.handle(ipcChannels.IPC.SESSION_DISCONNECT, () => onDisconnect2());
}
const isDev = !electron.app.isPackaged;
let isQuitting = false;
function getEncryptionKey() {
  const seed = os__namespace.hostname() + os__namespace.platform() + os__namespace.arch();
  return crypto__namespace.createHash("sha256").update(seed).digest("hex").slice(0, 32);
}
function getSignalingURL() {
  return process.env.MACKY_SIGNALING_URL || process.env.SIGNALING_URL || DEFAULT_SIGNALING_URL;
}
let mainWindow = null;
let store;
let signaling;
let webrtc;
let connectionStatus = {
  state: "idle",
  deviceName: null,
  deviceId: null,
  connectedAt: null,
  bytesIn: 0,
  bytesOut: 0
};
function getConnectionStatus() {
  return connectionStatus;
}
function setConnectionStatus(update) {
  const next = typeof update === "function" ? update(connectionStatus) : update;
  connectionStatus = next;
  const win = electron.BrowserWindow.getAllWindows()[0];
  if (win && !win.isDestroyed()) win.webContents.send("status-change", next);
  const trayStatus = next.state === "connected" ? "connected" : next.state === "verifying" ? "waiting" : "idle";
  const label = next.state === "connected" && next.deviceName ? `Connected to ${next.deviceName}` : next.state === "verifying" ? "Verifying identity..." : "Waiting for connection";
  updateTrayStatus(trayStatus, label, store?.get("settings.launchAtLogin", true));
}
function onDisconnect() {
  webrtc.disconnect();
  setConnectionStatus({
    state: "idle",
    deviceName: null,
    deviceId: null,
    connectedAt: null,
    bytesIn: connectionStatus.bytesIn,
    bytesOut: connectionStatus.bytesOut
  });
}
function createWindow() {
  const win = new electron.BrowserWindow({
    width: 900,
    height: 620,
    minWidth: 800,
    minHeight: 560,
    show: false,
    titleBarStyle: process.platform === "darwin" ? "hiddenInset" : "default",
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path__namespace.join(__dirname, "preload.js"),
      sandbox: false
    },
    backgroundColor: "#0D0D0D"
  });
  const rendererPath = path__namespace.join(__dirname, "..", "dist-renderer", "index.html");
  const useViteDev = isDev && process.env.ELECTRON_VITE_DEV === "1";
  if (useViteDev) {
    win.loadURL("http://localhost:5173").catch(() => win.loadFile(rendererPath));
  } else {
    win.loadFile(rendererPath);
  }
  win.once("ready-to-show", () => win.show());
  win.on("closed", () => {
    mainWindow = null;
  });
  win.on("close", (e) => {
    if (!isQuitting) {
      e.preventDefault();
      win.hide();
    }
  });
  return win;
}
function initServices() {
  const deviceId = getOrCreateDeviceID(store);
  const hostCode = getOrCreateHostCode(store);
  const signalingUrl = getSignalingURL();
  signaling = new SignalingClient(signalingUrl);
  signaling.on("connected", () => {
  });
  signaling.on("disconnected", () => {
  });
  signaling.on("offer", async (sdp, fromSessionId) => {
    try {
      const answerSdp = await webrtc.handleOffer(sdp, fromSessionId, void 0, fromSessionId);
      if (answerSdp) {
        signaling.sendAnswer(answerSdp, fromSessionId);
      }
    } catch (err) {
      console.error("WebRTC handleOffer failed:", err);
    }
  });
  signaling.on("ice", (candidate) => {
    webrtc.addICECandidate(candidate);
  });
  signaling.on("incomingConnection", (sessionId) => {
    setConnectionStatus((prev) => ({
      ...prev,
      state: "verifying"
    }));
  });
  signaling.on("mobileDisconnected", () => {
    onDisconnect();
  });
  webrtc.on("ice", (candidate) => {
    const remoteSessionId = webrtc.getRemoteSessionId();
    if (remoteSessionId) signaling.sendICE(JSON.stringify(candidate), remoteSessionId);
  });
  webrtc.on("connectionState", (state) => {
    if (state === "connected") {
      const { deviceId: id, deviceName: name } = webrtc.getRemoteDevice();
      setConnectionStatus({
        state: "connected",
        deviceName: name,
        deviceId: id,
        connectedAt: Date.now(),
        bytesIn: 0,
        bytesOut: 0
      });
      if (electron.Notification.isSupported()) {
        new electron.Notification({ title: "Device Connected", body: name ? `${name} connected` : "Device connected" }).show();
      }
    } else if (state === "closed") {
      setConnectionStatus((prev) => ({
        ...prev,
        state: "idle",
        deviceName: null,
        deviceId: null,
        connectedAt: null
      }));
    }
  });
  webrtc.on("bytesUpdate", (bytesIn, bytesOut) => {
    setConnectionStatus((prev) => ({ ...prev, bytesIn, bytesOut }));
  });
  signaling.connect(hostCode, deviceId);
}
electron.app.whenReady().then(() => {
  if (process.platform === "darwin") {
    electron.app.dock?.hide();
  }
  const encryptionKey = getEncryptionKey();
  store = createElectronStore(encryptionKey);
  getOrCreateDeviceID(store);
  const settings = store.get("settings", {});
  const ptyOptions = {
    shellPreference: settings.shell ?? "auto",
    shellCustomPath: settings.shellCustomPath
  };
  webrtc = new WebRTCService(store, ptyOptions, settings.turnServer ?? null);
  mainWindow = createWindow();
  createTray(mainWindow, {
    onLaunchAtLoginToggle: (checked) => {
      setLaunchAtLogin(store, checked);
    }
  });
  enableLaunchAtLogin(store);
  registerAllIPC({
    store,
    getConnectionStatus,
    onDisconnect
  });
  initServices();
});
electron.app.on("window-all-closed", () => {
  if (process.platform !== "darwin") electron.app.quit();
});
electron.app.on("activate", () => {
  if (mainWindow) mainWindow.show();
});
electron.app.on("before-quit", () => {
  isQuitting = true;
  destroyTray();
  signaling?.disconnect();
});
//# sourceMappingURL=index.js.map
