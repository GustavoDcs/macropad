import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { MacroPad } from '../src';

// A keypad that answers like the real one: most replies only leave with the next packet.
class FakePad extends EventTarget {
  opened = false;
  vendorId = 0x514c;
  productId = 0x8850;
  collections = [{ usagePage: 0xff00 }];
  ignoreLight = false;
  private keys: Record<string, Uint8Array> = {};
  private lights: Uint8Array[] = [];
  private late: Uint8Array[] = [];
  constructor() {
    super();
    for (const layer of [1, 2, 3]) {
      for (let s = 1; s <= 21; s++)
        this.keys[`${layer}:${s}`] = this.packet([0xfa, s, layer, 1, 1, 1, 0, 0, 3 + s]);
      this.lights.push(this.packet([0xfa, layer === 3 ? 4 : 0]));
    }
  }
  private packet(bytes: ArrayLike<number>) {
    const r = new Uint8Array(64);
    r.set(Array.from(bytes));
    return r;
  }
  private emit(r: Uint8Array) {
    this.dispatchEvent(
      Object.assign(new Event('inputreport'), { data: new DataView(r.slice().buffer) }),
    );
  }
  async open() {
    this.opened = true;
  }
  async close() {
    this.opened = false;
  }
  async sendReport(_: number, data: Uint8Array) {
    const p = this.packet(data);
    const out = this.late;
    this.late = [];
    setTimeout(() => out.forEach((r) => this.emit(r)));
    if (p[0] === 0xfb) setTimeout(() => this.emit(this.packet([0xfb, 12, 2, 11])));
    if (p[0] === 0xfa)
      this.late =
        p[1] === 0xb0
          ? [this.lights[p[2]]]
          : Array.from({ length: p[1] }, (_, i) => this.keys[`${p[3]}:${i + 1}`]);
    if (p[0] === 0xfe && p[1] === 0xb0 && !this.ignoreLight)
      this.lights[p[2]] = this.packet([0xfa, ...p.slice(3, 52)]);
    if (p[0] === 0xfd && p[1] !== 0xfe) {
      this.keys[`${p[2]}:${p[1]}`] = this.packet([0xfa, ...p.slice(1)]);
    }
  }
}

let pad: FakePad;
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));
const status = (text: string | RegExp) =>
  waitFor(() => expect(screen.getByRole('status').textContent).toMatch(text), { timeout: 8000 });

beforeEach(() => {
  pad = new FakePad();
  // In memory: recent Node versions hide the one from jsdom.
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => saved.get(k) ?? null,
    setItem: (k: string, v: string) => void saved.set(k, v),
  });
  const hid = Object.assign(new EventTarget(), {
    getDevices: async () => [],
    requestDevice: async () => [pad],
  });
  Object.defineProperty(navigator, 'hid', { value: hid, configurable: true });
  window.matchMedia = (() => ({ matches: false })) as never;
});
afterEach(cleanup);

it('reads the keypad, records shortcuts and checks what was written', async () => {
  render(<MacroPad />);
  click('Conectar o teclado');
  await status('Teclado lido.');
  expect(screen.getByText('Conectado')).toBeTruthy();

  click('Gravar pelo teclado');
  const type = (init: KeyboardEventInit) => act(() => void fireEvent.keyDown(window, init));
  type({ code: 'KeyA', key: 'a' });
  type({ code: 'KeyB', key: 'B', shiftKey: true });
  type({ code: 'KeyF', key: 'f', ctrlKey: true, altKey: true });
  expect(screen.getByText('minúscula')).toBeTruthy();
  expect(screen.getByText('maiúscula')).toBeTruthy();
  expect(button('Tecla 4: a, B, Ctrl + Alt + F, falta enviar')).toBeTruthy();

  click('Enviar ao teclado (1)');
  await status('Gravado e conferido no teclado.');
  expect(button('Tecla 4: a, B, Ctrl + Alt + F')).toBeTruthy();
}, 20000);

it('shows the light stored in the keypad and reports a write that did not stick', async () => {
  render(<MacroPad />);
  click('Conectar o teclado');
  await status('Teclado lido.');
  click('Camada 3');
  click('Luz');
  expect(button('Arco-íris diagonal').getAttribute('aria-pressed')).toBe('true');
  expect(screen.getByText('Como está no teclado')).toBeTruthy();

  pad.ignoreLight = true;
  click('Fixo');
  click('Enviar ao teclado (1)');
  await status('Não gravou: luz da camada 3');
  pad.ignoreLight = false;
  click('Enviar ao teclado (1)');
  await status('Gravado e conferido no teclado.');
}, 20000);

it('keeps settings between visits', () => {
  const first = render(<MacroPad />);
  click('Mídia');
  click('Volume +');
  first.unmount();
  render(<MacroPad />);
  expect(button('Tecla 4: Volume +, falta enviar')).toBeTruthy();
});
