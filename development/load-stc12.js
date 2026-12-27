// Run the actual gallery source against the host supplied by a test.
import fs from "node:fs";
import vm from "node:vm";

const source = fs.readFileSync(
  new URL("../extensions/CrispStrobe/stc12.js", import.meta.url),
  "utf8"
);

export function loadStc12(runtime, output = console) {
  let ext = null;
  const Scratch = {
    BlockType: {
      COMMAND: "command",
      REPORTER: "reporter",
      BOOLEAN: "Boolean",
      HAT: "hat",
      EVENT: "event",
      LABEL: "label",
    },
    ArgumentType: { NUMBER: "number", STRING: "string", BOOLEAN: "Boolean" },
    Cast: {
      toNumber: (v) => (Number.isFinite(Number(v)) ? Number(v) : 0),
      toString: String,
      toBoolean: Boolean,
    },
    translate: Object.assign((m) => m, { setup() {} }),
    extensions: {
      unsandboxed: true,
      register: (instance) => {
        ext = instance;
      },
    },
    vm: { runtime },
  };
  vm.runInNewContext(source, { Scratch, console: output });
  if (!ext) throw new Error("stc12 did not register");
  return ext;
}
