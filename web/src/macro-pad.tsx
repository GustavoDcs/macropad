import { useCallback, useRef, useState } from 'react';
import type { HTMLAttributes } from 'react';
import { getHid } from './device';
import { Keypad } from './keypad';
import { slotName, keyText, useKeyLabels } from './labels';
import { LightEditor } from './light-editor';
import * as P from './protocol';
import type { Action } from './protocol';
import { ShortcutEditor } from './shortcut-editor';
import { ONLY_CHROMIUM, useMacroPad } from './use-macropad';

const TYPES: [Action['t'], string][] = [
  ['k', 'Atalho'],
  ['md', 'Mídia'],
  ['ms', 'Mouse'],
];

/** Configures the 514C:8850 keypad. Colours and fonts come from the `--mp-*` variables. */
export function MacroPad({ className = '', ...props }: HTMLAttributes<HTMLDivElement>) {
  const app = useMacroPad();
  const { cfg, pad, busy, say, setKey } = app;
  const labels = useKeyLabels();
  const file = useRef<HTMLInputElement>(null);
  const [view, setView] = useState<'key' | 'light'>('key');
  const [layer, setLayer] = useState(1);
  const [slot, setSlot] = useState(() => P.order(cfg.grid, cfg.num)[0]);
  const [type, setType] = useState<Action['t'] | null>(null);
  const [brush, setBrush] = useState<string | null>(null);

  const id = `${layer}:${slot}`;
  const action = cfg.keys[id];
  const stored = pad?.stored[id];
  const original = cfg.orig[id];
  const light = cfg.leds[layer] ?? pad?.lights[layer];
  const shownType = type ?? action?.t ?? 'k';
  const unsent =
    Object.keys(cfg.keys).filter((k) => !cfg.sent[k]).length +
    Object.keys(cfg.leds).filter((n) => !cfg.sent[`L${n}`]).length;
  const any = Object.keys(cfg.keys).length + Object.keys(cfg.leds).length > 0;

  // Stable, so recording does not restart on every redraw.
  const onShortcut = useCallback((a: Action) => setKey(id, a), [id, setKey]);
  const onError = useCallback((text: string) => say({ text, bad: true }), [say]);

  const go = (next: { layer?: number; slot?: number }) => {
    if (next.layer) setLayer(next.layer);
    if (next.slot) setSlot(next.slot);
    setType(null);
    say(null);
  };
  const onSlot = (s: number) => {
    if (view === 'key' || s > 12) {
      setView('key');
      go({ slot: s });
    } else if (brush) app.setLight(layer, { keys: { ...light?.keys, [s]: brush } });
  };

  const isLight = view === 'light';
  const sent = isLight ? cfg.sent[`L${layer}`] : cfg.sent[id];
  const changed = isLight ? !!cfg.leds[layer] : !!action;
  const state = changed
    ? sent
      ? 'Gravado no teclado'
      : 'Falta enviar'
    : isLight
      ? pad?.lights[layer] && 'Como está no teclado'
      : stored && `No teclado: ${stored.a ? keyText(stored.a, labels) : 'outra função'}`;

  return (
    <div className={`mp ${className}`} {...props}>
      <div className="mp-grid">
        <Keypad
          cfg={cfg}
          pad={pad}
          labels={labels}
          layer={layer}
          onLayer={(n) => go({ layer: n })}
          selected={isLight ? null : slot}
          onSlot={onSlot}
          light={light}
        />

        <section className="mp-panel" aria-label="Configuração">
          <div className="mp-tabs mp-main-tabs" role="group" aria-label="O que configurar">
            <button type="button" aria-pressed={!isLight} onClick={() => setView('key')}>
              Teclas
            </button>
            <button type="button" aria-pressed={isLight} onClick={() => setView('light')}>
              Luz
            </button>
          </div>

          <div className="mp-title">
            <h2>{isLight ? `Luz da camada ${layer}` : slotName(slot)}</h2>
            {state && (
              <span className="mp-note" data-new={changed && !sent}>
                {state}
              </span>
            )}
          </div>

          <div className="mp-editor">
            {isLight ? (
              <LightEditor
                cfg={cfg}
                light={light}
                onChange={(part) => app.setLight(layer, part)}
                brush={brush}
                onBrush={setBrush}
              />
            ) : (
              <>
                <div className="mp-row" role="group" aria-label="Tipo de função">
                  {TYPES.map(([t, name]) => (
                    <button
                      key={t}
                      type="button"
                      className="mp-chip"
                      aria-pressed={t === shownType}
                      onClick={() => setType(t)}
                    >
                      {name}
                    </button>
                  ))}
                </div>
                {shownType === 'k' && (
                  <ShortcutEditor
                    key={id}
                    action={action}
                    labels={labels}
                    onChange={onShortcut}
                    onError={onError}
                  />
                )}
                {shownType === 'md' && (
                  <Choices
                    label="Função de mídia"
                    names={Object.keys(P.MEDIA)}
                    value={action?.t === 'md' ? action.v : undefined}
                    onPick={(v) => setKey(id, { t: 'md', v })}
                  />
                )}
                {shownType === 'ms' && (
                  <>
                    <Choices
                      label="Função do mouse"
                      names={Object.keys(P.MOUSE)}
                      value={action?.t === 'ms' ? action.v : undefined}
                      onPick={(v) =>
                        setKey(id, { t: 'ms', v, m: action?.t === 'ms' ? action.m : '' })
                      }
                    />
                    {action?.t === 'ms' && (
                      <>
                        <p className="mp-note">Segurando junto</p>
                        <Choices
                          label="Segurando junto"
                          names={['Nada', 'Ctrl', 'Shift', 'Alt']}
                          value={action.m || 'Nada'}
                          onPick={(m) => setKey(id, { ...action, m: m === 'Nada' ? '' : m })}
                        />
                      </>
                    )}
                  </>
                )}
                <div className="mp-row">
                  <button
                    type="button"
                    className="mp-link"
                    onClick={() => {
                      setType(null);
                      setKey(id, { t: 'k', s: [], d: 0 });
                    }}
                  >
                    Deixar sem função
                  </button>
                  {action && original && JSON.stringify(action) !== JSON.stringify(original) && (
                    <button
                      type="button"
                      className="mp-link"
                      onClick={() => {
                        setType(null);
                        setKey(id, original);
                      }}
                    >
                      Voltar ao original ({keyText(original, labels)})
                    </button>
                  )}
                </div>
              </>
            )}
          </div>

          <div className="mp-send">
            {pad || !any ? null : (
              <p className="mp-note">O envio pede para escolher o teclado na lista.</p>
            )}
            {pad || any ? (
              <button type="button" disabled={busy} onClick={app.send}>
                {busy
                  ? 'Aguarde…'
                  : unsent
                    ? `Enviar ao teclado (${unsent})`
                    : any
                      ? 'Enviar tudo de novo'
                      : 'Enviar ao teclado'}
              </button>
            ) : (
              <button type="button" disabled={busy} onClick={app.connect}>
                {busy ? 'Aguarde…' : 'Conectar o teclado'}
              </button>
            )}
            <p role="status" data-bad={app.message ? !!app.message.bad : !getHid()}>
              {app.message?.text ?? (getHid() ? '' : ONLY_CHROMIUM)}
            </p>
          </div>

          <details>
            <summary>Posição das teclas e cópia</summary>
            <div className="mp-fields">
              <label>
                Teclado
                <select
                  value={cfg.grid}
                  onChange={(e) => app.setView({ grid: Number(e.target.value) })}
                >
                  <option value={3}>Em pé (3 × 4)</option>
                  <option value={4}>Deitado (4 × 3)</option>
                </select>
              </label>
              <label>
                Numeração
                <select value={cfg.num} onChange={(e) => app.setView({ num: e.target.value })}>
                  <option value="col">De baixo para cima</option>
                  <option value="lin">Por linha</option>
                </select>
              </label>
              <div className="mp-row">
                <button type="button" className="mp-chip" onClick={app.exportFile}>
                  Salvar cópia
                </button>
                <button type="button" className="mp-chip" onClick={() => file.current?.click()}>
                  Abrir cópia
                </button>
                <input
                  ref={file}
                  type="file"
                  accept=".json"
                  aria-label="Arquivo da cópia"
                  hidden
                  onChange={(e) => {
                    const picked = e.target.files?.[0];
                    e.target.value = '';
                    if (picked) void app.importFile(picked);
                  }}
                />
              </div>
            </div>
          </details>
          <details>
            <summary>Cabo, sem fio e bateria</summary>
            <ul>
              <li>
                Configure sempre pelo cabo USB. Receptor e Bluetooth servem só para usar o teclado.
              </li>
              <li>Os atalhos ficam na memória do teclado e continuam valendo sem fio.</li>
              <li>Sem fio, a luz costuma ficar desligada para poupar bateria.</li>
              <li>O teclado não informa a carga ao computador, por isso ela não aparece aqui.</li>
            </ul>
          </details>
        </section>
      </div>
    </div>
  );
}

type ChoicesProps = {
  label: string;
  names: string[];
  value?: string;
  onPick: (name: string) => void;
};
function Choices({ label, names, value, onPick }: ChoicesProps) {
  return (
    <div className="mp-row" role="group" aria-label={label}>
      {names.map((name) => (
        <button
          key={name}
          type="button"
          className="mp-chip"
          aria-pressed={name === value}
          onClick={() => onPick(name)}
        >
          {name}
        </button>
      ))}
    </div>
  );
}
