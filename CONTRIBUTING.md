# Como contribuir

Valeu pelo interesse no NappySilencio! O projeto é pequeno e o fluxo é simples.

## Antes de abrir uma issue

- Confirme a versão do Premiere (o painel aceita 22.0 ou superior), o sistema e a versão do painel.
- Copie as últimas linhas do **log** do painel: é ali que os erros aparecem.
- Se aparecer *"O host do Premiere não respondeu"*, atualize para a 1.0.1 e reabra o painel por
  **Janela › Extensões › NappySilencio**.

## Desenvolvimento

Não existe build: o painel é HTML/CSS/JS e o host é ExtendScript.

1. Clone o repositório em uma pasta de trabalho.
2. Copie para a pasta de extensões do Premiere:
   ```powershell
   robocopy C:\dev\NappySilencio $env:APPDATA\Adobe\CEP\extensions\NappySilencio /MIR
   ```
3. Reinicie o Premiere e abra **Janela › Extensões › NappySilencio**.
4. A raiz é o que o Premiere carrega; `src/` é a cópia de desenvolvimento. Mantenha os dois iguais.

## Testes

```powershell
node --check js/panel.js
node --check js/core.js
node scripts/test-core.js
```

Teste sempre em **uma cópia** do projeto, nunca no projeto original, e mantenha o *Modo seguro* ligado.

## Pull requests

- Mudanças pequenas e focadas, com foco em um problema.
- Explique o que mudou e como testou (nº de cortes antes/depois serve como prova).
- Se mexer no comportamento de corte, mostre o efeito em uma sequência longa.
