import { useCallback, useEffect, useRef, useState } from 'react';
import { allItems, isStored, parseConfig, readSaved, save, sync } from './config';
import type { Config, Pad } from './config';
import { choosePad, getHid, knownPad, readPad, writeAll } from './device';
import type { HidDevice } from './device';
import { slotName } from './labels';
import * as P from './protocol';
import type { Action, Light } from './protocol';

export type Message = { text: string; bad?: boolean } | null;
const messageOf = (e: unknown) => (e instanceof Error ? e.message : '');
const without = <T>(o: Record<string, T>, id: string) =>
  Object.fromEntries(Object.entries(o).filter(([k]) => k !== id));

export const ONLY_CHROMIUM =
  'Para falar com o teclado, abra esta página no Edge ou no Chrome, no computador.';

/** Settings, connection and writing. The screen only calls what this returns. */
export function useMacroPad() {
  const [cfg, setCfg] = useState(readSaved);
  const [pad, setPad] = useState<Pad | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const device = useRef<HidDevice | null>(null);
  const opening = useRef(false);
  // Reading and writing take seconds: they need the settings as they are now, not at the start.
  const latest = useRef(cfg);

  const change = useCallback((next: Config, text: Message = null) => {
    latest.current = next;
    setCfg(next);
    setMessage(
      save(next) ? text : { text: 'O navegador não deixou salvar. Use "Salvar cópia".', bad: true },
    );
  }, []);

  const open = useCallback(
    async (d: HidDevice) => {
      if (opening.current) return;
      opening.current = true;
      setBusy(true);
      setMessage({ text: 'Lendo o teclado…' });
      try {
        if (!d.opened) await d.open();
        const found = await readPad(d);
        device.current = d;
        setPad(found);
        change(sync(latest.current, found), { text: 'Teclado lido.' });
      } catch (e) {
        device.current = null;
        setPad(null);
        await d.close().catch(() => {});
        setMessage({ text: messageOf(e) || 'Não foi possível abrir o teclado.', bad: true });
      }
      opening.current = false;
      setBusy(false);
    },
    [change],
  );

  useEffect(() => {
    const hid = getHid();
    if (!hid) return;
    const onDisconnect = (e: Event) => {
      if (!device.current || (e as Event & { device: HidDevice }).device !== device.current) return;
      device.current = null;
      setPad(null);
      setMessage({ text: 'Teclado desconectado.', bad: true });
    };
    hid.addEventListener('disconnect', onDisconnect);
    knownPad(hid)
      .then((d) => d && open(d))
      .catch(() => {});
    return () => hid.removeEventListener('disconnect', onDisconnect);
  }, [open]);

  const connect = async () => {
    const hid = getHid();
    if (!hid) return setMessage({ text: ONLY_CHROMIUM, bad: true });
    try {
      const d = await choosePad(hid);
      if (d) await open(d);
      else
        setMessage({
          text: 'Nenhum teclado escolhido. Se ele não apareceu na lista, ligue o cabo USB: sem fio não dá para configurar.',
        });
    } catch (e) {
      setMessage({ text: messageOf(e), bad: true });
    }
  };

  const send = async () => {
    if (busy) return;
    if (!device.current) await connect();
    const d = device.current;
    if (!d) return;
    const all = allItems(latest.current);
    const unsent = all.filter((i) => !latest.current.sent[i.id]);
    const items = unsent.length ? unsent : all;
    if (!items.length) return setMessage({ text: 'Configure uma tecla primeiro.' });
    setBusy(true);
    setMessage({ text: 'Gravando…' });
    try {
      await writeAll(d, P.plan(items));
      const found = await readPad(d);
      setPad(found);
      const results = items.map((i) => isStored(i, found));
      const next = sync(latest.current, found);
      // Without a reply about the light, trust the write unless it was edited meanwhile.
      items.forEach((i, n) => {
        if ('led' in i && results[n] === undefined && next.leds[i.layer] === i.led)
          next.sent[i.id] = true;
      });
      const failed = items.filter((_, n) => results[n] === false);
      const names = failed.map((i) =>
        'led' in i ? `luz da camada ${i.layer}` : `${slotName(i.slot)} (camada ${i.layer})`,
      );
      change(
        next,
        failed.length
          ? { text: `Não gravou: ${names.join('; ')}. Tente enviar de novo.`, bad: true }
          : results.includes(undefined)
            ? { text: 'Enviado. O teclado não respondeu à conferência da luz.' }
            : { text: 'Gravado e conferido no teclado.' },
      );
    } catch (e) {
      setMessage({
        text: `O envio parou no meio: ${messageOf(e)} Reconecte e envie de novo.`,
        bad: true,
      });
    }
    setBusy(false);
  };

  /** Returns false when the action is not valid, and says why. */
  const setKey = useCallback(
    (id: string, a: Action) => {
      try {
        P.check(a);
      } catch (e) {
        setMessage({ text: messageOf(e), bad: true });
        return false;
      }
      const now = latest.current;
      change({ ...now, keys: { ...now.keys, [id]: a }, sent: without(now.sent, id) });
      return true;
    },
    [change],
  );
  const setLight = (layer: number, part: Partial<Light>) => {
    const now = latest.current;
    const base = now.leds[layer] ??
      pad?.lights[layer] ?? { mode: 'Fixo', color: P.COLORS.Branco, keys: {} };
    change({
      ...now,
      leds: { ...now.leds, [layer]: { ...base, ...part } },
      sent: without(now.sent, `L${layer}`),
    });
  };
  const setView = (part: Partial<Pick<Config, 'grid' | 'num'>>) =>
    change({ ...latest.current, ...part });

  const importFile = async (file: File) => {
    try {
      const copy = parseConfig(await file.text());
      change({ ...copy, sent: {} }, { text: 'Cópia aberta. Falta enviar ao teclado.' });
    } catch (e) {
      const text = e instanceof SyntaxError ? 'O arquivo não é uma cópia válida.' : messageOf(e);
      setMessage({ text, bad: true });
    }
  };
  const exportFile = () => {
    const copy = JSON.stringify({ ...latest.current, sent: undefined }, null, 1);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([copy], { type: 'application/json' }));
    a.download = 'macropad.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return {
    cfg,
    pad,
    busy,
    message,
    say: setMessage,
    connect,
    send,
    setKey,
    setLight,
    setView,
    importFile,
    exportFile,
  };
}
