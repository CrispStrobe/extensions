// Name: Power Functions & 2.4 GHz Bridge
// ID: powerfunctions
// Description: Control LEGO Power Functions (38 kHz IR), Mould King 4.0/6.0 (2.4 GHz BLE-Adv), and CaDA/XN297 2.4 GHz brick receivers via an ESP32 BLE Bridge.
// By: CrispStrobe <https://github.com/CrispStrobe>
// License: MPL-2.0
(function (Scratch) {
  "use strict";

  // ============================================================================
  // INTERNATIONALIZATION (i18n)
  //
  // Module-level locale state pattern shared with circuitcubes.js,
  // legospike_ble.js, lego_poweredup.js, etc.
  // ============================================================================

  const translations = {
    en: {
      "pf.name": "Power Functions & 2.4 GHz",
      "pf.connLabel": "ESP32 BLE Bridge",
      "pf.connect": "connect to ESP32 Bridge",
      "pf.disconnect": "disconnect",
      "pf.connected": "connected?",
      "pf.bridgeStatus": "bridge status",
      "pf.irLabel": "LEGO Power Functions (38 kHz IR)",
      "pf.singlePwm": "PF ch [CHANNEL] output [OUTPUT] power [POWER] %",
      "pf.comboPwm": "PF ch [CHANNEL] combo red [POWER_A] % blue [POWER_B] %",
      "pf.comboDirect": "PF ch [CHANNEL] direct red [CMD_A] blue [CMD_B]",
      "pf.singleCst": "PF ch [CHANNEL] output [OUTPUT] CST [CST_CMD]",
      "pf.brake": "PF ch [CHANNEL] brake output [OUTPUT]",
      "pf.float": "PF ch [CHANNEL] float output [OUTPUT]",
      "pf.stopAll": "PF stop all channels",
      "pf.mkLabel": "Mould King 4.0 / 6.0 (2.4 GHz)",
      "pf.mk4Connect": "Mould King 4.0 pair / connect",
      "pf.mk4SetChannel": "Mould King 4.0 channel [CHANNEL] speed [SPEED] %",
      "pf.mk4SetAll": "Mould King 4.0 set A [A] B [B] C [C] D [D] %",
      "pf.mk4StopAll": "Mould King 4.0 stop all",
      "pf.mk6Connect": "Mould King 6.0 pair / connect",
      "pf.mk6SetChannel":
        "Mould King 6.0 module [MODULE] channel [CHANNEL] speed [SPEED] %",
      "pf.mk6StopAll": "Mould King 6.0 module [MODULE] stop all",
      "pf.rf24Label": "nRF24L01+ / XN297 (2.4 GHz Raw)",
      "pf.rf24Send": "nRF24/XN297 ch [RF_CH] addr [ADDR] send hex [PAYLOAD]",
      "pf.outRed": "red (A)",
      "pf.outBlue": "blue (B)",
      "pf.dirFloat": "float",
      "pf.dirFwd": "forward",
      "pf.dirRev": "reverse",
      "pf.dirBrake": "brake",
    },
    de: {
      "pf.name": "Power Functions & 2,4 GHz",
      "pf.connLabel": "ESP32 BLE-Bridge",
      "pf.connect": "mit ESP32-Bridge verbinden",
      "pf.disconnect": "trennen",
      "pf.connected": "verbunden?",
      "pf.bridgeStatus": "Bridge-Status",
      "pf.irLabel": "LEGO Power Functions (38 kHz IR)",
      "pf.singlePwm": "PF Kanal [CHANNEL] Ausgang [OUTPUT] Leistung [POWER] %",
      "pf.comboPwm":
        "PF Kanal [CHANNEL] Kombi Rot [POWER_A] % Blau [POWER_B] %",
      "pf.comboDirect": "PF Kanal [CHANNEL] Direkt Rot [CMD_A] Blau [CMD_B]",
      "pf.singleCst": "PF Kanal [CHANNEL] Ausgang [OUTPUT] CST [CST_CMD]",
      "pf.brake": "PF Kanal [CHANNEL] Ausgang [OUTPUT] bremsen",
      "pf.float": "PF Kanal [CHANNEL] Ausgang [OUTPUT] auslaufen",
      "pf.stopAll": "PF alle Kanäle stoppen",
      "pf.mkLabel": "Mould King 4.0 / 6.0 (2,4 GHz)",
      "pf.mk4Connect": "Mould King 4.0 koppeln / verbinden",
      "pf.mk4SetChannel": "Mould King 4.0 Kanal [CHANNEL] Tempo [SPEED] %",
      "pf.mk4SetAll": "Mould King 4.0 setze A [A] B [B] C [C] D [D] %",
      "pf.mk4StopAll": "Mould King 4.0 alle stoppen",
      "pf.mk6Connect": "Mould King 6.0 koppeln / verbinden",
      "pf.mk6SetChannel":
        "Mould King 6.0 Modul [MODULE] Kanal [CHANNEL] Tempo [SPEED] %",
      "pf.mk6StopAll": "Mould King 6.0 Modul [MODULE] alle stoppen",
      "pf.rf24Label": "nRF24L01+ / XN297 (2,4 GHz Roh)",
      "pf.rf24Send": "nRF24/XN297 Kanal [RF_CH] Adr [ADDR] sende Hex [PAYLOAD]",
      "pf.outRed": "rot (A)",
      "pf.outBlue": "blau (B)",
      "pf.dirFloat": "auslaufen",
      "pf.dirFwd": "vorwärts",
      "pf.dirRev": "rückwärts",
      "pf.dirBrake": "bremsen",
    },
    fr: {
      "pf.name": "Power Functions & 2,4 GHz",
      "pf.connLabel": "Pont BLE ESP32",
      "pf.connect": "se connecter au pont ESP32",
      "pf.disconnect": "déconnecter",
      "pf.connected": "connecté ?",
      "pf.bridgeStatus": "état du pont",
      "pf.irLabel": "LEGO Power Functions (IR 38 kHz)",
      "pf.singlePwm": "PF canal [CHANNEL] sortie [OUTPUT] puissance [POWER] %",
      "pf.comboPwm":
        "PF canal [CHANNEL] combo rouge [POWER_A] % bleu [POWER_B] %",
      "pf.comboDirect": "PF canal [CHANNEL] direct rouge [CMD_A] bleu [CMD_B]",
      "pf.singleCst": "PF canal [CHANNEL] sortie [OUTPUT] CST [CST_CMD]",
      "pf.brake": "PF canal [CHANNEL] freiner sortie [OUTPUT]",
      "pf.float": "PF canal [CHANNEL] roue libre sortie [OUTPUT]",
      "pf.stopAll": "PF arrêter tous les canaux",
      "pf.mkLabel": "Mould King 4.0 / 6.0 (2,4 GHz)",
      "pf.mk4Connect": "Mould King 4.0 appairer / connecter",
      "pf.mk4SetChannel": "Mould King 4.0 canal [CHANNEL] vitesse [SPEED] %",
      "pf.mk4SetAll": "Mould King 4.0 régler A [A] B [B] C [C] D [D] %",
      "pf.mk4StopAll": "Mould King 4.0 tout arrêter",
      "pf.mk6Connect": "Mould King 6.0 appairer / connecter",
      "pf.mk6SetChannel":
        "Mould King 6.0 module [MODULE] canal [CHANNEL] vitesse [SPEED] %",
      "pf.mk6StopAll": "Mould King 6.0 module [MODULE] tout arrêter",
      "pf.rf24Label": "nRF24L01+ / XN297 (2,4 GHz Brut)",
      "pf.rf24Send": "nRF24/XN297 ch [RF_CH] adr [ADDR] envoyer hex [PAYLOAD]",
      "pf.outRed": "rouge (A)",
      "pf.outBlue": "bleu (B)",
      "pf.dirFloat": "roue libre",
      "pf.dirFwd": "avant",
      "pf.dirRev": "arrière",
      "pf.dirBrake": "frein",
    },
  };

  function detectLanguage() {
    const candidates = [];
    try {
      if (typeof window !== "undefined" && window.ReduxStore?.getState) {
        candidates.push(window.ReduxStore.getState().locales?.locale);
      }
    } catch (e) {}
    try {
      candidates.push(localStorage.getItem("tw:language"));
    } catch (e) {}
    try {
      if (typeof Scratch !== "undefined" && Scratch.vm?.runtime?.getLocale) {
        candidates.push(Scratch.vm.runtime.getLocale());
      }
    } catch (e) {}
    try {
      candidates.push(document.documentElement.lang);
    } catch (e) {}
    try {
      candidates.push(navigator.language);
    } catch (e) {}
    for (const c of candidates) {
      if (typeof c !== "string" || !c) continue;
      const lower = c.toLowerCase();
      if (lower.startsWith("de")) return "de";
      if (lower.startsWith("fr")) return "fr";
      if (lower.startsWith("en")) return "en";
    }
    return "en";
  }

  let currentLang = detectLanguage();

  if (typeof window !== "undefined") {
    window.addEventListener("storage", (e) => {
      if (e.key === "tw:language") {
        const newLang = detectLanguage();
        if (newLang !== currentLang) currentLang = newLang;
      }
    });
  }

  function t(key, defaultValue) {
    const tr = translations[currentLang];
    if (tr && tr[key]) return tr[key];
    if (translations.en && translations.en[key]) return translations.en[key];
    return defaultValue !== undefined ? defaultValue : key;
  }

  // ============================================================================
  // UNIFIED BRICKWRIGHT ESP32 BLE BRIDGE GATT PROFILE
  // ============================================================================

  const SERVICE_UUID = "6e400001-b5a3-f393-e0a9-e50e24dcca9e";
  const RX_UUID = "6e400002-b5a3-f393-e0a9-e50e24dcca9e";
  const TX_UUID = "6e400003-b5a3-f393-e0a9-e50e24dcca9e";
  const CTRL_UUID = "6e400004-b5a3-f393-e0a9-e50e24dcca9e";
  const DEFAULT_ATT_MTU = 23;

  const CTRL_OPCODE = {
    GET_STATUS: 0x01,
    SET_TARGET: 0x02,
    RECONNECT: 0x03,
    RESET: 0x04,
    SET_OPTIONS: 0x05,
  };

  function decodeStatusTLV(bytes) {
    const view =
      bytes instanceof DataView
        ? bytes
        : new DataView(
            bytes.buffer,
            bytes.byteOffset || 0,
            bytes.byteLength || bytes.length
          );
    if (view.byteLength < 12) return null;
    return {
      version: view.getUint8(0),
      mode: view.getUint8(1),
      linkState: view.getUint8(2),
      rssi: view.getInt8(3),
      attMtu: view.getUint16(4, true),
      txFrames: view.getUint16(6, true),
      rxFrames: view.getUint16(8, true),
      errCount: view.getUint16(10, true),
    };
  }

  function chunkBytes(data, attMtu = DEFAULT_ATT_MTU) {
    const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
    const maxChunk = Math.max(20, (attMtu || DEFAULT_ATT_MTU) - 3);
    const chunks = [];
    for (let offset = 0; offset < bytes.length; offset += maxChunk) {
      chunks.push(bytes.slice(offset, offset + maxChunk));
    }
    return chunks;
  }

  // ============================================================================
  // LEGO POWER FUNCTIONS RC v1.20 (38 kHz IR) PROTOCOL
  //
  // Wire format (16-bit word, MSB first):
  //   N1 (bits 15..12): Escape=0 -> [Toggle, 0, Ch1, Ch0]
  //                     Escape=1 -> [Addr,   1, Ch1, Ch0] (Combo PWM)
  //   N2 (bits 11..8):  Escape=0 -> [Addr, M2, M1, M0]
  //                     Escape=1 -> [OutB_PWM3..0]
  //   N3 (bits 7..4):   Escape=0 -> [Data3..0]
  //                     Escape=1 -> [OutA_PWM3..0]
  //   N4 (bits 3..0):   LRC = 0xF ^ N1 ^ N2 ^ N3
  //
  // BLE GATT envelope for Brickwright ESP32 IR bridge:
  //   [0xA5, repeat_count (1..5), word_hi, word_lo]  (4 bytes)
  // ============================================================================

  const PF_BLE_MAGIC = 0xa5;
  const PF_DEFAULT_REPEATS = 5;

  const PF_MODE = {
    EXTENDED: 0x0,
    COMBO_DIRECT: 0x1,
    SINGLE_PWM_A: 0x4,
    SINGLE_PWM_B: 0x5,
    SINGLE_CST_A: 0x6,
    SINGLE_CST_B: 0x7,
  };

  const PF_DIRECT = {
    float: 0x0,
    forward: 0x1,
    reverse: 0x2,
    brake: 0x3,
  };

  const PF_PWM = {
    FLOAT: 0x0,
    BRAKE: 0x8,
  };

  const PF_CST = {
    clear_c1_clear_c2: 0x0,
    set_c1_clear_c2: 0x1,
    clear_c1_set_c2: 0x2,
    set_c1_set_c2: 0x3,
    inc_pwm: 0x4,
    dec_pwm: 0x5,
    full_fwd: 0x6,
    full_rev: 0x7,
    toggle_full_fwd: 0x8,
  };

  function pfLrc(n1, n2, n3) {
    return (0x0f ^ (n1 & 0x0f) ^ (n2 & 0x0f) ^ (n3 & 0x0f)) & 0x0f;
  }

  function pfPack(n1, n2, n3) {
    const a = n1 & 0x0f;
    const b = n2 & 0x0f;
    const c = n3 & 0x0f;
    const lrc = pfLrc(a, b, c);
    return (a << 12) | (b << 8) | (c << 4) | lrc;
  }

  function pfVerifyLrc(word) {
    const n1 = (word >> 12) & 0x0f;
    const n2 = (word >> 8) & 0x0f;
    const n3 = (word >> 4) & 0x0f;
    const n4 = word & 0x0f;
    return n4 === pfLrc(n1, n2, n3);
  }

  /**
   * Convert a Scratch percentage (-100..100) to a 4-bit Power Functions PWM
   * code: 0x0 (float), 0x1..0x7 (forward 1..7), 0xF..0x9 (reverse 1..7).
   */
  function pfPercentToPwm(percent) {
    const num = Number(percent);
    if (Number.isNaN(num)) return PF_PWM.FLOAT;
    const clamped = Math.max(-100, Math.min(100, num));
    const step = Math.round((Math.abs(clamped) / 100) * 7);
    if (step === 0) return PF_PWM.FLOAT;
    if (clamped > 0) return step & 0x07;
    return (16 - step) & 0x0f; // rev 1 -> 0xF, rev 7 -> 0x9
  }

  function normalizePfChannel(ch) {
    const n = Math.round(Number(ch));
    if (Number.isNaN(n)) return 0;
    // Block menu uses human-friendly 1..4; wire uses 0..3.
    const clamped = Math.max(1, Math.min(4, n));
    return (clamped - 1) & 0x03;
  }

  function normalizePfOutput(out) {
    const s = String(out || "red")
      .trim()
      .toLowerCase();
    return s === "blue" || s === "b" || s === "1" ? 1 : 0;
  }

  function pfEncodeComboDirect(channel03, toggle, outA, outB) {
    const n1 = (toggle ? 0x08 : 0x00) | (channel03 & 0x03);
    const n2 = PF_MODE.COMBO_DIRECT;
    const n3 = ((outB & 0x03) << 2) | (outA & 0x03);
    return pfPack(n1, n2, n3);
  }

  function pfEncodeSinglePwm(channel03, toggle, output01, pwm) {
    const n1 = (toggle ? 0x08 : 0x00) | (channel03 & 0x03);
    const n2 = output01 ? PF_MODE.SINGLE_PWM_B : PF_MODE.SINGLE_PWM_A;
    return pfPack(n1, n2, pwm & 0x0f);
  }

  function pfEncodeSingleCst(channel03, toggle, output01, cstCmd) {
    const n1 = (toggle ? 0x08 : 0x00) | (channel03 & 0x03);
    const n2 = output01 ? PF_MODE.SINGLE_CST_B : PF_MODE.SINGLE_CST_A;
    return pfPack(n1, n2, cstCmd & 0x0f);
  }

  function pfEncodeComboPwm(channel03, address, pwmA, pwmB) {
    const n1 = (address ? 0x08 : 0x00) | 0x04 | (channel03 & 0x03);
    return pfPack(n1, pwmB & 0x0f, pwmA & 0x0f);
  }

  function pfEncodeBleFrame(word, repeats = PF_DEFAULT_REPEATS) {
    if (!pfVerifyLrc(word)) {
      throw new Error("Invalid PF 16-bit LRC checksum");
    }
    const rep = Math.max(1, Math.min(5, Math.round(Number(repeats)) || 5));
    return new Uint8Array([PF_BLE_MAGIC, rep, (word >> 8) & 0xff, word & 0xff]);
  }

  // ============================================================================
  // 2.4 GHz BRICK RECEIVER PROTOCOL (MOULD KING 4.0/6.0 + nRF24L01+/XN297)
  //
  // BLE GATT envelope for Brickwright ESP32 2.4 GHz bridges:
  //   [0xB5, sub_cmd, payload_len, payload[0..payload_len-1]]
  // ============================================================================

  const RF24_BLE_MAGIC = 0xb5;
  const RF24_SUBCMD = {
    MK4_CONNECT: 0x01,
    MK4_CHANNELS: 0x02,
    MK6_CONNECT: 0x03,
    MK6_CHANNELS: 0x04,
    RAW_BLE_ADV: 0x10,
    XN297_TX: 0x20,
  };

  function mkPercentToStep(percent) {
    const num = Number(percent);
    if (Number.isNaN(num)) return 0;
    const clamped = Math.max(-100, Math.min(100, num));
    const step = Math.round((Math.abs(clamped) / 100) * 7);
    if (step === 0) return 0;
    return clamped < 0 ? -step : step;
  }

  function mkSpeedNibble(step) {
    const s = Math.max(-7, Math.min(7, Math.round(Number(step) || 0)));
    if (s === 0) return 0x08;
    return (0x08 + s) & 0x0f;
  }

  function mk4BuildConnectTelegram() {
    return new Uint8Array([0xad, 0x7b, 0xa7, 0x80, 0x80, 0x80, 0x4f, 0x52]);
  }

  function mk4BuildChannelsTelegram(speeds4) {
    const s = [0, 1, 2, 3].map((i) =>
      Math.max(-7, Math.min(7, Math.round(Number(speeds4[i]) || 0)))
    );
    return new Uint8Array([
      0x7d,
      0x7b,
      0xa7,
      (mkSpeedNibble(s[0]) << 4) | mkSpeedNibble(s[1]),
      (mkSpeedNibble(s[2]) << 4) | mkSpeedNibble(s[3]),
      0x80,
      0x80,
      0x80,
    ]);
  }

  function mk6BuildConnectTelegram() {
    return new Uint8Array([
      0x6d, 0x7b, 0xa7, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x92,
    ]);
  }

  function mk6BuildChannelsTelegram(moduleIdx, speeds6) {
    const hdr = [0x61, 0x62, 0x63][Math.abs(Math.round(moduleIdx || 0)) % 3];
    const out = new Uint8Array(10);
    out[0] = hdr;
    out[1] = 0x7b;
    out[2] = 0xa7;
    for (let i = 0; i < 6; i++) {
      const s = Math.max(-7, Math.min(7, Math.round(Number(speeds6[i]) || 0)));
      out[3 + i] = (0x80 + s * 16) & 0xff;
    }
    out[9] = 0x00;
    return out;
  }

  function encodeRf24BleFrame(subcmd, payload = []) {
    const src =
      payload instanceof Uint8Array ? payload : new Uint8Array(payload);
    if (src.length > 40) {
      throw new Error(`RF24 payload too large (${src.length} > 40 bytes)`);
    }
    const out = new Uint8Array(3 + src.length);
    out[0] = RF24_BLE_MAGIC;
    out[1] = subcmd & 0xff;
    out[2] = src.length & 0xff;
    out.set(src, 3);
    return out;
  }

  function encodeMk4ConnectFrame() {
    return encodeRf24BleFrame(RF24_SUBCMD.MK4_CONNECT, []);
  }

  function encodeMk4ChannelsFrame(speeds4) {
    const payload = new Uint8Array(4);
    for (let i = 0; i < 4; i++) {
      const s = Math.max(-7, Math.min(7, Math.round(Number(speeds4[i]) || 0)));
      payload[i] = s & 0xff;
    }
    return encodeRf24BleFrame(RF24_SUBCMD.MK4_CHANNELS, payload);
  }

  function encodeMk6ConnectFrame() {
    return encodeRf24BleFrame(RF24_SUBCMD.MK6_CONNECT, []);
  }

  function encodeMk6ChannelsFrame(moduleIdx, speeds6) {
    const mod = Math.max(0, Math.min(2, Math.round(Number(moduleIdx) || 0)));
    const payload = new Uint8Array(7);
    payload[0] = mod;
    for (let i = 0; i < 6; i++) {
      const s = Math.max(-7, Math.min(7, Math.round(Number(speeds6[i]) || 0)));
      payload[1 + i] = s & 0xff;
    }
    return encodeRf24BleFrame(RF24_SUBCMD.MK6_CHANNELS, payload);
  }

  function parseHexBytes(hexStr) {
    const cleaned = String(hexStr || "")
      .replace(/0x/gi, "")
      .replace(/[^0-9a-fA-F]/g, "");
    if (cleaned.length === 0) return new Uint8Array(0);
    if (cleaned.length % 2 !== 0) {
      throw new Error("Hex string must have an even number of hex digits");
    }
    const out = new Uint8Array(cleaned.length / 2);
    for (let i = 0; i < out.length; i++) {
      out[i] = parseInt(cleaned.slice(i * 2, i * 2 + 2), 16);
    }
    return out;
  }

  function encodeXn297BleFrame(rfChannel, addrHexOrBytes, payloadHexOrBytes) {
    const ch = Math.max(0, Math.min(125, Math.round(Number(rfChannel) || 0)));
    const addr =
      typeof addrHexOrBytes === "string"
        ? parseHexBytes(addrHexOrBytes)
        : new Uint8Array(addrHexOrBytes);
    if (addr.length !== 5) {
      throw new Error(
        `XN297 address must be exactly 5 bytes (got ${addr.length})`
      );
    }
    const payload =
      typeof payloadHexOrBytes === "string"
        ? parseHexBytes(payloadHexOrBytes)
        : new Uint8Array(payloadHexOrBytes);
    if (payload.length === 0 || payload.length > 25) {
      throw new Error(
        `XN297 payload must be 1..25 bytes (got ${payload.length})`
      );
    }
    const body = new Uint8Array(1 + 5 + payload.length);
    body[0] = ch;
    body.set(addr, 1);
    body.set(payload, 6);
    return encodeRf24BleFrame(RF24_SUBCMD.XN297_TX, body);
  }

  const PROTOCOL = {
    SERVICE_UUID,
    RX_UUID,
    TX_UUID,
    CTRL_UUID,
    DEFAULT_ATT_MTU,
    CTRL_OPCODE,
    decodeStatusTLV,
    chunkBytes,
    PF_BLE_MAGIC,
    PF_DEFAULT_REPEATS,
    PF_MODE,
    PF_DIRECT,
    PF_PWM,
    PF_CST,
    pfLrc,
    pfPack,
    pfVerifyLrc,
    pfPercentToPwm,
    normalizePfChannel,
    normalizePfOutput,
    pfEncodeComboDirect,
    pfEncodeSinglePwm,
    pfEncodeSingleCst,
    pfEncodeComboPwm,
    pfEncodeBleFrame,
    RF24_BLE_MAGIC,
    RF24_SUBCMD,
    mkPercentToStep,
    mkSpeedNibble,
    mk4BuildConnectTelegram,
    mk4BuildChannelsTelegram,
    mk6BuildConnectTelegram,
    mk6BuildChannelsTelegram,
    encodeRf24BleFrame,
    encodeMk4ConnectFrame,
    encodeMk4ChannelsFrame,
    encodeMk6ConnectFrame,
    encodeMk6ChannelsFrame,
    parseHexBytes,
    encodeXn297BleFrame,
  };

  // ============================================================================
  // EXTENSION
  // ============================================================================

  class PowerFunctionsBridgeExtension {
    constructor() {
      this._protocol = PROTOCOL;
      this._reset();
    }

    _reset() {
      // Invalidate queued writes and pending setup even if the same GATT
      // objects are reused. A new receiver starts with neutral motor state.
      this._link = {};
      this.device = null;
      this.server = null;
      this.rxChar = null;
      this.txChar = null;
      this.ctrlChar = null;
      this.connected = false;
      this.attMtu = DEFAULT_ATT_MTU;
      this.lastStatus = null;
      this._writeQueue = Promise.resolve();
      // Per-channel PF toggle bit (flips on each command per LEGO RC v1.20)
      this._pfToggle = [false, false, false, false];
      // Cached Mould King channel speeds (-7..+7) so single-channel updates
      // preserve the other channels on the same hub.
      this._mk4Speeds = [0, 0, 0, 0];
      this._mk6Speeds = [
        [0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0],
      ];
    }

    _ingestStatus(value) {
      const parsed = decodeStatusTLV(value);
      if (!parsed) return;
      this.lastStatus = parsed;
      if (parsed.attMtu >= DEFAULT_ATT_MTU) {
        this.attMtu = parsed.attMtu;
      }
    }

    async _writeChar(char, bytes) {
      if (!char) return;
      if (typeof char.writeValueWithoutResponse === "function") {
        await char.writeValueWithoutResponse(bytes);
      } else if (typeof char.writeValue === "function") {
        await char.writeValue(bytes);
      }
    }

    _enqueueFrame(frame) {
      if (!this.connected || !this.rxChar) return Promise.resolve();
      const link = this._link;
      const chunks = chunkBytes(frame, this.attMtu);
      this._writeQueue = this._writeQueue
        .then(async () => {
          for (const chunk of chunks) {
            if (link !== this._link || !this.isConnected()) break;
            await this._writeChar(this.rxChar, chunk);
          }
        })
        .catch(() => {});
      return this._writeQueue;
    }

    async connect(options) {
      this.disconnect();
      const link = this._link;
      try {
        let device;
        if (options && options.device) {
          device = options.device;
        } else {
          if (typeof navigator === "undefined" || !navigator.bluetooth) {
            throw new Error("Web Bluetooth is not available in this browser");
          }
          device = await navigator.bluetooth.requestDevice({
            filters: [
              { services: [SERVICE_UUID] },
              { namePrefix: "BW-RCX-" },
              { namePrefix: "BW-PF-" },
              { namePrefix: "BW-MK-" },
              { namePrefix: "BW-RF24-" },
            ],
            optionalServices: [SERVICE_UUID],
          });
        }

        if (link !== this._link) return false;
        this.device = device;
        this._boundDisconnectHandler = () => {
          if (link === this._link) this.disconnect();
        };
        if (device.addEventListener) {
          device.addEventListener(
            "gattserverdisconnected",
            this._boundDisconnectHandler
          );
        }
        const server = await device.gatt.connect();
        if (link !== this._link) {
          if (device !== this.device && device.gatt.connected)
            device.gatt.disconnect();
          return false;
        }
        this.server = server;
        const service = await server.getPrimaryService(SERVICE_UUID);
        if (link !== this._link) return false;
        const rx = await service.getCharacteristic(RX_UUID);
        if (link !== this._link) return false;
        const tx = await service.getCharacteristic(TX_UUID).catch(() => null);
        if (link !== this._link) return false;
        const ctrl = await service
          .getCharacteristic(CTRL_UUID)
          .catch(() => null);
        if (link !== this._link) return false;
        this.rxChar = rx;
        this.txChar = tx;
        this.ctrlChar = ctrl;
        if (ctrl) {
          this._boundCtrlHandler = (event) => {
            if (link === this._link && event.target.value)
              this._ingestStatus(event.target.value);
          };
          if (ctrl.addEventListener)
            ctrl.addEventListener(
              "characteristicvaluechanged",
              this._boundCtrlHandler
            );
          if (ctrl.startNotifications) {
            await ctrl.startNotifications().catch(() => {});
            if (link !== this._link) return false;
          }
          if (ctrl.readValue) {
            const view = await ctrl.readValue().catch(() => null);
            if (link !== this._link) return false;
            if (view) this._ingestStatus(view);
          }
        }
        this.connected = true;
        return true;
      } catch (error) {
        if (link !== this._link) return false;
        this.disconnect();
        throw error;
      }
    }

    disconnect() {
      if (this.ctrlChar && this.ctrlChar.removeEventListener) {
        this.ctrlChar.removeEventListener(
          "characteristicvaluechanged",
          this._boundCtrlHandler
        );
      }
      if (this.device && this.device.removeEventListener) {
        this.device.removeEventListener(
          "gattserverdisconnected",
          this._boundDisconnectHandler
        );
      }
      if (this.device && this.device.gatt && this.device.gatt.connected) {
        try {
          this.device.gatt.disconnect();
        } catch (e) {}
      }
      this._reset();
    }

    isConnected() {
      return Boolean(
        this.connected &&
          this.rxChar &&
          (!this.device || !this.device.gatt || this.device.gatt.connected)
      );
    }

    bridgeStatus() {
      if (!this.isConnected()) return "disconnected";
      if (!this.lastStatus) return "connected";
      const modes = {
        3: "RCX",
        4: "PF-IR",
        5: "IR-Dual",
        6: "MK-BLE-Adv",
        7: "nRF24",
      };
      const modeName =
        modes[this.lastStatus.mode] || `mode ${this.lastStatus.mode}`;
      return `${modeName} (MTU ${this.attMtu}, TX ${this.lastStatus.txFrames})`;
    }

    // ---- Power Functions 38 kHz IR blocks -----------------------------------

    _nextToggle(ch03) {
      const cur = this._pfToggle[ch03];
      this._pfToggle[ch03] = !cur;
      return cur;
    }

    async pfSinglePwm(args) {
      const ch = normalizePfChannel(args.CHANNEL);
      const out = normalizePfOutput(args.OUTPUT);
      const pwm = pfPercentToPwm(args.POWER);
      const word = pfEncodeSinglePwm(ch, this._nextToggle(ch), out, pwm);
      await this._enqueueFrame(pfEncodeBleFrame(word));
    }

    async pfComboPwm(args) {
      const ch = normalizePfChannel(args.CHANNEL);
      const pwmA = pfPercentToPwm(args.POWER_A);
      const pwmB = pfPercentToPwm(args.POWER_B);
      const word = pfEncodeComboPwm(ch, false, pwmA, pwmB);
      await this._enqueueFrame(pfEncodeBleFrame(word));
    }

    async pfComboDirect(args) {
      const ch = normalizePfChannel(args.CHANNEL);
      const cmdA = PF_DIRECT[String(args.CMD_A)] ?? PF_DIRECT.float;
      const cmdB = PF_DIRECT[String(args.CMD_B)] ?? PF_DIRECT.float;
      const word = pfEncodeComboDirect(ch, this._nextToggle(ch), cmdA, cmdB);
      await this._enqueueFrame(pfEncodeBleFrame(word));
    }

    async pfSingleCst(args) {
      const ch = normalizePfChannel(args.CHANNEL);
      const out = normalizePfOutput(args.OUTPUT);
      const cst = PF_CST[String(args.CST_CMD)] ?? PF_CST.clear_c1_clear_c2;
      const word = pfEncodeSingleCst(ch, this._nextToggle(ch), out, cst);
      await this._enqueueFrame(pfEncodeBleFrame(word));
    }

    async pfBrake(args) {
      const ch = normalizePfChannel(args.CHANNEL);
      const out = normalizePfOutput(args.OUTPUT);
      const word = pfEncodeSinglePwm(
        ch,
        this._nextToggle(ch),
        out,
        PF_PWM.BRAKE
      );
      await this._enqueueFrame(pfEncodeBleFrame(word));
    }

    async pfFloat(args) {
      const ch = normalizePfChannel(args.CHANNEL);
      const out = normalizePfOutput(args.OUTPUT);
      const word = pfEncodeSinglePwm(
        ch,
        this._nextToggle(ch),
        out,
        PF_PWM.FLOAT
      );
      await this._enqueueFrame(pfEncodeBleFrame(word));
    }

    async pfStopAll() {
      const link = this._link;
      for (let ch = 0; ch < 4 && link === this._link; ch++) {
        const word = pfEncodeComboPwm(ch, false, PF_PWM.FLOAT, PF_PWM.FLOAT);
        await this._enqueueFrame(pfEncodeBleFrame(word, 2));
      }
    }

    // ---- Mould King 4.0 / 6.0 2.4 GHz BLE-Adv blocks ------------------------

    async mk4Connect() {
      await this._enqueueFrame(encodeMk4ConnectFrame());
    }

    async mk4SetChannel(args) {
      const idx = { A: 0, B: 1, C: 2, D: 3 }[
        String(args.CHANNEL).toUpperCase()
      ];
      if (idx === undefined) return;
      this._mk4Speeds[idx] = mkPercentToStep(args.SPEED);
      await this._enqueueFrame(encodeMk4ChannelsFrame(this._mk4Speeds));
    }

    async mk4SetAll(args) {
      this._mk4Speeds = [
        mkPercentToStep(args.A),
        mkPercentToStep(args.B),
        mkPercentToStep(args.C),
        mkPercentToStep(args.D),
      ];
      await this._enqueueFrame(encodeMk4ChannelsFrame(this._mk4Speeds));
    }

    async mk4StopAll() {
      this._mk4Speeds = [0, 0, 0, 0];
      await this._enqueueFrame(encodeMk4ChannelsFrame(this._mk4Speeds));
    }

    async mk6Connect() {
      await this._enqueueFrame(encodeMk6ConnectFrame());
    }

    async mk6SetChannel(args) {
      const mod = Math.max(
        0,
        Math.min(2, (Math.round(Number(args.MODULE)) || 1) - 1)
      );
      const idx = { A: 0, B: 1, C: 2, D: 3, E: 4, F: 5 }[
        String(args.CHANNEL).toUpperCase()
      ];
      if (idx === undefined) return;
      this._mk6Speeds[mod][idx] = mkPercentToStep(args.SPEED);
      await this._enqueueFrame(
        encodeMk6ChannelsFrame(mod, this._mk6Speeds[mod])
      );
    }

    async mk6StopAll(args) {
      const mod = Math.max(
        0,
        Math.min(2, (Math.round(Number(args.MODULE)) || 1) - 1)
      );
      this._mk6Speeds[mod] = [0, 0, 0, 0, 0, 0];
      await this._enqueueFrame(
        encodeMk6ChannelsFrame(mod, this._mk6Speeds[mod])
      );
    }

    // ---- nRF24L01+ / XN297 2.4 GHz Raw TX block -----------------------------

    async rf24Send(args) {
      const frame = encodeXn297BleFrame(args.RF_CH, args.ADDR, args.PAYLOAD);
      await this._enqueueFrame(frame);
    }

    getInfo() {
      return {
        id: "powerfunctions",
        name: t("pf.name"),
        color1: "#D97706",
        color2: "#B45309",
        color3: "#92400E",
        blocks: [
          { blockType: Scratch.BlockType.LABEL, text: t("pf.connLabel") },
          {
            opcode: "connect",
            blockType: Scratch.BlockType.COMMAND,
            text: t("pf.connect"),
          },
          {
            opcode: "disconnect",
            blockType: Scratch.BlockType.COMMAND,
            text: t("pf.disconnect"),
          },
          {
            opcode: "isConnected",
            blockType: Scratch.BlockType.BOOLEAN,
            text: t("pf.connected"),
          },
          {
            opcode: "bridgeStatus",
            blockType: Scratch.BlockType.REPORTER,
            text: t("pf.bridgeStatus"),
          },

          { blockType: Scratch.BlockType.LABEL, text: t("pf.irLabel") },
          {
            opcode: "pfSinglePwm",
            blockType: Scratch.BlockType.COMMAND,
            text: t("pf.singlePwm"),
            arguments: {
              CHANNEL: {
                type: Scratch.ArgumentType.STRING,
                menu: "PF_CHANNEL",
                defaultValue: "1",
              },
              OUTPUT: {
                type: Scratch.ArgumentType.STRING,
                menu: "PF_OUTPUT",
                defaultValue: "red",
              },
              POWER: { type: Scratch.ArgumentType.NUMBER, defaultValue: 100 },
            },
          },
          {
            opcode: "pfComboPwm",
            blockType: Scratch.BlockType.COMMAND,
            text: t("pf.comboPwm"),
            arguments: {
              CHANNEL: {
                type: Scratch.ArgumentType.STRING,
                menu: "PF_CHANNEL",
                defaultValue: "1",
              },
              POWER_A: { type: Scratch.ArgumentType.NUMBER, defaultValue: 100 },
              POWER_B: { type: Scratch.ArgumentType.NUMBER, defaultValue: 100 },
            },
          },
          {
            opcode: "pfComboDirect",
            blockType: Scratch.BlockType.COMMAND,
            text: t("pf.comboDirect"),
            arguments: {
              CHANNEL: {
                type: Scratch.ArgumentType.STRING,
                menu: "PF_CHANNEL",
                defaultValue: "1",
              },
              CMD_A: {
                type: Scratch.ArgumentType.STRING,
                menu: "PF_DIRECT",
                defaultValue: "forward",
              },
              CMD_B: {
                type: Scratch.ArgumentType.STRING,
                menu: "PF_DIRECT",
                defaultValue: "float",
              },
            },
          },
          {
            opcode: "pfSingleCst",
            blockType: Scratch.BlockType.COMMAND,
            text: t("pf.singleCst"),
            arguments: {
              CHANNEL: {
                type: Scratch.ArgumentType.STRING,
                menu: "PF_CHANNEL",
                defaultValue: "1",
              },
              OUTPUT: {
                type: Scratch.ArgumentType.STRING,
                menu: "PF_OUTPUT",
                defaultValue: "red",
              },
              CST_CMD: {
                type: Scratch.ArgumentType.STRING,
                menu: "PF_CST",
                defaultValue: "inc_pwm",
              },
            },
          },
          {
            opcode: "pfBrake",
            blockType: Scratch.BlockType.COMMAND,
            text: t("pf.brake"),
            arguments: {
              CHANNEL: {
                type: Scratch.ArgumentType.STRING,
                menu: "PF_CHANNEL",
                defaultValue: "1",
              },
              OUTPUT: {
                type: Scratch.ArgumentType.STRING,
                menu: "PF_OUTPUT",
                defaultValue: "red",
              },
            },
          },
          {
            opcode: "pfFloat",
            blockType: Scratch.BlockType.COMMAND,
            text: t("pf.float"),
            arguments: {
              CHANNEL: {
                type: Scratch.ArgumentType.STRING,
                menu: "PF_CHANNEL",
                defaultValue: "1",
              },
              OUTPUT: {
                type: Scratch.ArgumentType.STRING,
                menu: "PF_OUTPUT",
                defaultValue: "red",
              },
            },
          },
          {
            opcode: "pfStopAll",
            blockType: Scratch.BlockType.COMMAND,
            text: t("pf.stopAll"),
          },

          { blockType: Scratch.BlockType.LABEL, text: t("pf.mkLabel") },
          {
            opcode: "mk4Connect",
            blockType: Scratch.BlockType.COMMAND,
            text: t("pf.mk4Connect"),
          },
          {
            opcode: "mk4SetChannel",
            blockType: Scratch.BlockType.COMMAND,
            text: t("pf.mk4SetChannel"),
            arguments: {
              CHANNEL: {
                type: Scratch.ArgumentType.STRING,
                menu: "MK4_CHANNEL",
                defaultValue: "A",
              },
              SPEED: { type: Scratch.ArgumentType.NUMBER, defaultValue: 100 },
            },
          },
          {
            opcode: "mk4SetAll",
            blockType: Scratch.BlockType.COMMAND,
            text: t("pf.mk4SetAll"),
            arguments: {
              A: { type: Scratch.ArgumentType.NUMBER, defaultValue: 0 },
              B: { type: Scratch.ArgumentType.NUMBER, defaultValue: 0 },
              C: { type: Scratch.ArgumentType.NUMBER, defaultValue: 0 },
              D: { type: Scratch.ArgumentType.NUMBER, defaultValue: 0 },
            },
          },
          {
            opcode: "mk4StopAll",
            blockType: Scratch.BlockType.COMMAND,
            text: t("pf.mk4StopAll"),
          },
          {
            opcode: "mk6Connect",
            blockType: Scratch.BlockType.COMMAND,
            text: t("pf.mk6Connect"),
          },
          {
            opcode: "mk6SetChannel",
            blockType: Scratch.BlockType.COMMAND,
            text: t("pf.mk6SetChannel"),
            arguments: {
              MODULE: {
                type: Scratch.ArgumentType.STRING,
                menu: "MK6_MODULE",
                defaultValue: "1",
              },
              CHANNEL: {
                type: Scratch.ArgumentType.STRING,
                menu: "MK6_CHANNEL",
                defaultValue: "A",
              },
              SPEED: { type: Scratch.ArgumentType.NUMBER, defaultValue: 100 },
            },
          },
          {
            opcode: "mk6StopAll",
            blockType: Scratch.BlockType.COMMAND,
            text: t("pf.mk6StopAll"),
            arguments: {
              MODULE: {
                type: Scratch.ArgumentType.STRING,
                menu: "MK6_MODULE",
                defaultValue: "1",
              },
            },
          },

          { blockType: Scratch.BlockType.LABEL, text: t("pf.rf24Label") },
          {
            opcode: "rf24Send",
            blockType: Scratch.BlockType.COMMAND,
            text: t("pf.rf24Send"),
            arguments: {
              RF_CH: { type: Scratch.ArgumentType.NUMBER, defaultValue: 37 },
              ADDR: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "C1C2C3C4C5",
              },
              PAYLOAD: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "7D7BA78888808080",
              },
            },
          },
        ],
        menus: {
          PF_CHANNEL: { acceptReporters: true, items: ["1", "2", "3", "4"] },
          PF_OUTPUT: {
            items: [
              { text: t("pf.outRed"), value: "red" },
              { text: t("pf.outBlue"), value: "blue" },
            ],
          },
          PF_DIRECT: {
            items: [
              { text: t("pf.dirFloat"), value: "float" },
              { text: t("pf.dirFwd"), value: "forward" },
              { text: t("pf.dirRev"), value: "reverse" },
              { text: t("pf.dirBrake"), value: "brake" },
            ],
          },
          PF_CST: {
            items: Object.keys(PF_CST),
          },
          MK4_CHANNEL: { acceptReporters: true, items: ["A", "B", "C", "D"] },
          MK6_MODULE: { acceptReporters: true, items: ["1", "2", "3"] },
          MK6_CHANNEL: {
            acceptReporters: true,
            items: ["A", "B", "C", "D", "E", "F"],
          },
        },
      };
    }
  }

  Scratch.extensions.register(new PowerFunctionsBridgeExtension());
})(Scratch);
