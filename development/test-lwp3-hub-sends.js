// legoboostunified and legopoweredup against an in-memory Scratch Link peer
// that answers like an LWP3 hub ("LEGO Wireless Protocol 3.0.00").
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const load = (name) =>
  fs.readFileSync(
    new URL(`../extensions/CrispStrobe/${name}`, import.meta.url),
    "utf8"
  );
const BOOST = load("legoboost_universal.js");
const PUP = load("lego_poweredup.js");

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// LWP3 §3.8 Hub Attached I/O, event "Attached I/O": 15 bytes.
const attached = (port, type) => [
  15,
  0x00,
  0x04,
  port,
  0x01,
  type & 0xff,
  type >> 8,
  0,
  0,
  0,
  0x10,
  0,
  0,
  0,
  0x10,
];

// fwVersion is the int32 of LWP3 §3.5.6, e.g. 0x10000223 for 1.0.00.0223;
// systemType the System Type and Device Number byte of §2.1 / §3.5.
function setup(source, { devices, fwVersion = 0x10000224, systemType = 0x80 }) {
  const writes = [];
  const errors = [];
  const handlers = new Map();
  let extension;
  let socket;

  class FakeWebSocket {
    constructor(url) {
      this.url = url;
      socket = this;
      setTimeout(() => this.onopen(), 0);
    }
    deliver(message) {
      this.onmessage({ data: JSON.stringify(message) });
    }
    notifyBytes(bytes) {
      this.deliver({
        jsonrpc: "2.0",
        method: "characteristicDidChange",
        params: { message: Buffer.from(bytes).toString("base64") },
      });
    }
    send(text) {
      const request = JSON.parse(text);
      const reply = () =>
        this.deliver({ jsonrpc: "2.0", id: request.id, result: null });
      if (request.method === "discover") {
        reply();
        this.deliver({
          jsonrpc: "2.0",
          method: "didDiscoverPeripheral",
          params: { peripheralId: "hub", name: "LEGO Hub" },
        });
      } else if (request.method === "startNotifications") {
        reply();
        setTimeout(() => {
          for (const [port, type] of devices) {
            this.notifyBytes(attached(port, type));
          }
        }, 0);
      } else if (request.method === "write") {
        const bytes = [...Buffer.from(request.params.message, "base64")];
        writes.push({ at: Date.now(), bytes });
        reply();
        // §3.5: Hub Property FW Version (0x03), Request Update (0x05)
        if (bytes[2] === 0x01 && bytes[3] === 0x03 && bytes[4] === 0x05) {
          const v = Buffer.alloc(4);
          v.writeInt32LE(fwVersion);
          setTimeout(
            () => this.notifyBytes([9, 0x00, 0x01, 0x03, 0x06, ...v]),
            0
          );
        }
        // §3.5: Hub Property System Type ID (0x0B), Request Update (0x05)
        if (bytes[2] === 0x01 && bytes[3] === 0x0b && bytes[4] === 0x05) {
          setTimeout(
            () => this.notifyBytes([6, 0x00, 0x01, 0x0b, 0x06, systemType]),
            0
          );
        }
      } else {
        reply();
      }
    }
    close() {
      this.onclose?.();
    }
  }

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
        key === "error" ? (...args) => errors.push(args) : quiet,
      ])
    ),
    window: { addEventListener: quiet },
    btoa,
    atob,
    // The hub's keep-alive ping must not keep the test process alive once a
    // test has finished. One-shot timers stay referenced: the tests await
    // them, and with nothing referenced the event loop would end mid-test.
    setTimeout,
    clearTimeout,
    setInterval: (fn, ms) => setInterval(fn, ms).unref(),
    clearInterval,
    WebSocket: FakeWebSocket,
    Scratch: {
      vm: {
        runtime: {
          on(event, fn) {
            if (!handlers.has(event)) handlers.set(event, []);
            handlers.get(event).push(fn);
          },
          removeListener(event, fn) {
            handlers.set(
              event,
              (handlers.get(event) || []).filter((handler) => handler !== fn)
            );
          },
          emit: quiet,
          registerPeripheralExtension: quiet,
        },
      },
      extensions: {
        register(value) {
          extension = value;
        },
      },
      Cast: { toNumber: Number, toString: String },
      BlockType: {},
      ArgumentType: {},
    },
  });
  return {
    extension,
    writes,
    errors,
    emit(event) {
      for (const fn of handlers.get(event) || []) fn();
    },
    listenerCount(event) {
      return handlers.get(event)?.length || 0;
    },
    get socket() {
      return socket;
    },
    // Output commands (LWP3 §3.27, message type 0x81) written since `from`.
    outputs(from = 0) {
      return writes
        .slice(from)
        .map((w) => w.bytes)
        .filter((bytes) => bytes[2] === 0x81);
    },
  };
}

async function connect(f) {
  f.extension.setConnectionType({ TYPE: "scratchlink" });
  await f.extension.connect();
  await wait(100);
}

test("poweredup: reconnect replaces the stop listener and disconnect removes it", async (t) => {
  const f = setup(PUP, { devices: [] });
  t.after(() => f.extension.disconnect());
  const event = "PROJECT_STOP_ALL";
  assert.equal(f.listenerCount(event), 0);
  await connect(f);
  assert.equal(f.listenerCount(event), 1);
  f.socket.close();
  assert.equal(f.listenerCount(event), 0);
  await connect(f);
  assert.equal(f.listenerCount(event), 1);
  await f.extension.disconnect();
  assert.equal(f.listenerCount(event), 0);
});

test("boost: link loss retires polling and queued writes", async (t) => {
  const f = setup(BOOST, { devices: [] });
  t.after(() => f.extension.disconnect());
  await connect(f);
  const hub = f.extension._peripheral;
  assert.ok(hub._pingIntervalId);
  const count = f.writes.length;
  hub._rateLimiter.noteSent();
  const queued = hub.send("characteristic", Uint8Array.of(5, 0, 1, 5, 5));
  f.socket.close();
  await queued;
  assert.equal(hub._pingIntervalId, null);
  assert.equal(hub._rateLimiter._queue.length, 0);
  assert.equal(f.writes.length, count);
  assert.deepEqual(f.errors, []);
});

test("boost: genuine write failures still reject and are reported", async (t) => {
  const f = setup(BOOST, { devices: [] });
  t.after(() => f.extension.disconnect());
  await connect(f);
  const hub = f.extension._peripheral;
  const failure = new Error("write failed");
  hub._connection.send = () => Promise.reject(failure);
  await assert.rejects(
    hub.send("characteristic", Uint8Array.of(5, 0, 1, 5, 5), false),
    (error) => error === failure
  );
  assert.ok(f.errors.some((entry) => entry.includes(failure)));
});

// Move Hub internal motors (IO type 0x27) on firmware 1.0.00.0223's ports.
const MOVE_HUB_OLD = [
  [0x37, 0x27],
  [0x38, 0x27],
];
const MOVE_HUB_NEW = [
  [0x00, 0x27],
  [0x01, 0x27],
];

test("boost: StartSpeed carries MaxPower = power + 10, not a flat 10 %", async () => {
  const f = setup(BOOST, { devices: MOVE_HUB_OLD, fwVersion: 0x10000223 });
  await connect(f);
  const from = f.writes.length;
  f.extension.setMotorPower({ MOTOR_ID: "A", POWER: 50 });
  await wait(60);
  await f.extension.motorOn({ MOTOR_ID: "A" });
  const [cmd] = f.outputs(from).filter((bytes) => bytes[5] === 0x07);
  assert.ok(cmd, "a StartSpeed was written");
  // §3.27.5 StartSpeed(Speed, MaxPower, UseProfile)
  assert.equal(cmd[3], 0x37);
  assert.equal(cmd[6], 50);
  assert.equal(cmd[7], 60);
  await f.extension.disconnect();
});

test("boost: an AB block reaches both motors, spaced by the rate limit", async () => {
  const f = setup(BOOST, { devices: MOVE_HUB_OLD, fwVersion: 0x10000223 });
  await connect(f);
  const from = f.writes.length;
  await f.extension.motorOn({ MOTOR_ID: "AB" });
  await wait(100);
  const starts = f
    .outputs(from)
    .filter((bytes) => bytes[5] === 0x07)
    .map((bytes) => bytes[3]);
  assert.deepEqual(starts, [0x37, 0x38]);
  await f.extension.disconnect();
});

test("boost: firmware 1.0.00.0224 and newer use ports 0 and 1", async () => {
  const f = setup(BOOST, { devices: MOVE_HUB_NEW, fwVersion: 0x10000224 });
  await connect(f);
  assert.equal(f.extension.getFirmwareVersion(), "1.0.00.0224");
  const from = f.writes.length;
  await f.extension.motorOn({ MOTOR_ID: "AB" });
  await wait(100);
  const starts = f
    .outputs(from)
    .filter((bytes) => bytes[5] === 0x07)
    .map((bytes) => bytes[3]);
  assert.deepEqual(starts, [0x00, 0x01]);
  await f.extension.disconnect();
});

test("boost: firmware 1.0.00.0223 uses ports 55 and 56", async () => {
  const f = setup(BOOST, { devices: MOVE_HUB_OLD, fwVersion: 0x10000223 });
  await connect(f);
  assert.equal(f.extension.getFirmwareVersion(), "1.0.00.0223");
  const from = f.writes.length;
  await f.extension.motorOn({ MOTOR_ID: "B" });
  assert.equal(f.outputs(from)[0][3], 0x38);
  await f.extension.disconnect();
});

test("boost: a stop discards queued motion for its port", async () => {
  const f = setup(BOOST, { devices: MOVE_HUB_NEW, fwVersion: 0x10000224 });
  await connect(f);
  await wait(60);
  const from = f.writes.length;
  f.extension.motorOn({ MOTOR_ID: "AB" });
  f.extension.motorOff({ MOTOR_ID: "B" });
  await wait(150);
  const sent = f.outputs(from).map((bytes) => [bytes[3], bytes[6]]);
  // A starts, B's queued start is replaced by its stop (speed 0).
  assert.deepEqual(sent, [
    [0x00, 50],
    [0x01, 0],
  ]);
  await f.extension.disconnect();
});

test("boost: float, brake and hold reach the hub as 0, 127 and 126", async () => {
  const f = setup(BOOST, { devices: MOVE_HUB_NEW, fwVersion: 0x10000224 });
  await connect(f);
  const sent = {};
  for (const action of ["brake", "hold", "float"]) {
    f.extension.setMotorStopAction({ MOTOR_ID: "A", ACTION: action });
    const from = f.writes.length;
    f.extension.motorOnForDegrees({ MOTOR_ID: "A", DEGREES: 90 });
    await wait(60);
    const [cmd] = f.outputs(from).filter((bytes) => bytes[5] === 0x0b);
    sent[action] = cmd[12];
  }
  assert.deepEqual(sent, { brake: 127, hold: 126, float: 0 });
  await f.extension.disconnect();
});

// Technic hub with two Control+ large motors (IO type 0x2e) on A and B.
const TECHNIC = [
  [0x00, 0x2e],
  [0x01, 0x2e],
];

test("poweredup: brake, hold and float are 127, 126 and 0", async () => {
  const f = setup(PUP, { devices: TECHNIC });
  await connect(f);
  const sent = {};
  for (const action of ["brake", "hold", "float"]) {
    f.extension.setMotorStopAction({ PORT: "A", ACTION: action });
    const from = f.writes.length;
    f.extension.motorOnForDegrees({ PORT: "A", DEGREES: 90 });
    await wait(60);
    const [cmd] = f.outputs(from).filter((bytes) => bytes[5] === 0x0b);
    // §3.27.9 StartSpeedForDegrees(Degrees int32, Speed, MaxPower, EndState, UseProfile)
    sent[action] = cmd[12];
  }
  assert.deepEqual(sent, { brake: 127, hold: 126, float: 0 });
  await f.extension.disconnect();
});

test("poweredup: two motor commands in one frame both reach the hub", async () => {
  const f = setup(PUP, { devices: TECHNIC });
  await connect(f);
  await wait(60);
  const from = f.writes.length;
  f.extension.motorOn({ PORT: "A" });
  f.extension.motorOn({ PORT: "B" });
  await wait(100);
  const written = f.writes.slice(from).filter((w) => w.bytes[2] === 0x81);
  assert.deepEqual(
    written.map((w) => w.bytes[3]),
    [0x00, 0x01]
  );
  assert.ok(written[1].at - written[0].at >= 45, "spaced by the rate limit");
  await f.extension.disconnect();
});

test("poweredup: the motors' Port Input Format Setup is not dropped on connect", async () => {
  const f = setup(PUP, { devices: TECHNIC });
  await connect(f);
  await wait(300);
  // §3.17 Port Input Format Setup (Single), message type 0x41
  const setups = f.writes
    .map((w) => w.bytes)
    .filter((bytes) => bytes[2] === 0x41)
    .map((bytes) => bytes[3]);
  assert.deepEqual([...new Set(setups)].sort(), [0x00, 0x01]);
  await f.extension.disconnect();
});

test("poweredup: turn motor off honours float, brake and hold", async () => {
  const f = setup(PUP, { devices: TECHNIC });
  await connect(f);
  await wait(300);
  const sent = {};
  for (const action of ["float", "brake", "hold"]) {
    f.extension.setMotorStopAction({ PORT: "A", ACTION: action });
    const from = f.writes.length;
    await f.extension.motorOff({ PORT: "A" });
    sent[action] = f.outputs(from);
  }
  assert.deepEqual(sent, {
    // §6.1 WriteDirectModeData mode 0, StartPower(Power): 0 float, 127 brake
    float: [[8, 0x00, 0x81, 0x00, 0x11, 0x51, 0x00, 0]],
    brake: [[8, 0x00, 0x81, 0x00, 0x11, 0x51, 0x00, 127]],
    // §3.27.5 StartSpeed(0, MaxPower 100, no profile) holds position
    hold: [[9, 0x00, 0x81, 0x00, 0x11, 0x07, 0, 100, 0]],
  });
  await f.extension.disconnect();
});

test("poweredup: stopping all motors brakes them by default", async () => {
  const f = setup(PUP, { devices: TECHNIC });
  await connect(f);
  await wait(300);
  const from = f.writes.length;
  f.extension._hub.stopAll();
  assert.deepEqual(f.outputs(from), [
    [8, 0x00, 0x81, 0x00, 0x11, 0x51, 0x00, 127],
    [8, 0x00, 0x81, 0x01, 0x11, 0x51, 0x00, 127],
  ]);
  await f.extension.disconnect();
});

test("poweredup: the hub type is named from the LWP3 System Type ID", async () => {
  const names = {};
  for (const id of [0x40, 0x41, 0x80, 0x83, 0x7f]) {
    const f = setup(PUP, { devices: TECHNIC, systemType: id });
    await connect(f);
    names[id.toString(16)] = f.extension.getHubType();
    await f.extension.disconnect();
  }
  assert.deepEqual(names, {
    40: "Boost Move Hub",
    41: "Powered Up Hub",
    80: "Control+ Hub",
    83: "SPIKE Essential Hub",
    "7f": "Unknown Hub (0x7f)",
  });
});

test("poweredup: start motor at % power is StartPower, signed, direction applied", async () => {
  const f = setup(PUP, { devices: TECHNIC });
  await connect(f);
  await wait(300);
  let from = f.writes.length;
  await f.extension.motorStartPower({ PORT: "A", POWER: 50 });
  // §3.27.1 StartPower(Power) as §6.1 WriteDirectModeData mode 0: a duty, no regulation.
  assert.deepEqual(f.outputs(from), [
    [8, 0x00, 0x81, 0x00, 0x11, 0x51, 0x00, 50],
  ]);
  f.extension.setMotorDirection({ PORT: "A", DIRECTION: "backward" });
  await wait(60);
  from = f.writes.length;
  await f.extension.motorStartPower({ PORT: "A", POWER: 140 });
  // Clamped to 100 (never the 127 BRAKE sentinel), reversed: -100 as int8.
  assert.deepEqual(f.outputs(from), [
    [8, 0x00, 0x81, 0x00, 0x11, 0x51, 0x00, 0x9c],
  ]);
  await f.extension.disconnect();
});

test("boost: start motor at % power is StartPower on each motor of the block", async () => {
  const f = setup(BOOST, { devices: MOVE_HUB_NEW });
  await connect(f);
  const from = f.writes.length;
  await f.extension.motorStartPower({ MOTOR_ID: "AB", POWER: -30 });
  await wait(120);
  const sent = f
    .outputs(from)
    .filter((bytes) => bytes[5] === 0x51)
    .map((bytes) => [bytes[3], bytes[6], bytes[7]]);
  assert.deepEqual(sent, [
    [0x00, 0x00, 0xe2],
    [0x01, 0x00, 0xe2],
  ]);
  await f.extension.disconnect();
});

test("poweredup: immediate sends retain their original promise and rejection identity", async (t) => {
  const f = setup(PUP, { devices: TECHNIC });
  await connect(f);
  const hub = f.extension._hub;
  const originalSend = hub._connection.send;
  t.after(() => {
    hub._connection.send = originalSend;
    return f.extension.disconnect();
  });
  const failure = new Error("bridge write refused");
  const pending = Promise.reject(failure);
  hub._connection.send = () => pending;
  const returned = hub.send(
    "characteristic",
    Uint8Array.from([3, 0, 1]),
    false
  );
  assert.equal(returned, pending);
  await assert.rejects(returned, (error) => error === failure);
  assert.ok(
    f.errors.some((args) => args.includes(failure)),
    "the failed send is reported"
  );
});

test("poweredup: canceled route writes still reject without reporting a send failure", async (t) => {
  const f = setup(PUP, { devices: [] });
  t.after(() => f.extension.disconnect());
  await connect(f);
  const hub = f.extension._hub;
  const canceled = Object.assign(new Error("route closed"), {
    name: "AbortError",
  });
  const pending = Promise.reject(canceled);
  hub._connection.send = () => pending;
  const returned = hub.send("characteristic", Uint8Array.of(3, 0, 1), false);
  assert.equal(returned, pending);
  await assert.rejects(returned, (error) => error === canceled);
  assert.deepEqual(f.errors, []);
});

test("poweredup: successful sends retain promise identity and add no failure report", async (t) => {
  const f = setup(PUP, { devices: TECHNIC });
  await connect(f);
  const hub = f.extension._hub;
  const originalSend = hub._connection.send;
  t.after(() => {
    hub._connection.send = originalSend;
    return f.extension.disconnect();
  });
  const before = f.errors.length;
  const value = { written: true };
  const pending = Promise.resolve(value);
  hub._connection.send = () => pending;
  const returned = hub.send(
    "characteristic",
    Uint8Array.from([3, 0, 1]),
    false
  );
  assert.equal(returned, pending);
  assert.equal(await returned, value);
  assert.equal(f.errors.length, before);
});

test("poweredup: PROJECT_STOP_ALL reports ignored stop-write failures without changing the stop bytes", async (t) => {
  const f = setup(PUP, { devices: TECHNIC });
  await connect(f);
  const hub = f.extension._hub;
  const originalSend = hub._connection.send;
  t.after(() => {
    hub._connection.send = originalSend;
    return f.extension.disconnect();
  });
  const failure = new Error("closed bridge during stop");
  const writes = [];
  hub._connection.send = (characteristic, bytes) => {
    writes.push([...bytes]);
    return Promise.reject(failure);
  };
  f.emit("PROJECT_STOP_ALL");
  await wait(0);
  assert.deepEqual(writes, [
    [8, 0, 0x81, 0, 0x11, 0x51, 0, 127],
    [8, 0, 0x81, 1, 0x11, 0x51, 0, 127],
  ]);
  assert.equal(f.errors.filter((args) => args.includes(failure)).length, 2);
});

test("poweredup: queued send failures remain rejecting and are reported with rate limiting intact", async (t) => {
  const f = setup(PUP, { devices: TECHNIC });
  await connect(f);
  const hub = f.extension._hub;
  const originalSend = hub._connection.send;
  t.after(() => {
    hub._connection.send = originalSend;
    return f.extension.disconnect();
  });
  const failure = new Error("queued bridge write refused");
  hub._connection.send = () => Promise.reject(failure);
  hub._rateLimiter.noteSent();
  const before = Date.now();
  const returned = hub.send("characteristic", Uint8Array.from([3, 0, 1]));
  assert.equal(
    hub._rateLimiter._queue.length,
    1,
    "the call still queues behind the send interval"
  );
  await assert.rejects(returned, (error) => error === failure);
  assert.ok(
    Date.now() - before >= 30,
    "the existing send interval still applies"
  );
  assert.ok(f.errors.some((args) => args.includes(failure)));
});
