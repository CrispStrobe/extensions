// Unit tests for the Brickwright ESP32 BLE Bridge transports across
// ev3_universal.js, legonxt_transpile_universal.js, lego_rcx.js, and
// powerfunctions.js, plus EV3 Direct Wi-Fi (TCP 5555).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";

const EXT_DIR = path.join(
  import.meta.dirname,
  "..",
  "extensions",
  "CrispStrobe"
);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const NUS_SERVICE = "6e400001-b5a3-f393-e0a9-e50e24dcca9e";
const NUS_RX = "6e400002-b5a3-f393-e0a9-e50e24dcca9e";
const NUS_TX = "6e400003-b5a3-f393-e0a9-e50e24dcca9e";
const NUS_CTRL = "6e400004-b5a3-f393-e0a9-e50e24dcca9e";

function buildStatusTLV({
  version = 1,
  mode = 1,
  linkState = 3,
  rssi = -52,
  attMtu = 185,
  txFrames = 12,
  rxFrames = 9,
  errCount = 0,
} = {}) {
  const buf = new ArrayBuffer(12);
  const view = new DataView(buf);
  view.setUint8(0, version);
  view.setUint8(1, mode);
  view.setUint8(2, linkState);
  view.setInt8(3, rssi);
  view.setUint16(4, attMtu, true);
  view.setUint16(6, txFrames, true);
  view.setUint16(8, rxFrames, true);
  view.setUint16(10, errCount, true);
  return view;
}

/**
 * In-memory Web Bluetooth device emulating a Brickwright ESP32 BLE Bridge.
 */
function createMockBleBridgeDevice({
  name = "BW-EV3-1234",
  status = buildStatusTLV(),
  onRxWrite = null,
} = {}) {
  const rxWrites = [];
  const ctrlWrites = [];
  const txListeners = [];
  const ctrlListeners = [];
  const disconnectListeners = [];

  const emitTx = (bytes) => {
    const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const view = new DataView(arr.buffer, arr.byteOffset, arr.byteLength);
    for (const fn of txListeners) {
      fn({ target: { value: view } });
    }
  };

  const rxChar = {
    writeValueWithoutResponse(chunk) {
      const copy = new Uint8Array(chunk);
      rxWrites.push(copy);
      if (onRxWrite) onRxWrite(copy, emitTx);
      return Promise.resolve();
    },
    writeValue(chunk) {
      return this.writeValueWithoutResponse(chunk);
    },
  };

  const txChar = {
    addEventListener(type, fn) {
      if (type === "characteristicvaluechanged") txListeners.push(fn);
    },
    removeEventListener(type, fn) {
      const i = txListeners.indexOf(fn);
      if (i >= 0) txListeners.splice(i, 1);
    },
    startNotifications() {
      return Promise.resolve();
    },
  };

  const ctrlChar = {
    addEventListener(type, fn) {
      if (type === "characteristicvaluechanged") ctrlListeners.push(fn);
    },
    removeEventListener(type, fn) {
      const i = ctrlListeners.indexOf(fn);
      if (i >= 0) ctrlListeners.splice(i, 1);
    },
    startNotifications() {
      return Promise.resolve();
    },
    readValue() {
      return Promise.resolve(status);
    },
    writeValueWithoutResponse(chunk) {
      ctrlWrites.push(new Uint8Array(chunk));
      return Promise.resolve();
    },
    writeValue(chunk) {
      return this.writeValueWithoutResponse(chunk);
    },
  };

  const service = {
    getCharacteristic(uuid) {
      if (uuid === NUS_RX) return Promise.resolve(rxChar);
      if (uuid === NUS_TX) return Promise.resolve(txChar);
      if (uuid === NUS_CTRL) return Promise.resolve(ctrlChar);
      return Promise.reject(new Error(`Unknown characteristic: ${uuid}`));
    },
  };

  const device = {
    name,
    addEventListener(type, fn) {
      if (type === "gattserverdisconnected") disconnectListeners.push(fn);
    },
    removeEventListener(type, fn) {
      const i = disconnectListeners.indexOf(fn);
      if (i >= 0) disconnectListeners.splice(i, 1);
    },
    gatt: {
      connected: false,
      connect() {
        this.connected = true;
        return Promise.resolve({
          getPrimaryService(uuid) {
            if (uuid !== NUS_SERVICE) {
              return Promise.reject(new Error(`Unknown service: ${uuid}`));
            }
            return Promise.resolve(service);
          },
        });
      },
      disconnect() {
        this.connected = false;
      },
    },
  };

  return {
    device,
    rxWrites,
    ctrlWrites,
    emitTx,
    drop() {
      device.gatt.connected = false;
      for (const handler of [...disconnectListeners])
        handler({ target: device });
    },
    listenerCount: () =>
      txListeners.length + ctrlListeners.length + disconnectListeners.length,
  };
}

function loadExtensionFile(filename, extraGlobals = {}) {
  const fullPath = path.join(EXT_DIR, filename);
  const source = fs.readFileSync(fullPath, "utf8");
  let registered = null;
  const quiet = () => {};
  const timeout = (fn, ms) => {
    const timer = setTimeout(fn, ms);
    if (ms >= 1000) timer.unref();
    return timer;
  };
  const runtime = {
    on: quiet,
    emit: quiet,
    registerPeripheralExtension: quiet,
    getScratchLinkSocket: () => null,
    ...(extraGlobals.runtime || {}),
  };
  const context = vm.createContext({
    console: Object.fromEntries(
      [
        "log",
        "info",
        "debug",
        "trace",
        "warn",
        "error",
        "group",
        "groupEnd",
      ].map((k) => [k, quiet])
    ),
    window: {
      addEventListener: quiet,
      setTimeout: timeout,
      clearTimeout,
    },
    navigator: extraGlobals.navigator || {},
    btoa,
    atob,
    setTimeout: timeout,
    clearTimeout,
    setInterval: (fn, ms) => setInterval(fn, ms).unref(),
    clearInterval,
    Scratch: {
      vm: { runtime },
      extensions: {
        unsandboxed: true,
        register(instance) {
          registered = instance;
        },
      },
      Cast: { toNumber: Number, toString: String },
      BlockType: {
        COMMAND: "command",
        REPORTER: "reporter",
        BOOLEAN: "Boolean",
        LABEL: "label",
      },
      ArgumentType: { STRING: "string", NUMBER: "number" },
    },
    ...extraGlobals.globals,
  });
  vm.runInContext(source, context, { filename: fullPath });
  assert.ok(registered, `${filename} did not register an extension`);
  return { extension: registered, runtime, source };
}

// ---------------------------------------------------------------------------
// 1. Syntax checks (`node --check`)
// ---------------------------------------------------------------------------

test("all bridge-enabled extensions pass node --check syntax verification", () => {
  for (const file of [
    "ev3_universal.js",
    "legonxt_transpile_universal.js",
    "lego_rcx.js",
    "powerfunctions.js",
  ]) {
    execFileSync(process.execPath, ["--check", path.join(EXT_DIR, file)]);
  }
});

// ---------------------------------------------------------------------------
// 2. Unified GATT profile & Status TLV across all 4 extensions
// ---------------------------------------------------------------------------

test("all 4 extensions expose the unified Brickwright NUS GATT UUIDs and decode 12-byte Status TLV", () => {
  const ev3 =
    loadExtensionFile("ev3_universal.js").extension._esp32BridgeProtocol;
  const nxt = loadExtensionFile("legonxt_transpile_universal.js").extension
    ._esp32BridgeProtocol;
  const rcx = loadExtensionFile("lego_rcx.js").extension._esp32BridgeProtocol;
  const pf = loadExtensionFile("powerfunctions.js").extension._protocol;

  const tlv = buildStatusTLV({
    version: 1,
    mode: 5,
    linkState: 3,
    rssi: -61,
    attMtu: 247,
    txFrames: 42,
    rxFrames: 17,
    errCount: 2,
  });

  for (const [label, proto] of [
    ["ev3", ev3],
    ["nxt", nxt],
    ["rcx", rcx],
    ["pf", pf],
  ]) {
    assert.equal(proto.SERVICE_UUID, NUS_SERVICE, `${label} SERVICE_UUID`);
    assert.equal(proto.RX_UUID, NUS_RX, `${label} RX_UUID`);
    assert.equal(proto.TX_UUID, NUS_TX, `${label} TX_UUID`);
    assert.equal(proto.CTRL_UUID, NUS_CTRL, `${label} CTRL_UUID`);

    const decoded = proto.decodeStatusTLV(tlv);
    assert.deepEqual(
      { ...decoded },
      {
        version: 1,
        mode: 5,
        linkState: 3,
        rssi: -61,
        attMtu: 247,
        txFrames: 42,
        rxFrames: 17,
        errCount: 2,
      },
      `${label} decodeStatusTLV`
    );
    assert.equal(proto.decodeStatusTLV(new Uint8Array(8)), null);

    const chunks = proto.chunkBytes(new Uint8Array(45), 23);
    assert.deepEqual(
      Array.from(chunks, (c) => c.length),
      [20, 20, 5],
      `${label} chunkBytes at MTU 23`
    );
  }
});

// ---------------------------------------------------------------------------
// 3. EV3 ESP32 BLE Bridge + EV3 Direct Wi-Fi (TCP 5555)
// ---------------------------------------------------------------------------

test("ev3: connectionModes menu includes esp32ble and wifi5555", () => {
  const { extension } = loadExtensionFile("ev3_universal.js");
  const values = extension
    .getInfo()
    .menus.connectionModes.items.map((item) => item.value);
  assert.ok(values.includes("esp32ble"), "missing esp32ble mode");
  assert.ok(values.includes("wifi5555"), "missing wifi5555 mode");
});

test("ev3: ESP32 BLE Bridge roundtrip sends target control, chunks direct commands, and reassembles fragmented replies", async () => {
  let receivedFrame = null;
  const mock = createMockBleBridgeDevice({
    name: "BW-EV3-BEEF",
    status: buildStatusTLV({ mode: 1, attMtu: 23 }),
    onRxWrite(chunk, emitTx) {
      receivedFrame = chunk;
      // If DIRECT_COMMAND_REPLY (0x00), reply with float32 37.5 split across two BLE notifications
      if (chunk.length >= 5 && chunk[4] === 0x00) {
        const reply = Buffer.alloc(9);
        reply.writeUInt16LE(7, 0);
        reply[2] = chunk[2];
        reply[3] = chunk[3];
        reply[4] = 0x02; // DIRECT_REPLY
        reply.writeFloatLE(37.5, 5);
        setTimeout(() => {
          emitTx(reply.subarray(0, 4));
          emitTx(reply.subarray(4));
        }, 2);
      }
    },
  });

  const { extension } = loadExtensionFile("ev3_universal.js", {
    navigator: {
      bluetooth: {
        requestDevice: () => Promise.resolve(mock.device),
      },
    },
  });

  await extension.setMode({ MODE: "esp32ble" });
  const ok = await extension.connect({ PARAM: "EV3-Lab" });
  assert.equal(ok, true);
  assert.equal(extension.isConnected(), true);

  // Control writes: SET_TARGET (0x02 + "EV3-Lab") and RECONNECT (0x03)
  assert.equal(mock.ctrlWrites.length, 2);
  assert.equal(mock.ctrlWrites[0][0], 0x02);
  assert.equal(
    Buffer.from(mock.ctrlWrites[0].slice(1)).toString("ascii"),
    "EV3-Lab"
  );
  assert.deepEqual(Array.from(mock.ctrlWrites[1]), [0x03]);

  const sensorVal = await extension.ev3.getSensor(0, 0, 0);
  assert.ok(receivedFrame);
  assert.equal(sensorVal, 37.5);
  await extension.disconnect();
  assert.equal(extension.isConnected(), false);
});

test("ev3: Direct Wi-Fi TCP 5555 sends unlock handshake, strips Accept:EV340 banner, and exchanges commands", async () => {
  const tcpWrites = [];
  let dataHandler = null;
  const { extension } = loadExtensionFile("ev3_universal.js", {
    runtime: {
      openTcpSocket(ip, port) {
        assert.equal(ip, "192.168.1.42");
        assert.equal(port, 5555);
        return Promise.resolve({
          onData(fn) {
            dataHandler = fn;
          },
          onClose() {},
          write(bytes) {
            const copy = new Uint8Array(bytes);
            tcpWrites.push(copy);
            if (tcpWrites.length === 1 && dataHandler) {
              dataHandler(Buffer.from("Accept:EV340\r\n\r\n"));
            } else if (copy.length >= 5 && copy[4] === 0x00 && dataHandler) {
              const reply = Buffer.alloc(9);
              reply.writeUInt16LE(7, 0);
              reply[2] = copy[2];
              reply[3] = copy[3];
              reply[4] = 0x02;
              reply.writeFloatLE(99.0, 5);
              setTimeout(() => dataHandler(reply), 2);
            }
            return Promise.resolve();
          },
          close() {},
        });
      },
    },
  });

  const handshake = Buffer.from(
    extension._esp32BridgeProtocol.buildWiFiUnlockHandshake("001653112233")
  ).toString("ascii");
  assert.equal(
    handshake,
    "GET /target?sn=001653112233 VMTP1.0\r\nProtocol: EV3\r\n\r\n"
  );

  await extension.setMode({ MODE: "wifi5555" });
  const ok = await extension.connect({ PARAM: "192.168.1.42:5555" });
  assert.equal(ok, true);
  assert.match(
    Buffer.from(tcpWrites[0]).toString("ascii"),
    /^GET \/target\?sn=.* VMTP1\.0\r\nProtocol: EV3\r\n\r\n$/
  );

  const val = await extension.ev3.getSensor(0, 0, 0);
  assert.equal(val, 99);
  await extension.disconnect();
});

// ---------------------------------------------------------------------------
// 4. NXT ESP32 BLE Bridge
// ---------------------------------------------------------------------------

test("nxt: ESP32 BLE Bridge connects, enables keepalive, and roundtrips framed NXT telegrams", async () => {
  const mock = createMockBleBridgeDevice({
    name: "BW-NXT-CAFE",
    status: buildStatusTLV({ mode: 2, attMtu: 64 }),
    onRxWrite(chunk, emitTx) {
      if (chunk.length < 4) return;
      const opcode = chunk[3];
      const sendReply = (telegram) => {
        const framed = Buffer.alloc(telegram.length + 2);
        framed.writeUInt16LE(telegram.length, 0);
        telegram.copy(framed, 2);
        setTimeout(() => {
          emitTx(framed.subarray(0, 5));
          emitTx(framed.subarray(5));
        }, 2);
      };
      if (opcode === 0x88) {
        // GET_FIRMWARE_VERSION reply
        sendReply(Buffer.from([0x02, 0x88, 0x00, 0x1f, 0x01, 0x7c, 0x01]));
      } else if (opcode === 0x06) {
        // GETOUTPUTSTATE reply
        const reply = Buffer.alloc(25);
        reply[0] = 0x02;
        reply[1] = 0x06;
        reply[3] = chunk[4];
        reply.writeInt32LE(4321, 21);
        sendReply(reply);
      }
    },
  });

  const { extension } = loadExtensionFile("legonxt_transpile_universal.js", {
    navigator: {
      bluetooth: {
        requestDevice: () => Promise.resolve(mock.device),
      },
    },
  });

  const modes = extension
    .getInfo()
    .menus.connectionMode.items.map((i) => i.value);
  assert.ok(modes.includes("esp32ble"), "NXT missing esp32ble mode");

  assert.equal(extension.setConnectionMode({ MODE: "esp32ble" }), true);
  const ok = await extension.peripheral.connect("NXT-1");
  assert.equal(ok, true);
  assert.equal(extension.isConnected(), true);

  // Control writes: SET_OPTIONS keepalive (0x05 0x04), SET_TARGET (0x02 "NXT-1"), RECONNECT (0x03)
  assert.deepEqual(Array.from(mock.ctrlWrites[0]), [0x05, 0x04]);
  assert.equal(mock.ctrlWrites[1][0], 0x02);
  assert.deepEqual(Array.from(mock.ctrlWrites[2]), [0x03]);

  const rot = await extension.getMotorRotationCount({ PORT: "B" });
  assert.equal(rot, 4321);

  await extension.peripheral.disconnect();
  assert.equal(extension.isConnected(), false);
});

// ---------------------------------------------------------------------------
// 5. RCX ESP32 BLE IR Bridge
// ---------------------------------------------------------------------------

test("rcx: 38 kHz IR framing encodes/decodes 55 FF 00 complement pairs and rejects corrupt frames", () => {
  const { extension } = loadExtensionFile("lego_rcx.js");
  const P = extension._esp32BridgeProtocol;

  const wire = P.encodeRcxFrame([0x10]); // ALIVE
  assert.deepEqual(
    Array.from(wire),
    [0x55, 0xff, 0x00, 0x10, 0xef, 0x10, 0xef]
  );

  const decoded = P.decodeRcxFrame(wire);
  assert.equal(decoded.ok, true);
  assert.deepEqual(Array.from(decoded.payload), [0x10]);

  // Corrupt complement byte -> rejected
  const badComp = new Uint8Array(wire);
  badComp[4] ^= 0x01;
  assert.equal(P.decodeRcxFrame(badComp).ok, false);

  // Corrupt checksum -> rejected
  const badCk = new Uint8Array(wire);
  badCk[5] = 0x11;
  badCk[6] = 0xee;
  assert.equal(P.decodeRcxFrame(badCk).ok, false);
});

test("rcx: ESP32 BLE IR Bridge enables echo suppression, pings RCX, and sends live motor/tone commands", async () => {
  const { extension } = loadExtensionFile("lego_rcx.js");
  const P = extension._esp32BridgeProtocol;

  const mock = createMockBleBridgeDevice({
    name: "BW-RCX-0042",
    status: buildStatusTLV({ mode: 3, attMtu: 23 }),
    onRxWrite(chunk, emitTx) {
      const dec = P.decodeRcxFrame(chunk);
      if (dec.ok && (dec.payload[0] & 0xf7) === 0x10) {
        const replyWire = P.encodeRcxFrame([0xe7]);
        setTimeout(() => emitTx(replyWire), 2);
      }
    },
  });

  const info = extension.getInfo();
  const opcodes = info.blocks
    .filter((b) => typeof b === "object" && b.opcode)
    .map((b) => b.opcode);
  for (const op of [
    "connectBridge",
    "disconnectBridge",
    "isBridgeConnected",
    "pingBrick",
  ]) {
    assert.ok(opcodes.includes(op), `RCX missing block ${op}`);
  }

  const ok = await extension.connectBridge({ device: mock.device });
  assert.equal(ok, true);
  assert.equal(extension.isBridgeConnected(), true);
  // Echo suppression enabled via SET_OPTIONS (0x05, 0x01)
  assert.deepEqual(Array.from(mock.ctrlWrites[0]), [0x05, 0x01]);

  assert.equal(await extension.pingBrick(), true);
  await extension.setPower({ PORTS: "AB", POWER: 5 });
  await extension.motorOn({ PORTS: "AB", DIR: "forward" });
  await extension.playTone({ FREQ: 440, SECONDS: 0.5 });

  // Verify every transmitted RX frame is a valid RCX wire frame and toggle bit alternates
  assert.equal(mock.rxWrites.length, 5);
  const decodedOps = mock.rxWrites.map((w) => {
    const d = P.decodeRcxFrame(w);
    assert.equal(d.ok, true);
    return d.payload;
  });
  assert.equal(decodedOps[0][0] & 0x08, 0x00); // toggle 0 (ALIVE)
  assert.equal(decodedOps[1][0] & 0x08, 0x08); // toggle 1 (SET_MOTOR_POWER)
  assert.deepEqual(Array.from(decodedOps[1].slice(1)), [0x03, 0x02, 0x05]);
  assert.equal(decodedOps[2][0] & 0x08, 0x00); // toggle 0 (SET_MOTOR_DIR)
  assert.equal(decodedOps[3][0] & 0x08, 0x08); // toggle 1 (SET_MOTOR_ON_OFF)
  assert.equal(decodedOps[4][0] & 0x08, 0x00); // toggle 0 (PLAY_TONE)
  assert.deepEqual(Array.from(decodedOps[4].slice(1)), [0xb8, 0x01, 50]);

  extension.disconnectBridge();
  assert.equal(extension.isBridgeConnected(), false);
});

// ---------------------------------------------------------------------------
// 6. Power Functions / Mould King / nRF24L01+ Extension
// ---------------------------------------------------------------------------

test("powerfunctions: metadata header, block registration, and 3-locale i18n are complete", () => {
  const { extension, source } = loadExtensionFile("powerfunctions.js");
  const headerId = /^\/\/ ID: (.+)$/m.exec(source)[1].trim();
  const info = extension.getInfo();
  assert.equal(headerId, info.id);
  assert.equal(info.id, "powerfunctions");

  const opcodes = info.blocks
    .filter((b) => typeof b === "object" && b.opcode)
    .map((b) => b.opcode);
  for (const expected of [
    "connect",
    "disconnect",
    "isConnected",
    "bridgeStatus",
    "pfSinglePwm",
    "pfComboPwm",
    "pfComboDirect",
    "pfSingleCst",
    "pfBrake",
    "pfFloat",
    "pfStopAll",
    "mk4Connect",
    "mk4SetChannel",
    "mk4SetAll",
    "mk4StopAll",
    "mk6Connect",
    "mk6SetChannel",
    "mk6StopAll",
    "rf24Send",
  ]) {
    assert.ok(opcodes.includes(expected), `missing block ${expected}`);
    assert.equal(typeof extension[expected], "function");
  }

  // Every t("pf.*") key appears once in en, de, fr
  const keys = new Set(
    [...source.matchAll(/t\("(pf\.[a-zA-Z0-9]+)"\)/g)].map((m) => m[1])
  );
  assert.ok(keys.size >= 20);
  for (const key of keys) {
    const matches = source.match(
      new RegExp(`"${key.replace(".", "\\.")}":`, "g")
    );
    assert.equal(
      matches ? matches.length : 0,
      3,
      `${key} must exist in en, de, and fr`
    );
  }
});

test("powerfunctions: PF 16-bit LRC, Mould King 4.0/6.0, and XN297 packet encoding match ESP32 bridge C core", () => {
  const { extension } = loadExtensionFile("powerfunctions.js");
  const P = extension._protocol;

  // LEGO PF RC v1.20: Single Output PWM, ch1 (0), toggle=0, red(A), fwd 7 (0x7)
  // N1=0x0, N2=0x4, N3=0x7 -> LRC = 0xF ^ 0 ^ 4 ^ 7 = 0xC -> 0x047C
  const w1 = P.pfEncodeSinglePwm(0, false, 0, 7);
  assert.equal(w1, 0x047c);
  assert.equal(P.pfVerifyLrc(w1), true);
  assert.equal(P.pfVerifyLrc(w1 ^ 0x0001), false);
  assert.deepEqual(
    Array.from(P.pfEncodeBleFrame(w1, 5)),
    [0xa5, 0x05, 0x04, 0x7c]
  );

  // Combo PWM: ch2 (1), addr=0, Escape=1 -> N1=0x5; pwmB=rev7(0x9), pwmA=fwd7(0x7)
  // LRC = 0xF ^ 5 ^ 9 ^ 7 = 0x4 -> 0x5974
  const w2 = P.pfEncodeComboPwm(1, false, 0x7, 0x9);
  assert.equal(w2, 0x5974);
  assert.equal(P.pfVerifyLrc(w2), true);

  // Combo Direct: ch4 (3), toggle=1 -> N1=0xB, N2=0x1, outA=fwd(1), outB=brake(3) -> N3=0xD
  // LRC = 0xF ^ 0xB ^ 0x1 ^ 0xD = 0x8 -> 0xB1D8
  const w3 = P.pfEncodeComboDirect(3, true, 1, 3);
  assert.equal(w3, 0xb1d8);
  assert.equal(P.pfVerifyLrc(w3), true);

  // Percentage mapping
  assert.equal(P.pfPercentToPwm(0), 0x0);
  assert.equal(P.pfPercentToPwm(100), 0x7);
  assert.equal(P.pfPercentToPwm(-100), 0x9);
  assert.equal(P.pfPercentToPwm(-15), 0xf);

  // Mould King 4.0 telegram & BLE envelope
  assert.deepEqual(
    Array.from(P.mk4BuildConnectTelegram()),
    [0xad, 0x7b, 0xa7, 0x80, 0x80, 0x80, 0x4f, 0x52]
  );
  assert.deepEqual(
    Array.from(P.mk4BuildChannelsTelegram([7, -7, 0, 3])),
    [0x7d, 0x7b, 0xa7, 0xf1, 0x8b, 0x80, 0x80, 0x80]
  );
  assert.deepEqual(Array.from(P.encodeMk4ConnectFrame()), [0xb5, 0x01, 0x00]);
  assert.deepEqual(
    Array.from(P.encodeMk4ChannelsFrame([7, -7, 0, 3])),
    [0xb5, 0x02, 0x04, 0x07, 0xf9, 0x00, 0x03]
  );

  // Mould King 6.0 telegram & BLE envelope
  assert.deepEqual(
    Array.from(P.mk6BuildChannelsTelegram(0, [7, -7, 0, 1, -1, 0])),
    [0x61, 0x7b, 0xa7, 0xf0, 0x10, 0x80, 0x90, 0x70, 0x80, 0x00]
  );
  assert.deepEqual(Array.from(P.encodeMk6ConnectFrame()), [0xb5, 0x03, 0x00]);
  assert.deepEqual(
    Array.from(P.encodeMk6ChannelsFrame(1, [7, 0, 0, 0, 0, -7])),
    [0xb5, 0x04, 0x07, 0x01, 0x07, 0x00, 0x00, 0x00, 0x00, 0xf9]
  );

  // nRF24L01+ / XN297 raw TX BLE envelope
  const xnFrame = P.encodeXn297BleFrame(37, "C1:C2:C3:C4:C5", "01 02 03");
  assert.deepEqual(
    Array.from(xnFrame),
    [0xb5, 0x20, 0x09, 37, 0xc1, 0xc2, 0xc3, 0xc4, 0xc5, 0x01, 0x02, 0x03]
  );
});

test("powerfunctions: simulated ESP32 BLE bridge roundtrip drives PF IR, Mould King 4.0/6.0, and nRF24 blocks", async () => {
  const mock = createMockBleBridgeDevice({
    name: "BW-PF-9001",
    status: buildStatusTLV({ mode: 5, attMtu: 64, txFrames: 3 }),
  });

  const { extension } = loadExtensionFile("powerfunctions.js");
  assert.equal(await extension.connect({ device: mock.device }), true);
  assert.equal(extension.isConnected(), true);
  assert.equal(extension.bridgeStatus(), "IR-Dual (MTU 64, TX 3)");

  await extension.pfSinglePwm({ CHANNEL: "1", OUTPUT: "red", POWER: 100 });
  await extension.pfBrake({ CHANNEL: "1", OUTPUT: "red" });
  await extension.pfComboPwm({ CHANNEL: "2", POWER_A: 100, POWER_B: -100 });
  await extension.mk4Connect();
  await extension.mk4SetChannel({ CHANNEL: "A", SPEED: 100 });
  await extension.mk4StopAll();
  await extension.mk6SetChannel({ MODULE: "2", CHANNEL: "F", SPEED: -100 });
  await extension.rf24Send({
    RF_CH: 40,
    ADDR: "C1C2C3C4C5",
    PAYLOAD: "AABBCCDD",
  });
  await wait(5);

  assert.equal(mock.rxWrites.length, 8);
  assert.deepEqual(Array.from(mock.rxWrites[0]), [0xa5, 0x05, 0x04, 0x7c]);
  // Toggle flipped on ch1 for brake (N1=0x8, N2=0x4, N3=0x8 -> LRC=0xB -> 0x848B)
  assert.deepEqual(Array.from(mock.rxWrites[1]), [0xa5, 0x05, 0x84, 0x8b]);
  assert.deepEqual(Array.from(mock.rxWrites[2]), [0xa5, 0x05, 0x59, 0x74]);
  assert.deepEqual(Array.from(mock.rxWrites[3]), [0xb5, 0x01, 0x00]);
  assert.deepEqual(
    Array.from(mock.rxWrites[4]),
    [0xb5, 0x02, 0x04, 0x07, 0x00, 0x00, 0x00]
  );
  assert.deepEqual(
    Array.from(mock.rxWrites[5]),
    [0xb5, 0x02, 0x04, 0x00, 0x00, 0x00, 0x00]
  );
  assert.deepEqual(
    Array.from(mock.rxWrites[6]),
    [0xb5, 0x04, 0x07, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0xf9]
  );
  assert.deepEqual(
    Array.from(mock.rxWrites[7]),
    [0xb5, 0x20, 0x0a, 40, 0xc1, 0xc2, 0xc3, 0xc4, 0xc5, 0xaa, 0xbb, 0xcc, 0xdd]
  );

  extension.disconnect();
  assert.equal(extension.isConnected(), false);
  assert.equal(extension.bridgeStatus(), "disconnected");
});

test("powerfunctions: replacement links start with all motor channels neutral", async () => {
  const { extension } = loadExtensionFile("powerfunctions.js");
  const a = createMockBleBridgeDevice();
  const b = createMockBleBridgeDevice();
  await extension.connect(a);
  await extension.mk4SetChannel({ CHANNEL: "A", SPEED: 100 });
  await extension.mk6SetChannel({ MODULE: 1, CHANNEL: "F", SPEED: -100 });
  await extension.connect(b);
  assert.equal(a.device.gatt.connected, false);
  await extension.mk4SetChannel({ CHANNEL: "B", SPEED: 100 });
  await extension.mk6SetChannel({ MODULE: 1, CHANNEL: "A", SPEED: 100 });
  assert.deepEqual(Array.from(b.rxWrites[0]), [0xb5, 2, 4, 0, 7, 0, 0]);
  assert.deepEqual(
    Array.from(b.rxWrites[1]),
    [0xb5, 4, 7, 0, 7, 0, 0, 0, 0, 0]
  );
  extension.disconnect();
});

test("powerfunctions: a stalled write and queued commands stay on the original link", async () => {
  const { extension } = loadExtensionFile("powerfunctions.js");
  const a = createMockBleBridgeDevice();
  const b = createMockBleBridgeDevice();
  await extension.connect(a);
  let release;
  extension.rxChar.writeValueWithoutResponse = () =>
    new Promise((resolve) => {
      release = resolve;
    });
  const first = extension.pfStopAll();
  await Promise.resolve();
  const queued = extension.mk4Connect();
  extension.disconnect();
  await extension.connect(b);
  const fresh = extension.mk6Connect();
  await Promise.resolve();
  const beforeRelease = b.rxWrites.length;
  release();
  await Promise.all([first, queued, fresh]);
  assert.equal(beforeRelease, 1);
  assert.equal(b.rxWrites.length, 1);
  extension.disconnect();
});

test("powerfunctions: closing the picker session cancels a late device selection", async () => {
  let choose;
  const navigator = {
    bluetooth: {
      requestDevice: () =>
        new Promise((resolve) => {
          choose = resolve;
        }),
    },
  };
  const { extension } = loadExtensionFile("powerfunctions.js", { navigator });
  const late = createMockBleBridgeDevice();
  const pending = extension.connect();
  extension.disconnect();
  choose(late.device);
  assert.equal(await pending, false);
  assert.equal(late.device.gatt.connected, false);
  assert.equal(extension.isConnected(), false);
});

test("powerfunctions: failed discovery releases the connection", async () => {
  const { extension } = loadExtensionFile("powerfunctions.js");
  const a = createMockBleBridgeDevice();
  const connect = a.device.gatt.connect.bind(a.device.gatt);
  a.device.gatt.connect = async () => {
    await connect();
    return {
      getPrimaryService: async () => {
        throw new Error("no bridge");
      },
    };
  };
  await assert.rejects(extension.connect(a), /no bridge/);
  assert.equal(a.device.gatt.connected, false);
  assert.equal(extension.device, null);
});

// Exercise the public connect paths. Each invocation must retire both
// unfinished discovery and any listeners left on the previous receiver.
async function bridgeFor(kind, requestDevice) {
  const files = {
    ev3: "ev3_universal.js",
    nxt: "legonxt_transpile_universal.js",
    rcx: "lego_rcx.js",
  };
  const { extension: ext } = loadExtensionFile(files[kind], {
    navigator: { bluetooth: { requestDevice } },
  });
  if (kind === "ev3") {
    await ext.setMode({ MODE: "esp32ble" });
    return {
      ext,
      connect: () => ext.connect({}),
      close: () => ext.disconnect(),
      ready: () => ext.isConnected(),
    };
  }
  if (kind === "nxt") {
    ext.setConnectionMode({ MODE: "esp32ble" });
    return {
      ext,
      connect: () => ext.connect({}),
      close: () => ext.peripheral.disconnect(),
      ready: () => ext.isConnected(),
    };
  }
  return {
    ext,
    connect: () => ext.connectBridge({}),
    close: () => ext.disconnectBridge(),
    ready: () => ext.isBridgeConnected(),
  };
}

function receiver() {
  // The NXT asks for a firmware version on connection.
  return createMockBleBridgeDevice({
    onRxWrite(chunk, reply) {
      if (chunk[3] === 0x88) reply([7, 0, 2, 0x88, 0, 31, 1, 124, 1]);
    },
  });
}

for (const kind of ["ev3", "nxt", "rcx"]) {
  test(kind + ": a cancelled chooser cannot open a bridge", async () => {
    let pick;
    const bridge = await bridgeFor(
      kind,
      () =>
        new Promise((resolve) => {
          pick = resolve;
        })
    );
    const a = receiver();
    const pending = bridge.connect();
    await bridge.close();
    pick(a.device);
    assert.equal(await pending, false);
    assert.equal(a.device.gatt.connected, false);
    assert.equal(bridge.ready(), false);
  });

  test(
    kind + ": a late discovery failure cannot close the replacement link",
    async () => {
      const a = receiver(),
        b = receiver();
      let fail, started;
      const waiting = new Promise((resolve) => {
        started = resolve;
      });
      a.device.gatt.connect = async function () {
        this.connected = true;
        return {
          getPrimaryService: () =>
            new Promise((resolve, reject) => {
              fail = reject;
              started();
            }),
        };
      };
      const devices = [a.device, b.device];
      const bridge = await bridgeFor(kind, async () => devices.shift());
      const old = bridge.connect();
      await waiting;
      assert.equal(await bridge.connect(), true);
      fail(new Error("late discovery"));
      assert.equal(await old, false);
      assert.equal(a.device.gatt.connected, false);
      assert.equal(bridge.ready(), true);
      await bridge.close();
      assert.equal(b.device.gatt.connected, false);
    }
  );

  test(
    kind + ": link loss during discovery leaves no listeners or active session",
    async () => {
      const a = receiver();
      let finish, started;
      const waiting = new Promise((resolve) => {
        started = resolve;
      });
      const original = a.device.gatt.connect.bind(a.device.gatt);
      a.device.gatt.connect = async () => {
        const server = await original();
        const discover = server.getPrimaryService;
        server.getPrimaryService = (uuid) =>
          new Promise((resolve) => {
            finish = () => resolve(discover(uuid));
            started();
          });
        return server;
      };
      const bridge = await bridgeFor(kind, async () => a.device);
      const pending = bridge.connect();
      await waiting;
      a.drop();
      finish();
      assert.equal(await pending, false);
      assert.equal(bridge.ready(), false);
      assert.equal(a.listenerCount(), 0);
      assert.equal(a.ctrlWrites.length, 0);
    }
  );

  test(
    kind +
      ": disconnect after setup frees listeners and allows a different mode",
    async () => {
      const a = receiver();
      const bridge = await bridgeFor(kind, async () => a.device);
      assert.equal(await bridge.connect(), true);
      await wait(1);
      a.drop();
      assert.equal(bridge.ready(), false);
      assert.equal(a.listenerCount(), 0);
      if (kind === "nxt")
        assert.equal(bridge.ext.setConnectionMode({ MODE: "direct" }), true);
    }
  );
}

test("rcx: two simultaneous reporters wait for their own replies", async () => {
  const a = receiver();
  const bridge = await bridgeFor("rcx", async () => a.device);
  await bridge.connect();
  const { bleBridge: ir, _esp32BridgeProtocol: proto } = bridge.ext;
  const first = ir.sendCommand(0x10, [], true, 250);
  const second = ir.sendCommand(0x10, [], true, 250);
  await wait(1);
  assert.equal(a.rxWrites.length, 1);
  a.emitTx(proto.encodeRcxFrame([0xe7]));
  assert.deepEqual(Array.from(await first), [0xe7]);
  await wait(1);
  assert.equal(a.rxWrites.length, 2);
  a.emitTx(proto.encodeRcxFrame([0xef]));
  assert.deepEqual(Array.from(await second), [0xef]);
  await bridge.close();
});

for (const kind of ["rcx", "nxt"]) {
  test(
    kind +
      ": failed BLE write retires its reporter and the next command still runs",
    async () => {
      const a = receiver();
      const bridge = await bridgeFor(kind, async () => a.device);
      await bridge.connect();
      await wait(1);
      const backend =
        kind === "rcx"
          ? bridge.ext.bleBridge
          : bridge.ext.peripheral._esp32BleBackend;
      const original = backend.rxChar.writeValueWithoutResponse;
      backend.rxChar.writeValueWithoutResponse = async () => {
        throw new Error("failed write");
      };
      const send = (reply) =>
        kind === "rcx"
          ? backend.sendCommand(0x10, [], reply)
          : backend.sendTelegram(0x0b, [], reply);
      await assert.rejects(send(true), /failed write/);
      if (kind === "rcx") assert.equal(backend._pending, null);
      else assert.equal(backend.requests.size, 0);
      backend.rxChar.writeValueWithoutResponse = original;
      const before = a.rxWrites.length;
      await send(false);
      assert.equal(a.rxWrites.length, before + 1);
      await bridge.close();
    }
  );
}

for (const kind of ["ev3", "nxt", "rcx"]) {
  test(
    kind +
      ": a late GATT connection cannot disconnect a newer session on the same device",
    async () => {
      const a = receiver();
      const bridge = await bridgeFor(kind, async () => a.device);
      let finish, started;
      const connecting = new Promise((resolve) => {
        started = resolve;
      });
      const original = a.device.gatt.connect.bind(a.device.gatt);
      a.device.gatt.connect = () =>
        new Promise((resolve) => {
          finish = () => resolve(original());
          started();
        });
      const first = bridge.connect();
      await connecting;
      a.device.gatt.connect = original;
      assert.equal(await bridge.connect(), true);
      finish();
      assert.equal(await first, false);
      assert.equal(a.device.gatt.connected, true);
      assert.equal(bridge.ready(), true);
      await bridge.close();
      assert.equal(a.listenerCount(), 0);
    }
  );
}

for (const kind of ["rcx", "nxt"]) {
  test(
    kind +
      ": disconnect settles both a stalled write and the command waiting behind it",
    async () => {
      const a = receiver(),
        b = receiver();
      const devices = [a.device, b.device];
      const bridge = await bridgeFor(kind, async () => devices.shift());
      await bridge.connect();
      await wait(1);
      const backend =
        kind === "rcx"
          ? bridge.ext.bleBridge
          : bridge.ext.peripheral._esp32BleBackend;
      let started;
      const writing = new Promise((resolve) => {
        started = resolve;
      });
      backend.rxChar.writeValueWithoutResponse = () =>
        new Promise(() => started());
      const send = () =>
        kind === "rcx"
          ? bridge.ext.motorOn({ PORTS: "AB", DIR: "forward" })
          : backend.sendTelegram(4, [], false);
      const result = Promise.allSettled([send(), send()]);
      await writing;
      await bridge.close();
      await bridge.connect();
      const states = await Promise.race([result, wait(100).then(() => null)]);
      assert.ok(
        states,
        "a missing write acknowledgment must not hold the project open"
      );
      assert.equal(states[0].status, "rejected");
      assert.match(states[0].reason.message, /Disconnected/);
      await wait(1);
      assert.equal(
        b.rxWrites.length,
        kind === "rcx" ? 0 : 1,
        "only the NXT firmware probe is expected"
      );
      await bridge.close();
    }
  );
}

async function wifiBrick(runtime, globals = {}) {
  const { extension } = loadExtensionFile("ev3_universal.js", {
    runtime,
    globals,
  });
  await extension.setMode({ MODE: "wifi5555" });
  return extension;
}

function sensorReply(frame, value) {
  const reply = Buffer.from([7, 0, frame[2], frame[3], 2, 0, 0, 0, 0]);
  reply.writeFloatLE(value, 5);
  return reply;
}

test("ev3: native Wi-Fi owns the handshake and exchanges complete frames", async () => {
  let closed = 0;
  let frames = 0;
  const brick = await wifiBrick({
    openTcpSocket() {
      assert.fail("raw TCP should not run");
    },
    openEv3Wifi({ host, port, serial }) {
      assert.deepEqual([host, port, serial], ["::1", 5556, "001653ABCDEF"]);
      return {
        ready: Promise.resolve(),
        close() {
          closed++;
        },
        exchange(frame) {
          frames++;
          assert.equal(frame[4], 0);
          return sensorReply(frame, 41.25);
        },
      };
    },
  });
  assert.equal(await brick.connect({ PARAM: "[::1]:5556#001653ABCDEF" }), true);
  assert.equal(await brick.ev3.getSensor(0, 0, 0), 41.25);
  await brick.disconnect();
  assert.deepEqual([frames, closed], [1, 1]);
});

test("ev3: invalid targets never reach a host, denied native connection never falls through", async () => {
  let native = 0,
    raw = 0,
    relay = 0;
  const brick = await wifiBrick(
    {
      openEv3Wifi() {
        native++;
        return { ready: Promise.reject(new Error("denied")) };
      },
      openTcpSocket() {
        raw++;
      },
    },
    {
      WebSocket: class {
        constructor() {
          relay++;
          throw new Error();
        }
      },
    }
  );
  for (const param of [
    "brick:0",
    "brick:5555x",
    "brick:65536",
    "brick:",
    "brick#bad serial",
    "example.org/path",
    "https://host",
  ]) {
    assert.equal(await brick.connect({ PARAM: param }), false, param);
  }
  assert.equal(native, 0);
  assert.equal(await brick.connect({ PARAM: "brick.local" }), false);
  assert.deepEqual([native, raw, relay], [1, 0, 0]);
  assert.equal(brick.ev3.backend, null);
});

test("ev3: delayed raw TCP connection closes on replacement and cannot send an unlock", async () => {
  let finish,
    closed = 0,
    writes = 0;
  const brick = await wifiBrick({
    openTcpSocket(host) {
      assert.equal(this, brick.runtime);
      if (host === "old")
        return new Promise((resolve) => {
          finish = resolve;
        });
      return {
        write() {
          writes++;
        },
        close() {},
      };
    },
  });
  const old = brick.connect({ PARAM: "old" });
  assert.equal(await brick.connect({ PARAM: "new" }), true);
  finish({
    close() {
      closed++;
    },
    write() {
      writes++;
    },
  });
  assert.equal(await old, false);
  assert.deepEqual([closed, writes], [1, 1]);
  assert.equal(brick.isConnected(), true);
  await brick.disconnect();
});

test("ev3: fragmented TCP unlock plus partial sensor reply, stale close, failed write", async () => {
  const sockets = [];
  const brick = await wifiBrick({
    openTcpSocket() {
      const socket = {
        onClose(fn) {
          this.drop = fn;
        },
        onData(fn) {
          this.receive = fn;
        },
        async write(bytes) {
          if (bytes[0] === 71) this.receive(Buffer.from("Acc"));
          else if (sockets.length === 1) {
            const reply = sensorReply(bytes, 42);
            this.receive(Buffer.from("ept:EV340\r"));
            this.receive(
              Buffer.concat([Buffer.from("\n\r\n"), reply.subarray(0, 3)])
            );
            this.receive(reply.subarray(3));
          } else throw new Error("offline");
        },
        close() {},
      };
      sockets.push(socket);
      return socket;
    },
  });
  assert.equal(await brick.connect({ PARAM: "brick" }), true);
  assert.equal(await brick.ev3.getSensor(0, 0, 0), 42);
  await brick.connect({ PARAM: "new" });
  sockets[0].drop();
  sockets[0].receive(Buffer.from([0xff, 0xff]));
  assert.equal(brick.ev3.readBuffer.length, 0);
  assert.equal(brick.isConnected(), true);
  assert.equal(await brick.ev3.getSensor(0, 0, 0), 0);
  assert.equal(brick.isConnected(), false);
  assert.equal(brick.ev3.pendingRequests.size, 0);
});

test("ev3: explicit relay takes precedence, settles early close and ignores late open", async () => {
  let ws;
  const brick = await wifiBrick(
    {
      openEv3Wifi() {
        assert.fail();
      },
    },
    {
      WebSocket: class {
        constructor(url) {
          this.url = url;
          ws = this;
        }
        close() {
          this.onclose();
        }
      },
    }
  );
  const result = brick.connect({ PARAM: "wss://my.example/bridge" });
  assert.equal(ws.url, "wss://my.example/bridge");
  ws.onclose();
  assert.equal(await result, false);
  ws.onopen();
  assert.equal(brick.isConnected(), false);
});

test("ev3: browser relay preserves configured host, SSL, serial and binary data", async () => {
  let ws;
  const brick = await wifiBrick(
    {},
    {
      ArrayBuffer,
      WebSocket: class {
        static OPEN = 1;
        constructor(url) {
          this.url = url;
          ws = this;
          this.readyState = 1;
        }
        send(data) {
          this.onmessage({
            data: Uint8Array.from(sensorReply(data, 19)).buffer,
          });
        }
        close() {
          this.onclose();
        }
      },
    }
  );
  brick.setBridgeHost({ URL: "relay.local" });
  brick.setBridgePort({ PORT: "8899" });
  brick.enableBridgeSSL();
  const result = brick.connect({ PARAM: "brick.local#ABC123" });
  assert.equal(
    ws.url,
    "wss://relay.local:8899/tcp?host=brick.local&port=5555&sn=ABC123"
  );
  ws.onopen();
  assert.equal(await result, true);
  assert.equal(await brick.ev3.getSensor(0, 0, 0), 19);
  ws.onerror();
  assert.equal(brick.isConnected(), false);
});

test("ev3: short and error replies settle without reading a nonexistent float", async () => {
  for (const type of [2, 4]) {
    const brick = await wifiBrick({
      openEv3Wifi() {
        return {
          ready: Promise.resolve(),
          exchange(data) {
            return Uint8Array.from([3, 0, data[2], data[3], type]);
          },
          close() {},
        };
      },
    });
    await brick.connect({ PARAM: "brick" });
    assert.equal(await brick.ev3.getSensor(0, 0, 0), 0);
    assert.equal(brick.ev3.pendingRequests.size, 0);
    await brick.disconnect();
  }
});
