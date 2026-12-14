/* Bundled subset of pixelfx 0.3.0 (MIT) — enemy damage-number effect. */
(function () {
  "use strict";
  const __defs = {};
  const __cache = {};
  function __require(id) {
    if (__cache[id]) return __cache[id].exports;
    const mod = { exports: {} };
    __cache[id] = mod;
    __defs[id](mod.exports, __require);
    return mod.exports;
  }

  __defs["__entry.js"] = function (exports, require) {
    const __dep0 = require("core/fx.js");
    const { createFrame, clearFrame, createFx, composite } = __dep0;
    const __dep1 = require("fx/ui/damage-number.js");
    const damageNumber = __dep1;
    globalThis.PBE_PIXELFX = { createFrame, clearFrame, createFx, composite, damageNumber };  };

  __defs["core/actor.js"] = function (exports, require) {
    const __dep0 = require("core/color.js");
    const { hex } = __dep0;
    // A stock character to try effects on: status effects wrap its silhouette, hits land on it, auras sit
    // behind it. Previews and the gallery draw it; effects only read its mask through o.actor.

    const HERO = [
      "....kkkkk...",
      "..kkhhhhhk..",
      ".khhhhhhhhk.",
      ".khhhhhhhhhk",
      ".khhssssshhk",
      ".khsessesshk",
      ".khsessesshk",
      "..ksssssssk.",
      "...kkSSSkk..",
      "..kttttttk..",
      ".kttTttTttk.",
      ".ksttTTttsk.",
      ".kstttttttk.",
      "..kbbbbbbk..",
      "..kppkkppk..",
      "..kppk.kppk.",
      "..kppk.kppk.",
      "..koook.kook",
      "..kkkkk.kkkk",
    ];
    const HERO_PAL = {
      k: "#17121f", h: "#7a4128", s: "#f3c49d", S: "#c98b6c", e: "#17121f",
      t: "#5f6f94", T: "#46536f", b: "#8a5a32", p: "#38334a", o: "#6a4030",
      // the 2x character's extra detail
      H: "#a35d34", w: "#ffffff", m: "#a3564a", g: "#e8c060", L: "#7f90b6", O: "#8f5a3f", P: "#4b4560",
      // the scarf
      c: "#f53cd1", C: "#ff8fe6", D: "#a31f8a",
    };
    // the dummy: a neutral shell that lets any effect's colors do the talking, near and far limbs, dark bands at the joints, a small mark
    const DUMMY_PAL = {
      k: "#0e0c14", A: "#e4e6ec", B: "#b6b9c3", C: "#868995", D: "#5c5e6a", E: "#6e707c", F: "#4b4d58", G: "#34353f", J: "#2a2b33", m: "#f53cd1",
    };
    // The same character at twice the size (24 x 38), standing easy: the rest pose of src/core/rig.js, baked.
    const HERO2 = [
      "...........kkk..........",
      "..........kAABk.........",
      ".........kAAABJk........",
      ".........kABBJJk........",
      ".........kBBBJCDk.......",
      ".........kBCJDDDk.......",
      ".........kkJJJDk........",
      ".......kkkkABBJCkk......",
      "......kAABCJBCCCkDk.....",
      "......kABBCJCCCmDkDk....",
      "......kBBCDDJCDDDkDk....",
      "......kABCDJDDDDDkk.....",
      ".....kAABDkDDDDJkk......",
      ".....kABCDkDDJJGkk......",
      ".....kABCkJJJGGGkk......",
      "....kJJCDkFFFGGGk.......",
      "....kAJJDkJJJGGGk.......",
      "....kJCJJkABBJGGk.......",
      ".....kJCCkBBCDJJJk......",
      ".....kCCCJBBCDJJDk......",
      ".....kCCCDJCCDkJDDk.....",
      "......kCDDJBCDkDDDk.....",
      ".......kDJJJCDkDDDkk....",
      ".......kJBCJCDkDDDkk....",
      ".......kBDJBCDkCDDkk....",
      "........kJJBCDkCDDk.....",
      "........kBBBCDkCCDDk....",
      "........kBBBCDkCCDDk....",
      ".........kBBCDkJDDDk....",
      "........kBJJJJkCJJJk....",
      "........kBBCCDkCCDDk....",
      "........kBBCDDkCDDk.....",
      "........kBBCDkCCDDk.....",
      "........kBCCDkCCDDk.....",
      "........kBCDDkCDDDk.....",
      ".......kJBCJkkkDJkkkk...",
      ".......kAJJAAAAkCCCCCk..",
      "........kkkkkkkkkkkkk...",
    ];


    function maskOf(rows, k = 1) {
      const h = rows.length * k, w = rows[0].length * k, data = new Uint8Array(w * h);
      rows.forEach((r, y) => [...r].forEach((ch, x) => {
        if (ch === ".") return;
        for (let j = 0; j < k * k; j++) data[(y * k + ((j / k) | 0)) * w + x * k + (j % k)] = 1;
      }));
      return { w, h, data };
    }

    const MASKS = { 1: maskOf(HERO, 1), 2: maskOf(HERO2, 1) };
    const SPRITES = { 1: HERO, 2: HERO2 };
    // the character's own colors, row by row (0 where empty), for effects that recolor it: frozen, poisoned, stone
    function pixelsOf(rows, pal) {
      const w = rows[0].length, data = new Uint32Array(w * rows.length);
      rows.forEach((r, y) => [...r].forEach((ch, x) => (data[y * w + x] = ch === "." ? 0 : hex(pal[ch]))));
      return data;
    }
    const PIXELS = { 1: pixelsOf(HERO, HERO_PAL), 2: pixelsOf(HERO2, DUMMY_PAL) };

    /**
     * The stock actor at scale k (1: 12 x 19 px, 2: 24 x 38 px), in local space with its feet at (0, 0):
     * { mask, x, y (top-left of the mask), w, h, k, head: [x, y] (top of the head), chest: [x, y] }.
     */
    function stockActor(k = 1) {
      k = k === 2 ? 2 : 1;
      const m = MASKS[k], x = -Math.floor(m.w / 2), y = -m.h;
      return { mask: m, pixels: PIXELS[k], x, y, w: m.w, h: m.h, k, head: [0, y], chest: [0, k === 2 ? -26 : y + 11], ...(k === 2 ? { eyes: [[13, 3], [15, 3]] } : {}) };
    }

    /** Draw the stock actor with its feet at the painter's origin, at alpha a (dithered). */
    function drawActor(p, actor = stockActor(), a = 1) {
      if (a > 0) p.sprite(SPRITES[actor.k === 2 ? 2 : 1], actor.k === 2 ? DUMMY_PAL : HERO_PAL, actor.x, actor.y, { a });
    }
    /** How visible an effect wants the stand-in character at time t (effects may export actorAlpha). */
    const actorAlphaOf = (mod, t, o) => (typeof mod.actorAlpha === "function" ? mod.actorAlpha(t, o) : 1);


    Object.assign(exports, { stockActor, drawActor, actorAlphaOf, HERO, HERO2, HERO_PAL, DUMMY_PAL });
  };

  __defs["core/color.js"] = function (exports, require) {
    const __dep0 = require("core/math.js");
    const { clamp } = __dep0;
    // Colors are 32-bit integers laid out like ImageData bytes (R, G, B, A in memory),
    // so a frame's color buffer can be shown with new ImageData(new Uint8ClampedArray(buf.buffer), w, h).


    const rgb = (r, g, b) => (255 << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255);
    const red = (c) => c & 255;
    const green = (c) => (c >>> 8) & 255;
    const blue = (c) => (c >>> 16) & 255;

    /** "#rgb" or "#rrggbb" (or a color number, passed through) to a color number. */
    function hex(h) {
      if (typeof h === "number") return h;
      let s = h.replace("#", "");
      if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
      const v = parseInt(s.slice(0, 6), 16);
      return rgb((v >> 16) & 255, (v >> 8) & 255, v & 255);
    }
    const toHex = (c) => "#" + [red(c), green(c), blue(c)].map((v) => v.toString(16).padStart(2, "0")).join("");

    /** Linear mix of two colors. */
    function mix(a, b, t) {
      t = clamp(t);
      return rgb(red(a) + (red(b) - red(a)) * t, green(a) + (green(b) - green(a)) * t, blue(a) + (blue(b) - blue(a)) * t);
    }
    /** Multiply a color's brightness by k. */
    const scale = (c, k) => rgb(Math.min(255, red(c) * k), Math.min(255, green(c) * k), Math.min(255, blue(c) * k));
    /** Perceived brightness 0..1. */
    const luma = (c) => (0.299 * red(c) + 0.587 * green(c) + 0.114 * blue(c)) / 255;

    /** A list of hex strings (dark to bright) to color numbers. */
    const ramp = (list) => list.map(hex);
    /**
     * Resample a ramp to exactly n steps, keeping its ends (the darkest and brightest stay put). Lets an effect
     * index steps by number (C[5]) whatever length of palette a caller passes.
     */
    function fit(r, n) {
      r = r.map(hex);
      if (r.length === n) return r;
      return Array.from({ length: n }, (_, i) => r[Math.round((i * (r.length - 1)) / Math.max(1, n - 1))]);
    }
    /** The ramp step for t in 0..1, no blending: pixel art picks a color, it doesn't fade between two. */
    const at = (r, t) => r[clamp(Math.floor(t * r.length), 0, r.length - 1)];
    /** Blended color along a ramp (for light, where smooth is right). */
    function blend(r, t) {
      const x = clamp(t) * (r.length - 1), i = Math.min(r.length - 2, Math.floor(x));
      return mix(r[i], r[i + 1], x - i);
    }

    // Hue-shifted ramps, dark to bright: shadows lean cool or deep, highlights lean warm or white.
    // Effects take `palette` as an option, so any of these (or your own) can recolor them.
    const PAL = {
      fire: ["#1f0b10", "#4a1118", "#8c1d1c", "#cc3a1a", "#f2701f", "#ffae35", "#ffe27a", "#fff8d6"],
      ember: ["#1a0a0e", "#3d1012", "#701a14", "#a8301a", "#e0561e", "#ff8a2a", "#ffc46a"],
      lava: ["#14060a", "#380a10", "#6e1210", "#ac2410", "#e8501a", "#ff8c2a", "#ffd25a"],
      smoke: ["#0e0c12", "#1d1a22", "#2e2a35", "#433e4b", "#5c5664", "#7b7484", "#a39cab"],
      dust: ["#1c1610", "#33281c", "#4f3f2c", "#6e5a40", "#927a58", "#b89f78", "#dcc8a2"],
      ice: ["#0c1430", "#162c5c", "#1f4f94", "#2f7fcc", "#58b4ec", "#9bdcff", "#d8f4ff", "#ffffff"],
      water: ["#081830", "#0e2e5a", "#14508c", "#1c76bc", "#36a2e0", "#78ccf4", "#c4ecff", "#ffffff"],
      electric: ["#0a0f2e", "#172a78", "#2550d0", "#3f8cff", "#7cc8ff", "#c8f0ff", "#ffffff"],
      volt: ["#24160a", "#5e3a0c", "#a8680f", "#e8a218", "#ffd23c", "#fff08a", "#ffffff"],
      poison: ["#0d1a0c", "#173a14", "#265e18", "#3f8a1e", "#6cb82a", "#a8e04a", "#e0ff8a"],
      holy: ["#2a1c08", "#5a3e10", "#9a6c18", "#d8a428", "#ffd84a", "#fff09a", "#fffbe6", "#ffffff"],
      heal: ["#08201a", "#0f3f2c", "#17663e", "#24924e", "#3ec466", "#7ee88a", "#c8ffc4", "#ffffff"],
      arcane: ["#140a26", "#2b1252", "#481c88", "#6b2cc0", "#9a48ec", "#c684ff", "#ecc8ff", "#ffffff"],
      shadow: ["#050308", "#0f0a18", "#1c1230", "#2c1a4a", "#432468", "#5e3290", "#8048b8", "#a970e0"],
      blood: ["#14040a", "#3a0a14", "#6a101c", "#a01824", "#d42a30", "#ff5a50", "#ff9a8a"],
      earth: ["#140e0a", "#2a1e14", "#47321e", "#69492a", "#8e6638", "#b88a52", "#dcb47c"],
      stone: ["#0e0e12", "#1c1c24", "#2c2c38", "#42424f", "#5c5c6b", "#7d7d8c", "#a4a4b2", "#d0d0da"],
      gold: ["#1e1206", "#4a2c08", "#86520c", "#c48412", "#f0b424", "#ffe066", "#fff6c4", "#ffffff"],
      leaf: ["#0c1a0e", "#163418", "#225224", "#357530", "#4f9a3a", "#7cc048", "#b4e070", "#e4ffb0"],
      wood: ["#160c06", "#2e1a0c", "#4a2c14", "#6a421e", "#8e5c2c", "#b47c40", "#d8a464"],
      metal: ["#0c0e14", "#1c2230", "#2e3648", "#4a5468", "#6e7a90", "#9aa6ba", "#d0d8e6", "#ffffff"],
      bone: ["#1a1814", "#3a352c", "#5e5648", "#8a806c", "#b8ad96", "#e4dcc8", "#fffaf0"],
      neon: ["#1a0516", "#3d0a33", "#701560", "#b0228f", "#f53cd1", "#ff86e6", "#ffd2f6", "#ffffff"],
      cyber: ["#041418", "#08303a", "#0c5260", "#108088", "#18b4b0", "#4ce8d8", "#b4fff0", "#ffffff"],
      matrix: ["#020a04", "#05200c", "#0a3c16", "#106624", "#1a9a34", "#3cd650", "#a4ffa8", "#e8ffe8"],
      candy: ["#ff4a5a", "#ff9a2a", "#ffe03c", "#5ad84a", "#3cc8ff", "#7a6cff", "#f53cd1"],
      night: ["#07060d", "#0c0a18", "#131026", "#1b1734", "#241f44", "#2f2956"],
    };
    /** The same ramps as color numbers. */
    const RAMP = Object.fromEntries(Object.entries(PAL).map(([k, v]) => [k, ramp(v)]));

    const WHITE = hex("#ffffff");
    const BLACK = hex("#000000");
    const INK = hex("#0b0a10");
    const PATCH = hex("#f53cd1");

    Object.assign(exports, { rgb, red, green, blue, hex, toHex, mix, scale, luma, ramp, fit, at, blend, PAL, RAMP, WHITE, BLACK, INK, PATCH });
  };

  __defs["core/font.js"] = function (exports, require) {
    // Two pixel fonts: "mini" (3x5) for small numbers and tags, "big" (5x7) for words like LEVEL UP.
    // Glyphs are trimmed to their inked columns, so text sets proportionally (an I is narrower than an M).

    const MINI = {
      A: ".#.|#.#|###|#.#|#.#", B: "##.|#.#|##.|#.#|##.", C: ".##|#..|#..|#..|.##", D: "##.|#.#|#.#|#.#|##.",
      E: "###|#..|##.|#..|###", F: "###|#..|##.|#..|#..", G: ".##|#..|#.#|#.#|.##", H: "#.#|#.#|###|#.#|#.#",
      I: "###|.#.|.#.|.#.|###", J: "..#|..#|..#|#.#|.#.", K: "#.#|#.#|##.|#.#|#.#", L: "#..|#..|#..|#..|###",
      M: "#.#|###|###|#.#|#.#", N: "##.|#.#|#.#|#.#|#.#", O: ".#.|#.#|#.#|#.#|.#.", P: "##.|#.#|##.|#..|#..",
      Q: ".#.|#.#|#.#|##.|.##", R: "##.|#.#|##.|#.#|#.#", S: ".##|#..|.#.|..#|##.", T: "###|.#.|.#.|.#.|.#.",
      U: "#.#|#.#|#.#|#.#|###", V: "#.#|#.#|#.#|#.#|.#.", W: "#.#|#.#|###|###|#.#", X: "#.#|#.#|.#.|#.#|#.#",
      Y: "#.#|#.#|.#.|.#.|.#.", Z: "###|..#|.#.|#..|###",
      0: "###|#.#|#.#|#.#|###", 1: ".#.|##.|.#.|.#.|###", 2: "##.|..#|.#.|#..|###", 3: "##.|..#|.#.|..#|##.",
      4: "#.#|#.#|###|..#|..#", 5: "###|#..|##.|..#|##.", 6: ".##|#..|###|#.#|###", 7: "###|..#|.#.|.#.|.#.",
      8: "###|#.#|###|#.#|###", 9: "###|#.#|###|..#|##.",
      "+": "...|.#.|###|.#.|...", "-": "...|...|###|...|...", "!": "#|#|#|.|#", "?": "##.|..#|.#.|...|.#.",
      ".": ".|.|.|.|#", ",": "..|..|..|.#|#.", ":": ".|#|.|#|.", "/": "..#|..#|.#.|#..|#..",
      "%": "#.#|..#|.#.|#..|#.#", x: "...|#.#|.#.|#.#|...", "*": "#.#|.#.|#.#|...|...", "'": "#|#|.|.|.",
      "(": ".#|#.|#.|#.|.#", ")": "#.|.#|.#|.#|#.", "<": "..#|.#.|#..|.#.|..#", ">": "#..|.#.|..#|.#.|#..",
      "=": "...|###|...|###|...", _: "...|...|...|...|###", "#": "#.#|###|#.#|###|#.#",
    };

    const BIG = {
      A: ".###.|#...#|#...#|#####|#...#|#...#|#...#", B: "####.|#...#|#...#|####.|#...#|#...#|####.",
      C: ".###.|#...#|#....|#....|#....|#...#|.###.", D: "####.|#...#|#...#|#...#|#...#|#...#|####.",
      E: "#####|#....|#....|####.|#....|#....|#####", F: "#####|#....|#....|####.|#....|#....|#....",
      G: ".###.|#...#|#....|#.###|#...#|#...#|.####", H: "#...#|#...#|#...#|#####|#...#|#...#|#...#",
      I: "###|.#.|.#.|.#.|.#.|.#.|###", J: "..###|...#.|...#.|...#.|...#.|#..#.|.##..",
      K: "#...#|#..#.|#.#..|##...|#.#..|#..#.|#...#", L: "#....|#....|#....|#....|#....|#....|#####",
      M: "#...#|##.##|#.#.#|#.#.#|#...#|#...#|#...#", N: "#...#|#...#|##..#|#.#.#|#..##|#...#|#...#",
      O: ".###.|#...#|#...#|#...#|#...#|#...#|.###.", P: "####.|#...#|#...#|####.|#....|#....|#....",
      Q: ".###.|#...#|#...#|#...#|#.#.#|#..#.|.##.#", R: "####.|#...#|#...#|####.|#.#..|#..#.|#...#",
      S: ".####|#....|#....|.###.|....#|....#|####.", T: "#####|..#..|..#..|..#..|..#..|..#..|..#..",
      U: "#...#|#...#|#...#|#...#|#...#|#...#|.###.", V: "#...#|#...#|#...#|#...#|#...#|.#.#.|..#..",
      W: "#...#|#...#|#...#|#.#.#|#.#.#|#.#.#|.#.#.", X: "#...#|#...#|.#.#.|..#..|.#.#.|#...#|#...#",
      Y: "#...#|#...#|.#.#.|..#..|..#..|..#..|..#..", Z: "#####|....#|...#.|..#..|.#...|#....|#####",
      0: ".###.|#...#|#..##|#.#.#|##..#|#...#|.###.", 1: ".#.|##.|.#.|.#.|.#.|.#.|###",
      2: ".###.|#...#|....#|...#.|..#..|.#...|#####", 3: "#####|...#.|..#..|...#.|....#|#...#|.###.",
      4: "...#.|..##.|.#.#.|#..#.|#####|...#.|...#.", 5: "#####|#....|####.|....#|....#|#...#|.###.",
      6: "..##.|.#...|#....|####.|#...#|#...#|.###.", 7: "#####|....#|...#.|..#..|.#...|.#...|.#...",
      8: ".###.|#...#|#...#|.###.|#...#|#...#|.###.", 9: ".###.|#...#|#...#|.####|....#|...#.|.##..",
      "!": "#|#|#|#|#|.|#", "?": ".###.|#...#|....#|...#.|..#..|.....|..#..", "+": ".....|..#..|..#..|#####|..#..|..#..|.....",
      "-": "....|....|....|####|....|....|....", ".": ".|.|.|.|.|.|#", ",": "..|..|..|..|..|.#|#.", ":": ".|.|#|.|.|#|.",
      "/": "....#|....#|...#.|..#..|.#...|#....|#....", "%": "##...|##..#|...#.|..#..|.#...|#..##|...##",
      x: ".....|.....|#...#|.#.#.|..#..|.#.#.|#...#", "*": ".....|..#..|#.#.#|.###.|#.#.#|..#..|.....", "'": "#|#|.|.|.|.|.",
      "<": "...#|..#.|.#..|#...|.#..|..#.|...#", ">": "#...|.#..|..#.|...#|..#.|.#..|#...", "=": "....|....|####|....|####|....|....",
      "(": "..#|.#.|#..|#..|#..|.#.|..#", ")": "#..|.#.|..#|..#|..#|.#.|#..", "#": ".#.#.|.#.#.|#####|.#.#.|#####|.#.#.|.#.#.",
    };

    function build(table, h) {
      const out = {};
      for (const [ch, src] of Object.entries(table)) {
        const rows = src.split("|");
        out[ch] = { w: rows[0].length, rows: rows.map((r) => [...r].map((c) => c === "#")) };
        if (rows.length !== h) throw new Error(`glyph ${ch} has ${rows.length} rows, expected ${h}`);
      }
      return out;
    }

    const FONTS = {
      mini: { h: 5, space: 2, gap: 1, glyphs: build(MINI, 5) },
      big: { h: 7, space: 3, gap: 1, glyphs: build(BIG, 7) },
    };

    /** Width in font pixels of a string (before scaling). */
    function textWidth(str, font = "mini") {
      const F = FONTS[font];
      let w = 0;
      for (const ch of String(str)) {
        const g = F.glyphs[ch] ?? F.glyphs[ch.toUpperCase()];
        w += (g ? g.w : F.space) + F.gap;
      }
      return Math.max(0, w - F.gap);
    }

    /** Calls plot(x, y) for every inked font pixel of str, with the top-left of the text at (0, 0). */
    function rasterText(str, font, plot) {
      const F = FONTS[font];
      let x = 0;
      for (const ch of String(str)) {
        const g = F.glyphs[ch] ?? F.glyphs[ch.toUpperCase()];
        if (!g) {
          x += F.space + F.gap;
          continue;
        }
        for (let r = 0; r < F.h; r++) for (let c = 0; c < g.w; c++) if (g.rows[r][c]) plot(x + c, r);
        x += g.w + F.gap;
      }
    }

    Object.assign(exports, { FONTS, textWidth, rasterText });
  };

  __defs["core/fx.js"] = function (exports, require) {
    const __dep0 = require("core/painter.js");
    const { Painter } = __dep0;
    const __dep1 = require("core/math.js");
    const { clamp } = __dep1;
    const __dep2 = require("core/actor.js");
    const { stockActor } = __dep2;
    const __dep3 = require("core/color.js");
    const { fit, toHex } = __dep3;
    // Frames and live effect instances.


    /**
     * A frame: w x h pixels whose top-left sits at (ox, oy) in world space. `color` holds opaque pixels,
     * `light` additive glow; composite() puts them together. Same shape as Sprite Fusion's VFX frames.
     */
    function createFrame(w, h, ox = 0, oy = 0) {
      return { w, h, ox, oy, color: new Uint32Array(w * h), light: new Uint32Array(w * h) };
    }
    function clearFrame(f) {
      f.color.fill(0);
      f.light.fill(0);
      return f;
    }

    const painters = new WeakMap();
    /** The painter for a frame (one per frame, reused). */
    function painterFor(frame) {
      let p = painters.get(frame);
      if (!p) painters.set(frame, (p = new Painter(frame)));
      return p.reset();
    }

    const FADE = 0.3;

    const isRamp = (v) => Array.isArray(v) && v.length > 0 && v.every((c) => typeof c === "number" || /^#[0-9a-f]{3,8}$/i.test(c));

    /**
     * An effect's options: its defaults with the caller's on top. Any color ramp (palette, or another ramp option
     * like dust or smoke) of a different length than its default is resampled to the default's length, so effects
     * can index steps by number whatever a caller passes.
     */
    function resolveOptions(meta, o = {}) {
      const opts = { ...(meta.options ?? {}), ...o };
      for (const [k, def] of Object.entries(meta.options ?? {}))
        if (isRamp(def) && isRamp(o[k]) && o[k].length !== def.length) opts[k] = fit(o[k], def.length).map(toHex);
      if (meta.actor && !opts.actor) opts.actor = stockActor(meta.actor === 2 ? 2 : 1);
      return opts;
    }

    /**
     * A live instance of an effect module: { update(dt), draw(frame, layer), stop(), done() }.
     * o: { x, y, flip, angle, seed, palette, light (glow strength), actor, ...the effect's own options }.
     * draw(frame, "back") draws what goes behind a character, "front" what goes in front, nothing both.
     */
    function createFx(mod, o = {}) {
      const meta = mod.meta ?? {};
      const opts = resolveOptions(meta, o);
      const impl = mod.create ? mod.create(opts) : mod;
      const D = meta.duration ?? 1;
      let t = 0, stopAt = Infinity;
      return {
        meta,
        options: opts,
        get t() {
          return t;
        },
        update(dt) {
          t += dt;
          if (!impl.update) return;
          // simulations step at 120 Hz or finer whatever the caller's frame rate, so they look the same everywhere
          const n = Math.max(1, Math.ceil(dt * 120 - 1e-9));
          for (let i = 0; i < n; i++) impl.update(dt / n, opts);
        },
        draw(frame, layer) {
          const p = painterFor(frame);
          p.place(opts.x ?? 0, opts.y ?? 0, !!opts.flip, opts.angle ?? 0);
          p.fade = stopAt === Infinity ? 1 : clamp(1 - (t - stopAt) / FADE);
          p.lightK = opts.light ?? 1;
          const tt = meta.loop ? t % D : Math.min(t, D);
          if (layer !== "front" && impl.drawBack) {
            p.layer = "back";
            impl.drawBack(p, tt, opts);
          }
          if (layer !== "back") {
            p.layer = "front";
            impl.draw(p, tt, opts);
          }
        },
        /** Let it end: loops fade out, one-shots cut short. */
        stop() {
          if (stopAt === Infinity) stopAt = t;
        },
        done() {
          return t - stopAt >= FADE || (!meta.loop && t >= D);
        },
      };
    }

    /**
     * Color over a background, plus light, into RGBA bytes (a Uint8ClampedArray or Buffer, w * h * 4).
     * bg: null for transparent, a color number, or a Uint32Array of the frame's size. Over transparency, light
     * becomes color with alpha (its brightest channel), which reads as additive over dark backgrounds.
     */
    function composite(f, out, bg = null, lightK = 1) {
      const n = f.w * f.h, C = f.color, L = f.light, flat = typeof bg === "number";
      for (let i = 0; i < n; i++) {
        const c = C[i], l = L[i] & 0xffffff;
        let r, g, b, a;
        const ca = c >>> 24;
        if (ca === 255) {
          r = c & 255; g = (c >>> 8) & 255; b = (c >>> 16) & 255; a = 255;
        } else if (bg === null) {
          // translucent color over nothing keeps its alpha
          r = c & 255; g = (c >>> 8) & 255; b = (c >>> 16) & 255; a = ca;
        } else {
          const k = flat ? bg : bg[i], f = ca / 255;
          r = (c & 255) * f + (k & 255) * (1 - f); g = ((c >>> 8) & 255) * f + ((k >>> 8) & 255) * (1 - f);
          b = ((c >>> 16) & 255) * f + ((k >>> 16) & 255) * (1 - f); a = 255;
        }
        if (l) {
          const lr = (l & 255) * lightK, lg = ((l >>> 8) & 255) * lightK, lb = ((l >>> 16) & 255) * lightK;
          if (a < 255) {
            // over transparency: premultiply what's there, add the light, divide by the new alpha
            const pa = a / 255, pr = r * pa + lr, pg = g * pa + lg, pb = b * pa + lb;
            const na = Math.min(1, Math.max(pa, Math.max(lr, lg, lb) / 255));
            if (na > 0) { r = Math.min(255, pr / na); g = Math.min(255, pg / na); b = Math.min(255, pb / na); a = na * 255; }
          } else {
            r = Math.min(255, r + lr); g = Math.min(255, g + lg); b = Math.min(255, b + lb);
          }
        }
        const j = i * 4;
        out[j] = r; out[j + 1] = g; out[j + 2] = b; out[j + 3] = a;
      }
      return out;
    }

    Object.assign(exports, { createFrame, clearFrame, painterFor, resolveOptions, createFx, composite });
  };

  __defs["core/index.js"] = function (exports, require) {
    const __dep0 = require("core/math.js");
    const { TAU: __re0 } = __dep0;
    const __dep1 = require("core/math.js");
    const { clamp: __re1 } = __dep1;
    const __dep2 = require("core/math.js");
    const { seg: __re2 } = __dep2;
    const __dep3 = require("core/math.js");
    const { ease: __re3 } = __dep3;
    const __dep4 = require("core/math.js");
    const { Rng: __re4 } = __dep4;
    const __dep5 = require("core/math.js");
    const { noise: __re5 } = __dep5;
    const __dep6 = require("core/color.js");
    const { fit: __re6 } = __dep6;
    const __dep7 = require("core/color.js");
    const { WHITE: __re7 } = __dep7;
    const __dep8 = require("core/color.js");
    const { scale: __re8 } = __dep8;
    const __dep9 = require("core/color.js");
    const { luma: __re9 } = __dep9;
    const __dep10 = require("core/color.js");
    const { mix: __re10 } = __dep10;
    const __dep11 = require("core/sim.js");
    const { Particles: __re11 } = __dep11;
    const __dep12 = require("core/sim.js");
    const { Lights: __re12 } = __dep12;
    const __dep13 = require("core/sim.js");
    const { P: __re13 } = __dep13;
    const __dep14 = require("core/sim.js");
    const { sparkle: __re14 } = __dep14;
    const __dep15 = require("core/font.js");
    const { FONTS: __re15 } = __dep15;

    Object.assign(exports, { TAU: __re0, clamp: __re1, seg: __re2, ease: __re3, Rng: __re4, noise: __re5, fit: __re6, WHITE: __re7, scale: __re8, luma: __re9, mix: __re10, Particles: __re11, Lights: __re12, P: __re13, sparkle: __re14, FONTS: __re15 });
  };

  __defs["core/math.js"] = function (exports, require) {
    // Numbers, easing, randomness and noise. Everything here is pure and deterministic,
    // so an effect drawn at time t always looks the same.

    const TAU = Math.PI * 2;

    const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
    const lerp = (a, b, t) => a + (b - a) * t;
    const invLerp = (a, b, x) => (b === a ? 0 : (x - a) / (b - a));
    const remap = (x, a0, a1, b0, b1) => lerp(b0, b1, invLerp(a0, a1, x));
    const fract = (x) => x - Math.floor(x);
    const wrap = (x, m) => ((x % m) + m) % m;
    /** Progress 0..1 of t through the window [t0, t1]: 0 before it, 1 after it. */
    const seg = (t, t0, t1) => clamp((t - t0) / (t1 - t0));
    /** Hermite smoothstep of x between e0 and e1. */
    const smooth = (e0, e1, x) => {
      const t = seg(x, e0, e1);
      return t * t * (3 - 2 * t);
    };
    /** 0 → 1 → 0 over the window [t0, t1] (sine bump). */
    const bump = (t, t0, t1) => (t <= t0 || t >= t1 ? 0 : Math.sin(Math.PI * seg(t, t0, t1)));
    const pingpong = (x) => 1 - Math.abs(wrap(x, 2) - 1);
    const dist = (x0, y0, x1, y1) => Math.hypot(x1 - x0, y1 - y0);
    const angleTo = (x0, y0, x1, y1) => Math.atan2(y1 - y0, x1 - x0);

    /** Easing curves: input 0..1, output 0..1 (back and elastic overshoot). */
    const ease = {
      linear: (t) => t,
      inQuad: (t) => t * t,
      outQuad: (t) => 1 - (1 - t) * (1 - t),
      inOutQuad: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
      inCubic: (t) => t * t * t,
      outCubic: (t) => 1 - Math.pow(1 - t, 3),
      inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
      inQuart: (t) => t * t * t * t,
      outQuart: (t) => 1 - Math.pow(1 - t, 4),
      inExpo: (t) => (t <= 0 ? 0 : Math.pow(2, 10 * t - 10)),
      outExpo: (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
      inSine: (t) => 1 - Math.cos((t * Math.PI) / 2),
      outSine: (t) => Math.sin((t * Math.PI) / 2),
      inOutSine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
      inBack: (t, s = 1.70158) => (t <= 0 ? 0 : t >= 1 ? 1 : (s + 1) * t * t * t - s * t * t),
      outBack: (t, s = 1.70158) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2)),
      outElastic: (t) => (t <= 0 ? 0 : t >= 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1),
      outBounce: (t) => {
        const n = 7.5625, d = 2.75;
        if (t < 1 / d) return n * t * t;
        if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
        if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
        return n * (t -= 2.625 / d) * t + 0.984375;
      },
    };

    /** 32-bit integer hash of any number of integers. */
    function hash(...ns) {
      let h = 0x9e3779b9;
      for (const n of ns) {
        h = Math.imul(h ^ (n | 0), 0x85ebca6b);
        h ^= h >>> 13;
        h = Math.imul(h, 0xc2b2ae35);
        h ^= h >>> 16;
      }
      return h >>> 0;
    }
    /** Deterministic random number in [0, 1) from integers (seed, particle index, which value...). */
    const rand = (...ns) => hash(...ns) / 4294967296;

    /** Seeded random generator (mulberry32). */
    class Rng {
      constructor(seed = 1) {
        this.s = seed >>> 0 || 1;
      }
      next() {
        let t = (this.s = (this.s + 0x6d2b79f5) >>> 0);
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      }
      range(a, b) {
        return a + (b - a) * this.next();
      }
      int(a, b) {
        return Math.floor(this.range(a, b + 1));
      }
      chance(p) {
        return this.next() < p;
      }
      sign() {
        return this.next() < 0.5 ? -1 : 1;
      }
      pick(list) {
        return list[Math.floor(this.next() * list.length)];
      }
      /** Roughly normal, mean 0, sd 1. */
      gauss() {
        return (this.next() + this.next() + this.next() + this.next() - 2) * 1.732;
      }
    }
    /** A generator for one particle: rng(seed, i) gives the same numbers every frame. */
    const rng = (...ns) => new Rng(hash(...ns));

    /** Smooth 1D value noise in [-1, 1]. */
    function noise(x, seed = 0) {
      const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
      return lerp(rand(i, seed), rand(i + 1, seed), u) * 2 - 1;
    }
    /** Smooth 2D value noise in [-1, 1]. */
    function noise2(x, y, seed = 0) {
      const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
      const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
      const a = rand(ix, iy, seed), b = rand(ix + 1, iy, seed), c = rand(ix, iy + 1, seed), d = rand(ix + 1, iy + 1, seed);
      return lerp(lerp(a, b, ux), lerp(c, d, ux), uy) * 2 - 1;
    }
    /** Fractal 2D noise in about [-1, 1]. */
    function fbm(x, y, seed = 0, octaves = 3) {
      let s = 0, a = 0.5, n = 0;
      for (let o = 0; o < octaves; o++) {
        s += noise2(x, y, seed + o * 101) * a;
        n += a;
        x *= 2.03;
        y *= 2.03;
        a *= 0.5;
      }
      return s / n;
    }
    /**
     * 2D value noise whose lattice repeats every px cells in x and py cells in y (0: no repeat). Scroll it by
     * exactly py cells over a loop and the loop has no seam: tileNoise(x, y + phase * py, 0, py).
     */
    function tileNoise(x, y, px = 0, py = 0, seed = 0) {
      const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
      const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
      const x0 = px ? wrap(ix, px) : ix, x1 = px ? wrap(ix + 1, px) : ix + 1;
      const y0 = py ? wrap(iy, py) : iy, y1 = py ? wrap(iy + 1, py) : iy + 1;
      const a = rand(x0, y0, seed), b = rand(x1, y0, seed), c = rand(x0, y1, seed), d = rand(x1, y1, seed);
      return lerp(lerp(a, b, ux), lerp(c, d, ux), uy) * 2 - 1;
    }
    /** Fractal tileNoise: every octave keeps the repeat, so scrolled fields still loop. */
    function tileFbm(x, y, px = 0, py = 0, seed = 0, octaves = 3) {
      let s = 0, a = 0.5, n = 0, k = 1;
      for (let o = 0; o < octaves; o++) {
        s += tileNoise(x * k, y * k, px * k, py * k, seed + o * 101) * a;
        n += a;
        a *= 0.5;
        k *= 2;
      }
      return s / n;
    }
    /** Noise that loops: the same value at phase 0 and phase 1 (for seamless loops). */
    function loopNoise(phase, radius = 1, seed = 0) {
      const a = phase * TAU;
      return noise2(Math.cos(a) * radius + 50, Math.sin(a) * radius + 50, seed);
    }

    Object.assign(exports, { TAU, clamp, lerp, invLerp, remap, fract, wrap, seg, smooth, bump, pingpong, dist, angleTo, ease, hash, rand, Rng, rng, noise, noise2, fbm, tileNoise, tileFbm, loopNoise });
  };

  __defs["core/painter.js"] = function (exports, require) {
    const __dep0 = require("core/math.js");
    const { clamp } = __dep0;
    const __dep1 = require("core/color.js");
    const { hex } = __dep1;
    const __dep2 = require("core/font.js");
    const { rasterText, textWidth, FONTS } = __dep2;
    // The painter draws into a frame's two buffers: `color` (opaque pixels, faded with ordered dither, never
    // blended) and `light` (additive glow, composited on top). Effects draw in local coordinates around their
    // origin; the painter places, mirrors and rotates them, so an effect never needs to know where it is.


    // 4x4 ordered (Bayer) thresholds: a pixel at alpha a is drawn when a is above its cell's threshold.
    const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
    const OUT = { c: 0, a: 1, l: 0, k: 0 };
    const sprites = new WeakMap();
    const call = (v, ...args) => (typeof v === "function" ? v(...args) : v);

    class Painter {
      constructor(frame) {
        this.frame = frame;
        this.reset();
      }

      /** Re-read the frame and clear placement, fade and light strength. */
      reset() {
        const f = this.frame;
        this.w = f.w; this.h = f.h; this.ox = f.ox | 0; this.oy = f.oy | 0; this.C = f.color; this.L = f.light;
        this.tx = 0; this.ty = 0; this.fx = 1; this.cs = 1; this.sn = 0;
        this.fade = 1; this.lightK = 1; this.layer = "front";
        return this;
      }

      /** Put the effect's origin at (x, y) in frame space, mirrored if flip, rotated by angle (radians). */
      place(x, y, flip = false, angle = 0) {
        this.tx = x; this.ty = y; this.fx = flip ? -1 : 1; this.cs = Math.cos(angle); this.sn = Math.sin(angle);
        return this;
      }

      // ---- transforms: local (effect) space <-> screen (frame) space
      toX(x, y) { return this.tx + x * this.fx * this.cs - y * this.sn; }
      toY(x, y) { return this.ty + x * this.fx * this.sn + y * this.cs; }
      fromX(sx, sy) { const dx = sx - this.tx, dy = sy - this.ty; return (dx * this.cs + dy * this.sn) * this.fx; }
      fromY(sx, sy) { const dx = sx - this.tx, dy = sy - this.ty; return -dx * this.sn + dy * this.cs; }
      // the screen pixel of the local pixel cell holding (x, y): mirrors and rotations land on whole cells
      cellX(x, y) { return Math.floor(this.toX(Math.floor(x) + 0.5, Math.floor(y) + 0.5)); }
      cellY(x, y) { return Math.floor(this.toY(Math.floor(x) + 0.5, Math.floor(y) + 0.5)); }

      // ---- raw writes, screen space, whole pixels. Color 0 means "nothing": it never erases what's there.
      put(sx, sy, c, a = 1) {
        if (!c) return;
        a *= this.fade;
        if (a < 1 && a <= BAYER[((sy & 3) << 2) | (sx & 3)]) return;
        const x = sx - this.ox, y = sy - this.oy;
        if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
        this.C[y * this.w + x] = c;
      }
      add(sx, sy, c, k = 1) {
        k *= this.fade * this.lightK;
        if (k <= 0.004) return;
        const x = sx - this.ox, y = sy - this.oy;
        if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
        const i = y * this.w + x, d = this.L[i];
        const r = Math.min(255, (d & 255) + (c & 255) * k) | 0;
        const g = Math.min(255, ((d >>> 8) & 255) + ((c >>> 8) & 255) * k) | 0;
        const b = Math.min(255, ((d >>> 16) & 255) + ((c >>> 16) & 255) * k) | 0;
        this.L[i] = (255 << 24) | (b << 16) | (g << 8) | r;
      }
      /**
       * Blend a color over what's there at alpha a (0..1), keeping the result's own alpha: soft smoke, vapour and
       * mist. Use dithered dot() for hard pixel fades and blend() for translucent volumes.
       */
      blendPx(sx, sy, c, a) {
        a *= this.fade;
        if (!c || a <= 0.004) return;
        const x = sx - this.ox, y = sy - this.oy;
        if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
        const i = y * this.w + x, d = this.C[i], da = (d >>> 24) / 255, oa = a + da * (1 - a), k = a / oa;
        const ch = (s) => ((((c >>> s) & 255) * k + ((d >>> s) & 255) * (1 - k)) & 255);
        this.C[i] = (((oa * 255) & 255) << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0);
      }
      /** Translucent pixel at a local point. */
      blend(x, y, c, a) { this.blendPx(this.cellX(x, y), this.cellY(x, y), c, a); }
      /** A translucent disc: puffs of smoke, vapour, dust. c and a may be functions of (d: 0 center..1 rim, angle). */
      disc(cx, cy, r, c, a) {
        if (r < 0.5) return this.blend(cx, cy, call(c, 0, 0), call(a, 0, 0));
        this.each(cx - r, cy - r, cx + r, cy + r, (x, y, sx, sy) => {
          const dx = x - cx, dy = y - cy, d2 = dx * dx + dy * dy;
          if (d2 > r * r) return;
          const d = Math.sqrt(d2) / r, ang = Math.atan2(dy, dx);
          this.blendPx(sx, sy, call(c, d, ang), call(a, d, ang));
        });
      }
      /** Read back the color under a local point (0 if empty). */
      get(x, y) {
        const sx = this.cellX(x, y) - this.ox, sy = this.cellY(x, y) - this.oy;
        return sx < 0 || sy < 0 || sx >= this.w || sy >= this.h ? 0 : this.C[sy * this.w + sx];
      }

      // ---- pixels
      /** One opaque pixel. */
      px(x, y, c) { this.put(this.cellX(x, y), this.cellY(x, y), c, 1); }
      /** One pixel at alpha a (0..1), faded by ordered dither. */
      dot(x, y, c, a = 1) { if (a > 0) this.put(this.cellX(x, y), this.cellY(x, y), c, a); }
      /** Add light to one pixel. */
      light(x, y, c, k = 1) { this.add(this.cellX(x, y), this.cellY(x, y), c, k); }

      /**
       * Visit every screen pixel whose center falls in the local box [x0, x1] x [y0, y1], with that center in
       * local space: fn(lx, ly, sx, sy). The basis of every filled shape, so shapes mirror and rotate exactly.
       */
      each(x0, y0, x1, y1, fn) {
        let ax = Infinity, bx = -Infinity, ay = Infinity, by = -Infinity;
        for (let k = 0; k < 4; k++) {
          const x = k & 1 ? x1 : x0, y = k & 2 ? y1 : y0, sx = this.toX(x, y), sy = this.toY(x, y);
          if (sx < ax) ax = sx; if (sx > bx) bx = sx; if (sy < ay) ay = sy; if (sy > by) by = sy;
        }
        const sx0 = Math.max(Math.floor(ax), this.ox), sx1 = Math.min(Math.ceil(bx), this.ox + this.w - 1);
        const sy0 = Math.max(Math.floor(ay), this.oy), sy1 = Math.min(Math.ceil(by), this.oy + this.h - 1);
        for (let sy = sy0; sy <= sy1; sy++)
          for (let sx = sx0; sx <= sx1; sx++) {
            const cx = sx + 0.5, cy = sy + 0.5;
            fn(this.fromX(cx, cy), this.fromY(cx, cy), sx, sy);
          }
      }

      /**
       * A pixel shader over a local box. fn(x, y, out) returns a color, or sets out.c (color), out.a (alpha),
       * out.l (light color, defaults to out.c) and out.k (light amount). Return nothing to leave the pixel alone.
       */
      shade(x0, y0, x1, y1, fn) {
        const o = OUT;
        this.each(x0, y0, x1, y1, (lx, ly, sx, sy) => {
          o.c = 0; o.a = 1; o.l = 0; o.k = 0;
          const c = fn(lx, ly, o) || o.c;
          if (c) this.put(sx, sy, c, o.a);
          if (o.k > 0) this.add(sx, sy, o.l || c, o.k);
        });
      }

      // ---- shapes. Colors (c) and alphas (a) can be numbers or functions of the shape's own coordinates.
      /** 1 px line. c and a may be functions of u (0 at the start, 1 at the end). */
      line(x0, y0, x1, y1, c, a = 1) {
        let sx = this.cellX(x0, y0), sy = this.cellY(x0, y0);
        const ex = this.cellX(x1, y1), ey = this.cellY(x1, y1);
        const dx = Math.abs(ex - sx), dy = -Math.abs(ey - sy), stepx = sx < ex ? 1 : -1, stepy = sy < ey ? 1 : -1;
        const n = Math.max(dx, -dy) || 1, fc = typeof c === "function", fa = typeof a === "function";
        let err = dx + dy, i = 0;
        for (;;) {
          const u = i++ / n;
          this.put(sx, sy, fc ? c(u) : c, fa ? a(u) : a);
          if (sx === ex && sy === ey) break;
          const e2 = 2 * err;
          if (e2 >= dy) { err += dy; sx += stepx; }
          if (e2 <= dx) { err += dx; sy += stepy; }
        }
      }
      /** Lines through a list of points [[x, y], ...]. */
      polyline(pts, c, a = 1) {
        for (let i = 1; i < pts.length; i++) this.line(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], c, a);
      }
      /** Thick segment with round ends. c and a may be functions of (u along, v across: 0 center, 1 edge). */
      beam(x0, y0, x1, y1, width, c, a = 1) {
        const r = width / 2, dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy || 1e-9;
        this.shade(Math.min(x0, x1) - r, Math.min(y0, y1) - r, Math.max(x0, x1) + r, Math.max(y0, y1) + r, (x, y, o) => {
          const u = clamp(((x - x0) * dx + (y - y0) * dy) / L2), px = x0 + dx * u - x, py = y0 + dy * u - y;
          const d2 = px * px + py * py;
          if (d2 > r * r) return;
          const v = Math.sqrt(d2) / r;
          o.c = call(c, u, v);
          o.a = call(a, u, v);
        });
      }
      /** Filled disc. c and a may be functions of (d: 0 center to 1 rim, angle). */
      circle(cx, cy, r, c, a = 1) {
        if (r < 0.6) return this.dot(cx, cy, call(c, 0, 0), call(a, 0, 0));
        this.shade(cx - r, cy - r, cx + r, cy + r, (x, y, o) => {
          const dx = x - cx, dy = y - cy, d2 = dx * dx + dy * dy;
          if (d2 > r * r) return;
          const d = Math.sqrt(d2) / r, ang = Math.atan2(dy, dx);
          o.c = call(c, d, ang);
          o.a = call(a, d, ang);
        });
      }
      /** Ellipse. c and a may be functions of (d: 0 center to 1 rim, angle). */
      ellipse(cx, cy, rx, ry, c, a = 1) {
        if (rx <= 0 || ry <= 0) return;
        this.shade(cx - rx, cy - ry, cx + rx, cy + ry, (x, y, o) => {
          const dx = (x - cx) / rx, dy = (y - cy) / ry, d2 = dx * dx + dy * dy;
          if (d2 > 1) return;
          const d = Math.sqrt(d2), ang = Math.atan2(dy, dx);
          o.c = call(c, d, ang);
          o.a = call(a, d, ang);
        });
      }
      /** Ring from radius r - w to r. c and a may be functions of (v: 0 inner to 1 outer, angle). */
      ring(cx, cy, r, w, c, a = 1) {
        const r0 = Math.max(0, r - w);
        this.shade(cx - r, cy - r, cx + r, cy + r, (x, y, o) => {
          const dx = x - cx, dy = y - cy, d2 = dx * dx + dy * dy;
          if (d2 > r * r || d2 < r0 * r0) return;
          const v = w > 0 ? (Math.sqrt(d2) - r0) / (r - r0 || 1) : 1, ang = Math.atan2(dy, dx);
          o.c = call(c, v, ang);
          o.a = call(a, v, ang);
        });
      }
      /**
       * Band of a ring from angle a0 to a1 (radians, a1 > a0), radius r - w to r: the slash and smear shape.
       * c and a may be functions of (u: 0 at a0 to 1 at a1, v: 0 inner to 1 outer). w can be a function of u
       * for a crescent that tapers at both ends.
       */
      arc(cx, cy, r, w, a0, a1, c, a = 1) {
        const span = a1 - a0, wf = typeof w === "function";
        this.shade(cx - r, cy - r, cx + r, cy + r, (x, y, o) => {
          const dx = x - cx, dy = y - cy, d = Math.sqrt(dx * dx + dy * dy);
          if (d > r) return;
          let ang = Math.atan2(dy, dx) - a0;
          ang -= Math.floor(ang / (Math.PI * 2)) * Math.PI * 2;
          if (ang > span) return;
          const u = ang / span, ww = wf ? w(u) : w;
          if (ww <= 0 || d < r - ww) return;
          const v = (d - (r - ww)) / ww;
          o.c = call(c, u, v);
          o.a = call(a, u, v);
        });
      }
      /** Filled rectangle. */
      rect(x, y, w, h, c, a = 1) {
        if (this.sn === 0) {
          const X0 = Math.round(x), Y0 = Math.round(y), X1 = Math.round(x + w), Y1 = Math.round(y + h);
          for (let yy = Y0; yy < Y1; yy++) for (let xx = X0; xx < X1; xx++) this.put(this.cellX(xx, yy), this.cellY(xx, yy), c, a);
          return;
        }
        this.shade(x, y, x + w, y + h, (lx, ly, o) => {
          if (lx < x || ly < y || lx >= x + w || ly >= y + h) return;
          o.c = c; o.a = a;
        });
      }
      /** Filled polygon from points [[x, y], ...] (even-odd rule). */
      poly(pts, c, a = 1) {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const [x, y] of pts) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        const n = pts.length;
        this.shade(x0, y0, x1, y1, (x, y, o) => {
          let inside = false;
          for (let i = 0, j = n - 1; i < n; j = i++) {
            const [xi, yi] = pts[i], [xj, yj] = pts[j];
            if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
          }
          if (!inside) return;
          o.c = call(c, x, y);
          o.a = call(a, x, y);
        });
      }
      tri(x0, y0, x1, y1, x2, y2, c, a = 1) { this.poly([[x0, y0], [x1, y1], [x2, y2]], c, a); }

      // ---- light
      /** Radial glow into the light buffer: k at the center, falling to 0 at radius r. */
      glow(x, y, r, c, k = 0.5) {
        if (r < 1 || k <= 0.004) return;
        const cx = this.toX(x, y), cy = this.toY(x, y);
        const x0 = Math.floor(cx - r), x1 = Math.ceil(cx + r), y0 = Math.floor(cy - r), y1 = Math.ceil(cy + r);
        for (let sy = y0; sy <= y1; sy++) {
          const dy = (sy + 0.5 - cy) / r;
          for (let sx = x0; sx <= x1; sx++) {
            const dx = (sx + 0.5 - cx) / r, d = dx * dx + dy * dy;
            if (d >= 1) continue;
            const f = 1 - Math.sqrt(d);
            this.add(sx, sy, c, f * f * k);
          }
        }
      }
      /** Glow around a segment (a soft beam of light). */
      glowLine(x0, y0, x1, y1, r, c, k = 0.5) {
        if (r < 1 || k <= 0.004) return;
        const ax = this.toX(x0, y0), ay = this.toY(x0, y0), bx = this.toX(x1, y1), by = this.toY(x1, y1);
        const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1e-9;
        const X0 = Math.floor(Math.min(ax, bx) - r), X1 = Math.ceil(Math.max(ax, bx) + r);
        const Y0 = Math.floor(Math.min(ay, by) - r), Y1 = Math.ceil(Math.max(ay, by) + r);
        for (let sy = Y0; sy <= Y1; sy++)
          for (let sx = X0; sx <= X1; sx++) {
            const px = sx + 0.5, py = sy + 0.5, u = clamp(((px - ax) * dx + (py - ay) * dy) / L2);
            const ex = ax + dx * u - px, ey = ay + dy * u - py, d = Math.sqrt(ex * ex + ey * ey) / r;
            if (d >= 1) continue;
            const f = 1 - d;
            this.add(sx, sy, c, f * f * k);
          }
      }
      /** Glow hugging a circle of radius R (a shockwave's light), falling off over width r. */
      glowRing(x, y, R, r, c, k = 0.5) {
        if (r < 1 || k <= 0.004) return;
        const cx = this.toX(x, y), cy = this.toY(x, y), E = R + r;
        for (let sy = Math.floor(cy - E); sy <= Math.ceil(cy + E); sy++)
          for (let sx = Math.floor(cx - E); sx <= Math.ceil(cx + E); sx++) {
            const d = Math.abs(Math.hypot(sx + 0.5 - cx, sy + 0.5 - cy) - R) / r;
            if (d >= 1) continue;
            const f = 1 - d;
            this.add(sx, sy, c, f * f * k);
          }
      }

      // ---- sprites, text, masks
      /**
       * A little sprite from strings: rows like ["..##..", ".#oo#."], pal maps characters to colors
       * ({ "#": "#222034", o: 0xff... }); "." and " " are empty. Top-left at (x, y).
       * opts: { scale, a, flip (mirror left-right), flipY (upside down), tint (draw every pixel in one color) }.
       */
      sprite(rows, pal, x, y, opts = {}) {
        let s = sprites.get(rows);
        if (!s) sprites.set(rows, (s = rows.map((r) => [...r])));
        const k = opts.scale ?? 1, a = opts.a ?? 1, W = s[0]?.length ?? 0, cache = {};
        for (let r = 0; r < s.length; r++)
          for (let q = 0; q < s[r].length; q++) {
            const ch = s[r][q];
            if (ch === "." || ch === " ") continue;
            let c = opts.tint;
            if (c === undefined) {
              c = cache[ch];
              if (c === undefined) c = cache[ch] = pal[ch] === undefined ? 0 : hex(pal[ch]);
            }
            if (!c) continue;
            const col = opts.flip ? W - 1 - q : q, row = opts.flipY ? s.length - 1 - r : r;
            if (k === 1) this.dot(x + col, y + row, c, a);
            else this.rect(x + col * k, y + row * k, k, k, c, a);
          }
      }
      /**
       * Pixel text. opts: { font: "mini" (3x5) | "big" (5x7), scale, align: "left" | "center" | "right",
       * outline: color, shadow: color, a }. (x, y) is the top of the text, at the left, center or right.
       */
      text(str, x, y, c, opts = {}) {
        const font = opts.font ?? "mini", k = opts.scale ?? 1, a = opts.a ?? 1, w = textWidth(str, font) * k;
        const left = Math.round(opts.align === "center" ? x - w / 2 : opts.align === "right" ? x - w : x), top = Math.round(y);
        const ol = opts.outline, sh = opts.shadow;
        if (ol !== undefined) rasterText(str, font, (gx, gy) => this.rect(left + gx * k - 1, top + gy * k - 1, k + 2, k + 2, ol, a));
        if (sh !== undefined) rasterText(str, font, (gx, gy) => this.rect(left + gx * k + 1, top + gy * k + 1, k, k, sh, a));
        rasterText(str, font, (gx, gy) => this.rect(left + gx * k, top + gy * k, k, k, call(c, gx, gy), a));
      }
      /** Size of text in pixels: [w, h]. */
      measure(str, opts = {}) {
        const k = opts.scale ?? 1;
        return [textWidth(str, opts.font ?? "mini") * k, FONTS[opts.font ?? "mini"].h * k];
      }
      /** Fill a mask ({ w, h, data }) with its top-left at (x, y). c may be a function of (mx, my). */
      mask(m, x, y, c, a = 1) {
        for (let my = 0; my < m.h; my++)
          for (let mx = 0; mx < m.w; mx++) if (m.data[my * m.w + mx]) this.dot(x + mx, y + my, call(c, mx, my), call(a, mx, my));
      }
      /** The 1 px outline just outside a mask. */
      outline(m, x, y, c, a = 1) {
        const at = (mx, my) => mx >= 0 && my >= 0 && mx < m.w && my < m.h && m.data[my * m.w + mx];
        for (let my = -1; my <= m.h; my++)
          for (let mx = -1; mx <= m.w; mx++)
            if (!at(mx, my) && (at(mx - 1, my) || at(mx + 1, my) || at(mx, my - 1) || at(mx, my + 1)))
              this.dot(x + mx, y + my, call(c, mx, my), call(a, mx, my));
      }
    }

    Object.assign(exports, { Painter });
  };

  __defs["core/sim.js"] = function (exports, require) {
    const __dep0 = require("core/math.js");
    const { Rng, clamp, TAU } = __dep0;
    const __dep1 = require("core/color.js");
    const { hex, scale, mix, rgb, WHITE } = __dep1;
    // Simulated particles, debris and lights, for effects that want real physics: sparks that streak and bounce
    // off the floor, shards that tumble and settle, vapour and smoke that swell and thin, lights that flare and die.
    // Adapted from Sprite Fusion's open-source pixel art VFX (https://www.spritefusion.com/pixel-art-vfx),
    // MIT License, Copyright (c) 2026 Hugo Duprez. Units here are art pixels and seconds; draw through a Painter,
    // so effects stay in local space and mirror or rotate like any other.


    const GRAVITY = 950; // px/s²
    const CROSS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
    const HOT = ["#fff3a6", "#ffe26b", "#ff8a2a", "#f2561d"].map(hex);
    /** Fire from white-hot to smouldering, and smoke from fresh to thin: the ramps FIRE puffs and SMOKE walk down. */
    const FIRE_RAMP = ["#ffffff", "#fff3a6", "#ffe26b", "#ffc23d", "#ff8a2a", "#f2561d", "#c9281f", "#8a1f17", "#4a1712"].map(hex);
    const SMOKE_RAMP = ["#7b6f72", "#5d5660", "#433d48", "#2b2630", "#1a171e"].map(hex);
    const rampAt = (r, t) => r[Math.min(r.length - 1, Math.max(0, Math.floor(t * r.length)))];

    /** Particle kinds. */
    const P = { SPARK: 0, MOTE: 1, STREAK: 2, FLAKE: 3, VAPOUR: 4, DUST: 5, STAR: 6, EMBER: 7, SMOKE: 8, FIRE: 9, BRAND: 10, GRIT: 11 };
    /** Particle flags: SMOKES (a FIRE puff leaves smoke when it dies), BIG (bigger, slower smoke), BACK (draw behind). */
    const PF = { SMOKES: 1, BIG: 2, BACK: 4 };
    const SOFT = new Set([P.VAPOUR, P.DUST, P.SMOKE]);

    /**
     * A particle system. opts: { seed, ground: (x) => floor y (local px; sparks bounce on it), sparks: [head..tail]
     * colors for SPARK, haze: color vapour glows with }.
     * spawn(kind, x, y, vx, vy, life, color, size); update(dt); draw(p, layer): "back" draws the soft kinds
     * (vapour, dust, smoke), "front" the rest, nothing for both.
     */
    class Particles {
      constructor(opts = {}) {
        this.R = opts.rng ?? new Rng(opts.seed ?? 1);
        this.list = [];
        this.t = 0;
        this.ground = opts.ground ?? (() => Infinity);
        this.sparks = (opts.sparks ?? HOT).map(hex);
        this.haze = opts.haze === undefined ? null : hex(opts.haze);
        this.onLand = opts.onLand ?? null; // (x, y) when a BRAND hits the floor
      }
      /** delay: seconds before it appears; flag: PF bits. col 0 lets FIRE and SMOKE use their own ramps. */
      spawn(k, x, y, vx, vy, life, col = WHITE, size = 1, delay = 0, flag = 0) {
        this.list.push({ k, x, y, vx, vy, life, max: life, col: col ? hex(col) : 0, size, seed: this.R.next() * 100, delay, flag });
      }
      get count() {
        return this.list.length;
      }
      update(dt) {
        this.t += dt;
        const R = this.R, t = this.t;
        for (let i = this.list.length - 1; i >= 0; i--) {
          const p = this.list[i];
          if (p.delay > 0) {
            p.delay -= dt;
            continue;
          }
          if ((p.life -= dt) <= 0) {
            if (p.k === P.FIRE && p.flag & PF.SMOKES) {
              const big = p.flag & PF.BIG;
              this.spawn(P.SMOKE, p.x, p.y, p.vx * 0.6, p.vy * 0.6 - 6, big ? R.range(1.3, 2.3) : R.range(0.8, 1.4), 0, p.size * (big ? 0.85 : 0.7), 0, big ? PF.BIG : 0);
            }
            this.list.splice(i, 1);
            continue;
          }
          switch (p.k) {
            case P.FIRE:
              p.vy -= 95 * dt;
              p.vx += Math.sin(t * 17 + p.seed) * 30 * dt;
              p.vx -= p.vx * 5 * dt;
              p.vy -= p.vy * 3.2 * dt;
              break;
            case P.GRIT: {
              p.vy += GRAVITY * dt;
              p.vx -= p.vx * 0.8 * dt;
              const g = this.ground(p.x), ny = p.y + p.vy * dt;
              p.x += p.vx * dt;
              if (p.vy > 0 && p.y <= g && ny >= g) {
                p.y = g - 0.25;
                if (p.vy > 130 && R.chance(0.4)) (p.vy = -p.vy * 0.25), (p.vx = p.vx * 0.5 + R.range(-10, 10));
                else (p.vx = p.vy = 0), (p.life = Math.min(p.life, 0.5));
              } else p.y = ny;
              continue;
            }
            case P.BRAND: {
              // a burning chunk: arcs, trails flame, and starts a little fire where it lands
              p.vy += GRAVITY * 0.8 * dt;
              p.vx -= p.vx * 0.9 * dt;
              if (R.chance(0.9 * Math.min(1, dt * 60))) this.spawn(P.FIRE, p.x, p.y, p.vx * 0.1 + R.range(-7, 7), p.vy * 0.1 - 10, R.range(0.16, 0.32), 0, R.range(0.9, 1.7) * (0.5 + (p.life / p.max) * 0.6), 0, R.chance(0.4) ? PF.SMOKES : 0);
              const g = this.ground(p.x), ny = p.y + p.vy * dt;
              p.x += p.vx * dt;
              if (p.vy > 0 && p.y <= g && ny >= g) {
                this.onLand?.(p.x, g);
                this.list.splice(i, 1);
              } else p.y = ny;
              continue;
            }
            case P.SPARK: {
              p.vy += GRAVITY * 0.45 * dt;
              p.vx -= p.vx * 2.2 * dt;
              p.vy -= p.vy * 2.2 * dt;
              const g = this.ground(p.x), ny = p.y + p.vy * dt;
              p.x += p.vx * dt;
              if (p.vy > 0 && p.y <= g && ny >= g) (p.vy = -p.vy * 0.45), (p.vx *= 0.7), (p.y = g - 0.25);
              else p.y = ny;
              continue;
            }
            case P.STREAK: (p.vx += p.vx * 3 * dt), (p.vy += p.vy * 3 * dt); break;
            case P.FLAKE:
              p.vx -= p.vx * 2.2 * dt;
              p.vy -= p.vy * 2.2 * dt - 35 * dt;
              p.x += Math.sin(this.t * 2.5 + p.seed) * 7 * dt;
              break;
            case P.EMBER:
              p.vy += (-30 + Math.sin(t * 3 + p.seed) * 20) * dt;
              p.vx += Math.cos(t * 2.3 + p.seed) * 45 * dt;
              p.vx -= p.vx * 1.6 * dt;
              p.vy -= p.vy * 1.6 * dt;
              break;
            case P.SMOKE: {
              const big = p.flag & PF.BIG;
              p.vy -= (big ? 23 : 16) * dt;
              p.vx += Math.sin(t * 1.3 + p.seed) * 8 * dt;
              p.vx -= p.vx * 1.6 * dt;
              p.vy -= p.vy * 1.2 * dt;
              break;
            }
            case P.MOTE: p.vx -= p.vx * 0.6 * dt; p.vy -= p.vy * 0.6 * dt; break;
            default: {
              const drag = SOFT.has(p.k) ? 4 : 1.6;
              p.vx -= p.vx * drag * dt;
              p.vy -= p.vy * drag * dt + 5 * dt;
            }
          }
          p.x += p.vx * dt;
          p.y += p.vy * dt;
        }
      }
      draw(p, layer) {
        for (const q of this.list) {
          if (q.delay > 0) continue;
          if (layer && (SOFT.has(q.k) || q.flag & PF.BACK ? "back" : "front") !== layer) continue;
          const k = q.life / q.max, x = q.x, y = q.y, sp = Math.hypot(q.vx, q.vy) || 1, ux = q.vx / sp, uy = q.vy / sp;
          switch (q.k) {
            case P.SPARK: {
              const S = this.sparks, head = k > 0.6 ? S[0] : k > 0.3 ? S[1] : S[2], len = Math.min(9, 1 + sp * 0.022);
              p.line(x - ux * len, y - uy * len, x - ux * len * 0.4, y - uy * len * 0.4, k > 0.5 ? head : S[S.length - 1]);
              p.line(x - ux * len * 0.45, y - uy * len * 0.45, x, y, head);
              p.glow(x, y, 3, head, 0.45 * k);
              break;
            }
            case P.MOTE: {
              const len = Math.min(16, 0.5 + sp * 0.026) * q.size, a = k < 0.35 ? k / 0.35 : 1;
              p.line(x - ux * len, y - uy * len, x - ux * len * 0.35, y - uy * len * 0.35, scale(q.col, 0.55), a);
              p.line(x - ux * len * 0.4, y - uy * len * 0.4, x, y, q.col, a);
              p.glow(x, y, 2.5 + q.size, q.col, 0.4 * k);
              break;
            }
            case P.STREAK: {
              const L = clamp(sp / 30, 1, 7);
              for (let d = L; d >= 0; d -= 0.5) p.dot(x - ux * d, y - uy * d, d < 1 ? WHITE : d < L * 0.5 ? q.col : scale(q.col, 0.6), d < L * 0.5 ? 1 : 1.2 - d / L);
              p.glow(x, y, 4, q.col, 0.4);
              break;
            }
            case P.FLAKE: {
              const a = Math.min(1, k * 3);
              p.dot(x, y, q.col, a);
              if (q.size > 1.3) for (const [dx, dy] of CROSS) p.dot(x + dx, y + dy, scale(q.col, 0.8), a * 0.8);
              break;
            }
            case P.VAPOUR: {
              const r = q.size * (0.6 + (1 - k) * 0.9);
              p.disc(x, y, r, q.col, Math.pow(k, 1.3) * 0.45);
              if (this.haze) p.glow(x, y, r * 1.8, this.haze, 0.16 * k);
              break;
            }
            case P.DUST: p.disc(x, y, q.size * (0.6 + (1 - k) * 0.9), q.col, Math.pow(k, 1.3) * 0.7); break;
            case P.SMOKE: {
              // three soft discs: a body, a denser core sitting low, a lit cap while it's young
              const age = 1 - k, big = q.flag & PF.BIG;
              const r = q.size * (0.65 + Math.min(1, age * 2.5) * 0.45 + age * (big ? 0.5 : 0.4));
              const a = Math.min(1, age * 12) * Math.min(1, k * 2.4) * (big ? 0.7 : 0.58);
              const c = q.col ? mix(q.col, rampAt(SMOKE_RAMP, age), age) : rampAt(SMOKE_RAMP, age * 1.05);
              p.disc(x, y, r, c, a * 0.45);
              p.disc(x + r * 0.05, y + r * 0.06, r * 0.74, c, a * 0.62);
              if (age < 0.5) p.disc(x - r * 0.22, y - r * 0.3, r * 0.5, mix(c, WHITE, 0.12), a * 0.4 * (1 - age * 2));
              break;
            }
            case P.FIRE: {
              // a ball of flame that cools down the ramp as it rises: a darker rim, a lit core, a tongue on top
              const age = 1 - k, heat = Math.min(0.999, Math.pow(age, 0.62) + (q.seed % 1) * 0.1), F = FIRE_RAMP, n = F.length;
              const idx = Math.min(n - 2, Math.floor(heat * (n - 1)));
              const r = q.size * (0.55 + 0.45 * Math.min(1, age * 7)) * (1 - age * 0.55), c = F[idx];
              if (idx >= n - 2) p.disc(x, y, r, c, Math.min(1, k * 3) * 0.85);
              else {
                p.circle(x, y, r, F[Math.min(n - 1, idx + 2)]);
                p.circle(x - r * 0.16, y - r * 0.22, r * 0.78, c);
                if (r > 1.6) p.circle(x, y - r * 0.9, r * 0.42, c);
                if (idx <= 3 && r > 1.8) p.circle(x - r * 0.28, y - r * 0.34, r * 0.36, F[Math.max(0, idx - 1)]);
                if (idx < 6) p.glow(x, y, r * 2.4 + 2, c, 0.18 * k);
              }
              break;
            }
            case P.BRAND:
              p.circle(x, y, 1.6, HOT[3]);
              p.px(x, y, Math.sin(this.t * 40 + q.seed) > 0 ? HOT[0] : HOT[1]);
              p.px(x + 1, y, HOT[1]);
              p.glow(x, y, 7, HOT[2], 0.45);
              break;
            case P.GRIT:
              if (k > 0.25 || k * 4 > 0.5) {
                p.px(x, y, q.col);
                if (q.size >= 2) p.px(x + 1, y, q.col), p.px(x, y + 1, scale(q.col, 0.8)), p.px(x + 1, y + 1, scale(q.col, 0.7));
              }
              break;
            case P.EMBER: {
              const c = k > 0.6 ? this.sparks[0] : k > 0.3 ? this.sparks[1] : this.sparks[2];
              if (k < 0.25 && Math.sin(this.t * 40 + q.seed) < 0) break;
              p.px(x, y, c);
              if (q.size > 1.5) p.px(x, y + 1, this.sparks[this.sparks.length - 1]);
              p.glow(x, y, 3 + q.size, c, 0.35 * k);
              break;
            }
            default: {
              // STAR: a twinkling cross, arms set by size
              const tw = 0.6 + 0.4 * Math.sin(this.t * (8 + (q.seed % 5)) + q.seed);
              if (q.size < 1) {
                if (tw * k > 0.25) p.px(x, y, tw > 0.8 ? WHITE : q.col);
                p.glow(x, y, 3, q.col, 0.4 * k * tw);
                break;
              }
              sparkle(p, x, y, q.size * tw * Math.min(1, k * 3), q.col, scale(q.col, 0.75), 0.5 * k * tw);
            }
          }
        }
      }
    }

    /**
     * Little fires burning where something landed: add(x, y, life, power) feeds FIRE puffs (and the odd ember)
     * into a particle system, fading over its life. update(dt); drawBack(p) adds a hot pixel and a glow at its foot.
     */
    class Blazes {
      constructor(ps) {
        this.ps = ps;
        this.list = [];
      }
      add(x, y, life, power) {
        this.list.push({ x, y, life, max: life, acc: this.ps.R.next(), power });
      }
      get count() {
        return this.list.length;
      }
      update(dt) {
        const ps = this.ps, R = ps.R;
        for (let i = this.list.length - 1; i >= 0; i--) {
          const b = this.list[i];
          if ((b.life -= dt) <= 0) {
            this.list.splice(i, 1);
            continue;
          }
          const k = b.life / b.max, intensity = b.power * (k > 0.7 ? 1 : 0.35 + (k / 0.7) * 0.65);
          for (b.acc += dt * (6 + 16 * intensity); b.acc > 1; b.acc--) {
            const s = R.range(1.2, 2.8) * intensity;
            ps.spawn(P.FIRE, b.x + R.range(-1.5, 1.5), b.y - s * 0.6, R.range(-6, 6), R.range(-30, -12), R.range(0.28, 0.6), 0, s, 0, PF.BACK | (R.chance(0.3) ? PF.SMOKES : 0));
            if (R.chance(0.06)) ps.spawn(P.EMBER, b.x, b.y - 1.5, R.range(-15, 15), R.range(-45, -15), R.range(0.6, 1.4), HOT[2], 1, 0, PF.BACK);
          }
        }
      }
      drawBack(p) {
        for (const b of this.list) {
          const k = b.life / b.max;
          p.px(b.x, b.y, k > 0.4 ? (Math.sin(b.life * 31 + b.x) > 0 ? HOT[1] : HOT[2]) : HOT[3]);
          p.glow(b.x, b.y, 6 + 5 * k * b.power, HOT[2], 0.3 * k * b.power);
        }
      }
    }

    /** Debris kinds. */
    const B = { SHARD: 0, CHUNK: 1, DRIP: 2 };

    /**
     * Rigid debris that tumbles, bounces and settles. add({ kind, x, y, vx, vy, a, va, s (size), c (color), ramp
     * (chunk shading, dark to bright), g (gravity scale), drag, bounce, life }); update(dt); draw(p).
     */
    class Bits {
      constructor(opts = {}) {
        this.list = [];
        this.ground = opts.ground ?? (() => Infinity);
      }
      add(b) {
        const life = b.life ?? 1;
        this.list.push({ kind: B.SHARD, vx: 0, vy: 0, a: 0, va: 0, s: 1, c: WHITE, g: 1, drag: 0, bounce: 0, rest: false, ...b, life, max: life });
      }
      get count() {
        return this.list.length;
      }
      update(dt) {
        for (let i = this.list.length - 1; i >= 0; i--) {
          const b = this.list[i];
          if ((b.life -= dt) <= 0) {
            this.list.splice(i, 1);
            continue;
          }
          if (b.rest) continue;
          b.vy += GRAVITY * b.g * dt;
          b.vx -= b.vx * b.drag * dt;
          b.vy -= b.vy * b.drag * dt;
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.a += b.va * dt;
          const floor = this.ground(b.x), sp = b.vy;
          if (b.g <= 0 || b.y < floor || sp <= 0) continue;
          b.y = floor - 0.01;
          if (b.kind === B.DRIP) b.life = 0;
          else if (b.bounce > 0 && sp > 70) (b.vy = -sp * b.bounce), (b.vx *= 0.7), (b.va *= 0.6);
          else (b.rest = true), (b.vx = b.vy = 0);
        }
      }
      draw(p) {
        for (const b of this.list) {
          const a = Math.min(1, b.life / 0.4), ca = Math.cos(b.a), sa = Math.sin(b.a);
          if (b.kind === B.SHARD) {
            for (let d = -b.s / 2; d <= b.s / 2; d += 0.5) p.dot(b.x + ca * d, b.y + sa * d, d > b.s / 2 - 0.6 ? WHITE : hex(b.c), a);
          } else if (b.kind === B.DRIP) {
            p.dot(b.x, b.y, hex(b.c), a);
            p.dot(b.x, b.y - 1, hex(b.c), a * 0.5);
          } else {
            // a shaded chunk: lit top-left, dark bottom-right, a dark rim
            const R = (b.ramp ?? ["#1c2030", "#3a4a66", "#6e86a8", "#a8c0dc", "#e8f2ff"]).map(hex), n = R.length;
            const x = Math.round(b.x), y = Math.round(b.y), r = Math.ceil(b.s) + 1;
            for (let py = -r; py <= r; py++)
              for (let px = -r; px <= r; px++) {
                const u = (px + 0.5) * ca + (py + 0.5) * sa, v = -(px + 0.5) * sa + (py + 0.5) * ca;
                const d = Math.abs(u) / b.s + Math.abs(v) / (b.s * 0.62);
                if (d > 1.3) continue;
                p.dot(x + px, y + py, d > 1 ? R[0] : v < 0 ? (u < 0 ? R[n - 1] : R[n - 2]) : u < 0 ? R[n - 3] : R[Math.max(1, n - 4)], a);
              }
          }
        }
      }
    }

    /** Lights that flare and die: add(x, y, r, color, k, life); update(dt); draw(p). */
    class Lights {
      constructor() {
        this.list = [];
      }
      add(x, y, r, color, k, life) {
        this.list.push({ x, y, r, color: hex(color), k, life, max: life });
      }
      update(dt) {
        for (let i = this.list.length - 1; i >= 0; i--) if ((this.list[i].life -= dt) <= 0) this.list.splice(i, 1);
      }
      draw(p) {
        for (const l of this.list) {
          const k = l.life / l.max;
          p.glow(l.x, l.y, l.r * (0.55 + 0.45 * k), l.color, l.k * k * k);
        }
      }
    }

    /** A star glint: arms of length arm in color c with tips in tip, a white heart, light. */
    function sparkle(p, x, y, arm, c, tip = c, k = 0.6) {
      const n = Math.round(arm);
      if (n < 1) return;
      const X = Math.floor(x), Y = Math.floor(y);
      for (let d = 1; d <= n; d++) {
        const cc = d > n * 0.6 ? tip : c;
        for (const [dx, dy] of CROSS) p.px(X + dx * d, Y + dy * d, cc);
      }
      if (n >= 3) for (const [dx, dy] of DIAG) p.px(X + dx, Y + dy, c);
      if (n >= 6) for (const [dx, dy] of DIAG) p.px(X + dx * 2, Y + dy * 2, tip);
      p.px(X, Y, WHITE);
      p.glow(x, y, 4 + n * 2, c, k);
    }

    /** An 8-ray flare: long rays on the axes, shorter between, fading out along their length. ramp dark to bright. */
    function flare(p, x, y, L, k, ramp) {
      if (L < 1) return;
      const R = ramp.map(hex), n = R.length;
      for (let i = 0; i < 8; i++) {
        const an = (i * Math.PI) / 4, len = i % 4 === 0 ? L : i % 2 === 0 ? L * 0.6 : L * 0.3, ca = Math.cos(an), sa = Math.sin(an);
        for (let d = 0; d <= len; d += 0.5) {
          const u = d / len;
          p.dot(x + ca * d, y + sa * d, u < 0.35 ? WHITE : u < 0.7 ? R[n - 2] : R[n - 3], u < 0.6 ? 1 : k * 1.5 * (1 - u) + 0.2);
        }
      }
    }

    /**
     * A ring on a tilted plane (sy squashes it: 0.16 lies on the floor, 1 stands up), thickness th inward, alpha k,
     * colored by depth through the band with ramp (dark to bright). keep(angle) picks which part to draw, so the
     * far half can go behind things and the near half in front: (g) => Math.sin(g) < 0 is the far half.
     */
    function band(p, cx, cy, r, sy, th, k, ramp, keep = () => true, hot = false) {
      if (r <= 0 || k <= 0) return;
      const R = ramp.map(hex), n = R.length;
      for (let j = 0, m = Math.ceil(r * TAU * 1.2); j < m; j++) {
        const ang = (j / m) * TAU, ca = Math.cos(ang), sa = Math.sin(ang);
        if (!keep(ang)) continue;
        for (let o = th; o >= 0; o -= 0.5) {
          const u = o / th, c = u < 0.15 ? (hot ? WHITE : R[n - 1]) : u < 0.4 ? R[n - 2] : u < 0.7 ? R[n - 3] : R[n - 4];
          p.dot(cx + ca * (r - o), cy + sa * (r - o) * sy, c, k * (u < 0.4 ? 1.2 : 1.15 - u));
        }
      }
    }

    /**
     * A faceted crystal spike standing on (x, base), height h, base width w, leaning lean px at the tip, shaded in
     * ramp (dark to bright, 6+ steps): a lit ridge, a bright left face, a darker right face, a dark rim.
     * opts: { a (alpha), white (flash it white), glint (0..1 height of a sweeping highlight, or -1) }.
     */
    function crystal(p, x, base, h, w, lean, ramp, opts = {}) {
      if (h < 1.5) return;
      const R = ramp.map(hex), n = R.length, C = (i) => R[Math.max(0, n - 1 - i)];
      const a = opts.a ?? 1, top = base - h, ridge0 = x - w * 0.14, glint = opts.glint ?? -1;
      const inside = (px, py) => {
        const u = (base - (py + 0.5)) / h;
        return u >= 0 && u <= 1 && Math.abs(px + 0.5 - (x + lean * u)) <= (w / 2) * (1 - u) + 0.35;
      };
      for (let py = Math.floor(top) - 1; py < Math.ceil(base); py++)
        for (let px = Math.floor(x - w / 2 - Math.abs(lean) - 2); px <= Math.ceil(x + w / 2 + Math.abs(lean) + 2); px++) {
          if (!inside(px, py)) {
            if (inside(px - 1, py) || inside(px + 1, py) || inside(px, py + 1) || (inside(px, py - 1) && py < base - 1)) p.dot(px, py, R[0], a);
            continue;
          }
          if (opts.white) {
            p.dot(px, py, WHITE, a);
            continue;
          }
          const u = (base - (py + 0.5)) / h, rx = ridge0 + (x + lean - ridge0) * u, c = x + lean * u, hw = (w / 2) * (1 - u) + 0.35, fx = px + 0.5;
          let col = u > 0.9 ? WHITE : Math.abs(fx - rx) < 0.55 ? C(1)
            : fx < rx ? (fx - (c - hw) < 1 ? C(1) : (fx - (c - hw)) / Math.max(1, rx - (c - hw)) > 0.55 ? C(2) : C(3))
            : c + hw - fx < 1.2 ? C(Math.min(n - 2, 6)) : (fx - rx) / Math.max(1, c + hw - rx) > 0.5 ? C(5) : C(4);
          if (glint >= 0 && fx <= rx + 0.6) {
            const g = Math.abs(u - glint);
            if (g < 0.05) col = WHITE;
            else if (g < 0.1) col = C(1);
          }
          p.dot(px, py, col, a);
        }
    }

    Object.assign(exports, { GRAVITY, FIRE_RAMP, SMOKE_RAMP, P, PF, Particles, Blazes, B, Bits, Lights, sparkle, flare, band, crystal });
  };

  __defs["fx/ui/_lib.js"] = function (exports, require) {
    const __dep0 = require("core/index.js");
    const { FONTS, WHITE, luma, noise, mix } = __dep0;
    // Helpers for the ui effects (not an effect: the file name starts with _). Big pixel words with a hand-made
    // finish, a character lit or flashed by the effect, HUD plates and a whole-pixel shake.
    // tintActor adapts the body flash of Sprite Fusion's open-source power-up
    // (https://www.spritefusion.com/pixel-art-vfx/power-up), MIT License, Copyright (c) 2026 Hugo Duprez.


    /**
     * The letters of str in a pixel font, laid out left to right in font pixels:
     * { letters: [{ ch, g (glyph, null for a space), x (left edge), w, h }], w (total width), h }.
     */
    function spell(str, font = "big") {
      const F = FONTS[font], letters = [];
      let x = 0;
      for (const ch of String(str)) {
        const g = F.glyphs[ch] ?? F.glyphs[ch.toUpperCase()] ?? null;
        const w = g ? g.w : F.space;
        letters.push({ ch, g, x, w, h: F.h });
        x += w + F.gap;
      }
      return { letters, w: Math.max(0, x - F.gap), h: F.h };
    }

    // scratch maps of which letter covers each pixel and where it sits in its font pixel, reused between frames
    let ids = new Int16Array(4096), edges = new Uint8Array(4096);

    /**
     * Draw letters as one word with a crafted finish at the 1 px level: a gradient down each letter, a lit top
     * edge, a shaded underside, a 1 px dark outline and a drop shadow, an optional diagonal shine and a white flash.
     * items: [{ g (glyph), x, y (top-left, local px), sx, sy (px per font pixel), a (alpha), flash (0..1 white),
     * slant (italics: px of lean per font row, stepped in whole pixels) }]. st: { fill: [bottom..top colors], edge (lit top edge), under (underside),
     * outline, ow (outline width, 1 or 2), shadow, shine (diagonal position, local x at the word's top row), shineY,
     * glint: color beside the shine's white core }.
     */
    function drawWord(p, items, st) {
      if (!items.length) return;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const it of items) {
        const h = it.g.rows.length * it.sy, w = it.g.w * it.sx, sl = Math.abs(it.slant ?? 0) * it.g.rows.length;
        x0 = Math.min(x0, it.x - sl); x1 = Math.max(x1, it.x + w + sl);
        y0 = Math.min(y0, it.y); y1 = Math.max(y1, it.y + h);
      }
      const ow = st.ow ?? 1;
      x0 = Math.floor(x0) - 1 - ow; y0 = Math.floor(y0) - 1 - ow; x1 = Math.ceil(x1) + 2 + ow; y1 = Math.ceil(y1) + 3 + ow;
      const W = x1 - x0, H = y1 - y0;
      if (W * H > ids.length) (ids = new Int16Array(W * H * 2)), (edges = new Uint8Array(W * H * 2));
      ids.fill(0, 0, W * H);
      items.forEach((it, k) => {
        const g = it.g, gh = g.rows.length, h = gh * it.sy, bot = it.y + h, sl = it.slant ?? 0;
        for (let py = Math.floor(it.y); py < Math.ceil(bot); py++) {
          const gy = Math.floor((py + 0.5 - it.y) / it.sy);
          if (gy < 0 || gy >= gh) continue;
          const shift = Math.round(((bot - py - 0.5) / it.sy) * sl);
          const ry = py + 0.5 - it.y - gy * it.sy, row = g.rows[gy];
          for (let px = Math.floor(it.x + shift) - 1; px <= Math.ceil(it.x + shift + g.w * it.sx); px++) {
            const fx = px + 0.5 - it.x - shift, gx = Math.floor(fx / it.sx);
            if (gx < 0 || gx >= g.w || !row[gx]) continue;
            const i = (py - y0) * W + (px - x0);
            if (i < 0 || i >= W * H) continue;
            ids[i] = k + 1;
            // the bevel follows the font pixels, so italic steps don't break it: lit top, shaded underside, lit left.
            // Only flat edges get it: a diagonal stroke (a font pixel touching one corner to corner) stays whole.
            const rx = fx - gx * it.sx, up = gy > 0 ? g.rows[gy - 1] : null, dn = gy < gh - 1 ? g.rows[gy + 1] : null;
            const open = (r) => !r || (!r[gx] && !r[gx - 1] && !r[gx + 1]);
            edges[i] = (ry < 1 && open(up) ? 1 : 0) | (ry >= it.sy - 1 && open(dn) ? 2 : 0) | (rx < 1 && !(gx > 0 && row[gx - 1]) ? 4 : 0);
          }
        }
      });
      const at = (x, y) => (x < x0 || y < y0 || x >= x1 || y >= y1 ? 0 : ids[(y - y0) * W + (x - x0)]);
      const F = st.fill, nF = F.length, shine = st.shine, glint = st.glint ?? WHITE, sy0 = st.shineY ?? y0;
      for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++) {
          const id = at(x, y);
          if (id) {
            const it = items[id - 1], v = (y + 0.5 - it.y) / (it.g.rows.length * it.sy);
            let i = Math.min(nF - 1, Math.max(0, Math.floor((1 - v) * nF)));
            let c = F[i];
            const e = edges[(y - y0) * W + (x - x0)];
            if (e & 1) c = st.edge ?? F[nF - 1];
            else if (e & 2) c = st.under ?? F[0];
            else if (e & 4 && i < nF - 1) c = F[i + 1];
            if (shine !== undefined && shine !== null) {
              const d = Math.abs(x + 0.5 - (y + 0.5 - sy0) * 0.6 - shine);
              if (d < 1.1) c = WHITE;
              else if (d < 2.4) c = glint;
            }
            // a flash is white all over, then wipes up off the letter (no dither)
            if (it.flash > 0.6 || (it.flash > 0.25 && v < 0.5)) c = WHITE;
            p.dot(x, y, c, it.a ?? 1);
            continue;
          }
          // the outline hugs every letter; the shadow drops below and right of it
          let n = 0;
          for (let dy = -ow; dy <= ow && !n; dy++) for (let dx = -ow; dx <= ow && !n; dx++) if (ow < 2 || Math.abs(dx) + Math.abs(dy) < 4) n = at(x + dx, y + dy);
          if (n) {
            p.dot(x, y, st.outline, items[n - 1].a ?? 1);
            continue;
          }
          const s = at(x - ow, y - 1 - ow) || at(x + 1 - ow, y - 1 - ow) || at(x - ow, y - ow);
          if (s && st.shadow) p.dot(x, y, st.shadow, (items[s - 1].a ?? 1) * 0.9);
        }
    }

    /**
     * Flash a character in light: its own pixels recolored by brightness into a bright ramp ([shadow, middle,
     * light] colors). k (0..1) steps down without dither: all of it, then its lighter parts, then only highlights;
     * above 0.8 the lightest go white.
     */
    function tintActor(p, A, k, ramp) {
      if (!A || k <= 0.12) return;
      const m = A.mask, pix = A.pixels, cut = k > 0.6 ? 0 : k > 0.3 ? 0.22 : 0.5;
      for (let j = 0; j < m.h; j++)
        for (let i = 0; i < m.w; i++) {
          const q = j * m.w + i;
          if (!m.data[q]) continue;
          const l = pix ? luma(pix[q]) : 0.6;
          if (l < cut) continue;
          p.px(A.x + i, A.y + j, l > 0.5 ? (k > 0.8 ? WHITE : ramp[2]) : l > 0.22 ? ramp[1] : ramp[0]);
        }
    }

    /**
     * Light a character: warm additive light over its body (k), stronger towards the top, and light catching the
     * edge just inside its dark outline (rim 0..1), mixed into its own colors so it stays solid and readable.
     */
    function lightActor(p, A, c, k, rim = 0, t = 0) {
      if (!A || (k <= 0.01 && rim <= 0.01)) return;
      const m = A.mask, pix = A.pixels, has = (i, j) => i >= 0 && j >= 0 && i < m.w && j < m.h && m.data[j * m.w + i];
      for (let j = 0; j < m.h; j++)
        for (let i = 0; i < m.w; i++) {
          if (!m.data[j * m.w + i]) continue;
          if (k > 0.01) p.light(A.x + i, A.y + j, c, k * (1.1 - (0.5 * j) / m.h));
          if (rim <= 0.01 || !has(i - 1, j) || !has(i + 1, j) || !has(i, j - 1)) continue;
          if (has(i - 2, j) && has(i + 2, j) && has(i, j - 2)) continue;
          const f = rim * (0.75 + 0.35 * noise(j * 0.6 - t * 8, i * 3));
          if (f > 0.25) p.px(A.x + i, A.y + j, mix(pix ? pix[j * m.w + i] || c : c, c, Math.min(0.85, f)));
        }
    }

    /** A glowing 1 px line just outside a character, flickering: an aura's edge. */
    function haloActor(p, A, c, k, t = 0) {
      if (!A || k <= 0.02) return;
      p.outline(A.mask, A.x, A.y, c, (mx, my) => k * (0.75 + 0.45 * noise(my * 0.45 - t * 7, mx * 3)));
    }

    /**
     * A UI plate: a rounded rectangle with a dark outline, a lit top rim, a body that darkens towards the bottom
     * and a shaded bottom edge. col: { outline, rim, top, body, low }. opts: { r (corner), a, shine (diagonal x) }.
     */
    function panel(p, x, y, w, h, col, { r = 3, a = 1, shine = null } = {}) {
      if (w < 2 || h < 2) return;
      const X1 = x + w, Y1 = y + h;
      p.shade(x, y, X1, Y1, (px, py, o) => {
        const cx = Math.max(x + r - px, 0, px - (X1 - r)), cy = Math.max(y + r - py, 0, py - (Y1 - r));
        const e = cx > 0 && cy > 0 ? r - Math.hypot(cx, cy) : Math.min(px - x, X1 - px, py - y, Y1 - py);
        if (e < 0) return;
        o.a = a;
        if (e < 1) return col.outline;
        if (py - y < 2) return col.rim;
        if (Y1 - py < 2) return col.low;
        if (shine !== null) {
          const d = Math.abs(px - (py - y) * 0.6 - shine);
          if (d < 1.3) return WHITE;
          if (d < 3) return col.rim;
        }
        return py - y < h * 0.45 ? col.top : col.body;
      });
    }

    /**
     * A HUD heart, 13 x 12: k outline, w highlight, h light, o body, m shade, d deep shade. heartPal(C) maps a
     * ramp onto it (C[0] outline .. C[4] body, white highlight); drawn with p.sprite.
     */
    const HEART = [
      "..kkk...kkk..",
      ".khhok.khook.",
      "khwhookoooomk",
      "khwoooooooomk",
      "khoooooooommk",
      "kooooooooomdk",
      ".kooooooomdk.",
      "..kooooomdk..",
      "...kooomdk...",
      "....komdk....",
      ".....kdk.....",
      "......k......",
    ];
    const heartPal = (C) => ({ k: C[0], w: WHITE, h: C[5], o: C[4], m: C[3], d: C[2] });

    /** A whole-pixel shake that dies away: [dx, dy] at time t, amp px, from t0 over len seconds. */
    function shake(t, amp, t0 = 0, len = 0.3, seed = 1, hz = 32) {
      if (t < t0 || t > t0 + len) return [0, 0];
      const k = 1 - (t - t0) / len;
      return [Math.round(noise(t * hz, seed) * amp * k * 1.7), Math.round(noise(t * hz, seed + 7) * amp * k * 1.3)];
    }

    Object.assign(exports, { spell, drawWord, tintActor, lightActor, haloActor, panel, HEART, heartPal, shake });
  };

  __defs["fx/ui/damage-number.js"] = function (exports, require) {
    const __dep0 = require("core/index.js");
    const { Particles, Lights, P, Rng, fit, sparkle, clamp, seg, ease, TAU, WHITE, scale } = __dep0;
    const __dep1 = require("fx/ui/_lib.js");
    const { spell, drawWord } = __dep1;

    const meta = {
      name: "Damage number",
      desc: "A red -27 punches out of a hit spark, white for a frame, arcs up, lands with a squash and a little hop, then fades as it lifts away.",
      tags: ["ui", "damage", "number", "combat", "text", "hit", "one-shot"],
      size: [76, 68],
      origin: [30, 52],
      duration: 1.05,
      loop: false,
      fps: 30,
      bg: "dark",
      options: { palette: ["#1a0508", "#4a0b12", "#8c1420", "#d42a2e", "#ff5a4a", "#ff9a86", "#ffd8cc", "#ffffff"], text: "-27", seed: 2 },
    };

    const LAND = -8, FADE = 0.84;

    function create(o) {
      const C = fit(o.palette, 8), R = new Rng(o.seed), word = spell(o.text);
      const ps = new Particles({ rng: R, sparks: [C[7], C[6], C[4], C[2]] }), lights = new Lights();
      // the number is a little body: thrown up and out, it lands, hops once and settles
      const n = { x: 0, y: LAND, vx: 34, vy: -175, sq: 0, hops: 0 };
      const spikes = Array.from({ length: 9 }, (_, i) => [(i / 9) * TAU + R.range(-0.2, 0.2), R.range(8, 14)]);
      let t = 0, hit = false;
      return {
        update(dt) {
          t += dt;
          if (!hit) {
            hit = true;
            lights.add(0, -4, 30, C[5], 0.7, 0.25);
            lights.add(0, -4, 14, WHITE, 0.6, 0.08);
            for (let i = 0; i < 9; i++) {
              const an = R.range(-Math.PI * 0.95, -0.05) + (i % 2 ? Math.PI * 0.08 : 0), sp = R.range(90, 200);
              ps.spawn(P.SPARK, 0, -4, Math.cos(an) * sp, Math.sin(an) * sp, R.range(0.1, 0.25));
            }
          }
          if (n.hops < 2) {
            n.vy += 900 * dt;
            n.vx -= n.vx * 2 * dt;
            n.x += n.vx * dt;
            n.y += n.vy * dt;
            if (n.y >= LAND && n.vy > 0) {
              n.y = LAND;
              n.sq = 1;
              n.hops++;
              n.vy = n.hops < 2 ? -n.vy * 0.36 : 0;
              if (n.hops === 1) for (const s of [-1, 1]) ps.spawn(P.STAR, n.x + s * 14, LAND + R.range(-2, 1), s * R.range(15, 35), -R.range(5, 20), R.range(0.2, 0.35), C[6], R.range(0.5, 1.2));
            }
          }
          n.sq = Math.max(0, n.sq - dt / 0.09);
          ps.update(dt);
          lights.update(dt);
        },

        draw(p) {
          // the hit: two frames of a spiky white-hot star, then a glint and a ring where the blow landed
          if (t < 0.07) {
            const big = t < 0.035;
            spikes.forEach(([an, L], i) => {
              const l = L * (big ? 1 : 1.3), ca = Math.cos(an), sa = Math.sin(an);
              if (big) {
                // a fat spike: a red rim either side of a white-hot core that narrows to the tip
                p.line(-sa, -4 + ca, ca * l * 0.7 - sa, -4 + sa * l * 0.7 + ca, C[4]);
                p.line(sa, -4 - ca, ca * l * 0.7 + sa, -4 + sa * l * 0.7 - ca, C[4]);
              }
              p.line(ca * (big ? 0 : l * 0.45), -4 + sa * (big ? 0 : l * 0.45), ca * l, -4 + sa * l, big ? WHITE : i % 2 ? C[6] : C[5]);
            });
            if (big) p.circle(0, -4, 3.2, WHITE);
          } else if (t < 0.16) sparkle(p, 0, -4, 5 * (1 - (t - 0.07) / 0.09), WHITE, C[5], 0.6);
          const rk = t / 0.22;
          if (rk < 1) p.ring(0, -4, 3 + 10 * ease.outCubic(rk), Math.max(1, 2 * (1 - rk)), rk < 0.4 ? WHITE : C[5], 1.2 - rk);
          ps.draw(p);
          // the number: punches out big and white, springs to size, squashes as it lands, then lifts and fades
          const out = seg(t, FADE, meta.duration - 0.04);
          if (out < 1) {
            let s = 2 + 1.4 * Math.exp(-t * 22) * Math.cos(t * 30), sx = s, sy = s;
            if (n.sq > 0) (sx = s * (1 + 0.18 * n.sq)), (sy = s * (1 - 0.2 * n.sq));
            else if (n.hops < 2 && Math.abs(n.vy) > 120) (sx = s * 0.92), (sy = s * 1.1);
            const W = word.w * sx, H = 7 * sy, x0 = n.x - W / 2, y0 = n.y - H - 6 * ease.inQuad(out);
            const flash = t < 0.035 ? 1 : t < 0.07 ? 0.4 : 0;
            const items = word.letters.filter((L) => L.g).map((L) => ({ g: L.g, x: x0 + L.x * sx, y: y0, sx, sy, flash, a: 1 - out }));
            drawWord(p, items, { fill: [C[3], C[3], C[4], C[5]], edge: C[6], under: C[2], outline: C[0], shadow: scale(C[0], 0.5) });
            p.glow(n.x, y0 + H / 2, 18, C[4], 0.3 * (1 - out) + (t < 0.1 ? 0.4 * (1 - t / 0.1) : 0));
          }
          lights.draw(p);
        },
      };
    }

    Object.assign(exports, { meta, create });
  };
  __require("__entry.js");
})();
