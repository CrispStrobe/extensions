import assert from "node:assert/strict";
import test from "node:test";
import { loadStc12 } from "./load-stc12.js";

test("reading a declared key agrees with its pressed and released edges", () => {
  let high = true;
  const ext = loadStc12({
    stc: {
      pins: [
        { name: "key", port: 3, bit: 2, direction: "input", activeLow: true },
        { name: "high", port: 3, bit: 3, direction: "input" },
        { name: "pot", port: 1, bit: 1, direction: "analog", activeLow: true },
      ],
    },
    circuitBoard: {
      setPin() {},
      readPin: () => high,
      readAnalog: () => 2.5,
    },
  });
  const key = { PIN: "key" };
  assert.equal(ext.read(key), 0);
  assert.equal(ext.read({ PIN: "high" }), 1);
  ext.whenpin({ ...key, EDGE: "pressed" });
  high = false;
  assert.equal(ext.read(key), 1);
  assert.equal(ext.whenpin({ ...key, EDGE: "pressed" }), true);
  assert.equal(ext.read({ PIN: "high" }), 0);
  assert.equal(ext.read({ PIN: "pot" }), 512);
  high = true;
  assert.equal(ext.whenpin({ ...key, EDGE: "released" }), true);
});

test("automatic printing preserves reporter types and explicit modes still convert", () => {
  const values = [];
  const ext = loadStc12({}, { log: (value) => values.push(value) });
  assert.ok(ext.getInfo().menus.printModes.items.includes("auto"));
  for (const VALUE of [42, false, "001"]) ext.print({ MODE: "auto", VALUE });
  ext.print({ MODE: "number", VALUE: "001" });
  ext.print({ MODE: "text", VALUE: 42 });
  assert.deepEqual(values, [42, false, "001", 1, "42"]);
});
