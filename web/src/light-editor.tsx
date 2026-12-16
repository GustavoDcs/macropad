import { place } from './config';
import type { Config } from './config';
import * as P from './protocol';
import type { Light } from './protocol';

const HINTS: Record<string, string> = {
  Desligado: 'A luz desta camada fica apagada.',
  Fixo: 'A luz fica acesa o tempo todo.',
  'Ao tocar': 'A tecla acende quando você aperta e apaga aos poucos.',
  Onda: 'Cada toque espalha uma onda de luz.',
  'Arco-íris diagonal': 'As cores correm em diagonal. O teclado escolhe as cores.',
  'Arco-íris lateral': 'As cores correm de um lado ao outro. O teclado escolhe as cores.',
};

type Props = {
  cfg: Config;
  light?: Light;
  onChange: (part: Partial<Light>) => void;
  /** The colour to paint single keys with, or null to colour the whole layer. */
  brush: string | null;
  onBrush: (color: string | null) => void;
};

export function LightEditor({ cfg, light, onChange, brush, onBrush }: Props) {
  const uniform = light && !Object.keys(light.keys).length ? light.color : undefined;
  const color = brush ?? uniform;
  const pick = (c: string) => (brush ? onBrush(c) : onChange({ color: c, keys: {} }));
  const paint = (stops: string[]) => {
    const keys = P.order(cfg.grid, cfg.num).map((slot) => {
      const { col, row, rows } = place(cfg, slot);
      return [slot, P.blend(stops, (col + row) / (cfg.grid + rows - 2))];
    });
    onChange({ keys: Object.fromEntries(keys) });
  };
  const ownColors = !light || (light.mode !== 'Desligado' && !P.isRainbow(light.mode));

  return (
    <>
      <div className="mp-modes" role="group" aria-label="Modo da luz">
        {Object.keys(P.LEDS).map((mode) => (
          <button
            key={mode}
            type="button"
            aria-pressed={light?.mode === mode}
            onClick={() => onChange({ mode })}
          >
            <span className="mp-dots" data-mode={P.LEDS[mode]} aria-hidden="true">
              {[0, 1, 2, 3, 4].map((i) => (
                <i key={i} />
              ))}
            </span>
            {mode}
          </button>
        ))}
      </div>
      <p className="mp-note">{light ? HINTS[light.mode] : 'Escolha um modo ou uma cor.'}</p>

      {ownColors && (
        <>
          <div className="mp-tabs" role="group" aria-label="Onde aplicar a cor">
            <button type="button" aria-pressed={!brush} onClick={() => onBrush(null)}>
              Todas as teclas
            </button>
            <button
              type="button"
              aria-pressed={!!brush}
              onClick={() => onBrush(brush ?? uniform ?? P.COLORS.Branco)}
            >
              Uma por uma
            </button>
          </div>
          {brush && <p className="mp-note">Escolha a cor e clique nas teclas.</p>}
          <div className="mp-row">
            {Object.entries(P.COLORS).map(([name, c]) => (
              <button
                key={name}
                type="button"
                className="mp-swatch"
                aria-label={name}
                title={name}
                aria-pressed={c === color}
                style={{ background: c }}
                onClick={() => pick(c)}
              />
            ))}
            <label className="mp-custom">
              <input
                type="color"
                value={color ?? P.COLORS.Branco}
                onChange={(e) => pick(e.target.value)}
              />
              Outra cor
            </label>
          </div>
          <div className="mp-row" role="group" aria-label="Degradês">
            <span className="mp-note">Degradês</span>
            {Object.entries(P.GRADIENTS).map(([name, stops]) => (
              <button
                key={name}
                type="button"
                className="mp-swatch mp-wide"
                aria-label={name}
                title={name}
                style={{ backgroundImage: `linear-gradient(90deg, ${stops.join(', ')})` }}
                onClick={() => paint(stops)}
              />
            ))}
          </div>
        </>
      )}
    </>
  );
}
