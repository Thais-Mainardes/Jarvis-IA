<div align="center">

# J A R V I S

**Assistente pessoal de voz para Windows, com Second Brain, agenda, e-mails, notícias, tarefas e Spotify.**

HTML + CSS + JavaScript puro no front, Python (só biblioteca padrão) na antena local e um lançador `.exe` nativo.
Zero frameworks, zero `npm install`, zero `pip install`.

[![CI](https://github.com/Thais-Mainardes/Jarvis-IA/actions/workflows/ci.yml/badge.svg)](https://github.com/Thais-Mainardes/Jarvis-IA/actions/workflows/ci.yml)
![Versão](https://img.shields.io/badge/versão-3.1.0-a855f7)
![Testes](https://img.shields.io/badge/testes-36-22c55e)
![Dependências](https://img.shields.io/badge/dependências-0-22c55e)
![Plataforma](https://img.shields.io/badge/plataforma-Windows%2010%20%7C%2011-0a0a0a)
![Python](https://img.shields.io/badge/python-3.10%2B-3776ab)
![Licença](https://img.shields.io/badge/licença-MIT-22c55e)

![Jarvis em modo demonstração](docs/screenshot.png)

</div>

---

## Sumário

- [Recursos](#recursos)
- [Como funciona](#como-funciona)
- [Instalação](#instalação)
- [Configuração](#configuração)
- [Comandos de voz](#comandos-de-voz)
- [Privacidade e segurança](#privacidade-e-segurança)
- [Estrutura do projeto](#estrutura-do-projeto)
- [Solução de problemas](#solução-de-problemas)
- [Roadmap](#roadmap)
- [Licença](#licença)

## Recursos

| Módulo | O que faz | Precisa da API? |
|---|---|:---:|
| 🎙️ **Voz** | Wake word ("Jarvis"), escuta contínua e fala em pt-BR com seletor de voz, velocidade e tom | — |
| 🧠 **Second Brain** | Grafo neural animado com as notas da sua vida; a **memória viva** aprende sozinha durante a conversa | para aprender |
| 💬 **Conversa** | Respostas do Claude, personalizadas com o Second Brain, a agenda e as tarefas | ✅ |
| ✅ **Tarefas** | Lista local por voz ou digitando | — |
| 📅 **Agenda** | Várias agendas Google mescladas (iCal secreto), com contagem regressiva para o próximo compromisso | — |
| ✉️ **E-mails** | Leitura **somente leitura** via IMAP e triagem em AÇÃO / INFO / RUÍDO | triagem por IA (opcional) |
| 📡 **Notícias** | Manchetes por assunto (RSS do Google News) | — |
| ☀️ **Morning Digest** | Briefing falado: clima, agenda, tarefas, e-mails e manchetes | texto por IA (opcional) |
| 🎵 **Spotify** | "Toca …", pausar, pular, volume (OAuth PKCE, sem client secret) | — |

Sem chave da API, o Jarvis continua útil: tarefas, agenda, e-mails, notícias, digest, Spotify, horas, data e clima funcionam localmente.

## Galeria

| Agenda | E-mails |
|---|---|
| ![Agenda](docs/agenda.png) | ![E-mails](docs/emails.png) |
| **Notícias** | **Morning Digest** |
| ![Notícias](docs/noticias.png) | ![Digest](docs/digest.png) |
| **Second Brain** | **Configurações** |
| ![Second Brain](docs/second-brain.png) | ![Configurações](docs/configuracoes.png) |

<sub>Prints gerados no modo demonstração (`?demo`), com dados fictícios.</sub>

## Como funciona

```mermaid
flowchart LR
    U([Você]) -- voz / texto --> UI[jarvis.html<br/>HUD + Web Speech API]
    UI -- conversa --> API[(API do Claude)]
    UI -- previsão --> OM[(Open-Meteo)]
    UI -- OAuth PKCE --> SP[(Spotify Web API)]
    UI <-- 127.0.0.1:4242 --> ANT[server.py<br/>antena local]
    ANT -- .ics --> GC[(Google Agenda)]
    ANT -- RSS --> GN[(Google News)]
    ANT -- IMAP 993<br/>somente leitura --> GM[(Gmail)]
    EXE[Jarvis.exe] -. inicia .-> APP[jarvis_app.pyw]
    APP -. sobe .-> ANT
    APP -. abre janela .-> UI
```

- **`jarvis.html`**: a interface inteira em um arquivo (HUD, esfera em canvas, grafo SVG, voz e módulos).
- **`server.py`** (a "antena"): servidor mínimo que escuta **só em `127.0.0.1`**. Contorna o CORS para agenda e notícias com uma *allowlist* e lê e-mails em modo somente leitura.
- **`Jarvis.exe`**: lançador nativo (compilado com o `csc.exe` que já vem no Windows). Sobe a antena e abre o Jarvis numa janela própria do Edge em modo app.

## Instalação

**Pré-requisitos:** Windows 10/11, [Python 3.10+](https://www.python.org/downloads/) (marque *"Add python.exe to PATH"*) e Microsoft Edge ou Google Chrome.

```bash
git clone https://github.com/Thais-Mainardes/Jarvis-IA.git
cd Jarvis-IA
copy config\perfil.exemplo.js config\perfil.js
instalar.bat
```

O `instalar.bat` gera o ícone, compila o `Jarvis.exe` e cria o atalho **Jarvis** na Área de Trabalho e no Menu Iniciar.

Depois é só abrir o atalho, clicar em **► ATIVAR SISTEMA** e permitir o microfone.

> Prefere sem instalar? Rode `antena.bat` (ou `python server.py`), deixe o terminal aberto e abra o `jarvis.html` no navegador.

## Configuração

### 1. Perfil (`config/perfil.js`)
Copie o `config/perfil.exemplo.js` para `config/perfil.js` e edite: nome do assistente, como ele te chama, personalidade, wake word, cidade, assuntos do radar e as **notas iniciais do Second Brain**. O `config/perfil.js` está no `.gitignore`.

### 2. Chave da API (opcional)
Crie em [console.anthropic.com](https://console.anthropic.com) → *API Keys*, coloque créditos e **defina um limite de gastos**. Cole a chave no **⚙** do Jarvis. O motor **Econômico** (`claude-haiku-5-5`) é o mais barato para o dia a dia.

### 3. Agendas Google
Google Agenda no computador → ⚙ Configurações → clique na agenda → *Integrar agenda* → copie o **Endereço secreto em formato iCal** → cole no ⚙ do Jarvis.

### 4. E-mails (Gmail)
1. Ative a **verificação em 2 etapas** em `myaccount.google.com/security`.
2. Crie uma **senha de app** em `myaccount.google.com/apppasswords` (nome: "Jarvis").
3. Cole o e-mail e a senha de 16 letras no ⚙. **Não use a sua senha normal.**

### 5. Spotify
No card do Spotify: crie um app em [developer.spotify.com/dashboard](https://developer.spotify.com/dashboard) (marque *Web API*), adicione a Redirect URI `http://127.0.0.1:4242/spotify/callback` e cole o **Client ID**. Controlar a reprodução exige Spotify Premium. Abra o Jarvis pelo atalho para conectar.

## Comandos de voz

Diga **"Jarvis"** seguido do comando (ou clique na esfera e fale direto).

| Área | Exemplos |
|---|---|
| Geral | "que horas são", "que dia é hoje", "como está o tempo", "o que você sabe fazer" |
| Digest | "bom dia" |
| Tarefas | "adicionar tarefa revisar o PR", "minhas tarefas", "concluir tarefa PR", "limpar tarefas concluídas" |
| Agenda | "minha agenda", "o que eu tenho hoje", "próximo compromisso", "agenda da semana" |
| E-mails | "meus e-mails", "tem e-mail importante?", "atualizar e-mails" |
| Notícias | "notícias", "notícias de inteligência artificial", "atualizar notícias" |
| Spotify | "toca Coldplay", "toca a playlist foco", "pausa a música", "próxima música", "música anterior", "que música é essa", "volume 40" |
| Conversa | qualquer outra pergunta vai para o Claude, com o seu contexto |

## Privacidade e segurança

- **Seus dados ficam no seu PC.** Chave da API, links de agenda, senhas de app, tokens do Spotify, tarefas e notas ficam no `localStorage` do navegador. Os dados pessoais iniciais ficam no `config/perfil.js`, fora do Git.
- **A antena só escuta em `127.0.0.1`.** Ela tem *allowlist* (`calendar.google.com`, `news.google.com`, `imap.gmail.com`, o resto recebe 403) e **nunca registra** senhas nem links secretos no terminal.
- **E-mail somente leitura.** Usa `EXAMINE` e `BODY.PEEK`: nada é enviado, apagado nem marcado como lido.
- **O que vai para a Anthropic:** suas mensagens, o Second Brain, a agenda de hoje e de amanhã, as tarefas e, na triagem, remetente, assunto e um trecho de cada e-mail novo. **Nunca** vão links de agenda nem senhas.
- A chamada à API sai direto do navegador (`anthropic-dangerous-direct-browser-access`). Use o Jarvis só no **seu** computador.

## Estrutura do projeto

```
Jarvis-IA/
├── jarvis.html                # estrutura da página (só HTML)
├── assets/
│   ├── css/
│   │   └── jarvis.css         # todo o visual: HUD, painéis, modais, responsivo
│   ├── js/
│   │   ├── perfil-loader.js   # carrega config/perfil.js por cima do exemplo
│   │   ├── core.js            # configuração, estado, utilitários, boot e estados visuais
│   │   ├── voice.js           # reconhecimento de fala (wake word) e síntese de voz
│   │   ├── brain.js           # API do Claude, system prompt e memória viva
│   │   ├── graph.js           # Second Brain: grafo SVG e editor de notas
│   │   ├── controls.js        # microfone, comando por texto e chave da API
│   │   ├── ics.js             # parser de agendas iCalendar (funções puras, testadas)
│   │   ├── integracoes.js     # agenda, e-mails, notícias, clima e digest
│   │   ├── sphere.js          # esfera de partículas (canvas)
│   │   └── hud.js             # Jarvis Log, relógio, tarefas, Spotify, modo sem chave, voz
│   └── img/
│       └── jarvis.ico
├── config/
│   ├── perfil.exemplo.js      # perfil de exemplo (copie para perfil.js)
│   └── perfil.js              # seu perfil pessoal (fora do Git)
├── server.py                  # antena local (proxy + IMAP + arquivos), só stdlib
├── jarvis_app.pyw             # sobe a antena e abre a janela do app
├── instalar.py / instalar.bat # ícone + compila Jarvis.exe + atalhos
├── antena.bat                 # roda a antena num terminal
├── launcher/
│   └── JarvisLauncher.cs      # código do Jarvis.exe
├── tests/
│   ├── rodar_testes.py        # roda todas as suítes com um comando
│   ├── test_server.py         # testes da antena (unittest)
│   └── js/                    # testes do parser ICS (navegador headless)
├── docs/
│   ├── ARQUITETURA.md         # como as peças se encaixam
│   └── *.png                  # prints do modo demonstração
├── .github/                   # CI, modelos de issue e de pull request
├── CONTRIBUTING.md · SECURITY.md · CHANGELOG.md · LICENSE
```

A explicação detalhada (ordem dos scripts, caminho de um comando, API da antena e onde cada dado fica) está em **[docs/ARQUITETURA.md](docs/ARQUITETURA.md)**.

### Arquitetura do front-end

- **Scripts clássicos, não módulos ES.** O navegador bloqueia `import`/`export` em páginas abertas com dois cliques (`file://`), e o Jarvis precisa continuar abrindo assim. Os arquivos compartilham o escopo global e **a ordem de carregamento importa** (a mesma do `jarvis.html`).
- **Extensão por envelope.** Cada camada embrulha a anterior sem reescrevê-la: `integracoes.js` envolve `handleCommand` e `buildSystem` do `brain.js`, e o `hud.js` envolve os dois de novo. Um comando passa por tarefas e Spotify, depois agenda, e-mails e notícias, e só então vai para o Claude.

### Testes

```bash
python tests/rodar_testes.py
```

São 36 testes:
- **Antena (12):** allowlist do proxy, bloqueio de `../` nos arquivos estáticos, CORS/preflight, mascaramento de credenciais nos logs e decodificação de e-mails.
- **Parser ICS (24):** fusos (TZID, UTC, fuso desconhecido), dia inteiro, eventos de vários dias, `RRULE` diária/semanal/mensal/anual (`INTERVAL`, `COUNT`, `UNTIL`, `BYDAY`, `BYMONTHDAY`), `EXDATE`, `RECURRENCE-ID` e eventos cancelados ou malformados.

O CI roda tudo a cada push (Ubuntu e Windows, Python 3.10 e 3.12), confere a sintaxe de todos os scripts e falha se encontrar chave de API ou perfil pessoal versionado.

## Contribuindo

Veja o [CONTRIBUTING.md](CONTRIBUTING.md). Para problemas de segurança, siga o [SECURITY.md](SECURITY.md).

Para gerar o print do README sem dados pessoais, abra `http://127.0.0.1:4242/?demo`. O modo demo usa só o perfil de exemplo.

## Solução de problemas

| Sintoma | Solução |
|---|---|
| "ANTENA OFFLINE" | Abra pelo atalho, ou rode `antena.bat` e deixe o terminal aberto |
| "Porta 4242 já está em uso" | Já existe um Jarvis aberto. Feche e espere ~3 min (a antena desliga sozinha) |
| Microfone não funciona | Libere no cadeado da janela. Botão vermelho = mudo, clique para ligar |
| Voz robótica | No ⚙ → Voz, escolha **"Microsoft Antonio Online (Natural)"** (Edge) |
| E-mail: "senha de app inválida" | Refaça a senha em `myaccount.google.com/apppasswords` (precisa das 2 etapas ativas) |
| E-mail: "não consegui conectar" | A rede pode bloquear a porta 993 (comum em redes corporativas) |
| Spotify: "nenhum dispositivo ativo" | Abra o Spotify no PC ou celular e dê play uma vez |
| `Jarvis.exe` não abre | Rode `instalar.bat` de novo; confira se o Python está no PATH |

## Roadmap

- [ ] Instalador único com Python embutido (sem depender do Python do sistema)
- [ ] Suporte a Outlook/Microsoft 365
- [ ] Lembretes com notificação do Windows
- [ ] Temas de cor selecionáveis no ⚙
- [x] Testes automatizados da antena e do parser ICS
- [x] Integração contínua (GitHub Actions)

## Licença

[MIT](LICENSE). Projeto pessoal, sem vínculo com Anthropic, Google, Spotify, Microsoft ou Marvel. O nome "Jarvis" é só uma homenagem.
