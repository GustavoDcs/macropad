import { useEffect, useState } from 'react';
import { stepParts } from './labels';
import type { KeyLabels } from './labels';
import * as P from './protocol';
import type { Action, Keys, Step } from './protocol';

const codes = Object.keys(P.KEYS);
const letters = codes.filter(P.isLetter);
const others = codes.filter((c) => !P.isLetter(c));

type Props = {
  action?: Action;
  labels: KeyLabels;
  /** Returns false when the shortcut was refused. */
  onChange: (action: Keys) => boolean;
  onError: (text: string) => void;
};

/** A list of shortcuts, typed on the real keyboard or put together by hand. */
export function ShortcutEditor({ action, labels, onChange, onError }: Props) {
  const { s: steps, d: delay } = action?.t === 'k' ? action : { s: [] as Step[], d: 0 };
  const [recording, setRecording] = useState(false);
  const [mods, setMods] = useState<string[]>([]);
  // "^KeyA" is the upper case A.
  const [choice, setChoice] = useState('');
  const put = (s: Step[]) => onChange({ t: 'k', s, d: delay });

  // Keys are read only while the button is on and this page has the focus.
  useEffect(() => {
    if (!recording) return;
    const onKeydown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat || /^(Control|Shift|Alt|Meta)(Left|Right)$/.test(e.code)) return;
      if (!P.KEYS[e.code]) return onError('Essa tecla não pode ser gravada.');
      const altGr = e.getModifierState('AltGraph');
      const held: Record<string, boolean> = {
        Ctrl: e.ctrlKey && !altGr,
        Shift: e.shiftKey,
        Alt: e.altKey && !altGr,
        Win: e.metaKey,
        AltGr: altGr,
      };
      const m = P.MOD_NAMES.filter((x) => held[x]);
      onChange({ t: 'k', s: [...steps, P.fromTyping(m, e.code, e.key)], d: delay });
    };
    const onKeyup = (e: KeyboardEvent) => e.preventDefault();
    const stop = () => setRecording(false);
    window.addEventListener('keydown', onKeydown, true);
    window.addEventListener('keyup', onKeyup, true);
    window.addEventListener('blur', stop);
    return () => {
      window.removeEventListener('keydown', onKeydown, true);
      window.removeEventListener('keyup', onKeyup, true);
      window.removeEventListener('blur', stop);
    };
  }, [recording, steps, delay, onChange, onError]);

  const add = () => {
    if (!choice && !mods.length) return onError('Escolha uma tecla.');
    const upper = choice.startsWith('^');
    const m = P.MOD_NAMES.filter((x) => mods.includes(x) || (upper && x === 'Shift'));
    if (!put([...steps, { m, k: choice.replace('^', '') || null }])) return;
    setMods([]);
    setChoice('');
  };

  return (
    <>
      {steps.length > 0 && (
        <ol className="mp-steps">
          {steps.map((step, i) => (
            // The order is the identity: the same shortcut can show up twice.
            <li key={i}>
              {stepParts(step, labels).map((part) => (
                <kbd key={part}>{part}</kbd>
              ))}
              <span className="mp-note">{P.letterCase(step)}</span>
              {i > 0 && (
                <button
                  type="button"
                  className="mp-icon"
                  aria-label={`Mover o atalho ${i + 1} para cima`}
                  onClick={() =>
                    put([...steps.slice(0, i - 1), step, steps[i - 1], ...steps.slice(i + 1)])
                  }
                >
                  ↑
                </button>
              )}
              <button
                type="button"
                className="mp-icon"
                aria-label={`Remover o atalho ${i + 1}`}
                onClick={() => put(steps.filter((_, j) => j !== i))}
              >
                ✕
              </button>
            </li>
          ))}
        </ol>
      )}

      <button
        type="button"
        className="mp-record"
        aria-pressed={recording}
        onClick={() => setRecording(!recording)}
      >
        {recording ? 'Aperte os atalhos. Clique aqui para parar.' : 'Gravar pelo teclado'}
      </button>

      <fieldset className="mp-build">
        <legend>Ou monte aqui</legend>
        <div className="mp-row">
          {P.MOD_NAMES.map((m) => (
            <button
              key={m}
              type="button"
              className="mp-chip"
              aria-pressed={mods.includes(m)}
              onClick={() => setMods(mods.includes(m) ? mods.filter((x) => x !== m) : [...mods, m])}
            >
              {m}
            </button>
          ))}
        </div>
        <div className="mp-row">
          <select aria-label="Tecla" value={choice} onChange={(e) => setChoice(e.target.value)}>
            <option value="">Escolha a tecla</option>
            <optgroup label="Minúsculas">
              {letters.map((c) => (
                <option key={c} value={c}>
                  {labels[c].toLowerCase()}
                </option>
              ))}
            </optgroup>
            <optgroup label="Maiúsculas (com Shift)">
              {letters.map((c) => (
                <option key={c} value={`^${c}`}>
                  {labels[c]}
                </option>
              ))}
            </optgroup>
            <optgroup label="Outras teclas">
              {others.map((c) => (
                <option key={c} value={c}>
                  {labels[c]}
                </option>
              ))}
            </optgroup>
          </select>
          <button type="button" className="mp-chip" onClick={add}>
            Adicionar
          </button>
        </div>
      </fieldset>

      {steps.length > 0 && (
        <div className="mp-row mp-between">
          {steps.length > 1 && (
            <label className="mp-delay">
              Pausa entre atalhos (ms)
              <input
                // Redraws with the saved value when the typed one is refused.
                key={`${delay}/${steps.length}`}
                type="number"
                min={0}
                max={6000}
                step={10}
                defaultValue={delay}
                onBlur={(e) => {
                  const value = Number(e.target.value);
                  if (value === delay) return;
                  if (!onChange({ t: 'k', s: steps, d: value })) e.target.value = String(delay);
                }}
              />
            </label>
          )}
          <span className="mp-note">
            {P.used(steps)} de {P.MAX} posições usadas
          </span>
        </div>
      )}
    </>
  );
}
