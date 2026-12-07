# Changelog

Todas as mudanças importantes deste projeto ficam registradas aqui. O formato segue o
[Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e o projeto usa
[Versionamento Semântico](https://semver.org/lang/pt-BR/).

## [Não publicado]

## [1.0.1] - 2026-12-06

### Corrigido

- **"O host do Premiere não respondeu"** ao reabrir o painel depois de reiniciar o Premiere:
  o caminho do `host.jsx` era montado com barras normais e passado por `JSON.stringify`, que nesta
  versão do Premiere devolve caminhos quebrados. Agora o caminho é nativo e o literal é escapado
  pelo próprio painel.
- O host funciona mesmo quando o motor ExtendScript do Premiere chega **sem** o objeto `JSON`:
  resposta e leitura de parâmetros usam um substituto interno.
- O painel recarrega o host sozinho e volta a falar com o Premiere em vez de mostrar o erro.

## [1.0.0] - 2026-12-06

### Adicionado

- Painel CEP com escolha da faixa de áudio analisada e detecção de silêncio por RMS e proporção de som.
- Limiar em dB (-40 dB padrão), silêncio mínimo, margem de preservação, sensibilidade, espaçamento e trecho mínimo.
- Pré-visualização com estatísticas, linha do tempo da sequência, lista de trechos e marcadores (*Marcar prévia*).
- Aplicação com *ripple delete*, mantendo vídeo, legendas e zooms sincronizados.
- Backup automático em XML + sequência duplicada no projeto, com *Restaurar sequência original*.
- Modo seguro: cópia silenciosa do áudio original em uma faixa extra antes de cortar.
- Modo League of Legends, que só corta silêncio real de microfone.
- Barra de progresso, log com hora e ajuda integrada.
