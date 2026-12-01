# Changelog

Todas as mudanças relevantes do projeto. Formato inspirado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/).

## [3.1.0] — 2026-12

### Alterado
- **Código separado por linguagem e responsabilidade**: o `jarvis.html` (antes ~2.700 linhas) agora tem só a estrutura. O CSS foi para `assets/css/jarvis.css` e o JavaScript para 9 arquivos em `assets/js/` (núcleo, voz, cérebro, grafo, controles, integrações, esfera, HUD e carregador de perfil).
- Perfil movido para `config/` e ícone para `assets/img/`.
- A antena serve arquivos estáticos só de `jarvis.html`, `assets/` e `config/`, checando o caminho real (bloqueia `../`).

- Parser de agendas extraído para `assets/js/ics.js` (funções puras, sem DOM).

### Adicionado
- **36 testes automatizados**: antena (`tests/test_server.py`, 12) e parser ICS (`tests/js/ics.spec.js`, 24), com um único comando: `python tests/rodar_testes.py`.
- **CI no GitHub Actions**: testes em Ubuntu e Windows (Python 3.10 e 3.12), checagem de sintaxe de todos os scripts e verificação de privacidade (chaves de API e perfil pessoal).
- **Documentação**: `docs/ARQUITETURA.md`, `CONTRIBUTING.md`, `SECURITY.md`, modelos de issue e de pull request.
- **Modo demonstração ampliado**: `?demo&tab=…` e `?demo&open=…` com dados fictícios; galeria de prints no README.
- `.editorconfig` e `.gitattributes` (finais de linha consistentes).

### Corrigido
- Acentuação corrompida no `perfil.exemplo.js` (afetava nomes e o clima no modo demo).

## [3.0.0] — 2026-12

### Adicionado
- Visual **HUD monocromático com acento roxo**: moldura angular, esfera de partículas em canvas que reage ao estado (ouvindo, pensando, falando), relógio, clima e dock de controles.
- **Jarvis Log**: histórico da conversa no painel esquerdo, persistido entre sessões.
- **Tarefas**: lista local com comandos de voz (adicionar, listar, concluir, remover), incluída no system prompt e no Morning Digest.
- **Spotify**: login OAuth PKCE (sem client secret), card "tocando agora" e comandos de voz (tocar, pausar, próxima, anterior, volume).
- **Modo sem chave**: respostas locais (horas, data, clima, nome, ajuda) e lembrete da chave da API uma única vez por sessão.
- **Seletor de voz** no ⚙ com velocidade, tom e preset "mordomo".
- **Jarvis.exe**: lançador nativo compilado com o `csc.exe` do próprio Windows.
- **Perfil separado** (`perfil.js`, fora do Git) e `perfil.exemplo.js` para quem clonar o repositório.
- **Modo demonstração** (`?demo`) para prints, sem dados pessoais.

### Alterado
- O Second Brain virou um overlay (botão do átomo no dock).
- A chave da API foi para o painel ⚙.

## [2.0.0]

### Adicionado
- **Antena local** (`server.py`, só biblioteca padrão do Python): proxy com allowlist e IMAP somente leitura.
- **Central de Agenda** (várias agendas Google via iCal secreto, parser ICS com TZID, dia inteiro, RRULE e EXDATE).
- **Central de E-mails** com triagem AÇÃO / INFO / RUÍDO em uma chamada por lote, cache por Message-ID e fallback local.
- **Radar de Notícias** (RSS do Google News por assunto).
- **Morning Digest** com clima (Open-Meteo), agenda, e-mails, manchetes e frase de foco.
- Seletor de modelo (Econômico, Equilibrado, Máximo) e modo economia.
- App de Windows: janela própria via Edge em modo app, ícone e atalhos.

## [1.0.0]

### Adicionado
- Assistente de voz em arquivo único: wake word, reconhecimento contínuo, TTS em pt-BR.
- Integração com a API do Claude.
- **Second Brain**: grafo neural animado em SVG, editor de notas e memória viva (`[[SAVE:...]]`).
