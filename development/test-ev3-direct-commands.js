// ev3comprehensive over an in-memory Scratch Link (BT) peer: direct commands
// reach the brick and replies come back ("EV3 Communication Developer Kit",
// §4 System and Direct Commands).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const source = fs.readFileSync(
  new URL("../extensions/CrispStrobe/ev3_universal.js", import.meta.url),
  "utf8"
);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function setup({ acknowledgeWrites = true, serial, WebSocket, fetch } = {}) {
  let extension;
  const sent = [];
  const warnings = [];
  const socket = {
    setOnOpen(fn) {
      this.onOpen = fn;
    },
    setOnClose(fn) {
      this.onClose = fn;
    },
    setOnError(fn) {
      this.onError = fn;
    },
    setHandleMessage(fn) {
      this.onMessage = fn;
    },
    open() {
      this.onOpen();
    },
    close() {
      this.onClose();
    },
    // The brick's reply bytes, as Scratch Link forwards them.
    receive(bytes) {
      this.onMessage({
        jsonrpc: "2.0",
        method: "didReceiveMessage",
        params: { message: Buffer.from(bytes).toString("base64") },
      });
    },
    sendMessage(request) {
      const reply = () =>
        this.onMessage({ jsonrpc: "2.0", id: request.id, result: null });
      if (request.method === "discover") {
        reply();
        this.onMessage({
          jsonrpc: "2.0",
          method: "didDiscoverPeripheral",
          params: { peripheralId: "ev3", name: "EV3" },
        });
      } else if (request.method === "send") {
        sent.push([...Buffer.from(request.params.message, "base64")]);
        if (acknowledgeWrites) reply();
      } else {
        reply();
      }
    },
  };
  const quiet = () => {};
  vm.runInNewContext(source, {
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
      ].map((key) => [
        key,
        key === "warn" ? (...args) => warnings.push(args) : quiet,
      ])
    ),
    window: { addEventListener: quiet },
    navigator: { serial },
    WebSocket,
    AbortController,
    ArrayBuffer,
    btoa,
    atob,
    setTimeout,
    clearTimeout,
    setInterval: (fn, ms) => setInterval(fn, ms).unref(),
    clearInterval,
    Scratch: {
      fetch,
      vm: {
        runtime: {
          on: quiet,
          emit: quiet,
          getScratchLinkSocket: () => socket,
        },
      },
      extensions: {
        unsandboxed: true,
        register(value) {
          extension = value;
        },
      },
      Cast: { toNumber: Number, toString: String },
      BlockType: {},
      ArgumentType: {},
    },
  });
  return { extension, socket, sent, warnings };
}

async function connect(f) {
  await f.extension.ev3.setMode("scratchlink");
  await f.extension.ev3.connect();
  await wait(10);
  assert.equal(f.extension.isConnected(), true);
}

test("ev3: Scratch Link reports connected and a direct command is sent", async () => {
  const f = setup();
  await connect(f);
  f.extension.ev3.playTone(440, 100);
  await wait(10);
  assert.equal(f.sent.length, 1);
  const packet = f.sent[0];
  // §4: length (2 bytes LE), message counter (2 bytes LE), command type,
  // variable allocation, then the byte codes.
  assert.equal(packet[0] | (packet[1] << 8), packet.length - 2);
  assert.equal(packet[2] | (packet[3] << 8), 0);
  assert.equal(packet[4], 0x80); // DIRECT_COMMAND_NO_REPLY
  f.extension.ev3.playTone(440, 100);
  await wait(10);
  assert.equal(f.sent[1][2] | (f.sent[1][3] << 8), 1, "the counter counts");
  await f.extension.disconnect();
});

test("ev3: a reply split across two messages resolves its request", async () => {
  const f = setup();
  await connect(f);
  const value = f.extension.ev3.getSensor(0, 0, 0);
  await wait(10);
  const request = f.sent[0];
  assert.equal(request[4], 0x00); // DIRECT_COMMAND_REPLY
  const reply = Buffer.alloc(9);
  reply.writeUInt16LE(7, 0); // length
  reply[2] = request[2]; // message counter, echoed
  reply[3] = request[3];
  reply[4] = 0x02; // DIRECT_REPLY
  reply.writeFloatLE(42, 5); // the 4 global bytes READY_SI wrote
  f.socket.receive(reply.subarray(0, 4));
  f.socket.receive(reply.subarray(4));
  assert.equal(await value, 42);
  await f.extension.disconnect();
});

for (const [label, disconnect] of [
  ["the disconnect block", (f) => f.extension.disconnect()],
  ["the Scratch Link peer closing", (f) => f.socket.close()],
]) {
  test(`ev3: ${label} settles pending sensor reads without logging a timeout`, async () => {
    const f = setup({ acknowledgeWrites: false });
    await connect(f);
    const value = f.extension.ev3.getSensor(0, 0, 0);
    assert.equal(
      f.sent.length,
      1,
      "there is a sensor request awaiting a reply"
    );
    await disconnect(f);
    assert.equal(f.extension.ev3.pendingRequests.size, 0);
    assert.equal(await value, 0);
    assert.equal(await f.extension.ev3.getSensor(0, 0, 0), 0);
    assert.deepEqual(f.warnings, []);
  });
}

test("ev3: a missing reply on the active connection still reports a timeout", async () => {
  const f = setup();
  await connect(f);
  try {
    assert.equal(await f.extension.ev3.getSensor(0, 0, 0), 0);
    assert.ok(
      f.warnings.some((fields) =>
        fields.includes("EV3Peripheral: Request timeout")
      )
    );
    assert.ok(
      f.warnings.some((fields) =>
        fields.includes("EV3Peripheral: No sensor response")
      )
    );
  } finally {
    await f.extension.disconnect();
  }
});

test("ev3: start motor at % power is opOUTPUT_POWER (unregulated), not OUTPUT_SPEED", async () => {
  const f = setup();
  await connect(f);
  await f.extension.motorStartPower({ PORT: "B", POWER: 50 });
  await wait(10);
  const packet = f.sent.at(-1);
  // After length, counter, type and the 2-byte allocation: the byte codes.
  // opOUTPUT_POWER 0xA4, layer 0, ports B (2), LC1 50; opOUTPUT_START 0xA6.
  assert.deepEqual(
    packet.slice(7),
    [0xa4, 0x00, 0x02, 0x81, 50, 0xa6, 0x00, 0x02]
  );
  await f.extension.motorStartPower({ PORT: "B", POWER: -140 });
  await wait(10);
  assert.deepEqual(f.sent.at(-1).slice(7, 12), [0xa4, 0x00, 0x02, 0x81, 0x9c]);
  await f.extension.disconnect();
});

function gate() {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { resolve, promise };
}
const tick = () => new Promise((resolve) => setImmediate(resolve));
function serialDevice() {
  const log = [];
  const data = gate();
  const writer = {
    write() {
      log.push("write");
    },
    releaseLock() {
      log.push("writer");
    },
  };
  const reader = {
    read: () => data.promise,
    cancel() {
      log.push("cancel");
      data.resolve({ done: true });
    },
    releaseLock() {
      log.push("reader");
    },
  };
  const port = {
    open() {
      log.push("open");
    },
    readable: { getReader: () => reader },
    writable: { getWriter: () => writer },
    close() {
      log.push("close");
    },
  };
  return { port, reader, writer, log, data };
}

test("ev3: Disconnect cancels silent discovery before the port list resolves", async () => {
  const listing = gate();
  const { port, log } = serialDevice();
  const f = setup({ serial: { getPorts: () => listing.promise } });
  const finding = f.extension.ev3.detect({ timeoutMs: 100 });
  await f.extension.disconnect();
  listing.resolve([port]);
  assert.equal(await finding, null);
  assert.deepEqual(log, []);
  assert.equal(f.extension.isConnected(), false);
});

test("ev3: a timed out serial lookup cannot replace the winning Scratch Link", async () => {
  const listing = gate();
  const { port, log } = serialDevice();
  const f = setup({ serial: { getPorts: () => listing.promise } });
  assert.equal(await f.extension.ev3.detect({ timeoutMs: 30 }), "scratchlink");
  listing.resolve([port]);
  await tick();
  f.extension.ev3.playTone(440, 100);
  assert.equal(f.sent.length, 1);
  assert.deepEqual(log, []);
  await f.extension.disconnect();
});

test("ev3: closing a serial chooser prevents a late grant from opening the port", async () => {
  const chosen = gate();
  const { port, log } = serialDevice();
  const f = setup({
    serial: { getPorts: () => [], requestPort: () => chosen.promise },
  });
  await f.extension.setMode({ MODE: "serial" });
  const opening = f.extension.connect({ PARAM: "" });
  await tick();
  await f.extension.disconnect();
  chosen.resolve(port);
  assert.equal(await opening, false);
  await tick();
  assert.deepEqual(log, []);
});

test("ev3: a late serial open closes only the acquired port, once", async () => {
  const opened = gate();
  const { port, log } = serialDevice();
  port.open = () => opened.promise;
  const f = setup({ serial: { getPorts: () => [port] } });
  await f.extension.setMode({ MODE: "serial" });
  const opening = f.extension.connect({ PARAM: "" });
  await tick();
  await f.extension.disconnect();
  opened.resolve();
  assert.equal(await opening, false);
  await tick();
  assert.deepEqual(log, ["close"]);
});

test("ev3: serial setup failure releases a partially acquired writer before closing", async () => {
  const { port, log } = serialDevice();
  port.readable.getReader = () => {
    throw new Error("busy");
  };
  const f = setup({ serial: { getPorts: () => [port] } });
  await f.extension.setMode({ MODE: "serial" });
  assert.equal(await f.extension.connect({ PARAM: "" }), false);
  assert.deepEqual(log, ["open", "writer", "close"]);
  assert.equal(f.extension.ev3.backend, null);
});

for (const reason of ["disconnect", "end", "write error", "read error"]) {
  test(
    "ev3: serial " + reason + " releases both locks and pending reporters",
    async () => {
      const { port, log, reader, writer, data } = serialDevice();
      let fail;
      if (reason === "read error")
        reader.read = () =>
          new Promise((resolve, reject) => {
            fail = reject;
          });
      if (reason === "write error")
        writer.write = async () => {
          throw new Error("gone");
        };
      const f = setup({ serial: { getPorts: () => [port] } });
      await f.extension.setMode({ MODE: "serial" });
      assert.equal(await f.extension.connect({ PARAM: "" }), true);
      const reading = f.extension.ev3.getSensor(0, 0, 0);
      if (reason === "disconnect") await f.extension.disconnect();
      if (reason === "end") data.resolve({ done: true });
      if (fail) fail(new Error("gone"));
      await tick();
      assert.equal(f.extension.ev3.pendingRequests.size, 0);
      assert.equal(await reading, 0);
      assert.equal(f.extension.isConnected(), false);
      assert.deepEqual(
        log.filter((x) => ["reader", "writer", "close"].includes(x)),
        ["reader", "writer", "close"]
      );
    }
  );
}

test("ev3: explicit Scratch Link waits for a brick and connects only once", async () => {
  const f = setup();
  let selected,
    requests = 0;
  const send = f.socket.sendMessage.bind(f.socket);
  f.socket.sendMessage = (request) => {
    if (request.method !== "connect") return send(request);
    selected = request.id;
    requests++;
  };
  await f.extension.setMode({ MODE: "scratchlink" });
  const opening = f.extension.connect({ PARAM: "" });
  await tick();
  assert.equal(await Promise.race([opening, "pending"]), "pending");
  f.socket.onMessage({
    method: "didDiscoverPeripheral",
    params: { name: "EV3", peripheralId: "second" },
  });
  assert.equal(requests, 1);
  f.socket.onMessage({ id: selected, result: null });
  assert.equal(await opening, true);
  await f.extension.disconnect();
});

test("ev3: a Scratch Link error during discovery settles the attempt", async () => {
  const f = setup();
  f.socket.open = () => f.socket.onError(new Error("offline"));
  await f.extension.setMode({ MODE: "scratchlink" });
  assert.equal(await f.extension.connect({ PARAM: "" }), false);
  assert.equal(f.extension.ev3.backend, null);
});

test("ev3: late frames from a disconnected Scratch Link cannot corrupt the next parser", async () => {
  const f = setup();
  await connect(f);
  const old = f.socket.onMessage;
  await f.extension.disconnect();
  await connect(f);
  old({ method: "didReceiveMessage", params: { message: btoa("xx") } });
  assert.equal(f.extension.ev3.readBuffer.length, 0);
  await f.extension.disconnect();
});

function bridgeFixture() {
  const peers = [];
  class WebSocket {
    static OPEN = 1;
    constructor(url) {
      this.url = url;
      this.readyState = 1;
      peers.push(this);
    }
    close() {
      this.onclose?.({});
    }
    send() {}
  }
  return { ...setup({ WebSocket }), peers };
}

test("ev3: a bridge close before open resolves immediately and cannot reconnect late", async () => {
  const { extension, peers } = bridgeFixture();
  await extension.setMode({ MODE: "bridge" });
  const opening = extension.connect({ PARAM: "" });
  peers[0].close();
  peers[0].onopen();
  assert.equal(await opening, false);
  assert.equal(extension.isConnected(), false);
});

test("ev3: replacing an auto bridge clears its label, timer and old binary frames", async () => {
  const { extension, peers, socket } = bridgeFixture();
  socket.open = () => {
    throw new Error("no helper");
  };
  const finding = extension.ev3.detect({ timeoutMs: 100 });
  await tick();
  peers[0].onopen();
  assert.equal(await finding, "bridge");
  await extension.setMode({ MODE: "scratchlink" });
  socket.open = () => socket.onOpen();
  await extension.connect({ PARAM: "" });
  peers[0].onmessage({ data: new Uint8Array([99, 0]).buffer });
  assert.equal(extension.ev3.readBuffer.length, 0);
  assert.equal(extension.getConnectionMode(), "scratchlink");
  await extension.disconnect();
});

test("ev3: HTTP mode aborts a pending request and ignores its late sensor data", async () => {
  const response = gate();
  let signal;
  const f = setup({
    fetch: (url, opts) => {
      if (opts.method === "GET") return { ok: true };
      signal = opts.signal;
      return response.promise;
    },
  });
  await f.extension.setMode({ MODE: "http" });
  await f.extension.connect({ PARAM: "brick:8080" });
  const reading = f.extension.ev3.getSensor(0, 0, 0);
  await f.extension.disconnect();
  response.resolve({
    ok: true,
    arrayBuffer: () => new Uint8Array([99, 0]).buffer,
  });
  assert.equal(await reading, 0);
  await tick();
  assert.equal(f.extension.ev3.readBuffer.length, 0);
  assert.equal(signal.aborted, true);
});

test("ev3: failed HTTP POST retires the sensor request without a timeout", async () => {
  const f = setup({
    fetch: (url, opts) => ({ ok: opts.method === "GET", status: 503 }),
  });
  await f.extension.setMode({ MODE: "http" });
  await f.extension.connect({ PARAM: "brick" });
  const reading = f.extension.ev3.getSensor(0, 0, 0);
  await tick();
  assert.equal(f.extension.ev3.pendingRequests.size, 0);
  assert.equal(await reading, 0);
  assert.equal(f.extension.isConnected(), false);
});

test("ev3: a blocked serial close cannot stall the next automatic search", async () => {
  const { port, reader } = serialDevice();
  const cancel = gate();
  reader.cancel = () => cancel.promise;
  const f = setup({ serial: { getPorts: () => [port] } });
  await f.extension.setMode({ MODE: "serial" });
  await f.extension.connect({ PARAM: "" });
  const result = await f.extension.ev3.detect({ timeoutMs: 40 });
  cancel.resolve();
  assert.equal(result, "scratchlink");
  assert.equal(f.extension.getConnectionMode(), "scratchlink");
  await f.extension.disconnect();
});

test("ev3: after a serial end, reconnect waits for port close before opening again", async () => {
  const a = serialDevice(),
    b = serialDevice(),
    closed = gate();
  a.port.close = () => closed.promise;
  let port = a.port;
  const f = setup({ serial: { getPorts: () => [port] } });
  await f.extension.setMode({ MODE: "serial" });
  await f.extension.connect({ PARAM: "" });
  a.data.resolve({ done: true });
  await tick();
  port = b.port;
  const reconnect = f.extension.connect({ PARAM: "" });
  await tick();
  assert.deepEqual(b.log, []);
  closed.resolve();
  assert.equal(await reconnect, true);
  await f.extension.disconnect();
});

test("ev3: host-only bridge override keeps TLS and encodes the token", async () => {
  const { extension, peers } = bridgeFixture();
  await extension.setMode({ MODE: "bridge" });
  extension.enableBridgeSSL();
  extension.setBridgeAuthToken({ TOKEN: "abc& x" });
  const result = extension.connect({ PARAM: "brick.local:8765" });
  assert.equal(peers[0].url, "wss://brick.local:8765?token=abc%26%20x");
  peers[0].onopen();
  assert.equal(await result, true);
  await extension.disconnect();
});

test("ev3: the bridge self-test reports a lost connection while waiting for status", async () => {
  const { extension, peers } = bridgeFixture();
  const result = extension.testBridgeConnection();
  peers[0].onopen();
  await tick();
  peers[0].close();
  assert.match(await result, /failed/);
});

test("ev3: an unacknowledged Scratch Link write finishes on disconnect", async () => {
  const f = setup({ acknowledgeWrites: false });
  await connect(f);
  const backend = f.extension.ev3.backend;
  const write = backend.send(new Uint8Array([0]));
  await f.extension.disconnect();
  assert.equal(await write, false);
  assert.deepEqual(Object.keys(backend._openRequests), []);
});

test("ev3: explicit choose selects a different serial port without opening the existing grant", async () => {
  const existing = serialDevice(),
    selected = serialDevice();
  let prompted = 0;
  const f = setup({
    serial: {
      getPorts: () => [existing.port],
      requestPort: () => {
        prompted++;
        return selected.port;
      },
    },
  });
  await f.extension.setMode({ MODE: "serial" });
  const opening = f.extension.connect({ PARAM: "choose" });
  assert.equal(prompted, 1, "call the chooser within the user gesture");
  assert.equal(await opening, true);
  assert.deepEqual(existing.log, []);
  assert.deepEqual(selected.log, ["open"]);
  await f.extension.disconnect();
});

test("ev3: a named Scratch Link connection ignores the first EV3 and waits for the selected brick", async () => {
  const f = setup();
  let selected;
  const send = f.socket.sendMessage.bind(f.socket);
  f.socket.sendMessage = (request) => {
    if (request.method === "connect") selected = request.params.peripheralId;
    send(request);
  };
  await f.extension.setMode({ MODE: "scratchlink" });
  const result = f.extension.connect({ PARAM: "name=Classroom 2" });
  assert.equal(selected, undefined);
  f.socket.onMessage({
    method: "didDiscoverPeripheral",
    params: { name: "Classroom 2", peripheralId: "second" },
  });
  assert.equal(await result, true);
  assert.equal(selected, "second");
  await f.extension.disconnect();
});
