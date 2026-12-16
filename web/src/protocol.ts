// USB protocol of the 514C:8850 keypad (12 keys + 2 knobs). No DOM here, so tests can run it alone.
// Packets leave out the report ID (3), which WebHID sends on its own.

const SIZE = 64;
export const MAX = 18;

const MODS: Record<string, number> = { Ctrl: 0xf1, Shift: 0xf2, Alt: 0xf3, Win: 0xf4, AltGr: 0xf7 };
export const MOD_NAMES = Object.keys(MODS);

export const MEDIA: Record<string, number> = {
  'Tocar / pausar': 0xcd,
  Próxima: 0xb5,
  Anterior: 0xb6,
  Parar: 0xb7,
  'Volume +': 0xe9,
  'Volume −': 0xea,
  Mudo: 0xe2,
};

/** [button, wheel] */
export const MOUSE: Record<string, [number, number]> = {
  'Clique esquerdo': [1, 0],
  'Clique direito': [2, 0],
  'Clique do meio': [4, 0],
  'Rolar para cima': [0, 1],
  'Rolar para baixo': [0, 0xff],
};

// Light colours are data sent to the keypad, not interface colours.
export const light = (...rgb: number[]) =>
  `#${rgb.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
export const COLORS: Record<string, string> = {
  Vermelho: light(255, 0, 0),
  Laranja: light(255, 90, 0),
  Amarelo: light(255, 200, 0),
  Verde: light(0, 255, 0),
  Ciano: light(0, 255, 255),
  Azul: light(0, 0, 255),
  Roxo: light(160, 0, 255),
  Branco: light(255, 255, 255),
};
export const LEDS: Record<string, number> = {
  Desligado: 0,
  Fixo: 1,
  'Ao tocar': 2,
  Onda: 3,
  'Arco-íris diagonal': 4,
  'Arco-íris lateral': 5,
};
/** The keypad makes up the colours of these modes. */
export const isRainbow = (mode: string) => LEDS[mode] >= 4;

/** Softer rainbow for the on-screen preview, so the key text stays readable. */
export const PREVIEW = [
  light(255, 110, 110),
  light(255, 200, 70),
  light(110, 235, 120),
  light(80, 225, 235),
  light(130, 165, 255),
  light(230, 135, 255),
];

/** Colours to spread over the keys, from one corner to the other. */
export const GRADIENTS: Record<string, string[]> = {
  'Arco-íris parado': [
    light(255, 0, 0),
    light(255, 160, 0),
    light(0, 255, 0),
    light(0, 200, 255),
    light(0, 0, 255),
    light(200, 0, 255),
  ],
  'Pôr do sol': [light(255, 190, 0), light(255, 60, 0), light(255, 0, 90), light(110, 0, 200)],
  Oceano: [light(0, 255, 200), light(0, 140, 255), light(0, 20, 200)],
  Floresta: [light(200, 255, 0), light(0, 220, 60), light(0, 110, 80)],
  Neon: [light(255, 0, 170), light(130, 0, 255), light(0, 230, 255)],
};

/** Keys 1 to 12, then three positions per knob: turn left, press, turn right. */
export const SLOTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 16, 17, 18, 19, 20, 21];

/** KeyboardEvent.code → [HID code, US label]. The app adjusts labels to the active layout. */
export const KEYS: Record<string, [number, string]> = {};
const run = (first: number, list: [string, string][]) =>
  list.forEach(([code, label], i) => {
    KEYS[code] = [first + i, label];
  });
const fKeys = (from: number) =>
  Array.from({ length: 12 }, (_, i): [string, string] => [`F${from + i}`, `F${from + i}`]);
run(
  0x04,
  [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((c) => [`Key${c}`, c]),
);
run(
  0x1e,
  [...'1234567890'].map((c) => [`Digit${c}`, c]),
);
run(0x28, [
  ['Enter', 'Enter'],
  ['Escape', 'Esc'],
  ['Backspace', 'Backspace'],
  ['Tab', 'Tab'],
  ['Space', 'Espaço'],
  ['Minus', '-'],
  ['Equal', '='],
  ['BracketLeft', '['],
  ['BracketRight', ']'],
  ['Backslash', '\\'],
]);
run(0x33, [
  ['Semicolon', ';'],
  ['Quote', "'"],
  ['Backquote', '`'],
  ['Comma', ','],
  ['Period', '.'],
  ['Slash', '/'],
  ['CapsLock', 'Caps Lock'],
]);
run(0x3a, fKeys(1));
run(0x46, [
  ['PrintScreen', 'Print Screen'],
  ['ScrollLock', 'Scroll Lock'],
  ['Pause', 'Pause'],
  ['Insert', 'Insert'],
  ['Home', 'Home'],
  ['PageUp', 'Page Up'],
  ['Delete', 'Delete'],
  ['End', 'End'],
  ['PageDown', 'Page Down'],
  ['ArrowRight', '→'],
  ['ArrowLeft', '←'],
  ['ArrowDown', '↓'],
  ['ArrowUp', '↑'],
  ['NumLock', 'Num Lock'],
  ['NumpadDivide', 'Num /'],
  ['NumpadMultiply', 'Num *'],
  ['NumpadSubtract', 'Num -'],
  ['NumpadAdd', 'Num +'],
  ['NumpadEnter', 'Num Enter'],
]);
run(
  0x59,
  [...'1234567890'].map((c) => [`Numpad${c}`, `Num ${c}`]),
);
run(0x63, [
  ['NumpadDecimal', 'Num .'],
  ['IntlBackslash', '\\ (ABNT)'],
  ['ContextMenu', 'Menu'],
]);
run(0x68, fKeys(13));
KEYS.NumpadComma = [0x85, 'Num . (ABNT)'];
KEYS.IntlRo = [0x87, '/ (ABNT)'];

/** A shortcut: modifiers plus one key (or none, such as Win alone). */
export type Step = { m: string[]; k: string | null };
export type Keys = { t: 'k'; s: Step[]; d: number };
export type Media = { t: 'md'; v: string };
export type Mouse = { t: 'ms'; v: string; m: string };
export type Action = Keys | Media | Mouse;
/** Light of one layer. Keys left out of `keys` use `color`. */
export type Light = { mode: string; color: string; keys: Record<string, string> };
export type Item = { layer: number; slot: number; a: Action } | { layer: number; led: Light };
/** `a` is null when the keypad holds a function this app cannot show. */
export type Stored = { slot: number; layer: number; raw: Uint8Array; a: Action | null };

export const isLetter = (code: string | null) => /^Key[A-Z]$/.test(code ?? '');

/** The keypad sends keys, not letters: lower case is the key alone, upper case is Shift + key. */
export function letterCase({ m, k }: Step): '' | 'minúscula' | 'maiúscula' {
  if (!isLetter(k)) return '';
  if (!m.length) return 'minúscula';
  return m.length === 1 && m[0] === 'Shift' ? 'maiúscula' : '';
}

/** Recording keeps the letter as it would show on screen, even with Caps Lock on. */
export function fromTyping(m: string[], k: string, typed: string): Step {
  if (!isLetter(k) || !/^[a-z]$/i.test(typed) || m.some((x) => x !== 'Shift')) return { m, k };
  return { m: typed === typed.toUpperCase() ? ['Shift'] : [], k };
}

function packet(bytes: number[]) {
  if (bytes.length > SIZE) throw new Error('Pacote maior que o permitido.');
  const out = new Uint8Array(SIZE);
  out.set(bytes);
  return out;
}
export const IDENTIFY = packet([0xfb, 0xfb, 0xfb]);
/** Asking for 21 positions returns the keys and the knobs (16 to 21). */
export const read = (layer: number) => packet([0xfa, 21, 2, layer]);
const SEPARATOR = packet([0xaa, 0xaa]);
const COMMIT = [SEPARATOR, packet([0xfd, 0xfe, 0xff]), SEPARATOR];

/** Positions taken: each modifier takes one. */
export const used = (steps: Step[]) => steps.reduce((n, s) => n + s.m.length + (s.k ? 1 : 0), 0);

const has = (o: object, k: unknown): k is string => typeof k === 'string' && Object.hasOwn(o, k);

/** Validates an action (it may come from a file). Throws with a message for the user. */
export function check(input: unknown): Action {
  const a = input as Action | null;
  if (a?.t === 'md' && has(MEDIA, a.v)) return a;
  if (a?.t === 'ms' && has(MOUSE, a.v) && (!a.m || ['Ctrl', 'Shift', 'Alt'].includes(a.m)))
    return a;
  if (a?.t !== 'k' || !Array.isArray(a.s)) throw new Error('Função inválida.');
  if (!Number.isInteger(a.d) || a.d < 0 || a.d > 6000)
    throw new Error('A pausa vai de 0 a 6000 ms.');
  a.s.forEach((s, i) => {
    if (
      !Array.isArray(s?.m) ||
      !s.m.every((m) => has(MODS, m)) ||
      new Set(s.m).size !== s.m.length ||
      (s.k ? !has(KEYS, s.k) : !s.m.length)
    )
      throw new Error('Atalho inválido.');
    if (!s.k && i < a.s.length - 1)
      throw new Error('Um atalho sem tecla, como só Win, precisa ser o último.');
  });
  if (used(a.s) > MAX)
    throw new Error(
      `Não cabe: o limite é de ${MAX} posições, e cada Ctrl, Shift, Alt ou Win ocupa uma.`,
    );
  return a;
}

/** Record: FD, slot, layer, type, ?, count, then groups of [delay high, delay low, code]. */
export function bind(layer: number, slot: number, a: Action) {
  check(a);
  if (![1, 2, 3].includes(layer) || !SLOTS.includes(slot))
    throw new Error('Tecla ou camada inválida.');
  const head = [0xfd, slot, layer];
  if (a.t === 'md') return packet([...head, 2, 0, 1, 0, 0, MEDIA[a.v]]);
  if (a.t === 'ms') {
    const [button, wheel] = MOUSE[a.v];
    const zeros = Array<number>(8).fill(0);
    return packet([...head, 3, 1, 4, 0, 0, a.m ? MODS[a.m] : 0, 0, 0, button, ...zeros, wheel]);
  }
  const groups: number[] = [];
  for (const s of a.s) {
    for (const m of s.m) groups.push(0, 0, MODS[m]);
    if (s.k) groups.push(a.d >> 8, a.d & 255, KEYS[s.k][0]);
  }
  if (!groups.length) groups.push(0, 0, 0);
  return packet([...head, 1, 0, groups.length / 3, ...groups]);
}

const find = <T>(o: Record<string, T>, f: (v: T) => boolean) => Object.keys(o).find((k) => f(o[k]));

function parseAction(r: Uint8Array): Action | null {
  if (r[3] === 1) {
    const s: Step[] = [];
    let m: string[] = [];
    let d = 0;
    for (let i = 0; i < r[5] && i < MAX; i++) {
      const code = r[8 + 3 * i];
      const mod = find(MODS, (v) => v === code);
      const k = find(KEYS, (v) => v[0] === code);
      if (mod) m.push(mod);
      else if (k) {
        s.push({ m, k });
        m = [];
        d = Math.max(d, (r[6 + 3 * i] << 8) | r[7 + 3 * i]);
      } else if (code) return null;
    }
    if (m.length) s.push({ m, k: null });
    return { t: 'k', s, d };
  }
  if (r[3] === 2) {
    const v = find(MEDIA, (code) => code === r[8]);
    return v ? { t: 'md', v } : null;
  }
  if (r[3] === 3) {
    const v = find(MOUSE, ([button, wheel]) => button === r[11] && wheel === r[20]);
    const m = r[8] ? find(MODS, (code) => code === r[8]) : '';
    return v && m !== undefined ? { t: 'ms', v, m } : null;
  }
  return null;
}

/** Reads an FA record. */
export function parse(r: Uint8Array): Stored {
  let a = parseAction(r);
  try {
    if (a) check(a);
  } catch {
    a = null;
  }
  return { slot: r[1], layer: r[2], raw: r, a };
}

/** Does the stored record match the packet? Byte 4 is left out: factory records use another value. */
export const same = (sent: Uint8Array, r?: Uint8Array) =>
  !!r &&
  [1, 2, 3, 5].every((i) => sent[i] === r[i]) &&
  sent.slice(6, 60).every((b, i) => b === r[6 + i]);

/** Only keypads that keep the count in byte 5 can be written. Another variant of this ID uses byte 9. */
export const isNative = (records: Uint8Array[]) => records.some((r) => r[3] === 1 && r[5] > 0);

export function checkLed(input: unknown): Light {
  const l = input as Light | null;
  const hex = (c: unknown) => typeof c === 'string' && /^#[0-9a-f]{6}$/.test(c);
  if (
    !l ||
    !has(LEDS, l.mode) ||
    !hex(l.color) ||
    !l.keys ||
    !Object.entries(l.keys).every(([s, c]) => /^([1-9]|1[0-2])$/.test(s) && hex(c))
  )
    throw new Error('Luz inválida.');
  return l;
}

/** '#rrggbb' → [r, g, b] */
export const channels = (color: string) =>
  [1, 3, 5].map((p) => parseInt(color.slice(p, p + 2), 16));

/** The colour of a point between 0 and 1 in a gradient. */
export function blend(stops: string[], at: number) {
  const i = Math.min(Math.floor(at * (stops.length - 1)), stops.length - 2);
  const [from, to] = [channels(stops[i]), channels(stops[i + 1])];
  const part = at * (stops.length - 1) - i;
  return light(...from.map((v, c) => Math.round(v + (to[c] - v) * part)));
}

export const keyColor = (l: Light, key: number) => l.keys[key] ?? l.color;

/** Asks for the light of a layer. The reply is FA, mode, then 16 colours; key 1 is first. */
export const readLed = (layer: number) => packet([0xfa, 0xb0, layer - 1]);
export function parseLed(r: Uint8Array): Light | null {
  const mode = find(LEDS, (v) => v === r[1]);
  if (!mode) return null;
  const colors = Array.from({ length: 12 }, (_, i) => light(...r.slice(2 + 3 * i, 5 + 3 * i)));
  const others = colors.map((c, i) => [i + 1, c]).filter(([, c]) => c !== colors[0]);
  return { mode, color: colors[0], keys: Object.fromEntries(others) };
}
export const sameLed = (a: Light, b: Light) =>
  a.mode === b.mode && SLOTS.slice(0, 12).every((k) => keyColor(a, k) === keyColor(b, k));

/** The light counts layers from 0 and needs the identify packet first. 17 colours; key 1 is first. */
function led(layer: number, l: Light) {
  checkLed(l);
  const rgb = Array.from({ length: 17 }, (_, i) => channels(keyColor(l, i + 1)));
  return [IDENTIFY, packet([0xfe, 0xb0, layer - 1, LEDS[l.mode], ...rgb.flat()])];
}

/** Builds every packet before sending: if one item is invalid, nothing is written. */
export function plan(items: Item[]) {
  const out = items.flatMap((i) =>
    'led' in i ? led(i.layer, i.led) : [bind(i.layer, i.slot, i.a)],
  );
  return out.length ? [...out, ...COMMIT] : out;
}

/** Key numbers in reading order, with the knobs on top. */
export const order = (cols: number, numbering: string) =>
  Array.from({ length: 12 }, (_, i) => {
    const rows = 12 / cols;
    return numbering === 'lin' ? i + 1 : (i % cols) * rows + rows - Math.floor(i / cols);
  });
