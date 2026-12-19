// Name: Devices
// ID: devices
// Description: Servo, motor, relay, sensor, display and NeoPixel blocks for circuit projects.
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

  const Cast = Scratch.Cast;
  const num = (v) => Cast.toNumber(v);
  const OLED_KINDS = /^(ssd1306|sh1106|oled)$/i;
  const TFT_KINDS = /^(ili9341|ili9341_par|ili9341_parallel|st7735|tft)$/i;
  const LCD_KINDS = /^(hd44780|char_lcd|char_lcd_i2c|lcd)$/i;
  const SERVO_KINDS = /^servo$/i;
  // Every two-lead DC-motor model bw-board drives by speed and direction
  // (gearmotor and dc_motor_encoder joined in Lite task B14), so "motor 1"
  // finds a bench's gearmotor too.
  const MOTOR_KINDS = /^(dc_motor|gearmotor|dc_motor_encoder)$/i;
  const RELAY_KINDS = /^relay$/i;
  const LED_KINDS = /^led/i;
  const BUTTON_KINDS = /^(button|pushbutton|switch|tact_switch)$/i;
  const BUZZER_KINDS = /^(buzzer|piezo|speaker)$/i;
  const POT_KINDS = /^(pot|potentiometer|trimpot)$/i;
  const SENSOR_KINDS =
    /^(sensor|temp|temperature|ldr|photoresistor|ultrasonic|hcsr04|pir|tilt|flex|force|fsr|dht\d+|ntc|ir)/i;
  const STEPPER_KINDS = /^stepper/i;
  const NEOPIXEL_KINDS = /^(neopixel|ws2812|ws2812b|strip)$/i;
  const MATRIX_KINDS = /^(led_matrix|dot_matrix|matrix|max7219|ht16k33)$/i;
  const DISPLAY_KINDS =
    /^(seven_?seg|7seg|display|hd44780|char_lcd|char_lcd_i2c|lcd|ssd1306|sh1106|oled|ili9341|ili9341_par|ili9341_parallel|st7735|tft)$/i;
  const RADIO_KINDS = /^(nrf24l01|radio|rf)$/i;
  const RTC_KINDS = /^(ds3231|ds1307|rtc|clock)$/i;
  const EEPROM_KINDS = /^(at24c\d+|eeprom|memory)$/i;
  const BINDING_KINDS = {
    servo: SERVO_KINDS,
    motor: MOTOR_KINDS,
    led: LED_KINDS,
    button: BUTTON_KINDS,
    buzzer: BUZZER_KINDS,
    relay: RELAY_KINDS,
    pot: POT_KINDS,
    sensor: SENSOR_KINDS,
    stepper: STEPPER_KINDS,
    lcd: LCD_KINDS,
    oled: OLED_KINDS,
    tft: TFT_KINDS,
    neopixel: NEOPIXEL_KINDS,
    matrix: MATRIX_KINDS,
    radio: RADIO_KINDS,
    rtc: RTC_KINDS,
    eeprom: EEPROM_KINDS,
  };
  const PIN_TOKEN_RE =
    /^(?:[DA]\d{1,2}|GP(?:IO)?\d{1,2}|P[0-7][._][0-7]|P[A-G][0-7])$/i;
  const I2C_ADDR_RE = /^(?:I2C[\s:=]*)?0x([0-9a-f]{1,2})$/i;
  const SPI_CS_RE = /^(?:SPI\s+)?(?:CS|CSN|SS)[\s:=]+([A-Z0-9._-]+)$/i;
  const ORDINAL_RE =
    /^(?:(?:auto\s*\(\s*)?#?(\d+)\s*\)?|(?:servo|motor|relay|led|button|btn|buzzer|sensor|display|lcd|oled|tft|neopixel|strip|matrix|radio|rf|rtc|clock|eeprom|memory|device|stepper|pot)\s*#?(\d+))$/i;

  // Stubs: blocks with no real C driver.  Hidden from palette, methods
  // still exist so saved projects load.  Remove from this set when a
  // driver replaces the stub.
  const STUB = true;

  class Devices {
    constructor(runtime) {
      this._runtime = runtime;
      this._partBindings = new Map();
      if (this._runtime && typeof this._runtime.on === "function") {
        this._runtime.on("PROJECT_LOADED", () => {
          this._partBindings.clear();
        });
      }
    }

    /** Is the current target a 12T core (STC89)? No PCA, no WS2812. */
    _is12T() {
      if (!this._runtime) return false;
      const stc = this._runtime.stc;
      if (!stc || !stc.device) return false;
      return /stc89/i.test(stc.device);
    }

    /** Is the current target an AVR board (Arduino Nano/Uno)? */
    _isAVR() {
      if (!this._runtime) return false;
      const stc = this._runtime.stc;
      if (!stc || !stc.device) return false;
      return /arduino/i.test(stc.device) || /atmega/i.test(stc.device);
    }

    /** Is the current target a Pico (RP2040)? */
    _isPico() {
      if (!this._runtime) return false;
      const stc = this._runtime.stc;
      if (!stc || !stc.device) return false;
      return /pico/i.test(stc.device) || /rp2040/i.test(stc.device);
    }

    getInfo() {
      const str = (name, def) => ({
        [name]: { type: Scratch.ArgumentType.STRING, defaultValue: def || "" },
      });
      const n = (name, def) => ({
        [name]: { type: Scratch.ArgumentType.NUMBER, defaultValue: def ?? 0 },
      });
      const menuArg = (name, def, menu) => ({
        [name]: {
          type: Scratch.ArgumentType.STRING,
          defaultValue: def,
          menu,
        },
      });
      const is12T = this._is12T();
      const isAVR = this._isAVR();
      const isPico = this._isPico();
      // STC89 has no PCA — servo (compare/match) and motor (8-bit PWM)
      // silently produce 0 edges (ucsim-stc 356df26 measured).
      // AVR and Pico have real servo/motor drivers (sb3-creator 0970462+).
      const noPCA = is12T;

      return {
        id: "devices",
        name: "Devices",
        color1: "#CF6A1D",
        blocks: [
          // ---- Hardware part declaration ----
          {
            opcode: "definepart",
            blockType: Scratch.BlockType.COMMAND,
            text: "use [NAME] as [KIND] on pin [PIN]",
            arguments: {
              ...str("NAME", "arm"),
              KIND: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "servo",
                menu: "partKinds",
              },
              PIN: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "D9",
                menu: "partPins",
              },
            },
          },
          "---",
          // ---- Commands: real drivers ----
          // Servo and motor: real on 1T-8051 (PCA), AVR (Timer 1/2), Pico (PWM slices).
          // Hidden only on STC89 (no PCA, 0 edges).
          {
            opcode: "setservo",
            blockType: Scratch.BlockType.COMMAND,
            hideFromPalette: noPCA,
            text: "set servo [SERVO] angle to [ANGLE]°",
            arguments: {
              SERVO: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "servo1",
                menu: "servoMenu",
              },
              ...n("ANGLE", 90),
            },
          },
          {
            opcode: "setmotor",
            blockType: Scratch.BlockType.COMMAND,
            hideFromPalette: noPCA,
            text: "set motor [MOTOR] speed to [SPEED]",
            arguments: {
              MOTOR: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "motor1",
                menu: "motorMenu",
              },
              ...n("SPEED", 50),
            },
          },
          {
            opcode: "setdirection",
            blockType: Scratch.BlockType.COMMAND,
            hideFromPalette: noPCA,
            text: "set motor [MOTOR] direction [DIR]",
            arguments: {
              MOTOR: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "motor1",
                menu: "motorMenu",
              },
              DIR: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "forward",
                menu: "dirMenu",
              },
            },
          },
          {
            opcode: "setrelay",
            blockType: Scratch.BlockType.COMMAND,
            text: "set relay [RELAY] [STATE]",
            arguments: {
              ...menuArg("RELAY", "relay1", "relays"),
              STATE: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "on",
                menu: "onoffMenu",
              },
            },
          },
          {
            opcode: "activate",
            blockType: Scratch.BlockType.COMMAND,
            text: "activate device [DEVICE]",
            arguments: menuArg("DEVICE", "device1", "devices"),
          },
          {
            opcode: "deactivate",
            blockType: Scratch.BlockType.COMMAND,
            text: "deactivate device [DEVICE]",
            arguments: menuArg("DEVICE", "device1", "devices"),
          },
          {
            opcode: "lcdprint",
            blockType: Scratch.BlockType.COMMAND,
            text: "lcd print [TEXT] on [DISPLAY]",
            arguments: {
              ...str("TEXT", "Hello"),
              ...menuArg("DISPLAY", "display1", "lcds"),
            },
          },
          {
            opcode: "lcdcursor",
            blockType: Scratch.BlockType.COMMAND,
            text: "lcd set cursor [ROW] [COL] on [DISPLAY]",
            arguments: {
              ...n("ROW", 0),
              ...n("COL", 0),
              ...menuArg("DISPLAY", "display1", "lcds"),
            },
          },
          {
            opcode: "lcdclear",
            blockType: Scratch.BlockType.COMMAND,
            text: "lcd clear [DISPLAY]",
            arguments: menuArg("DISPLAY", "display1", "lcds"),
          },
          // ---- OLED (ssd1306) and TFT (ili9341) ----
          // The emitter has emitted these eleven opcodes all along; no
          // extension copy defined them, so a project using an OLED or TFT
          // loaded with the blocks missing and the VM dispatched nothing.
          // Written against boundary B's verb table, which the board now
          // really implements (bw-board spec-updates/set-device-control.md).
          {
            opcode: "oledprint",
            blockType: Scratch.BlockType.COMMAND,
            text: "oled print [TEXT] on [DISPLAY]",
            arguments: {
              ...str("TEXT", "Hello"),
              ...menuArg("DISPLAY", "display1", "oleds"),
            },
          },
          {
            opcode: "oledcursor",
            blockType: Scratch.BlockType.COMMAND,
            text: "oled set cursor [ROW] [COL] on [DISPLAY]",
            arguments: {
              ...n("ROW", 0),
              ...n("COL", 0),
              ...menuArg("DISPLAY", "display1", "oleds"),
            },
          },
          {
            opcode: "oledclear",
            blockType: Scratch.BlockType.COMMAND,
            text: "oled clear [DISPLAY]",
            arguments: menuArg("DISPLAY", "display1", "oleds"),
          },
          {
            opcode: "oledpixel",
            blockType: Scratch.BlockType.COMMAND,
            text: "oled pixel [X] [Y] [VALUE] on [DISPLAY]",
            arguments: {
              ...n("X", 0),
              ...n("Y", 0),
              ...n("VALUE", 1),
              ...menuArg("DISPLAY", "display1", "oleds"),
            },
          },
          {
            opcode: "oledhline",
            blockType: Scratch.BlockType.COMMAND,
            text: "oled hline [X] [Y] [W] on [DISPLAY]",
            arguments: {
              ...n("X", 0),
              ...n("Y", 0),
              ...n("W", 128),
              ...menuArg("DISPLAY", "display1", "oleds"),
            },
          },
          {
            opcode: "oledshow",
            blockType: Scratch.BlockType.COMMAND,
            text: "oled show [DISPLAY]",
            arguments: menuArg("DISPLAY", "display1", "oleds"),
          },
          {
            opcode: "tftprint",
            blockType: Scratch.BlockType.COMMAND,
            text: "tft print [TEXT] on [DISPLAY]",
            arguments: {
              ...str("TEXT", "Hello"),
              ...menuArg("DISPLAY", "display1", "tfts"),
            },
          },
          {
            opcode: "tftcursor",
            blockType: Scratch.BlockType.COMMAND,
            text: "tft set cursor [ROW] [COL] on [DISPLAY]",
            arguments: {
              ...n("ROW", 0),
              ...n("COL", 0),
              ...menuArg("DISPLAY", "display1", "tfts"),
            },
          },
          {
            opcode: "tftclear",
            blockType: Scratch.BlockType.COMMAND,
            text: "tft clear [DISPLAY]",
            arguments: menuArg("DISPLAY", "display1", "tfts"),
          },
          {
            opcode: "tftpixel",
            blockType: Scratch.BlockType.COMMAND,
            text: "tft pixel [X] [Y] to R [R] G [G] B [B] on [DISPLAY]",
            arguments: {
              ...n("X", 0),
              ...n("Y", 0),
              ...n("R", 255),
              ...n("G", 255),
              ...n("B", 255),
              ...menuArg("DISPLAY", "display1", "tfts"),
            },
          },
          {
            opcode: "tftfill",
            blockType: Scratch.BlockType.COMMAND,
            text: "tft fill [X] [Y] [W] [H] to R [R] G [G] B [B] on [DISPLAY]",
            arguments: {
              ...n("X", 0),
              ...n("Y", 0),
              ...n("W", 32),
              ...n("H", 32),
              ...n("R", 255),
              ...n("G", 0),
              ...n("B", 0),
              ...menuArg("DISPLAY", "display1", "tfts"),
            },
          },
          // NeoPixel: 8051-1T only — hidden on 12T, AVR, and Pico
          {
            opcode: "setneopixel",
            blockType: Scratch.BlockType.COMMAND,
            hideFromPalette: is12T || isAVR || isPico,
            text: "set neopixel [INDEX] to R [R] G [G] B [B] on [STRIP]",
            arguments: {
              ...n("INDEX", 0),
              ...n("R", 255),
              ...n("G", 0),
              ...n("B", 0),
              ...menuArg("STRIP", "strip1", "strips"),
            },
          },
          {
            opcode: "clearneopixels",
            blockType: Scratch.BlockType.COMMAND,
            hideFromPalette: is12T || isAVR || isPico,
            text: "clear neopixels on [STRIP]",
            arguments: menuArg("STRIP", "strip1", "strips"),
          },
          // 8x8 dot matrix: the micro:bit-style paintable grid. IMAGE is a
          // 64-char '0'..'3' brightness string (row-major, top-down/left);
          // the led8x8 argument renders the FieldLed8x8 editor grid.
          {
            opcode: "showimage",
            blockType: Scratch.BlockType.COMMAND,
            text: "show image [IMAGE] on [MATRIX]",
            arguments: {
              IMAGE: {
                type: "led8x8",
                defaultValue:
                  "03300330" +
                  "33333333" +
                  "33333333" +
                  "33333333" +
                  "03333330" +
                  "00333300" +
                  "00033000" +
                  "00000000",
              },
              ...menuArg("MATRIX", "matrix1", "matrices"),
            },
          },

          // ---- Commands: stubs (hidden from palette) ----
          {
            opcode: "showdigit",
            blockType: Scratch.BlockType.COMMAND,
            hideFromPalette: STUB,
            text: "show digit [DIGIT] on display [DISPLAY]",
            arguments: {
              ...n("DIGIT", 0),
              ...menuArg("DISPLAY", "display1", "displays"),
            },
          },
          {
            opcode: "setrgb",
            blockType: Scratch.BlockType.COMMAND,
            hideFromPalette: STUB,
            text: "set LED [LED] colour to R [R] G [G] B [B]",
            arguments: {
              ...menuArg("LED", "led1", "leds"),
              ...n("R", 255),
              ...n("G", 0),
              ...n("B", 0),
            },
          },
          {
            opcode: "setpixel",
            blockType: Scratch.BlockType.COMMAND,
            hideFromPalette: STUB,
            text: "set pixel [X] [Y] to [BRIGHTNESS] on [MATRIX]",
            arguments: {
              ...n("X", 0),
              ...n("Y", 0),
              ...n("BRIGHTNESS", 100),
              ...menuArg("MATRIX", "matrix1", "matrices"),
            },
          },
          {
            opcode: "clearmatrix",
            blockType: Scratch.BlockType.COMMAND,
            hideFromPalette: STUB,
            text: "clear matrix [MATRIX]",
            arguments: menuArg("MATRIX", "matrix1", "matrices"),
          },

          // ---- Reporters: real drivers ----
          {
            opcode: "servoangle",
            blockType: Scratch.BlockType.REPORTER,
            hideFromPalette: noPCA,
            text: "angle of servo [SERVO]",
            arguments: {
              SERVO: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "servo1",
                menu: "servoMenu",
              },
            },
          },
          {
            opcode: "motorspeed",
            blockType: Scratch.BlockType.REPORTER,
            hideFromPalette: noPCA,
            text: "speed of motor [MOTOR]",
            arguments: {
              MOTOR: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "motor1",
                menu: "motorMenu",
              },
            },
          },
          {
            opcode: "motordirection",
            blockType: Scratch.BlockType.REPORTER,
            hideFromPalette: noPCA,
            text: "direction of motor [MOTOR]",
            arguments: {
              MOTOR: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "motor1",
                menu: "motorMenu",
              },
            },
          },
          {
            opcode: "temperature",
            blockType: Scratch.BlockType.REPORTER,
            text: "temperature from [SENSOR]",
            arguments: menuArg("SENSOR", "sensor1", "sensors"),
          },
          {
            opcode: "light",
            blockType: Scratch.BlockType.REPORTER,
            text: "light from [SENSOR]",
            arguments: menuArg("SENSOR", "sensor1", "sensors"),
          },
          {
            opcode: "distance",
            blockType: Scratch.BlockType.REPORTER,
            text: "distance from [SENSOR]",
            arguments: menuArg("SENSOR", "sensor1", "sensors"),
          },
          {
            opcode: "flex",
            blockType: Scratch.BlockType.REPORTER,
            text: "flex of [SENSOR]",
            arguments: menuArg("SENSOR", "sensor1", "sensors"),
          },
          {
            opcode: "force",
            blockType: Scratch.BlockType.REPORTER,
            text: "force on [SENSOR]",
            arguments: menuArg("SENSOR", "sensor1", "sensors"),
          },

          // ---- I2C parts: a DS3231 clock, an AT24C02 memory, the bus ----
          // `current hour` (Sensing) reads the clock; these set it, keep
          // bytes across power-off, and ask who answers on the bus.
          {
            opcode: "settime",
            blockType: Scratch.BlockType.COMMAND,
            text: "set time of [CLOCK] to [HOUR] : [MINUTE] : [SECOND]",
            arguments: {
              ...menuArg("CLOCK", "clock", "clocks"),
              ...n("HOUR", 12),
              ...n("MINUTE", 0),
              ...n("SECOND", 0),
            },
          },
          {
            opcode: "eepromwrite",
            blockType: Scratch.BlockType.COMMAND,
            text: "store [VALUE] at [ADDRESS] in eeprom [MEMORY]",
            arguments: {
              ...n("VALUE", 0),
              ...n("ADDRESS", 0),
              ...menuArg("MEMORY", "memory", "memories"),
            },
          },
          {
            opcode: "eepromread",
            blockType: Scratch.BlockType.REPORTER,
            text: "byte [ADDRESS] of eeprom [MEMORY]",
            arguments: {
              ...n("ADDRESS", 0),
              ...menuArg("MEMORY", "memory", "memories"),
            },
          },
          {
            opcode: "i2cfound",
            blockType: Scratch.BlockType.BOOLEAN,
            text: "i2c device [ADDRESS] on [BUS]",
            arguments: { ...n("ADDRESS", 104), ...str("BUS", "bus") },
          },

          // ---- Radio (nRF24L01+ 2.4 GHz transceiver) ----
          "---",
          {
            opcode: "rfchannel",
            blockType: Scratch.BlockType.COMMAND,
            text: "set radio [RADIO] channel to [CHANNEL]",
            arguments: {
              ...menuArg("RADIO", "radio", "radios"),
              ...n("CHANNEL", 76),
            },
          },
          {
            opcode: "rfsend",
            blockType: Scratch.BlockType.COMMAND,
            text: "send [DATA] on radio [RADIO]",
            arguments: {
              ...str("DATA", "hello"),
              ...menuArg("RADIO", "radio", "radios"),
            },
          },
          {
            opcode: "rfsendnoack",
            blockType: Scratch.BlockType.COMMAND,
            text: "send [DATA] without ack on radio [RADIO]",
            arguments: {
              ...str("DATA", "hello"),
              ...menuArg("RADIO", "radio", "radios"),
            },
          },
          {
            opcode: "rflisten",
            blockType: Scratch.BlockType.COMMAND,
            text: "set radio [RADIO] listening [STATE]",
            arguments: {
              ...menuArg("RADIO", "radio", "radios"),
              STATE: {
                type: Scratch.ArgumentType.STRING,
                menu: "onoffMenu",
                defaultValue: "on",
              },
            },
          },
          {
            opcode: "rfavailable",
            blockType: Scratch.BlockType.BOOLEAN,
            text: "radio [RADIO] packet available?",
            arguments: menuArg("RADIO", "radio", "radios"),
          },
          {
            opcode: "rfread",
            blockType: Scratch.BlockType.REPORTER,
            text: "read packet from radio [RADIO]",
            arguments: menuArg("RADIO", "radio", "radios"),
          },
          {
            opcode: "rfcarrier",
            blockType: Scratch.BlockType.BOOLEAN,
            text: "radio [RADIO] carrier detected?",
            arguments: menuArg("RADIO", "radio", "radios"),
          },

          // ---- Reporters: stubs (hidden) ----
          {
            opcode: "devicestate",
            blockType: Scratch.BlockType.REPORTER,
            hideFromPalette: STUB,
            text: "state of device [DEVICE]",
            arguments: menuArg("DEVICE", "device1", "devices"),
          },
          {
            opcode: "ircode",
            blockType: Scratch.BlockType.REPORTER,
            hideFromPalette: STUB,
            text: "ir code from [SENSOR]",
            arguments: menuArg("SENSOR", "sensor1", "sensors"),
          },

          // ---- Booleans: real drivers ----
          {
            opcode: "pressed",
            blockType: Scratch.BlockType.BOOLEAN,
            text: "button [BUTTON] pressed?",
            arguments: menuArg("BUTTON", "btn1", "buttons"),
          },
          {
            opcode: "above",
            blockType: Scratch.BlockType.BOOLEAN,
            text: "sensor [SENSOR] above [THRESHOLD]",
            arguments: {
              ...menuArg("SENSOR", "sensor1", "sensors"),
              ...n("THRESHOLD", 30),
            },
          },
          {
            opcode: "closer",
            blockType: Scratch.BlockType.BOOLEAN,
            text: "sensor [SENSOR] closer than [DISTANCE]",
            arguments: {
              ...menuArg("SENSOR", "sensor1", "sensors"),
              ...n("DISTANCE", 20),
            },
          },
          {
            opcode: "motion",
            blockType: Scratch.BlockType.BOOLEAN,
            text: "motion detected on [SENSOR]",
            arguments: menuArg("SENSOR", "sensor1", "sensors"),
          },
          {
            opcode: "tilted",
            blockType: Scratch.BlockType.BOOLEAN,
            text: "sensor [SENSOR] tilted?",
            arguments: menuArg("SENSOR", "sensor1", "sensors"),
          },
          {
            opcode: "energised",
            blockType: Scratch.BlockType.BOOLEAN,
            text: "device [DEVICE] energised?",
            arguments: menuArg("DEVICE", "device1", "devices"),
          },

          // ---- Hats: real drivers ----
          {
            opcode: "whenabove",
            blockType: Scratch.BlockType.HAT,
            text: "when sensor [SENSOR] above [THRESHOLD]",
            arguments: {
              ...menuArg("SENSOR", "sensor1", "sensors"),
              ...n("THRESHOLD", 30),
            },
            isEdgeActivated: true,
          },
          {
            opcode: "whencloser",
            blockType: Scratch.BlockType.HAT,
            text: "when sensor [SENSOR] closer than [DISTANCE]",
            arguments: {
              ...menuArg("SENSOR", "sensor1", "sensors"),
              ...n("DISTANCE", 20),
            },
            isEdgeActivated: true,
          },
          {
            opcode: "whenmotion",
            blockType: Scratch.BlockType.HAT,
            text: "when motion on [SENSOR]",
            arguments: menuArg("SENSOR", "sensor1", "sensors"),
            isEdgeActivated: true,
          },
          {
            opcode: "whentilted",
            blockType: Scratch.BlockType.HAT,
            text: "when sensor [SENSOR] tilted",
            arguments: menuArg("SENSOR", "sensor1", "sensors"),
            isEdgeActivated: true,
          },
          // whenirreceived: stub (hidden)
          {
            opcode: "whenirreceived",
            blockType: Scratch.BlockType.HAT,
            hideFromPalette: STUB,
            text: "when IR received on [SENSOR]",
            arguments: menuArg("SENSOR", "sensor1", "sensors"),
            isEdgeActivated: true,
          },
        ],
        menus: {
          partKinds: {
            acceptReporters: false,
            items: [
              "servo",
              "motor",
              "led",
              "button",
              "buzzer",
              "relay",
              "pot",
              "sensor",
              "stepper",
              "lcd",
              "oled",
              "tft",
              "neopixel",
              "matrix",
              "radio",
              "rtc",
              "eeprom",
            ],
          },
          partPins: {
            acceptReporters: true,
            items: [
              "auto (#1)",
              "D2",
              "D3",
              "D4",
              "D5",
              "D6",
              "D7",
              "D8",
              "D9",
              "D10",
              "D11",
              "D12",
              "D13",
              "A0",
              "A1",
              "GP0",
              "GP15",
              "P1.0",
              "I2C 0x3C",
              "I2C 0x27",
              "I2C 0x68",
              "SPI CS=D10",
            ],
          },
          servoMenu: {
            acceptReporters: true,
            items: "_servoMenu",
          },
          motorMenu: {
            acceptReporters: true,
            items: "_motorMenu",
          },
          relays: {
            acceptReporters: true,
            items: "_relaysMenu",
          },
          leds: {
            acceptReporters: true,
            items: "_ledsMenu",
          },
          devices: {
            acceptReporters: true,
            items: "_devicesMenu",
          },
          lcds: {
            acceptReporters: true,
            items: "_lcdsMenu",
          },
          oleds: {
            acceptReporters: true,
            items: "_oledsMenu",
          },
          tfts: {
            acceptReporters: true,
            items: "_tftsMenu",
          },
          strips: {
            acceptReporters: true,
            items: "_stripsMenu",
          },
          matrices: {
            acceptReporters: true,
            items: "_matricesMenu",
          },
          displays: {
            acceptReporters: true,
            items: "_displaysMenu",
          },
          buttons: {
            acceptReporters: true,
            items: "_buttonsMenu",
          },
          sensors: {
            acceptReporters: true,
            items: "_sensorsMenu",
          },
          radios: {
            acceptReporters: true,
            items: "_radiosMenu",
          },
          clocks: {
            acceptReporters: true,
            items: "_clocksMenu",
          },
          memories: {
            acceptReporters: true,
            items: "_memoriesMenu",
          },
          dirMenu: {
            acceptReporters: false,
            items: ["forward", "reverse", "brake", "coast"],
          },
          onoffMenu: { acceptReporters: false, items: ["on", "off"] },
        },
      };
    }

    // ---- Board access (same pattern as the circuit extension) ----
    _board() {
      return (this._runtime && this._runtime.circuitBoard) || null;
    }
    _state(name) {
      const b = this._board();
      return b && b.getDeviceState ? b.getDeviceState(String(name)) : null;
    }

    // ---- Hardware part declarations & dynamic menus ----
    definepart(a) {
      const name = String(a.NAME ?? "").trim();
      if (!name) return;
      const kind = String(a.KIND ?? "servo")
        .trim()
        .toLowerCase();
      const pin = String(a.PIN ?? "").trim();
      this._partBindings.set(name.toLowerCase(), { name, kind, pin });
    }

    _normPin(pin) {
      return String(pin ?? "")
        .trim()
        .toUpperCase()
        .replace(/^PIN[_-]?/, "")
        .replace(/^P(\d)[_-](\d)$/, "P$1.$2");
    }

    _isAutoPin(pin) {
      const s = String(pin ?? "").trim();
      return !s || /^auto\b/i.test(s);
    }

    _parseI2cAddr(raw) {
      if (typeof raw === "number" && Number.isFinite(raw)) {
        return Math.trunc(raw) & 0x7f;
      }
      const m = I2C_ADDR_RE.exec(String(raw ?? "").trim());
      if (!m) return null;
      return parseInt(m[1], 16) & 0x7f;
    }

    _parseSpiCsPin(raw) {
      const m = SPI_CS_RE.exec(String(raw ?? "").trim());
      if (!m) return null;
      return this._normPin(m[1]) || null;
    }

    _partI2cAddr(part) {
      if (!part) return null;
      const raw =
        part.params?.address ??
        part.params?.i2cAddress ??
        part.address ??
        part.i2cAddress;
      if (raw !== undefined && raw !== null && raw !== "") {
        const parsed =
          typeof raw === "number"
            ? Math.trunc(raw) & 0x7f
            : (this._parseI2cAddr(raw) ??
              (Number.isFinite(Number(raw))
                ? Math.trunc(Number(raw)) & 0x7f
                : null));
        if (parsed !== null) return parsed;
      }
      const kind = String(part.kind || "").toLowerCase();
      if (kind === "ds3231" || kind === "ds1307") return 0x68;
      if (kind === "ssd1306" || kind === "sh1106" || kind === "oled")
        return 0x3c;
      if (kind === "char_lcd_i2c") return 0x27;
      if (kind === "at24c02") {
        const st = this._state(part.id);
        return 0x50 | ((st && st._addrPins) | 0);
      }
      return null;
    }

    _partSpiCsPins(board, part) {
      const pins = [];
      const seen = new Set();
      const add = (raw) => {
        const label = String(raw ?? "").trim();
        if (!label) return;
        const norm = this._normPin(label);
        if (!norm || seen.has(norm)) return;
        seen.add(norm);
        pins.push(label);
      };
      if (part.cs) add(part.cs);
      if (part.params) {
        if (part.params.cs) add(part.params.cs);
        if (part.params.csPin) add(part.params.csPin);
        if (part.params.csn) add(part.params.csn);
        if (part.params.ss) add(part.params.ss);
      }
      if (
        part.pins &&
        typeof part.pins === "object" &&
        !Array.isArray(part.pins)
      ) {
        for (const [k, v] of Object.entries(part.pins)) {
          if (/^(cs|csn|ss|chip_select)$/i.test(k)) add(v);
        }
      }
      const nets =
        board && typeof board.getNets === "function"
          ? board.getNets()
          : board && Array.isArray(board.nets)
            ? board.nets
            : [];
      for (const net of nets || []) {
        const terminals = Array.isArray(net.terminals) ? net.terminals : [];
        const hasCs = terminals.some(
          (t) =>
            t &&
            t.part === part.id &&
            /^(cs|csn|ss|chip_select)$/i.test(String(t.terminal ?? "").trim())
        );
        if (!hasCs) continue;
        for (const t of terminals) {
          if (!t || t.part === part.id) continue;
          const term = String(t.terminal ?? "").trim();
          if (PIN_TOKEN_RE.test(term)) add(term);
        }
        const netName = String(net.name ?? "").trim();
        if (PIN_TOKEN_RE.test(netName)) add(netName);
        const netId = String(net.id ?? "").trim();
        if (PIN_TOKEN_RE.test(netId)) add(netId);
      }
      return pins;
    }

    _partPins(board, part) {
      const pins = [];
      const seen = new Set();
      const add = (raw) => {
        const label = String(raw ?? "").trim();
        if (!label) return;
        const norm = this._normPin(label);
        if (!norm || seen.has(norm)) return;
        seen.add(norm);
        pins.push(label);
      };

      if (part.pin) add(part.pin);
      if (part.params && part.params.pin) add(part.params.pin);
      if (Array.isArray(part.pins)) {
        for (const p of part.pins) add(p);
      } else if (part.pins && typeof part.pins === "object") {
        for (const p of Object.values(part.pins)) add(p);
      }

      const nets =
        board && typeof board.getNets === "function"
          ? board.getNets()
          : board && Array.isArray(board.nets)
            ? board.nets
            : [];
      for (const net of nets || []) {
        const terminals = Array.isArray(net.terminals) ? net.terminals : [];
        if (!terminals.some((t) => t && t.part === part.id)) continue;
        for (const t of terminals) {
          if (!t || t.part === part.id) continue;
          const term = String(t.terminal ?? "").trim();
          if (PIN_TOKEN_RE.test(term)) add(term);
        }
        const netName = String(net.name ?? "").trim();
        if (PIN_TOKEN_RE.test(netName)) add(netName);
        const netId = String(net.id ?? "").trim();
        if (PIN_TOKEN_RE.test(netId)) add(netId);
      }
      return pins;
    }

    _menuForKind(bindingKind, kindRe, fallbackId) {
      const items = [];
      const seen = new Set();
      const matchesBinding = (kind) => {
        if (bindingKind === null || bindingKind === undefined) return true;
        if (Array.isArray(bindingKind)) return bindingKind.includes(kind);
        return kind === bindingKind;
      };
      for (const binding of this._partBindings.values()) {
        if (!matchesBinding(binding.kind)) continue;
        const key = binding.name.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        const label =
          binding.pin && !this._isAutoPin(binding.pin)
            ? `${binding.name} (${binding.pin})`
            : binding.name;
        items.push({ text: label, value: binding.name });
      }
      const b = this._board();
      if (b && Array.isArray(b.parts)) {
        for (const part of b.parts) {
          if (kindRe && !kindRe.test(String(part.kind || ""))) continue;
          const key = String(part.id).toLowerCase();
          if (seen.has(key)) continue;
          seen.add(key);
          const csPins = this._partSpiCsPins(b, part);
          let hint = "";
          if (csPins.length) {
            hint = `SPI CS=${csPins[0]}`;
          } else {
            const addr = this._partI2cAddr(part);
            if (addr !== null) {
              hint = `I2C 0x${addr.toString(16).toUpperCase().padStart(2, "0")}`;
            } else {
              const pins = this._partPins(b, part);
              if (pins.length) hint = pins[0];
            }
          }
          const label = hint ? `${part.id} (${hint})` : part.id;
          items.push({ text: label, value: part.id });
        }
      }
      if (!items.length) {
        items.push({ text: fallbackId, value: fallbackId });
      }
      return items;
    }

    _servoMenu() {
      return this._menuForKind("servo", SERVO_KINDS, "servo1");
    }

    _motorMenu() {
      return this._menuForKind("motor", MOTOR_KINDS, "motor1");
    }

    _relaysMenu() {
      return this._menuForKind("relay", RELAY_KINDS, "relay1");
    }

    _ledsMenu() {
      return this._menuForKind("led", LED_KINDS, "led1");
    }

    _devicesMenu() {
      return this._menuForKind(null, null, "device1");
    }

    _lcdsMenu() {
      return this._menuForKind("lcd", LCD_KINDS, "display1");
    }

    _oledsMenu() {
      return this._menuForKind("oled", OLED_KINDS, "display1");
    }

    _tftsMenu() {
      return this._menuForKind("tft", TFT_KINDS, "display1");
    }

    _stripsMenu() {
      return this._menuForKind("neopixel", NEOPIXEL_KINDS, "strip1");
    }

    _matricesMenu() {
      return this._menuForKind("matrix", MATRIX_KINDS, "matrix1");
    }

    _displaysMenu() {
      return this._menuForKind(
        ["lcd", "oled", "tft"],
        DISPLAY_KINDS,
        "display1"
      );
    }

    _buttonsMenu() {
      return this._menuForKind("button", BUTTON_KINDS, "btn1");
    }

    _sensorsMenu() {
      return this._menuForKind("sensor", SENSOR_KINDS, "sensor1");
    }

    _radiosMenu() {
      return this._menuForKind("radio", RADIO_KINDS, "radio");
    }

    _clocksMenu() {
      return this._menuForKind("rtc", RTC_KINDS, "clock");
    }

    _memoriesMenu() {
      return this._menuForKind("eeprom", EEPROM_KINDS, "memory");
    }

    // ---- Commands (real) ----
    // Servos and motors are addressed like displays: by declared alias, exact
    // part id, wired pin, or ordinal within their family ("servo 1" is the
    // first servo on the bench), which is how the dialect and the C drivers
    // number them.
    setservo(a) {
      const b = this._board();
      if (b && b.setDeviceControl)
        b.setDeviceControl(
          this._device(a.SERVO, SERVO_KINDS),
          "angle",
          num(a.ANGLE)
        );
    }
    setmotor(a) {
      const b = this._board();
      if (b && b.setDeviceControl)
        b.setDeviceControl(
          this._device(a.MOTOR, MOTOR_KINDS),
          "speed",
          num(a.SPEED)
        );
    }
    setdirection(a) {
      const b = this._board();
      if (b && b.setDeviceControl)
        b.setDeviceControl(
          this._device(a.MOTOR, MOTOR_KINDS),
          "direction",
          String(a.DIR)
        );
    }
    setrelay(a) {
      const b = this._board();
      if (b && b.setDeviceControl)
        b.setDeviceControl(
          this._device(a.RELAY, RELAY_KINDS),
          "state",
          a.STATE === "on" ? 1 : 0
        );
    }
    _matchPin(board, family, pinStr) {
      const i2cAddr = this._parseI2cAddr(pinStr);
      if (i2cAddr !== null) {
        const found = family.find((p) => this._partI2cAddr(p) === i2cAddr);
        return found ? found.id : null;
      }
      const spiCs = this._parseSpiCsPin(pinStr);
      if (spiCs) {
        const byCs = family.find((p) =>
          this._partSpiCsPins(board, p).some(
            (pin) => this._normPin(pin) === spiCs
          )
        );
        if (byCs) return byCs.id;
        const byAnyPin = family.find((p) =>
          this._partPins(board, p).some((pin) => this._normPin(pin) === spiCs)
        );
        return byAnyPin ? byAnyPin.id : null;
      }
      const target = this._normPin(pinStr);
      if (!target) return null;
      const found = family.find((p) =>
        this._partPins(board, p).some((pin) => this._normPin(pin) === target)
      );
      return found ? found.id : null;
    }
    _matchOrdinal(str, family) {
      const m = ORDINAL_RE.exec(String(str ?? "").trim());
      if (!m) return null;
      const n = parseInt(m[1] || m[2], 10);
      if (!Number.isFinite(n) || n < 1) return null;
      return family[n - 1] ? family[n - 1].id : null;
    }
    /**
     * Resolve a device/display reference to a real part id.
     *
     * Resolution priority:
     *   1. Declared `definepart` alias (bound pin if non-auto, else exact id / family ordinal)
     *   2. Exact breadboard part ID ("servo1")
     *   3. Direct pin match ("D9", "GP15", "P1.0") against wired parts of matching kind
     *   4. Family ordinal ("1", "servo 1" -> 1st part of matching kind)
     *
     * The dialect addresses displays/actuators by ORDINAL - "oled print on 1" -
     * while the board looks parts up by exact id. Resolution is PER FAMILY, not
     * "the Nth display": a bench carrying both an LCD and an OLED must send lcd
     * verbs to the LCD and oled verbs to the OLED.
     */
    _device(ref, kinds) {
      const b = this._board();
      const s = String(ref ?? "").trim();
      if (!b || !Array.isArray(b.parts)) return s;
      const familyFor = (kindRe) =>
        kindRe
          ? b.parts.filter((p) => kindRe.test(String(p.kind || "")))
          : b.parts;
      const family = familyFor(kinds);

      // 1. Declared definepart alias
      const binding = this._partBindings.get(s.toLowerCase());
      if (binding) {
        const bindKinds = kinds || BINDING_KINDS[binding.kind] || null;
        const bindFamily = familyFor(bindKinds);
        if (binding.pin && !this._isAutoPin(binding.pin)) {
          const byPin = this._matchPin(b, bindFamily, binding.pin);
          if (byPin) return byPin;
        }
        const exactBind =
          b.parts.find((p) => p.id === binding.name) ||
          b.parts.find(
            (p) => p.id.toLowerCase() === binding.name.toLowerCase()
          );
        if (exactBind) return exactBind.id;
        if (this._isAutoPin(binding.pin) && bindKinds) {
          const byOrd = this._matchOrdinal(binding.pin || "1", bindFamily);
          if (byOrd) return byOrd;
          if (bindFamily[0]) return bindFamily[0].id;
        }
      }

      // 2. Exact breadboard part ID
      if (b.parts.some((p) => p.id === s)) return s;

      // 3. Direct pin, I2C address, or SPI CS match against wired parts of matching kind
      if (
        PIN_TOKEN_RE.test(s) ||
        this._parseI2cAddr(s) !== null ||
        this._parseSpiCsPin(s) !== null
      ) {
        const byPin = this._matchPin(b, family, s);
        if (byPin) return byPin;
      }

      // 4. Family ordinal ("1", "servo 1", "servo1" -> 1st part of kind)
      if (kinds) {
        const byOrd = this._matchOrdinal(s, family);
        if (byOrd) return byOrd;
      }

      return s;
    }

    activate(a) {
      const b = this._board();
      if (b && b.setDeviceControl)
        b.setDeviceControl(this._device(a.DEVICE, null), "state", 1);
    }
    deactivate(a) {
      const b = this._board();
      if (b && b.setDeviceControl)
        b.setDeviceControl(this._device(a.DEVICE, null), "state", 0);
    }
    lcdprint(a) {
      const b = this._board();
      if (b && b.setDeviceControl)
        b.setDeviceControl(
          this._device(a.DISPLAY, LCD_KINDS),
          "print",
          String(a.TEXT)
        );
    }
    lcdcursor(a) {
      const b = this._board();
      if (b && b.setDeviceControl)
        b.setDeviceControl(this._device(a.DISPLAY, LCD_KINDS), "cursor", [
          num(a.ROW),
          num(a.COL),
        ]);
    }
    lcdclear(a) {
      const b = this._board();
      if (b && b.setDeviceControl)
        b.setDeviceControl(this._device(a.DISPLAY, LCD_KINDS), "clear", 1);
    }
    // OLED / TFT. Note the ARGUMENT RESHAPES - the dialect and the device model
    // do not speak the same shape, and getting this wrong draws silently in the
    // wrong place rather than failing:
    //   oled hline: the dialect gives X, Y, WIDTH; the model wants x0, x1, y.
    //   tft fill:   the dialect gives X, Y, W, H; the model wants x0, y0, x1, y1.
    oledprint(a) {
      const b = this._board();
      if (b && b.setDeviceControl)
        b.setDeviceControl(
          this._device(a.DISPLAY, OLED_KINDS),
          "print",
          String(a.TEXT)
        );
    }
    oledcursor(a) {
      const b = this._board();
      if (b && b.setDeviceControl)
        b.setDeviceControl(this._device(a.DISPLAY, OLED_KINDS), "cursor", [
          num(a.ROW),
          num(a.COL),
        ]);
    }
    oledclear(a) {
      const b = this._board();
      if (b && b.setDeviceControl)
        b.setDeviceControl(this._device(a.DISPLAY, OLED_KINDS), "clear", 1);
    }
    oledpixel(a) {
      const b = this._board();
      if (b && b.setDeviceControl)
        b.setDeviceControl(this._device(a.DISPLAY, OLED_KINDS), "pixel", [
          num(a.X),
          num(a.Y),
          num(a.VALUE) ? 1 : 0,
        ]);
    }
    oledhline(a) {
      const b = this._board();
      if (!(b && b.setDeviceControl)) return;
      const x0 = num(a.X),
        w = num(a.W);
      b.setDeviceControl(this._device(a.DISPLAY, OLED_KINDS), "hline", [
        x0,
        x0 + Math.max(1, w) - 1,
        num(a.Y),
      ]);
    }
    oledshow(a) {
      const b = this._board();
      if (b && b.setDeviceControl)
        b.setDeviceControl(this._device(a.DISPLAY, OLED_KINDS), "show", 1);
    }
    tftprint(a) {
      const b = this._board();
      if (b && b.setDeviceControl)
        b.setDeviceControl(
          this._device(a.DISPLAY, TFT_KINDS),
          "print",
          String(a.TEXT)
        );
    }
    tftcursor(a) {
      const b = this._board();
      if (b && b.setDeviceControl)
        b.setDeviceControl(this._device(a.DISPLAY, TFT_KINDS), "cursor", [
          num(a.ROW),
          num(a.COL),
        ]);
    }
    tftclear(a) {
      const b = this._board();
      if (b && b.setDeviceControl)
        b.setDeviceControl(this._device(a.DISPLAY, TFT_KINDS), "clear", 0);
    }
    tftpixel(a) {
      const b = this._board();
      if (b && b.setDeviceControl)
        b.setDeviceControl(this._device(a.DISPLAY, TFT_KINDS), "pixel", [
          num(a.X),
          num(a.Y),
          num(a.R),
          num(a.G),
          num(a.B),
        ]);
    }
    tftfill(a) {
      const b = this._board();
      if (!(b && b.setDeviceControl)) return;
      const x0 = num(a.X),
        y0 = num(a.Y);
      b.setDeviceControl(this._device(a.DISPLAY, TFT_KINDS), "fill", [
        x0,
        y0,
        x0 + Math.max(1, num(a.W)) - 1,
        y0 + Math.max(1, num(a.H)) - 1,
        num(a.R),
        num(a.G),
        num(a.B),
      ]);
    }
    _neopixelChain(board, ref) {
      const parts = (board.parts || []).filter(
        (part) => part.kind === "neopixel"
      );
      const ids = new Set(parts.map((part) => part.id));
      const next = new Map();
      const previous = new Set();
      for (const net of board.getNets ? board.getNets() : []) {
        const terminals = net.terminals.filter((port) => ids.has(port.part));
        const outputs = terminals.filter((port) => port.terminal === "dout");
        const inputs = terminals.filter((port) => port.terminal === "din");
        if (outputs.length !== 1 || inputs.length !== 1) continue;
        next.set(outputs[0].part, inputs[0].part);
        previous.add(inputs[0].part);
      }

      // Keep saved projects that name a package. Ordinals address strips,
      // including a strip assembled from multiple wired packages.
      const raw = String(ref ?? "").trim();
      let lookup = raw;
      if (!ids.has(lookup) && !/^\d+$/.test(lookup)) {
        lookup = this._device(raw, NEOPIXEL_KINDS);
      }
      const heads = parts.filter((part) => !previous.has(part.id));
      const ordinal = Number(lookup);
      const head = ids.has(lookup) ? lookup : heads[ordinal - 1]?.id;
      const chain = [];
      const seen = new Set();
      for (let id = head; id && !seen.has(id); id = next.get(id)) {
        seen.add(id);
        chain.push(id);
      }
      return chain;
    }
    setneopixel(a) {
      const b = this._board();
      if (!b || !b.setDeviceControl) return;
      let pixel = num(a.INDEX) | 0;
      if (pixel < 0) return;
      for (const id of this._neopixelChain(b, a.STRIP)) {
        const count = b.getDeviceState(id)?.pixels?.length || 0;
        if (pixel < count) {
          b.setDeviceControl(id, "neopixel", [
            pixel,
            num(a.R),
            num(a.G),
            num(a.B),
          ]);
          return;
        }
        pixel -= count;
      }
    }
    clearneopixels(a) {
      const b = this._board();
      if (!b || !b.setDeviceControl) return;
      for (const id of this._neopixelChain(b, a.STRIP)) {
        b.setDeviceControl(id, "clearNeopixels", 1);
      }
    }
    showimage(a) {
      const b = this._board();
      if (b && b.setDeviceControl)
        b.setDeviceControl(
          this._device(a.MATRIX, MATRIX_KINDS),
          "image",
          String(a.IMAGE)
        );
    }

    // ---- Commands (stubs — methods exist so saved projects load) ----
    showdigit() {}
    setrgb() {}
    setpixel() {}
    clearmatrix() {}

    // ---- Reporters (real) ----
    servoangle(a) {
      const st = this._state(this._device(a.SERVO, SERVO_KINDS));
      return st ? (st.targetAngle ?? 0) : 0;
    }
    motorspeed(a) {
      const st = this._state(this._device(a.MOTOR, MOTOR_KINDS));
      return st ? (st.omega ?? 0) : 0;
    }
    motordirection(a) {
      const st = this._state(this._device(a.MOTOR, MOTOR_KINDS));
      return st ? (st.direction ?? "stopped") : "stopped";
    }
    temperature(a) {
      const st = this._state(this._device(a.SENSOR, SENSOR_KINDS));
      return st ? (st.temperature ?? 0) : 0;
    }
    light(a) {
      const st = this._state(this._device(a.SENSOR, SENSOR_KINDS));
      return st ? (st.lux ?? 0) : 0;
    }
    distance(a) {
      const board = this._board();
      const name = String(a.SENSOR);
      const part = this._runtime?.stc?.parts?.find(
        (p) =>
          p.type === "hcsr04" && p.name.toLowerCase() === name.toLowerCase()
      );
      const id = part?.name ?? this._device(name, /^ultrasonic$/);
      if (
        board?.measureUltrasonic &&
        (part ||
          board.parts.some((p) => p.id === id && p.kind === "ultrasonic"))
      ) {
        const pin = (role) => role.where ?? `P${role.port}.${role.bit}`;
        const pins = part && { trig: pin(part.trig), echo: pin(part.echo) };
        const width = board.measureUltrasonic(id, pins);
        return width === null ? 999 : Math.round(width / 58);
      }
      const state = this._state(
        id !== name ? id : this._device(name, SENSOR_KINDS)
      );
      return state?.distance ?? 0;
    }
    flex(a) {
      const st = this._state(this._device(a.SENSOR, SENSOR_KINDS));
      return st ? (st.flex ?? 0) : 0;
    }
    force(a) {
      const st = this._state(this._device(a.SENSOR, SENSOR_KINDS));
      return st ? (st.force ?? 0) : 0;
    }

    // ---- I2C parts ----
    // In the VM the program runs on the host, so these do what the chip's I2C
    // transfers would do to the part: they write and read the board's live
    // model state (bw-board ds3231 / at24c02). A part is named by its id, by
    // the dialect's PART name (a bench calls PART clock "RTC_clock" and PART
    // memory "EEPROM_memory"), or by ordinal in its family.
    _i2cPart(ref, kind, prefix) {
      const b = this._board();
      const s = String(ref ?? "").trim();
      if (!b || !Array.isArray(b.parts)) return null;
      const exact = b.parts.find((p) => p.id === s || p.id === prefix + s);
      if (exact) return exact.kind === kind ? exact : null;
      const kindRe = new RegExp(`^${kind}$`, "i");
      const resolved = this._device(s, kindRe);
      if (resolved && resolved !== s) {
        const byDevice = b.parts.find(
          (p) => p.id === resolved && p.kind === kind
        );
        if (byDevice) return byDevice;
      }
      const family = b.parts.filter((p) => p.kind === kind);
      const n = parseInt(s, 10);
      if (Number.isFinite(n) && n >= 1) return family[n - 1] || null;
      return family.length === 1 ? family[0] : null;
    }
    settime(a) {
      const part = this._i2cPart(a.CLOCK, "ds3231", "RTC_");
      const st = part && this._state(part.id);
      if (!st || !("hour" in st)) return;
      const clamp = (v, hi) => Math.max(0, Math.min(hi, Math.trunc(num(v))));
      st.hour = clamp(a.HOUR, 23);
      st.min = clamp(a.MINUTE, 59);
      st.sec = clamp(a.SECOND, 59);
    }
    eepromwrite(a) {
      const part = this._i2cPart(a.MEMORY, "at24c02", "EEPROM_");
      const st = part && this._state(part.id);
      // WP high discards the write, as on the part.
      if (!st || !Array.isArray(st.mem) || st._wp) return;
      st.mem[num(a.ADDRESS) & 255] = num(a.VALUE) & 255;
    }
    eepromread(a) {
      const part = this._i2cPart(a.MEMORY, "at24c02", "EEPROM_");
      const st = part && this._state(part.id);
      // No part answers: the bus floats high and every bit reads 1.
      if (!st || !Array.isArray(st.mem)) return 255;
      return st.mem[num(a.ADDRESS) & 255] ?? 255;
    }
    i2cfound(a) {
      // The dialect has one I2C bus, so BUS names it and every I2C part on
      // the board is on it. Addresses follow the bw-board models: DS3231 and
      // SSD1306 answer at params.address, else 0x68 / 0x3C; an AT24C02 at
      // 0x50 | its strapped A2..A0. Other kinds are not reported.
      const b = this._board();
      if (!b || !Array.isArray(b.parts)) return false;
      const want = num(a.ADDRESS) & 127;
      const ADDRESS = {
        ds3231: (p) => p.params?.address ?? 0x68,
        ssd1306: (p) => p.params?.address ?? 0x3c,
        at24c02: (p, st) => 0x50 | ((st && st._addrPins) | 0),
      };
      return b.parts.some(
        (p) => ADDRESS[p.kind] && ADDRESS[p.kind](p, this._state(p.id)) === want
      );
    }

    // ---- Radio (nRF24L01+ 2.4 GHz transceiver) ----
    _rfPart(ref) {
      return this._i2cPart(ref, "nrf24l01", "RF_");
    }
    _rfEncodePayload(data) {
      const text = String(data ?? "");
      if (typeof TextEncoder !== "undefined") {
        return Array.from(new TextEncoder().encode(text).slice(0, 32));
      }
      const bytes = [];
      for (let i = 0; i < text.length && bytes.length < 32; i++) {
        bytes.push(text.charCodeAt(i) & 0xff);
      }
      return bytes;
    }
    _rfDecodePayload(bytes) {
      if (!Array.isArray(bytes) || !bytes.length) return "";
      if (typeof TextDecoder !== "undefined") {
        return new TextDecoder().decode(Uint8Array.from(bytes));
      }
      return String.fromCharCode(...bytes);
    }
    _rfTransmit(radioRef, data, noAck) {
      const b = this._board();
      const part = this._rfPart(radioRef);
      const st = part && this._state(part.id);
      if (!b || !st || !Array.isArray(st.regs)) return;
      const bytes = this._rfEncodePayload(data);
      const aw = st.regs[0x03] & 0x03;
      const width = aw === 1 ? 3 : aw === 2 ? 4 : 5;
      const txAddr = (st.addrs && st.addrs.tx) || [
        0xe7, 0xe7, 0xe7, 0xe7, 0xe7,
      ];
      const wantAck = !noAck && !!(st.regs[0x01] & 0x01);
      const pkt = {
        to: txAddr.slice(0, width),
        bytes,
        noAck: !wantAck,
        accepted: false,
        acked: false,
        ackPayload: null,
      };
      // Switch to TX mode (PWR_UP=1, PRIM_RX=0) and reset ARC_CNT.
      st.regs[0x00] = (st.regs[0x00] | 0x02) & ~0x01;
      st._ce = false;
      st.regs[0x09] = 0;
      st.regs[0x08] &= 0xf0;
      const ch = st.regs[0x05] & 0x7f;
      if (Array.isArray(b.parts)) {
        for (const peer of b.parts) {
          if (peer.kind !== "nrf24l01" || peer.id === part.id) continue;
          const peerSt = this._state(peer.id);
          if (!peerSt || !Array.isArray(peerSt.regs)) continue;
          if ((peerSt.regs[0x05] & 0x7f) !== ch) continue;
          if (peerSt._member && typeof peerSt._member.deliver === "function") {
            peerSt._member.deliver(pkt);
          } else {
            const cfg = peerSt.regs[0x00];
            if (!(cfg & 0x02) || !(cfg & 0x01) || !peerSt._ce) continue;
            peerSt.regs[0x09] = 1;
            if (Array.isArray(peerSt.rxFifo) && peerSt.rxFifo.length < 3) {
              peerSt.rxFifo.push({ pipe: 0, bytes: [...bytes] });
              peerSt._stFlags = (peerSt._stFlags || 0) | 0x40;
            }
            pkt.accepted = true;
            if (!pkt.noAck && peerSt.regs[0x01] & 0x01) pkt.acked = true;
          }
        }
      }
      if (!wantAck) {
        st._stFlags = (st._stFlags || 0) | 0x20;
      } else if (pkt.acked) {
        st._stFlags = (st._stFlags || 0) | 0x20;
        if (
          pkt.ackPayload &&
          st.regs[0x1d] & 0x02 &&
          Array.isArray(st.rxFifo) &&
          st.rxFifo.length < 3
        ) {
          st.rxFifo.push({
            pipe: 0,
            bytes: [...pkt.ackPayload],
            isAckPayload: true,
          });
          st._stFlags = (st._stFlags || 0) | 0x40;
        }
      } else {
        const arc = st.regs[0x04] & 0x0f;
        const plos = Math.min(15, ((st.regs[0x08] >> 4) & 0x0f) + 1);
        st.regs[0x08] = (plos << 4) | arc;
        st._stFlags = (st._stFlags || 0) | 0x10;
      }
    }
    rfchannel(a) {
      const part = this._rfPart(a.RADIO);
      const st = part && this._state(part.id);
      if (!st || !Array.isArray(st.regs)) return;
      const ch = Math.max(0, Math.min(125, Math.trunc(num(a.CHANNEL))));
      st.regs[0x05] = ch;
      st.regs[0x08] &= 0x0f;
    }
    rfsend(a) {
      this._rfTransmit(a.RADIO, a.DATA, false);
    }
    rfsendnoack(a) {
      this._rfTransmit(a.RADIO, a.DATA, true);
    }
    rflisten(a) {
      const part = this._rfPart(a.RADIO);
      const st = part && this._state(part.id);
      if (!st || !Array.isArray(st.regs)) return;
      const on = String(a.STATE).toLowerCase() === "on";
      if (on) {
        st.regs[0x00] = (st.regs[0x00] & ~0x03) | 0x03;
        st._ce = true;
      } else {
        st.regs[0x00] = (st.regs[0x00] | 0x02) & ~0x01;
        st._ce = false;
        st.regs[0x09] = 0;
      }
    }
    rfavailable(a) {
      const part = this._rfPart(a.RADIO);
      const st = part && this._state(part.id);
      return !!(st && Array.isArray(st.rxFifo) && st.rxFifo.length > 0);
    }
    rfread(a) {
      const part = this._rfPart(a.RADIO);
      const st = part && this._state(part.id);
      if (!st || !Array.isArray(st.rxFifo) || !st.rxFifo.length) return "";
      const pkt = st.rxFifo.shift();
      if (!st.rxFifo.length) st._stFlags = (st._stFlags || 0) & ~0x40;
      return this._rfDecodePayload(pkt && pkt.bytes);
    }
    rfcarrier(a) {
      const part = this._rfPart(a.RADIO);
      const st = part && this._state(part.id);
      return !!(st && Array.isArray(st.regs) && st.regs[0x09] & 1);
    }

    // ---- Reporters (stubs) ----
    devicestate(a) {
      const st = this._state(this._device(a.DEVICE, null));
      if (!st) return "unknown";
      return "energized" in st ? (st.energized ? "on" : "off") : "unknown";
    }
    ircode(a) {
      const st = this._state(this._device(a.SENSOR, SENSOR_KINDS));
      return st ? (st.code ?? 0) : 0;
    }

    // ---- Booleans (real) ----
    pressed(a) {
      const st = this._state(this._device(a.BUTTON, BUTTON_KINDS));
      return !!(st && st.pressed);
    }
    above(a) {
      const st = this._state(this._device(a.SENSOR, SENSOR_KINDS));
      return ((st && st.value) ?? 0) > num(a.THRESHOLD);
    }
    closer(a) {
      const st = this._state(this._device(a.SENSOR, SENSOR_KINDS));
      return ((st && st.distance) ?? 999) < num(a.DISTANCE);
    }
    motion(a) {
      const st = this._state(this._device(a.SENSOR, SENSOR_KINDS));
      return !!(st && st.motion);
    }
    tilted(a) {
      const st = this._state(this._device(a.SENSOR, SENSOR_KINDS));
      return !!(st && st.tilted);
    }
    energised(a) {
      const st = this._state(this._device(a.DEVICE, null));
      return !!(st && st.energized);
    }

    // ---- Hats (edge-activated, polled by the runtime) ----
    whenabove(a) {
      return this.above(a);
    }
    whencloser(a) {
      return this.closer(a);
    }
    whenmotion(a) {
      return this.motion(a);
    }
    whentilted(a) {
      return this.tilted(a);
    }
    whenirreceived(a) {
      const st = this._state(this._device(a.SENSOR, SENSOR_KINDS));
      return !!(st && st.irReceived);
    }
  }

  Scratch.extensions.register(new Devices(Scratch.vm && Scratch.vm.runtime));
})(Scratch);
