# Como contribuir

Que bom que você quer ajudar! Este guia mostra como rodar, testar e propor mudanças.

## Preparando o ambiente

```bash
git clone https://github.com/Thais-Mainardes/Jarvis-IA.git
cd Jarvis-IA
copy config\perfil.exemplo.js config\perfil.js
python server.py
```

Abra `http://127.0.0.1:4242`. Para trabalhar sem dados pessoais, use `http://127.0.0.1:4242/?demo` (também aceita `&tab=agenda|emails|news|digest` e `&open=brain|config`).

## Princípios do projeto

1. **Zero dependências.** Nada de frameworks, CDNs, `npm install` ou `pip install`. Só HTML/CSS/JS puro, a biblioteca padrão do Python e o que já vem no Windows.
2. **Abre com dois cliques.** O `jarvis.html` precisa funcionar via `file://`. Por isso os scripts são clássicos, não módulos ES.
3. **Envelopar, não reescrever.** Para adicionar comandos, embrulhe `handleCommand`/`buildSystem` como fazem `integracoes.js` e `hud.js` (veja [docs/ARQUITETURA.md](docs/ARQUITETURA.md)).
4. **Privacidade primeiro.** Dados pessoais nunca entram no código nem nos logs. Credenciais ficam no `localStorage` do usuário.
5. **Economia de tokens.** Se dá para responder localmente, não chame a API.

## Testes

```bash
python tests/rodar_testes.py
```

- Mudou a antena? Adicione casos em `tests/test_server.py`.
- Mudou o parser de agenda? Adicione casos em `tests/js/ics.spec.js`.

## Estilo

- Indentação de 2 espaços (JS/CSS/HTML) e 4 (Python/C#). O `.editorconfig` cuida disso.
- Textos da interface e mensagens em **português do Brasil**.
- Comentários explicam o *porquê*, não o *o quê*.

## Enviando uma mudança

1. Crie uma branch: `git checkout -b minha-melhoria`
2. Faça commits pequenos e descritivos.
3. Rode os testes.
4. Abra um Pull Request preenchendo o template.

Bugs e ideias: abra uma [issue](https://github.com/Thais-Mainardes/Jarvis-IA/issues) usando os modelos disponíveis.
