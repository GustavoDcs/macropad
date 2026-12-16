import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { place } from './config';
import type { Config, Pad } from './config';
import { fullText, keyText, slotName } from './labels';
import type { KeyLabels } from './labels';
import * as P from './protocol';
import type { Light } from './protocol';

type Press = { slot: number; count: number } | null;
type Spot = ReturnType<typeof place>;

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The light under a key, moving the way the keypad moves it. */
function Glow({ light, slot, spot, press, from }: GlowProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const mode = light?.mode ?? 'Desligado';
  const rainbow = P.isRainbow(mode);
  const across = mode.endsWith('lateral');
  const { col, row, rows } = spot;
  const cols = 12 / rows;
  const phase = across ? col / cols : (col + row) / (cols + rows - 1);

  useEffect(() => {
    const glow = ref.current;
    if (!rainbow || !glow?.animate) return;
    const frames = [...P.PREVIEW, P.PREVIEW[0]].map((c) => ({ backgroundColor: c, color: c }));
    const wave = glow.animate(frames, { duration: 4000, iterations: Infinity });
    if (still()) {
      wave.pause();
      wave.currentTime = phase * 4000;
      // One clock for all keys, so the wave does not break when a key redraws.
    } else wave.startTime = (phase - 1) * 4000;
    return () => wave.cancel();
  }, [rainbow, phase]);

  useEffect(() => {
    const glow = ref.current;
    if (!press || !from || !glow?.animate) return;
    const steps = Math.abs(from.col - col) + Math.abs(from.row - row);
    if (mode === 'Ao tocar' ? steps > 0 : mode !== 'Onda') return;
    const flash = glow.animate([{ opacity: 1 }, { opacity: 0.15 }], {
      duration: 700,
      delay: steps * 90,
      easing: 'ease-out',
    });
    return () => flash.cancel();
    // A new press restarts the flash; moving keys around does not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [press]);

  const color = light && !rainbow ? P.keyColor(light, slot) : undefined;
  return (
    <span
      ref={ref}
      className="mp-glow"
      data-mode={rainbow ? 'Fixo' : mode}
      style={{ backgroundColor: color, color }}
    />
  );
}
type GlowProps = { light?: Light; slot: number; spot: Spot; press: Press; from: Spot | null };

type Props = {
  cfg: Config;
  pad: Pad | null;
  labels: KeyLabels;
  layer: number;
  onLayer: (layer: number) => void;
  /** The slot being edited, or null while the light is being edited. */
  selected: number | null;
  onSlot: (slot: number) => void;
  light?: Light;
};

/** The keypad as it sits on the desk: two knobs on top, twelve keys below. */
export function Keypad({ cfg, pad, labels, layer, onLayer, selected, onSlot, light }: Props) {
  const [press, setPress] = useState<Press>(null);

  const key = (slot: number) => {
    const id = `${layer}:${slot}`;
    const mine = cfg.keys[id];
    const stored = pad?.stored[id];
    const action = mine ?? stored?.a;
    const state = mine ? (cfg.sent[id] ? 'sent' : 'new') : 'old';
    const full = action ? fullText(action, labels) : stored ? 'outra função' : 'sem alteração';
    return {
      props: {
        type: 'button' as const,
        'data-state': state,
        'aria-pressed': slot === selected,
        'aria-label': `${slotName(slot)}: ${full}${state === 'new' ? ', falta enviar' : ''}`,
        title: full,
        onClick: () => {
          if (slot <= 12) setPress((p) => ({ slot, count: (p?.count ?? 0) + 1 }));
          onSlot(slot);
        },
      },
      text: action ? keyText(action, labels) : stored ? 'Outra' : '',
    };
  };

  const knob = (first: number) => {
    const [left, push, right] = [first, first + 1, first + 2].map(key);
    return (
      <div className="mp-knob" key={first}>
        <button {...left.props} className="mp-turn">
          <span aria-hidden="true">↺</span>
          <span className="mp-text">{left.text}</span>
        </button>
        <button {...push.props} className="mp-dial">
          <span className="mp-text">{push.text}</span>
        </button>
        <button {...right.props} className="mp-turn">
          <span aria-hidden="true">↻</span>
          <span className="mp-text">{right.text}</span>
        </button>
      </div>
    );
  };

  const from = press && place(cfg, press.slot);
  return (
    <section className="mp-pad" aria-label="Teclado">
      <header className="mp-pad-top">
        <span className="mp-status" data-on={!!pad}>
          {pad ? 'Conectado' : 'Desconectado'}
        </span>
        <div className="mp-layers" role="group" aria-label="Camada">
          <span aria-hidden="true">Camada</span>
          {[1, 2, 3].map((n) => (
            <button
              key={n}
              type="button"
              aria-label={`Camada ${n}`}
              aria-pressed={n === layer}
              onClick={() => onLayer(n)}
            >
              {n}
            </button>
          ))}
        </div>
      </header>
      <div className="mp-knobs">{[16, 19].map(knob)}</div>
      <div className="mp-keys" style={{ '--mp-cols': cfg.grid } as CSSProperties}>
        {P.order(cfg.grid, cfg.num).map((slot) => {
          const { props, text } = key(slot);
          return (
            <button key={slot} {...props} className="mp-key">
              <Glow light={light} slot={slot} spot={place(cfg, slot)} press={press} from={from} />
              <span className="mp-cap">
                <span className="mp-text">{text}</span>
                <small>{slot}</small>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
