// machine.js and z80.js against a recording host bus: each block makes the
// same bus cycles, in the same order and at the same addresses, as the C
// helper sb3-creator's compiled ROM calls (bw_ay_write, bw_vdp_reg, ...).
// The chip models behind those cycles are the host's; CrispWright asserts
// them against cw-board's register state.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const load = (file, runtime) => {
  let registered = null;
  const Scratch = {
    Cast: { toNumber: (v) => Number(v) || 0 },
    ArgumentType: { NUMBER: "number", STRING: "string" },
    BlockType: { COMMAND: "command", REPORTER: "reporter" },
    extensions: { register: (ext) => (registered = ext) },
    vm: { runtime },
  };
  const source = readFileSync(
    new URL(`../extensions/CrispStrobe/${file}`, import.meta.url),
    "utf8"
  );
  runInNewContext(source, { Scratch, console });
  return registered;
};

const recordingBus = (core, reads = {}) => {
  const log = [];
  return {
    log,
    core,
    write: (a, v) => log.push(["w", a, v]),
    read: (a) => (log.push(["r", a]), reads[a] ?? 0),
    out: (p, v) => log.push(["out", p, v]),
    in: (p) => (log.push(["in", p]), reads[p] ?? 0),
  };
};

const runtimeWith = (chips, bus, held = null) => ({
  stc: { machine: { regions: [], chips } },
  machineBus: { stage: () => bus, heldBy: () => held },
  on() {},
});

const W65C02_CHIPS = [
  { name: "ay1", kind: "psg8912", at: 0x4000 },
  { name: "vdp1", kind: "vdp", at: 0x6000 },
  { name: "via1", kind: "via", at: 0x7000 },
];

test("every block the extensions define has its method", () => {
  for (const file of ["machine.js", "z80.js"]) {
    const ext = load(file, runtimeWith([], null));
    for (const block of ext.getInfo().blocks) {
      if (typeof block !== "object") continue;
      assert.equal(typeof ext[block.opcode], "function", block.opcode);
    }
  }
});

test("machine: AY, VDP and VIA writes are the C helpers' bus cycles", () => {
  const bus = recordingBus("6502", { 0x700f: 0xf7 });
  const ext = load("machine.js", runtimeWith(W65C02_CHIPS, bus));
  ext.ay_write({ REG: 7, VALUE: 62 });
  ext.vdp_reg({ REG: 1, VALUE: 208 });
  ext.vdp_vram({ ADDR: 2056, VALUE: 16 });
  ext.via_write({ TARGET: "ddr b", VALUE: 255 });
  ext.via_write({ TARGET: "port b", VALUE: 85 });
  ext.via_write({ TARGET: "ddr a", VALUE: 0 });
  ext.via_write({ TARGET: "port a", VALUE: 1 });
  assert.equal(ext.via_ira(), 0xf7);
  assert.deepEqual(bus.log, [
    ["w", 0x4000, 7],
    ["w", 0x4001, 62],
    ["w", 0x6001, 208],
    ["w", 0x6001, 0x81],
    ["w", 0x6001, 0x08],
    ["w", 0x6001, 0x48],
    ["w", 0x6000, 16],
    ["w", 0x7002, 255],
    ["w", 0x7000, 85],
    ["w", 0x7003, 0],
    ["w", 0x7001, 1],
    ["r", 0x700f],
  ]);
});

test("machine: an undeclared VIA is the EATER6502 preset's at $6000", () => {
  const bus = recordingBus("6502");
  const ext = load("machine.js", runtimeWith([], bus));
  ext.via_write({ TARGET: "port b", VALUE: 3 });
  assert.deepEqual(bus.log, [["w", 0x6000, 3]]);
});

test("machine: memory is a plain store and load", () => {
  const bus = recordingBus("z80", { 0xf001: 66 });
  const ext = load("machine.js", runtimeWith([], bus));
  ext.mem_write({ ADDR: 61440, VALUE: 65 });
  assert.equal(ext.mem_read({ ADDR: 61441 }), 66);
  assert.deepEqual(bus.log, [
    ["w", 0xf000, 65],
    ["r", 0xf001],
  ]);
});

test("z80: CRTC, ACIA and input buffer are the C helpers' port cycles", () => {
  const chips = [
    { name: "acia1", kind: "acia6850", at: 0x80, port: true },
    { name: "crtc1", kind: "crtc", at: 0x00, port: true },
    { name: "buf1", kind: "buffer", at: 0x40, port: true },
  ];
  const bus = recordingBus("z80", { 0x40: 0x1c });
  const ext = load("z80.js", runtimeWith(chips, bus));
  ext.crtc_write({ REG: 1, VALUE: 40 });
  ext.acia_write({ VALUE: 75 });
  assert.equal(ext.input_read(), 0x1c);
  assert.deepEqual(bus.log, [
    ["out", 0x00, 1],
    ["out", 0x01, 40],
    ["out", 0x81, 75],
    ["in", 0x40],
  ]);
});

test("a held bus writes nothing, reads open bus, and warns once per reason", () => {
  const bus = recordingBus("6502");
  const warnings = [];
  const warn = console.warn;
  console.warn = (m) => warnings.push(m);
  try {
    const ext = load(
      "machine.js",
      runtimeWith(W65C02_CHIPS, bus, "a booted ROM runs this machine")
    );
    ext.ay_write({ REG: 0, VALUE: 1 });
    ext.via_write({ TARGET: "port b", VALUE: 1 });
    assert.equal(ext.via_ira(), 0xff);
    const z80 = load(
      "z80.js",
      runtimeWith(
        [{ name: "acia1", kind: "acia6850", at: 0x80, port: true }],
        bus,
        "a booted ROM runs this machine"
      )
    );
    z80.acia_write({ VALUE: 1 });
  } finally {
    console.warn = warn;
  }
  assert.deepEqual(bus.log, []);
  assert.equal(warnings.length, 2);
});

test("no host, or no chip declared, does nothing", () => {
  const ext = load("machine.js", { stc: null, on() {} });
  ext.ay_write({ REG: 0, VALUE: 1 });
  assert.equal(ext.via_ira(), 0xff);
  assert.equal(ext.mem_read({ ADDR: 0 }), 0xff);
  const bus = recordingBus("6502");
  const bare = load("machine.js", runtimeWith([], bus));
  bare.ay_write({ REG: 0, VALUE: 1 });
  bare.vdp_reg({ REG: 0, VALUE: 1 });
  assert.deepEqual(bus.log, []);
  const z80 = load("z80.js", runtimeWith([], recordingBus("z80")));
  assert.equal(z80.input_read(), 0xff);
});
