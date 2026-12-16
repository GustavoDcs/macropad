# MacroPad

Configurador em React para o miniteclado USB `514C:8850` (12 teclas e 2 knobs): atalhos, sequências de atalhos, mídia, mouse e luz. Fala direto com o teclado pelo navegador (WebHID), sem instalar nada.

**Meu uso:** disparar atalhos como `Ctrl + Alt + F`, ou vários em sequência, com um toque.

## Rodar

```sh
pnpm install
pnpm dev     # abre em http://localhost:5173
pnpm test
pnpm site    # gera a página em dist/
```

Abra no Edge ou no Chrome, no computador, com o teclado ligado **pelo cabo**. O receptor sem fio não aceita configuração, mas os atalhos gravados continuam valendo sem fio.

## Usar em outro projeto React

```sh
pnpm add github:GustavoDcs/macropad
```

```tsx
import { MacroPad } from 'macropad';
import 'macropad/style.css';
```

O pacote entrega TypeScript: use com um empacotador, como o Vite. O componente só roda no navegador. Para mudar cores e fontes, defina as variáveis `--mp-*` de [style.css](web/src/style.css).

## Estado

Leitura das 3 camadas e da luz, e gravação de atalho, confirmadas no teclado real. Sequências, mídia, mouse e gravação da luz foram testados em teclado simulado. O app confere cada item depois de gravar.

## Créditos

Baseado no [MacroPad de rOzzy1987](https://github.com/rOzzy1987/MacroPad), cujo código original está em `src/` ([README](docs/README-original.md)). Protocolo: [spokino](https://gist.github.com/spokino/40c59d266c56b62b26fdb8ed0ed686d3), [ch57x-keyboard-tool](https://github.com/kriomant/ch57x-keyboard-tool), [macropad-rebind](https://github.com/jvspier/macropad-rebind), [microkey-mapper](https://github.com/PseudoRAM/microkey-mapper) e [open-mini-keyboard-configurator](https://github.com/YieumYoon/open-mini-keyboard-configurator).

Licença [GPL-3.0](LICENSE).
