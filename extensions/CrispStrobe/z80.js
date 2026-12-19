// Name: Z80 Ports
// ID: z80
// Description: Write the MC6850 serial and MC6845 video chips and read the input buffer on a Z80 breadboard computer's I/O ports.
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

  // The Z80 half of sb3-creator's machine primitives: the chips a Z80 reaches
  // with IN and OUT rather than loads and stores. Memory goes through the
  // Machine Bus extension (`machine_mem_write`), as in the emitter. Each block
  // makes the same port cycles, in the same order, as the C helper the
  // compiled ROM calls.
  //
  // The chips are the host's, exactly as for Machine Bus: `runtime.machineBus`
  // builds the machine the program's CHIP ... AT PORT lines declare, without a
  // CPU. While a machine booted from a ROM is running, its CPU owns the chips,
  // and these blocks write nothing and say so once per run.

  const Cast = Scratch.Cast;
  const byte = (v) => Cast.toNumber(v) & 0xff;
  // An IN from a port nothing drives.
  const OPEN_BUS = 0xff;

  class Z80Ports {
    constructor(runtime) {
      this.runtime = runtime;
      this._warned = new Set();
      if (runtime && typeof runtime.on === "function") {
        runtime.on("PROJECT_START", () => this._warned.clear());
      }
    }

    getInfo() {
      const value = { type: Scratch.ArgumentType.NUMBER, defaultValue: 0 };
      return {
        id: "z80",
        name: "Z80 Ports",
        color1: "#1d4ed8",
        color2: "#1e40af",
        blocks: [
          {
            opcode: "crtc_write",
            blockType: Scratch.BlockType.COMMAND,
            text: "write crtc register [REG] value [VALUE]",
            arguments: { REG: value, VALUE: value },
          },
          {
            opcode: "acia_write",
            blockType: Scratch.BlockType.COMMAND,
            text: "write acia data value [VALUE]",
            arguments: { VALUE: value },
          },
          {
            opcode: "input_read",
            blockType: Scratch.BlockType.REPORTER,
            text: "read input buffer",
          },
        ],
      };
    }

    /** The CHIP ... AT PORT line of this kind, or null. */
    _port(kind) {
      const stc = this.runtime && this.runtime.stc;
      const chips = (stc && stc.machine && stc.machine.chips) || [];
      return chips.find((c) => c && c.kind === kind && c.port) || null;
    }

    /** The host's CPU-less Stage machine, or null (see Machine Bus). */
    _bus() {
      const host = this.runtime && this.runtime.machineBus;
      if (!host || typeof host.stage !== "function") return null;
      const held = typeof host.heldBy === "function" ? host.heldBy() : null;
      if (held) {
        if (!this._warned.has(held)) {
          this._warned.add(held);
          console.warn(`Z80 Ports: ${held}; the Stage blocks write nothing.`);
        }
        return null;
      }
      const bus = host.stage() || null;
      return bus && typeof bus.out === "function" ? bus : null;
    }

    // bw_crtc_reg: OUT (crtc), reg; OUT (crtc+1), val.
    crtc_write(args) {
      const crtc = this._port("crtc");
      const bus = crtc && this._bus();
      if (!bus) return;
      bus.out(crtc.at, byte(args.REG));
      bus.out(crtc.at + 1, byte(args.VALUE));
    }

    // bw_acia_tx: OUT (acia+1), val — the data register (RS high).
    acia_write(args) {
      const acia = this._port("acia6850");
      const bus = acia && this._bus();
      if (!bus) return;
      bus.out(acia.at + 1, byte(args.VALUE));
    }

    // bw_input_buffer: IN (buffer).
    input_read() {
      const buf = this._port("buffer");
      const bus = buf && this._bus();
      return bus ? bus.in(buf.at) & 0xff : OPEN_BUS;
    }
  }

  Scratch.extensions.register(new Z80Ports(Scratch.vm && Scratch.vm.runtime));
})(Scratch);
