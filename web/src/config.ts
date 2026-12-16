// What the user set up, kept in this browser only.
import * as P from './protocol';
import type { Action, Item, Light, Stored } from './protocol';

/** What was read from the keypad. Keys of `stored` are "layer:slot". */
export type Pad = { stored: Record<string, Stored>; lights: Record<number, Light> };

export type Config = {
  v: 1;
  /** Columns on screen: 3 standing, 4 lying down. */
  grid: number;
  /** Key numbers: "col" goes up each column, "lin" goes along each row. */
  num: string;
  /** "layer:slot" → action */
  keys: Record<string, Action>;
  /** layer → light */
  leds: Record<string, Light>;
  /** Already on the keypad: "layer:slot", or "L" + layer for lights. */
  sent: Record<string, boolean>;
  /** Functions found the first time the keypad was read. */
  orig: Record<string, Action>;
};

const STORAGE = 'macropad.v1';
export const blank = (): Config => ({
  v: 1,
  grid: 3,
  num: 'col',
  keys: {},
  leds: {},
  sent: {},
  orig: {},
});

/** Reads saved settings or a backup file. Throws with a message for the user. */
export function parseConfig(raw: string): Config {
  const o = JSON.parse(raw);
  const c = blank();
  if (o?.v !== 1) throw new Error('Arquivo não reconhecido.');
  c.grid = o.grid === 4 ? 4 : 3;
  c.num = o.num === 'lin' ? 'lin' : 'col';
  for (const part of ['keys', 'orig'] as const)
    for (const [id, a] of Object.entries(o[part] ?? {}))
      if (/^[1-3]:([1-9]|1[0-2]|1[6-9]|2[01])$/.test(id)) c[part][id] = P.check(a);
  for (const [layer, value] of Object.entries(o.leds ?? {})) {
    if (!/^[1-3]$/.test(layer)) continue;
    const l = value as Partial<Light> | null;
    // Older copies stored the colour's name and had a single rainbow.
    const color = P.COLORS[l?.color ?? ''] ?? l?.color;
    const mode = l?.mode === 'Arco-íris' ? 'Arco-íris diagonal' : l?.mode;
    c.leds[layer] = P.checkLed({ mode, color, keys: l?.keys ?? {} });
  }
  for (const id of Object.keys(o.sent ?? {}))
    if (c.keys[id] || c.leds[id.slice(1)]) c.sent[id] = true;
  return c;
}

export function readSaved(): Config {
  try {
    const raw = localStorage.getItem(STORAGE);
    return raw ? parseConfig(raw) : blank();
  } catch {
    return blank();
  }
}
export function save(cfg: Config) {
  try {
    localStorage.setItem(STORAGE, JSON.stringify(cfg));
    return true;
  } catch {
    return false;
  }
}

export type Pending = Item & { id: string };
export const allItems = (cfg: Config): Pending[] => [
  ...Object.entries(cfg.keys).map(([id, a]) => ({ id, layer: +id[0], slot: +id.slice(2), a })),
  ...Object.entries(cfg.leds).map(([n, led]) => ({ id: `L${n}`, layer: +n, led })),
];

/** Is this item on the keypad? `undefined` when the keypad did not say. */
export function isStored(item: Pending, pad: Pad): boolean | undefined {
  if ('led' in item) {
    const light = pad.lights[item.layer];
    return light && P.sameLed(item.led, light);
  }
  return P.same(P.bind(item.layer, item.slot, item.a), pad.stored[item.id]?.raw);
}

/** Marks what is already on the keypad and keeps its original functions on the first read. */
export function sync(cfg: Config, pad: Pad): Config {
  const sent = { ...cfg.sent };
  for (const item of allItems(cfg)) {
    const stored = isStored(item, pad);
    if (stored) sent[item.id] = true;
    else if (stored === false) delete sent[item.id];
  }
  const found = Object.entries(pad.stored).flatMap(([id, { a }]) =>
    a && (a.t !== 'k' || a.s.length) ? [[id, a] as const] : [],
  );
  const orig = Object.keys(cfg.orig).length ? cfg.orig : Object.fromEntries(found);
  return { ...cfg, sent, orig };
}

/** Where a key sits on screen. */
export function place({ grid, num }: Pick<Config, 'grid' | 'num'>, slot: number) {
  const i = P.order(grid, num).indexOf(slot);
  return { col: i % grid, row: Math.floor(i / grid), rows: 12 / grid };
}
