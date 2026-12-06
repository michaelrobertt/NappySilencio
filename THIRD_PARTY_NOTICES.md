# Avisos de terceiros

Este projeto usa e/ou deriva código de projetos de terceiros listados abaixo. Os avisos
originais de copyright e permissão estão reproduzidos e devem ser mantidos em qualquer
redistribuição.

## auto-cut-agent

- Origem: https://github.com/rafcopy/auto-cut-agent
- Licença: MIT
- Uso neste projeto: o motor de análise de forma de onda e de aplicação de cortes
  (`src/js/core.js` e `src/jsx/host.jsx`) é derivado deste projeto.

```
MIT License

Copyright (c) 2026 ezsnippet

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Adobe CEP / CSInterface

- Origem: Adobe Common Extensibility Platform (CEP)
- Uso neste projeto: `src/js/CSInterface.js`, biblioteca oficial da Adobe para comunicação
  entre o painel e o host do Premiere Pro. Distribuída junto com as extensões CEP.

## FFmpeg

O NappySilencio **não** redistribui o FFmpeg: usa o binário que já acompanha a instalação do
Adobe Premiere Pro. O FFmpeg é licenciado sob LGPL/GPL — consulte
https://ffmpeg.org/legal.html para os termos aplicáveis à sua instalação.
