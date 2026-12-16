// Names of keys and functions as shown on screen.
import { useEffect, useState } from 'react';
import { KEYS, letterCase } from './protocol';
import type { Action, Step } from './protocol';

export type KeyLabels = Record<string, string>;
const US_LABELS: KeyLabels = Object.fromEntries(
  Object.entries(KEYS).map(([code, [, label]]) => [code, label]),
);

type Keyboard = { getLayoutMap?(): Promise<Map<string, string>> };

/** Punctuation follows the keyboard layout in use, when the browser tells it. */
export function useKeyLabels() {
  const [labels, setLabels] = useState(US_LABELS);
  useEffect(() => {
    let alive = true;
    const { keyboard } = navigator as Navigator & { keyboard?: Keyboard };
    keyboard
      ?.getLayoutMap?.()
      .then((layout) => {
        const typed = Object.keys(KEYS).flatMap((code) => {
          const label = /^(Key|Digit)/.test(code) ? undefined : layout.get(code);
          return label ? [[code, label.toUpperCase()]] : [];
        });
        if (alive) setLabels({ ...US_LABELS, ...Object.fromEntries(typed) });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return labels;
}

/** The parts of a shortcut, such as ["Ctrl", "Alt", "F"]. */
export function stepParts(step: Step, labels: KeyLabels) {
  if (!step.k) return step.m;
  const label = labels[step.k];
  return [...step.m, letterCase(step) === 'minúscula' ? label.toLowerCase() : label];
}
export function stepText(step: Step, labels: KeyLabels) {
  const parts = stepParts(step, labels);
  return letterCase(step) === 'maiúscula' ? parts[1] : parts.join(' + ');
}

const SHORT: Record<string, string> = {
  'Tocar / pausar': 'Play',
  Próxima: 'Próx.',
  Anterior: 'Ant.',
  'Volume +': 'Vol +',
  'Volume −': 'Vol −',
  'Clique esquerdo': 'Clique esq.',
  'Clique direito': 'Clique dir.',
  'Clique do meio': 'Clique meio',
  'Rolar para cima': 'Rola ↑',
  'Rolar para baixo': 'Rola ↓',
};
/** Short text, to fit on a key. */
export function keyText(a: Action, labels: KeyLabels) {
  if (a.t !== 'k') return SHORT[a.v] ?? a.v;
  if (!a.s.length) return 'Vazia';
  return a.s.length === 1 ? stepText(a.s[0], labels) : `${a.s.length} atalhos`;
}
export function fullText(a: Action, labels: KeyLabels) {
  if (a.t === 'md') return a.v;
  if (a.t === 'ms') return a.m ? `${a.m} + ${a.v}` : a.v;
  return a.s.map((s) => stepText(s, labels)).join(', ') || 'Vazia';
}

const TURNS = ['girar à esquerda', 'apertar', 'girar à direita'];
export const slotName = (s: number) =>
  s <= 12 ? `Tecla ${s}` : `Knob ${s < 19 ? 'esquerdo' : 'direito'}, ${TURNS[(s - 16) % 3]}`;
