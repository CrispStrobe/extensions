// Name: Machine Bus
// ID: machine
// Description: Write the sound, video and port chips and the memory of a 6502 or Z80 breadboard computer.
// By: CrispStrobe <https://github.com/CrispStrobe>
// License: MPL-2.0

// Block text here is English-only, as it was in brickwright-lite where these
// extensions were written. Wrapping every string in Scratch.translate with no
// translations behind it would add the machinery and none of the benefit — the
// same judgement bitwise.js, fetch.js, cloudlink.js, gamejolt.js and
// steamworks.js already make in this gallery. Worth revisiting when there are
// translations to carry.
/* eslint-disable extension/should-translate */
(function (Scratch) {
  "use strict";

  // These blocks are the Stage form of sb3-creator's machine primitives
  // (`write ay register R value V`, `write vdp vram A value V`, ...). Each one
  // makes the same bus cycles, in the same order, as the C helper the compiled
  // ROM calls, so a Stage run and a ROM run reach the same chip registers by
  // the same route.
  //
  // The chips are the host's. A Stage has no CPU and no chip models of its
  // own; the host (CrispWright) publishes `runtime.machineBus`, which builds
  // the machine the program's CHIP lines declare, without a CPU, and decodes
  // each address to the real chip model. Without that host the blocks do
  // nothing and the reporters read an undriven bus.
  //
  // While a machine booted from a ROM is running, the ROM's CPU owns those
  // chips: `machineBus.heldBy()` names why, and these blocks write nothing
  // and say so once per run rather than interleave their bus cycles with the
  // CPU's (an AY select from here landing between the CPU's select and its
  // data write would put the CPU's value in the wrong register).

  const Cast = Scratch.Cast;
  const byte = (v) => Cast.toNumber(v) & 0xff;
  const word = (v) => Cast.toNumber(v) & 0xffff;

  // W65C22 register select of each writable port (WDC datasheet, table 2-1),
  // as the C helpers spell them: ORB 0, ORA 1, DDRB 2, DDRA 3.
  const VIA_TARGET = {
    "port b": 0x0,
    "port a": 0x1,
    "ddr b": 0x2,
    "ddr a": 0x3,
  };
  // Port A without handshake: reads the pins and clears no CA flag.
  const VIA_IRA = 0xf;
  // The EATER6502 preset's VIA, the C's address when no CHIP line names one.
  const PRESET_VIA_AT = 0x6000;
  // A read with nothing driving the data lines.
  const OPEN_BUS = 0xff;

  class MachineBus {
    constructor(runtime) {
      this.runtime = runtime;
      this._warned = new Set();
      if (runtime && typeof runtime.on === "function") {
        runtime.on("PROJECT_START", () => this._warned.clear());
      }
    }

    getInfo() {
      const reg = { type: Scratch.ArgumentType.NUMBER, defaultValue: 0 };
      const value = { type: Scratch.ArgumentType.NUMBER, defaultValue: 0 };
      return {
        id: "machine",
        name: "Machine Bus",
        color1: "#0f766e",
        color2: "#0b5e58",
        blocks: [
          {
            opcode: "ay_write",
            blockType: Scratch.BlockType.COMMAND,
            text: "write ay register [REG] value [VALUE]",
            arguments: { REG: reg, VALUE: value },
          },
          {
            opcode: "vdp_reg",
            blockType: Scratch.BlockType.COMMAND,
            text: "write vdp register [REG] value [VALUE]",
            arguments: { REG: reg, VALUE: value },
          },
          {
            opcode: "vdp_vram",
            blockType: Scratch.BlockType.COMMAND,
            text: "write vdp vram [ADDR] value [VALUE]",
            arguments: { ADDR: reg, VALUE: value },
          },
          {
            opcode: "via_write",
            blockType: Scratch.BlockType.COMMAND,
            text: "write via [TARGET] value [VALUE]",
            arguments: {
              TARGET: {
                type: Scratch.ArgumentType.STRING,
                menu: "viaTarget",
                defaultValue: "port b",
              },
              VALUE: value,
            },
          },
          {
            opcode: "via_ira",
            blockType: Scratch.BlockType.REPORTER,
            text: "read via port a",
          },
          "---",
          {
            opcode: "mem_write",
            blockType: Scratch.BlockType.COMMAND,
            text: "write memory [ADDR] value [VALUE]",
            arguments: { ADDR: reg, VALUE: value },
          },
          {
            opcode: "mem_read",
            blockType: Scratch.BlockType.REPORTER,
            text: "read memory [ADDR]",
            arguments: { ADDR: reg },
          },
        ],
        menus: {
          viaTarget: {
            acceptReporters: false,
            items: ["port a", "port b", "ddr a", "ddr b"],
          },
        },
      };
    }

    /** The CHIP line of this kind, as the program declared it, or null. */
    _chip(kind) {
      const stc = this.runtime && this.runtime.stc;
      const chips = (stc && stc.machine && stc.machine.chips) || [];
      return chips.find((c) => c && c.kind === kind) || null;
    }

    /**
     * The host's CPU-less Stage machine, or null: no host, no machine for
     * this program, or a booted ROM holds the chips (warned once per run).
     */
    _bus() {
      const host = this.runtime && this.runtime.machineBus;
      if (!host || typeof host.stage !== "function") return null;
      const held = typeof host.heldBy === "function" ? host.heldBy() : null;
      if (held) {
        if (!this._warned.has(held)) {
          this._warned.add(held);
          console.warn(`Machine Bus: ${held}; the Stage blocks write nothing.`);
        }
        return null;
      }
      return host.stage() || null;
    }

    // bw_ay_write: BW_AY_SELECT = reg; BW_AY_DATA = val.
    ay_write(args) {
      const ay = this._chip("psg8912");
      const bus = ay && this._bus();
      if (!bus) return;
      bus.write(ay.at, byte(args.REG));
      bus.write(ay.at + 1, byte(args.VALUE));
    }

    // bw_vdp_reg: the value, then 0x80 | reg, both to the control port.
    vdp_reg(args) {
      const vdp = this._chip("vdp");
      const bus = vdp && this._bus();
      if (!bus) return;
      bus.write(vdp.at + 1, byte(args.VALUE));
      bus.write(vdp.at + 1, byte(0x80 | byte(args.REG)));
    }

    // bw_vdp_vram: address low, 0x40 | address high (write setup), data.
    vdp_vram(args) {
      const vdp = this._chip("vdp");
      const bus = vdp && this._bus();
      if (!bus) return;
      const addr = word(args.ADDR);
      bus.write(vdp.at + 1, addr & 0xff);
      bus.write(vdp.at + 1, 0x40 | ((addr >> 8) & 0x3f));
      bus.write(vdp.at, byte(args.VALUE));
    }

    // bw_via_ora / orb / ddra / ddrb.
    via_write(args) {
      const reg = VIA_TARGET[String(args.TARGET).toLowerCase()];
      if (reg === undefined) return;
      const bus = this._bus();
      if (!bus) return;
      bus.write(this._viaAt() + reg, byte(args.VALUE));
    }

    // bw_via_read_ira: BW_VIA_IRA, register $F.
    via_ira() {
      const bus = this._bus();
      return bus ? bus.read(this._viaAt() + VIA_IRA) & 0xff : OPEN_BUS;
    }

    _viaAt() {
      const via = this._chip("via");
      return via ? via.at : PRESET_VIA_AT;
    }

    // bw_mem_w8 / bw_mem_r8: a plain store and load on the memory bus.
    mem_write(args) {
      const bus = this._bus();
      if (bus) bus.write(word(args.ADDR), byte(args.VALUE));
    }

    mem_read(args) {
      const bus = this._bus();
      return bus ? bus.read(word(args.ADDR)) & 0xff : OPEN_BUS;
    }
  }

  Scratch.extensions.register(new MachineBus(Scratch.vm && Scratch.vm.runtime));
})(Scratch);
