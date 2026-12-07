# Política de segurança

## Versões com suporte

| Versão | Suporte |
| --- | --- |
| 1.x | ✅ |

## Como reportar

Abra um [Security advisory](https://github.com/michaelrobertt/NappySilencio/security/advisories/new) com
os passos para reproduzir e o impacto. Não abra issue pública para falhas exploráveis.

## O que o painel faz (modelo de ameaça)

- **Não acessa a internet.** Sem telemetria, sem login, sem servidor.
- O áudio analisado é decodificado pelo FFmpeg que já vem com o Premiere, em arquivos temporários,
  apagados no fim de cada análise.
- Escritas no disco: XML de backup na pasta `NappySilencio Backups` do projeto. Nada mais.
- O painel só altera a sequência ativa, e sempre depois de criar um backup.
