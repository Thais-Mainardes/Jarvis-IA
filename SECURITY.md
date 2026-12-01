# Política de segurança

## Reportando uma vulnerabilidade

**Não abra uma issue pública** para problemas de segurança. Use o recurso
[*Report a vulnerability*](https://github.com/Thais-Mainardes/Jarvis-IA/security/advisories/new)
do GitHub (aba **Security** do repositório). Descreva o problema, como reproduzir e o impacto.
A resposta deve vir em até 7 dias.

## Modelo de ameaças

O Jarvis é um app **pessoal e local**. Estas são as garantias e os limites:

| Garantia | Como |
|---|---|
| A antena não é acessível pela rede | escuta só em `127.0.0.1` |
| A antena não vira proxy aberto | allowlist de hosts (`calendar.google.com`, `news.google.com`, `imap.gmail.com`) |
| Arquivos do PC não vazam pela antena | só `jarvis.html`, `assets/` e `config/`, com checagem do caminho real (`../` bloqueado) |
| A caixa de entrada não é alterada | IMAP em `EXAMINE` + `BODY.PEEK` (nunca envia, apaga ou marca como lido) |
| Credenciais não aparecem em logs | a linha da requisição não é registrada; e-mails mascarados |
| Dados pessoais não vão para o Git | `config/perfil.js` no `.gitignore`; o CI falha se ele for versionado ou se houver chave de API no código |

### Limites conhecidos

- A chave da API, as senhas de app e os tokens do Spotify ficam em **texto puro** no `localStorage`. Qualquer pessoa com acesso ao seu usuário do Windows pode lê-los. **Use o Jarvis só no seu computador.**
- A chamada à API da Anthropic sai direto do navegador (`anthropic-dangerous-direct-browser-access`). Defina um **limite de gastos** no console da Anthropic.
- Qualquer página aberta no seu navegador pode chamar `127.0.0.1:4242`. A allowlist limita o que ela consegue fazer, e a antena não guarda credenciais: elas vêm na própria requisição.

## Boas práticas

- Use **senhas de app** (nunca a senha principal) e revogue-as em `myaccount.google.com/apppasswords` quando não usar mais.
- Se um link secreto iCal vazar, gere outro nas configurações do Google Agenda ("Redefinir").
- Rotacione a chave da API se suspeitar de vazamento.
