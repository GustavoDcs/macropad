import { expect, test } from 'vitest';
import * as P from '../src/protocol';
import type { Action, Keys, Step } from '../src/protocol';

const hex = (p: Uint8Array) =>
  Array.from(p, (b) => b.toString(16).padStart(2, '0'))
    .join('')
    .replace(/(00)+$/, '')
    .toUpperCase();
const k = (s: Step[], d = 0): Keys => ({ t: 'k', s, d });
const one = (slot: number, a: Action, layer = 1) => P.plan([{ layer, slot, a }]);
const rec = (s: string) => {
  const r = new Uint8Array(64);
  r.set(s.split(' ').map((b) => parseInt(b, 16)));
  return r;
};
const TAIL = ['AAAA', 'FDFEFF', 'AAAA'];

test('published example: Ctrl+Alt+Shift+S on key 1', () => {
  const r = one(1, k([{ m: ['Ctrl', 'Alt', 'Shift'], k: 'KeyS' }]));
  expect(r.map(hex)).toEqual([
    'FD010101' + '0004' + '0000F1' + '0000F3' + '0000F2' + '000016',
    ...TAIL,
  ]);
  expect(r.every((p) => p.length === 64)).toBe(true);
});
test('Ctrl+Alt+F', () => {
  expect(hex(one(3, k([{ m: ['Ctrl', 'Alt'], k: 'KeyF' }]))[0])).toBe(
    'FD0301010003' + '0000F1' + '0000F3' + '000009',
  );
});
test('sequence with a 300 ms pause on each key', () => {
  expect(
    hex(
      one(
        2,
        k(
          [
            { m: ['Ctrl'], k: 'KeyC' },
            { m: ['Alt'], k: 'Tab' },
          ],
          300,
        ),
        2,
      )[0],
    ),
  ).toBe('FD0202010004' + '0000F1' + '012C06' + '0000F3' + '012C2B');
});
test('media, mouse and empty key', () => {
  expect(hex(one(18, { t: 'md', v: 'Volume +' })[0])).toBe('FD120102' + '0001' + '0000E9');
  const click = one(1, { t: 'ms', v: 'Clique direito', m: 'Ctrl' })[0],
    wheel = one(1, { t: 'ms', v: 'Rolar para baixo', m: '' })[0];
  expect([...click.slice(0, 12)]).toEqual([0xfd, 1, 1, 3, 1, 4, 0, 0, 0xf1, 0, 0, 2]);
  expect(wheel[20]).toBe(0xff);
  expect([...one(1, k([]))[0].slice(0, 9)]).toEqual([0xfd, 1, 1, 1, 0, 1, 0, 0, 0]);
});
test('light counts layers from 0 and identifies first', () => {
  const r = P.plan([{ layer: 2, led: { mode: 'Fixo', color: P.light(0, 0, 255), keys: {} } }]);
  expect(hex(r[0])).toBe('FBFBFB');
  expect([...r[1].slice(0, 7)]).toEqual([0xfe, 0xb0, 1, 1, 0, 0, 255]);
  expect(r[1][4 + 17 * 3 - 1]).toBe(255);
  expect(r[1][4 + 17 * 3]).toBe(0);
});
test('light: any RGB colour on each key', () => {
  const r = P.plan([
    {
      layer: 1,
      led: {
        mode: 'Onda',
        color: P.light(1, 2, 3),
        keys: { 1: P.light(255, 128, 64), 12: P.light(10, 11, 12) },
      },
    },
  ])[1];
  expect([...r.slice(0, 10)]).toEqual([0xfe, 0xb0, 0, 3, 255, 128, 64, 1, 2, 3]);
  expect([...r.slice(4 + 33, 4 + 39)]).toEqual([10, 11, 12, 1, 2, 3]);
  for (const bad of [
    { mode: 'X', color: P.light(0, 0, 0), keys: {} },
    { mode: 'Fixo', color: 'red', keys: {} },
    { mode: 'Fixo', color: P.light(0, 0, 0), keys: { 13: P.light(0, 0, 0) } },
  ])
    expect(() => P.checkLed(bad)).toThrow(/Luz/);
});
// Read from the real keypad. Key 4 had been written in the FE format by mistake and went mute.
const FACTORY = rec('fa 05 01 01 01 01 00 00 08'),
  MUTE = rec('fa 04 01 01 00 00 00 00 00 01 00 04'),
  KNOB = rec('fa 10 01 01 01 01 00 00 13');
test('real keypad: reads factory key and knob, and the mute key as empty', () => {
  expect(P.parse(FACTORY).a).toEqual(k([{ m: [], k: 'KeyE' }]));
  expect(P.parse(KNOB).a).toEqual(k([{ m: [], k: 'KeyP' }]));
  expect(P.parse(MUTE).a).toEqual(k([]));
});
test('real keypad: verification rejects the mute key', () => {
  expect(P.same(P.bind(1, 4, k([{ m: [], k: 'KeyA' }])), MUTE)).toBe(false);
  expect(P.same(P.bind(1, 5, k([{ m: [], k: 'KeyE' }])), FACTORY)).toBe(true);
});
test('only accepts keypads that keep the count in byte 5', () => {
  expect(P.isNative([FACTORY, MUTE])).toBe(true);
  expect(P.isNative([rec('fa 01 01 01 00 00 00 00 00 01 00 04')])).toBe(false);
});
test('no key is written in the FE format', () => {
  for (const a of <Action[]>[
    k([{ m: ['Ctrl'], k: 'KeyC' }]),
    { t: 'md', v: 'Mudo' },
    { t: 'ms', v: 'Clique direito', m: '' },
  ])
    expect(one(1, a).every((p) => p[0] !== 0xfe)).toBe(true);
});
test('capture from the vendor program: Ctrl+Alt+Delete', () => {
  expect(hex(one(1, k([{ m: ['Ctrl', 'Alt'], k: 'Delete' }]))[0])).toBe(
    'FD0101010003' + '0000F1' + '0000F3' + '00004C',
  );
});
test('what is written reads back the same', () => {
  for (const a of <Action[]>[
    k(
      [
        { m: ['Ctrl', 'Alt'], k: 'KeyF' },
        { m: [], k: 'Enter' },
        { m: ['Win'], k: null },
      ],
      300,
    ),
    { t: 'md', v: 'Mudo' },
    { t: 'ms', v: 'Rolar para baixo', m: 'Ctrl' },
    { t: 'ms', v: 'Clique do meio', m: '' },
    k([]),
  ]) {
    const p = P.bind(2, 17, a),
      r = Uint8Array.from(p);
    r[0] = 0xfa;
    expect(P.parse(r).a).toEqual(a);
    expect(P.same(p, r)).toBe(true);
  }
});
test('limits: 18 positions, unknown key and modifier-only shortcut', () => {
  const c = { m: ['Ctrl', 'Alt'], k: 'KeyF' };
  expect(one(1, k(Array(6).fill(c)))[0][5]).toBe(18);
  expect(() => one(1, k(Array(7).fill(c)))).toThrow(/18 posições/);
  expect(() => one(13, k([c]))).toThrow(/inválida/);
  expect(() => one(1, k([{ m: ['Win'], k: null }, c]))).toThrow(/último/);
  expect(() => one(1, k([{ m: [], k: 'constructor' }]))).toThrow(/inválido/);
  expect(() =>
    P.plan([
      { layer: 1, slot: 1, a: k([c]) },
      { layer: 1, slot: 99, a: k([c]) },
    ]),
  ).toThrow();
});
test('never sends the firmware update command (EF)', () => {
  const all = Object.keys(P.KEYS).map((c) => ({ layer: 1, slot: 1, a: k([{ m: [], k: c }]) }));
  expect(P.plan(all).every((p) => [0xfa, 0xfb, 0xfd, 0xfe, 0xaa].includes(p[0]))).toBe(true);
});
test('key numbering', () => {
  expect([...P.order(3, 'col')]).toEqual([4, 8, 12, 3, 7, 11, 2, 6, 10, 1, 5, 9]);
  expect([...P.order(4, 'lin')]).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
});
test('upper and lower case: label, recording with Caps Lock and bytes', () => {
  const low = { m: [], k: 'KeyA' },
    up = { m: ['Shift'], k: 'KeyA' };
  expect(
    [
      low,
      up,
      { m: ['Ctrl'], k: 'KeyA' },
      { m: ['Shift'], k: 'Digit1' },
      { m: ['Win'], k: null },
    ].map(P.letterCase),
  ).toEqual(['minúscula', 'maiúscula', '', '', '']);
  expect(P.fromTyping([], 'KeyA', 'a')).toEqual(low);
  expect(P.fromTyping(['Shift'], 'KeyA', 'A')).toEqual(up);
  expect(P.fromTyping([], 'KeyA', 'A')).toEqual(up);
  expect(P.fromTyping(['Shift'], 'KeyA', 'a')).toEqual(low);
  expect(P.fromTyping(['Ctrl', 'Shift'], 'KeyA', 'A')).toEqual({ m: ['Ctrl', 'Shift'], k: 'KeyA' });
  expect(hex(one(1, k([low, up]))[0])).toBe('FD0101010003' + '000004' + '0000F2' + '000004');
});

// Read from the real keypad with FA B0: layer 2 (factory colours, off) and layer 3 (rainbow).
const LIGHT_2 = rec(
  'fa 00 ff 00 00 ff 80 30 ff ff 30 00 ff 00 00 ff ff 00 00 ff 80 00 80 8b 00 00 ff a5 00 ff ff 96 7d ff 00 00 8b 8b 00 00 8b',
);
const LIGHT_3 = rec(`fa 04${' ff 00 00'.repeat(16)}`);
test('real keypad: reads the light of a layer', () => {
  expect(hex(P.readLed(3))).toBe('FAB002');
  expect(P.parseLed(LIGHT_3)).toEqual({
    mode: 'Arco-íris diagonal',
    color: P.light(255, 0, 0),
    keys: {},
  });
  const l = P.parseLed(LIGHT_2)!;
  expect([l.mode, P.keyColor(l, 1), P.keyColor(l, 2), P.keyColor(l, 12)]).toEqual([
    'Desligado',
    P.light(255, 0, 0),
    P.light(255, 128, 48),
    P.light(0, 139, 139),
  ]);
  expect(P.parseLed(rec('fa 09 ff 00 00'))).toBe(null);
});
test('light: what is written reads back the same, in all six modes', () => {
  expect(Object.values(P.LEDS)).toEqual([0, 1, 2, 3, 4, 5]);
  for (const mode of Object.keys(P.LEDS)) {
    const led = {
      mode,
      color: P.light(1, 2, 3),
      keys: { 1: P.light(255, 128, 64), 12: P.light(10, 11, 12) },
    };
    const sent = P.plan([{ layer: 1, led }])[1];
    const reply = new Uint8Array(64);
    reply.set([0xfa, ...sent.slice(3, 3 + 1 + 48)]);
    const back = P.parseLed(reply)!;
    expect(P.sameLed(led, back)).toBe(true);
    expect(P.sameLed({ ...led, color: P.light(1, 2, 4) }, back)).toBe(false);
  }
});
test('gradients start and end on their own colours', () => {
  for (const stops of Object.values(P.GRADIENTS)) {
    expect(P.blend(stops, 0)).toBe(stops[0]);
    expect(P.blend(stops, 1)).toBe(stops.at(-1));
  }
  expect(P.blend([P.light(0, 0, 0), P.light(255, 0, 0), P.light(255, 255, 255)], 0.25)).toBe(
    P.light(128, 0, 0),
  );
});
