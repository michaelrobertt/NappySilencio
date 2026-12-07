# NappySilencio

[![Release](https://img.shields.io/github/v/release/michaelrobertt/NappySilencio?style=flat-square&label=release&color=e11d64)](https://github.com/michaelrobertt/NappySilencio/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/michaelrobertt/NappySilencio/total?style=flat-square&color=e11d64)](https://github.com/michaelrobertt/NappySilencio/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/michaelrobertt/NappySilencio/ci.yml?style=flat-square&label=CI)](https://github.com/michaelrobertt/NappySilencio/actions)
[![License](https://img.shields.io/github/license/michaelrobertt/NappySilencio?style=flat-square&label=licen%C3%A7a)](LICENSE)
[![Premiere](https://img.shields.io/badge/Premiere%20Pro-22.0%2B-9999ff?style=flat-square&logo=adobepremierepro&logoColor=white)](#instalação)

Painel para o **Adobe Premiere Pro** que encontra e remove silêncios da sequência ativa.
Abre em **Janela › Extensões › NappySilencio**, analisa a forma de onda de uma faixa de áudio
escolhida por você, mostra exatamente o que será cortado e aplica o corte com *ripple delete*
mantendo vídeo, legendas e zooms sincronizados.

> **A regra do painel:** só silêncio é cortado. Um trecho só entra na lista quando não há som
> nenhum nele. Se o áudio tem voz, respiração, música baixa ou ruído do ambiente, ele fica.

![Painel do NappySilencio com a pré-visualização dos cortes](docs/01-painel.png)

## Sumário

- [Recursos](#recursos)
- [Download](#download)
- [Instalação](#instalação)
- [Como usar](#como-usar)
- [Modos](#modos)
- [Parâmetros](#parâmetros)
- [Backup e desfazer](#backup-e-desfazer)
- [Como o corte funciona](#como-o-corte-funciona)
- [Desempenho](#desempenho)
- [Solução de problemas](#solução-de-problemas)
- [Contribuir](#contribuir)
- [Histórico de versões](#histórico-de-versões)
- [Estrutura do projeto](#estrutura-do-projeto)
- [Créditos e licenças](#créditos-e-licenças)

## Recursos

- **Integração nativa** — roda dentro do Premiere Pro (CEP 12, PPRO 22+), no menu de extensões,
  e opera sempre sobre a sequência ativa.
- **Escolha da faixa de áudio** — o painel lista as faixas da sequência com o número de clipes;
  você decide qual faixa é analisada. O corte continua sincronizado com as demais.
- **Detecção de silêncio de verdade** — o áudio é decodificado com o FFmpeg embutido no Premiere e
  medido a cada 1/20 de segundo (RMS e proporção de som), então lacunas, arquivos de mídia
  ausentes no meio da faixa e pausas longas aparecem como silêncio.
- **Limiar em dB** — ajuste fino do que conta como silêncio (padrão **-40 dB**, com sensibilidade
  para calibrar o limiar efetivo sem perder precisão).
- **Duração mínima** — de 0,2 s a 3 s (padrão 0,6 s).
- **Margem de preservação** — padding antes e depois da fala (padrão 150 ms) para não cortar seco.
- **Ritmo** — sensibilidade, espaçamento entre cortes e fragmento mínimo de fala: três controles
  que mudam o quanto a timeline respira.
- **Pré-visualização** — estatísticas, linha da sequência com os trechos marcados em rosa, lista
  de cada trecho com timecode e duração, e um botão para marcar os cortes na timeline antes de aplicar.
- **Aplicação** — após confirmação nos cortes com *ripple delete* (extract) da própria sequência.
- **Backup automático** — copia a sequência para XML e duplica a sequência dentro do projeto antes
  de qualquer alteração, com botão para restaurar o original.
- **Modo seguro** — mantém uma cópia silenciosa do áudio original em uma faixa extra da sequência.
- **Modo League of Legends** — protege o som do jogo e só corta o silêncio real do microfone.
- **Barra de progresso e log** — tudo o que o painel fez aparece com hora, em português.
- **Desempenho** — análise em fluxo, cortes agrupados e decodificação paralela por faixa: horas de
  material são medidas em minutos, não em horas.

## Instalação

### Requisitos

| Item | Versão |
| --- | --- |
| Adobe Premiere Pro | 22.0 ou superior |
| Sistema | Windows 10/11 ou macOS 11+ |
| FFmpeg | embutido no Premiere (nada a instalar) |

### Windows

1. Baixe o ZIP da versão mais recente e extraia.
2. Copie a pasta `NappySilencio` para:
   ```
   C:\Users\<seu-usuário>\AppData\Roaming\Adobe\CEP\extensions\NappySilencio
   ```
   (crie as pastas que faltarem). A estrutura deve ficar assim — esta é exatamente a raiz
   do repositório, é só copiar a pasta inteira:
   ```
   NappySilencio\
     CSXS\manifest.xml
     .debug
     index.html
     css\panel.css
     js\panel.js
     js\core.js
     js\CSInterface.js
     jsx\host.jsx
   ```
3. Reinicie o Premiere Pro.
4. Abra **Janela › Extensões › NappySilencio**.

### macOS

```
~/Library/Application Support/Adobe/CEP/extensions/NappySilencio
```

### Liberar extensões não assinadas (obrigatório para painéis CEP)

**Windows** — abra o PowerShell e rode uma vez:

```powershell
$key = 'HKCU:\SOFTWARE\Adobe\CSXS.12'
New-Item -Path $key -Force | Out-Null
Set-ItemProperty -Path $key -Name PlayerDebugMode -Value '1'
```

Se o seu Premiere for muito novo e o painel não aparecer, repita o comando para
`CSXS.13` e `CSXS.14`.

**macOS** — no Terminal:

```bash
defaults write com.adobe.CSXS.12 PlayerDebugMode 1
```

### Compilando a partir do código

Não há etapa de build: o painel é HTML/CSS/JS puro e o host é ExtendScript.
Basta copiar o repositório inteiro para a pasta de extensões mostrada acima e reiniciar o Premiere.
Os arquivos da raiz (`index.html`, `css/`, `js/`, `jsx/`) são os que o Premiere carrega; a pasta
`src/` guarda os mesmos arquivos como fonte de desenvolvimento.

## Download

[**Baixe a última versão (NappySilencio-*.zip)**](https://github.com/michaelrobertt/NappySilencio/releases/latest) e
siga a instalação abaixo. O `.zip` já vem com o que o Premiere precisa carregar: `CSXS`, `js`, `jsx`, `css`,
`index.html` e os avisos de licença.

## Como usar

1. **Abra a sequência na timeline.** O painel mostra o nome, a duração e as faixas de áudio da
   sequência ativa. O botão de recarregar atualiza essa leitura.
2. **Escolha a faixa de áudio** em *Faixa de áudio › Faixa analisada*. É essa faixa que o painel
   mede; o corte, porém, mantém vídeo, legendas e zooms sincronizados.
3. **Escolha o modo** (Narração ou League of Legends) e ative o *Modo seguro* se quiser poder
   recuperar o áudio original depois.
4. **Ajuste os parâmetros** de detecção e de ritmo (veja as tabelas abaixo).
5. **Clique em Analisar silêncios.** O painel decodifica o áudio, mostra a barra de progresso e
   apresenta a pré-visualização: quantos cortes, quanto tempo sai e qual porcentagem da sequência.
6. **Confira a pré-visualização.** Cada linha da lista é um trecho com timecode e duração.
   *Marcar prévia* cria marcadores coloridos na timeline para você ver na régua o que vai sair.
7. **Clique em Aplicar corte** e confirme. O painel cria o backup, aplica os cortes
   (*ripple delete*) e informa quanto tempo foi removido.
8. **Se algo faltar**, use *Restaurar sequência original*, ou arraste o trecho de volta
   da faixa extra criada pelo modo seguro.

| Pré-visualização | Confirmação |
| --- | --- |
| ![Pré-visualização com estatísticas e trechos](docs/01-painel.png) | ![Confirmação do corte](docs/04-confirmacao.png) |

## Modos

### Narração (padrão)

Para voz, podcast, aula, vlog. Corta as pausas entre as frases. Todo o silêncio medido na faixa
escolhida é candidato, e a margem de preservação protege o começo e o fim de cada palavra.

### League of Legends

Para gravação de gameplay. Aqui o som do jogo (tiros, skill, anúncio de kill) nunca é cortado:
o painel passa a exigir silêncio real de microfone, uma pausa longa e um limiar mais conservador,
e desliga o corte de lacunas vazias. Se você fala com o jogo ao fundo, o painel **não** corta
porque o nível nunca chega ao limiar de silêncio.

## Parâmetros

### Detecção

| Parâmetro | Padrão | Faixa | O que faz |
| --- | --- | --- | --- |
| Limiar de silêncio | -40 dB | -60 a -10 dB | Nível abaixo do qual o áudio é considerado silêncio. -40 dB é o ponto de partida para voz gravada com ruído baixo. |
| Silêncio mínimo | 0,6 s | 0,2 a 3 s | Quanto tempo uma pausa precisa durar para ser cortada. |
| Margem ao redor da fala | 150 ms | 0 a 500 ms | Silêncio preservado antes e depois de cada som, para o corte não entrar no meio da palavra. |

### Ritmo

| Parâmetro | Padrão | Faixa | O que faz |
| --- | --- | --- | --- |
| Sensibilidade | 5/10 | 0 a 10 | Ajusta o limiar efetivo em passos finos (exibe o valor resultante). |
| Espaçamento entre cortes | 200 ms | 0 a 1000 ms | Cortes mais próximos que isso viram um corte só. |
| Fragmento mínimo de fala | 300 ms | 100 a 1000 ms | Trechos de fala menores que isso são absorvidos pelo corte. |

### Segurança

| Opção | Padrão | O que faz |
| --- | --- | --- |
| Cortar lacunas vazias da faixa | ligado | Trata também como silêncio os trechos em que a faixa analisada não tem clipe. |
| Backup automático da sequência | ligado | Exporta a sequência em XML e duplica no projeto antes de cortar. |
| Modo seguro | ligado | Copia o áudio original para uma faixa extra e silencia essa cópia. |

## Backup e desfazer

Antes de tocar na timeline, com o backup ligado, o painel:

1. exporta a sequência para XML em `NappySilencio Backups` (na pasta do projeto);
2. importa esse XML como uma sequência duplicada, com o nome
   `Nome da sequência [backup AAAAMMDD-HHMMSS]`.

Quando o backup dentro do projeto funciona, é ele que aparece na timeline e a sequência original é
renomeada com o sufixo `[backup …]`. Assim você sempre tem duas versões idênticas, e o painel
mostra **Original preservada como …** com o botão *Restaurar sequência original*.

Além disso, cada corte é uma ação de undo do Premiere: **Ctrl+Z** desfaz um por vez.
Com o *Modo seguro*, o áudio original também fica na faixa extra da própria sequência —
se um trecho removido fizer falta, arraste-o de volta de lá.

## Como o corte funciona

1. **Decodificação** — o painel extrai a faixa escolhida para WAV temporário usando o FFmpeg que o
   Premiere já traz, em pedaços paralelos, e calcula nível RMS e proporção de som por janela de 50 ms.
2. **Classificação** (`src/js/core.js`) — cada janela é marcada como som ou silêncio. Uma janela
   conta como som quando passa do limiar **ou** tem proporção de som relevante. Qualquer janela com
   som interrompe a sequência de silêncio.
3. **Plano** — só sequências de janelas 100% silenciosas e mais longas que o silêncio mínimo viram
   corte. O plano respeita padding, espaçamento, fragmento mínimo e lacunas vazias.
4. **Aplicação** (`src/jsx/host.jsx`) — para cada trecho, o in/out da sequência é posicionado e o
   *Extract* (QE) roda com todas as faixas com *target* e *sync lock* ligados, para o ripple
   levar vídeo, legendas e keyframes de zoom juntos. Os estados anteriores são restaurados ao final.

## Desempenho

- A decodificação usa o FFmpeg embutido no Premiere e lê o áudio em fluxo, sem carregar o arquivo
  inteiro na memória.
- Cada faixa é analisada separadamente e em pedaços paralelos, com o limite de CPUs disponíveis.
- Os cortes são aplicados de baixo para cima e em blocos, então a timeline não pulsa centenas de vezes.
- O progresso aparece na barra do painel e cada etapa é registrada no log com hora.
- Vídeo nunca é decodificado: só a faixa de áudio escolhida.

## Solução de problemas

| Sintoma | Causa e solução |
| --- | --- |
| O painel não aparece em Janela › Extensões | Falta o `PlayerDebugMode` (veja [Instalação](#instalação)) ou o Premiere não foi reiniciado. |
| "Nenhuma sequência ativa" | Abra uma sequência na timeline. O painel só edita a sequência ativa. |
| "Faixas bloqueadas impedem um corte sincronizado" | Desbloqueie as faixas (cadeado ao lado do nome) e analise de novo. |
| "Não encontrei o FFmpeg" | O Premiere não expôs o FFmpeg. Em Configurações, informe o caminho do `ffmpeg.exe`. |
| "O host do Premiere não respondeu" | Corrigido na 1.0.1. Se acontecer: reabra o painel por **Janela › Extensões › NappySilencio**; a versão antiga não conseguia recarregar o host sozinha. |
| Nenhum corte encontrado | A faixa escolhida pode não ter mídia (confira o número de clipes na lista) ou o áudio está acima do limiar. Suba a sensibilidade e analise de novo. |
| Corte removeu algo que você queria | Use *Restaurar sequência original* ou arraste o trecho de volta da faixa extra. Aumente a margem e o silêncio mínimo para a próxima vez. |

## Estrutura do projeto

```
CSXS/manifest.xml       manifesto da extensão CEP (id com.nappy.silencio)
.debug                   porta do depurador remoto (8093)
index.html               markup do painel (pt-BR)
css/panel.css            design system do painel (tema escuro)
js/core.js               núcleo puro: classificação, merges de intervalos, timecode
js/panel.js              controlador: UI, FFmpeg, progresso, backup
js/CSInterface.js        biblioteca Adobe CEP
jsx/host.jsx             host ExtendScript: DOM do Premiere, QE, backup, aplicação
scripts/test-core.js     testes do núcleo (node scripts/test-core.js)
.github/                 CI, release automática e políticas do repositório
CHANGELOG.md             histórico de versões
src/                     mesmos arquivos, mantidos como fonte de desenvolvimento
docs/                    capturas de tela usadas neste README
```

## Contribuir

- Achou um bug ou quer uma opção nova? Abra uma [issue](https://github.com/michaelrobertt/NappySilencio/issues).
- Quer mandar código? Leia o [CONTRIBUTING.md](CONTRIBUTING.md); não tem build, é só copiar a pasta.
- Testes: `node scripts/test-core.js` (13 casos do núcleo) e `node --check js/panel.js`.
- Segurança: veja o [SECURITY.md](SECURITY.md). O painel não acessa a internet.

## Histórico de versões

Todas as versões ficam em [Releases](https://github.com/michaelrobertt/NappySilencio/releases) e o
detalhamento em [CHANGELOG.md](CHANGELOG.md). Última versão: **1.0.1** (correção do host).

## Créditos e licenças

- Este projeto é licenciado sob a **MIT License**.
- O motor de análise/corte é derivado do projeto **auto-cut-agent**, de *ezsnippet*
  (MIT, Copyright (c) 2026 ezsnippet) — https://github.com/rafcopy/auto-cut-agent.
  Os avisos originais estão preservados em [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- `src/js/CSInterface.js` é parte do Adobe CEP, distribuído pela Adobe sob os termos da CEP.

![Configurações](docs/03-configuracoes.png)
![Ajuda](docs/02-ajuda.png)