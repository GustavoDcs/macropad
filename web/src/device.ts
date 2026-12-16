// Talks to the keypad through WebHID (Edge and Chrome, on a computer).
import type { Pad } from './config';
import * as P from './protocol';

// The part of WebHID used here (TypeScript's DOM library does not include it).
type HidReportEvent = Event & { data: DataView };
export type HidDevice = EventTarget & {
  opened: boolean;
  vendorId: number;
  productId: number;
  collections: { usagePage: number }[];
  open(): Promise<void>;
  close(): Promise<void>;
  sendReport(id: number, data: Uint8Array): Promise<void>;
};
type Hid = EventTarget & {
  getDevices(): Promise<HidDevice[]>;
  requestDevice(options: { filters: object[] }): Promise<HidDevice[]>;
};

const FILTER = { vendorId: 0x514c, productId: 0x8850, usagePage: 0xff00 };
const isPad = (d: HidDevice) =>
  d.vendorId === FILTER.vendorId &&
  d.productId === FILTER.productId &&
  d.collections.some((c) => c.usagePage === FILTER.usagePage);

export const getHid = () => (navigator as Navigator & { hid?: Hid }).hid;

/** Opens the browser's picker. Must run on a click. */
export const choosePad = async (hid: Hid) =>
  (await hid.requestDevice({ filters: [FILTER] })).find(isPad);
/** A keypad the user already allowed, if it is plugged in. */
export const knownPad = async (hid: Hid) => (await hid.getDevices()).find(isPad);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const write = (d: HidDevice, p: Uint8Array) => d.sendReport(3, p);

async function until(ok: () => boolean, ms: number) {
  for (const end = Date.now() + ms; !ok() && Date.now() < end;) await sleep(15);
  return ok();
}
// The keypad sometimes answers only when the next packet arrives. Identify changes nothing: it nudges.
async function query(d: HidDevice, packet: Uint8Array, ok: () => boolean) {
  await write(d, packet);
  for (let i = 0; i < 4; i++) {
    if (await until(ok, 350)) return true;
    await write(d, P.IDENTIFY);
  }
  return until(ok, 350);
}

/** Reads every key, knob and light. Throws with a message for the user. */
export async function readPad(d: HidDevice): Promise<Pad> {
  const got: Record<string, Uint8Array> = {};
  const lights: Pad['lights'] = {};
  const info: Uint8Array[] = [];
  // Light replies also start with FA and do not name their layer: they are read last, one at a time.
  let lightOf = 0;
  const onReport = (e: Event) => {
    const { data } = e as HidReportEvent;
    const r = new Uint8Array(64);
    r.set(new Uint8Array(data.buffer, data.byteOffset, Math.min(64, data.byteLength)));
    if (r[0] === 0xfb) info[0] = r;
    if (r[0] !== 0xfa) return;
    if (!lightOf) got[`${r[2]}:${r[1]}`] = r;
    else {
      const l = P.parseLed(r);
      if (l) lights[lightOf] = l;
    }
  };
  d.addEventListener('inputreport', onReport);
  try {
    if (!(await query(d, P.IDENTIFY, () => info.length > 0)))
      throw new Error('O teclado não respondeu. Nada foi gravado nele.');
    const [, keys, knobs] = info[0];
    if (keys !== 12 || knobs !== 2)
      throw new Error(
        `Este teclado informa ${keys} teclas e ${knobs} knobs. O app só atende 12 e 2.`,
      );
    for (const l of [1, 2, 3])
      if (!(await query(d, P.read(l), () => P.SLOTS.every((s) => got[`${l}:${s}`]))))
        throw new Error(
          'Não consegui ler tudo o que está no teclado. Reconecte o cabo e tente de novo.',
        );
    for (const l of [1, 2, 3]) {
      lightOf = l;
      // Optional: without a reply, the light just cannot be checked.
      if (!(await query(d, P.readLed(l), () => !!lights[l]))) break;
    }
  } finally {
    d.removeEventListener('inputreport', onReport);
  }
  if (!P.isNative(Object.values(got)))
    throw new Error('Este teclado usa outro formato de gravação. Nada foi gravado nele.');
  const stored = Object.entries(got).map(([id, r]) => [id, P.parse(r)]);
  return { stored: Object.fromEntries(stored), lights };
}

export async function writeAll(d: HidDevice, packets: Uint8Array[]) {
  for (const p of packets) {
    await write(d, p);
    await sleep(30);
  }
}
