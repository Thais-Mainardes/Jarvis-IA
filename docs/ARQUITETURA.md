# Arquitetura do Jarvis

Este documento explica como as peças se encaixam, para quem quiser entender, depurar ou estender o projeto.

## Visão geral

O Jarvis tem três camadas, sem nenhuma dependência externa:

| Camada | Tecnologia | Responsabilidade |
|---|---|---|
| **Interface** | HTML + CSS + JavaScript puro | HUD, voz (Web Speech API), Second Brain, módulos, chamadas à API do Claude |
| **Antena** | Python (só biblioteca padrão) | Serve a interface, contorna o CORS (agenda/notícias) e lê e-mails via IMAP |
| **Lançador** | C# (compilado com o `csc.exe` do Windows) | `Jarvis.exe`: encontra o Python, sobe a antena e abre a janela do app |

```mermaid
sequenceDiagram
    participant U as Você
    participant EXE as Jarvis.exe
    participant APP as jarvis_app.pyw
    participant ANT as server.py (127.0.0.1:4242)
    participant UI as jarvis.html (Edge --app)
    U->>EXE: dois cliques no atalho
    EXE->>APP: pythonw jarvis_app.pyw
    APP->>ANT: sobe a antena (se ainda não estiver no ar)
    APP->>UI: abre o Edge em modo app
    UI->>ANT: GET / , /assets/*, /config/*
    loop a cada 20 s
        UI->>ANT: GET /ping
    end
    Note over ANT: sem ping por ~2,5 min, a antena desliga sozinha
```

## Interface: ordem dos scripts

Os scripts são **clássicos** (não módulos ES) porque o navegador bloqueia `import` em páginas abertas via `file://`. Eles compartilham o escopo global, então **a ordem importa**:

| # | Arquivo | Depende de | Expõe |
|---|---|---|---|
| 1 | `config/perfil.exemplo.js` | — | `window.JARVIS_PROFILE` |
| 2 | `assets/js/perfil-loader.js` | — | injeta `config/perfil.js` (sobrescreve o exemplo) |
| 3 | `assets/js/core.js` | perfil | `CONFIG`, `AREA`, `NOTES`, `$`, `esc`, `norm`, `setState`, `busy`, `curState`… |
| 4 | `assets/js/voice.js` | core | `initRec`, `speak`, `endBusy`, `interrupt`, `pickVoice` |
| 5 | `assets/js/brain.js` | core, voice | `buildSystem`, `handleCommand`, `processSaves`, `getKey` |
| 6 | `assets/js/graph.js` | core | `renderAll`, `openEditor`, `flashNode` |
| 7 | `assets/js/controls.js` | todos acima | eventos de microfone, texto e chave |
| 8 | `assets/js/ics.js` | — | `JarvisICS` (parser puro, testado) |
| 9 | `assets/js/integracoes.js` | 3–8 | `JarvisP2` (agenda, e-mails, notícias, clima, digest) |
| 10 | `assets/js/sphere.js` | core | esfera em canvas |
| 11 | `assets/js/hud.js` | todos | `JarvisP3`, `logUser`/`logBot`/`logSys` (tarefas, Spotify, modo sem chave, voz) |

## O caminho de um comando

Cada camada **embrulha** a anterior em vez de reescrevê-la. Um comando de voz ou de texto passa por:

```mermaid
flowchart TD
    A[fala com a wake word / texto digitado] --> H3{hud.js<br/>tarefas ou Spotify?}
    H3 -- sim --> L3[resposta local]
    H3 -- não --> K{tem chave da API?}
    K -- não, e não é comando local --> OFF[modo sem chave:<br/>horas, data, clima, ajuda…]
    K -- sim / comando local --> H2{integracoes.js<br/>agenda, e-mails, notícias, bom dia?}
    H2 -- sim --> L2[resposta local<br/>ou reescrita pela IA se economia OFF]
    H2 -- não --> H1[brain.js<br/>chamada à API do Claude]
    H1 --> S[[system prompt =<br/>identidade + Second Brain + memória viva<br/>+ agenda/e-mails + tarefas/Spotify]]
    H1 --> M{resposta tem [[SAVE:...]]?}
    M -- sim --> N[cria/atualiza nota e pisca o nó]
    L3 & OFF & L2 & H1 --> V[speak: Jarvis Log + voz]
```

O `buildSystem` também é embrulhado: cada camada **acrescenta** contexto compacto ao system prompt sem apagar o anterior.

## Antena: API HTTP

Escuta **somente em `127.0.0.1:4242`**. Todas as respostas trazem CORS liberado, para que a página aberta com dois cliques consiga chamar a antena.

| Método | Rota | Descrição |
|---|---|---|
| `GET` | `/health` | `{"ok": true, "antena": "jarvis"}` |
| `GET` | `/ping` | mantém a antena viva no modo app |
| `GET` | `/proxy?url=…` | busca a URL se o host estiver na allowlist (`calendar.google.com`, `news.google.com`); segue até 3 redirects, conferindo a allowlist a cada salto; senão `403` |
| `POST` | `/emails` | `{host, usuario, senhaApp, quantidade}` → e-mails via IMAP **somente leitura** (`EXAMINE` + `BODY.PEEK`); host fora da allowlist → `403`; login recusado → `401` |
| `OPTIONS` | `*` | preflight CORS (inclui `Access-Control-Allow-Private-Network`) |
| `GET` | `/`, `/assets/*`, `/config/*` | arquivos estáticos; o caminho real é conferido (bloqueia `../`) |

A antena **nunca** registra a linha da requisição (que poderia conter o link secreto da agenda) e mascara e-mails nos logs (`fu***@gmail.com`).

## Onde os dados ficam

Tudo fica no `localStorage` do navegador. Nada vai para servidores do projeto (não existem servidores do projeto).

| Chave | Conteúdo | Sensível? |
|---|---|:---:|
| `anthropic_key` | chave da API | 🔒 |
| `jarvis_notes` | notas do Second Brain | 🔒 |
| `jarvis_calendars` | nomes, cores e **links secretos iCal** | 🔒 |
| `jarvis_emails` | contas e **senhas de app** | 🔒 |
| `jarvis_spotify` / `jarvis_spotify_client` | tokens OAuth e Client ID | 🔒 |
| `jarvis_spotify_verifier` / `jarvis_spotify_state` | dados temporários do login PKCE | 🔒 |
| `jarvis_email_triage` | cache da triagem (balde + resumo por Message-ID, 45 dias) | 🔒 |
| `jarvis_tasks` | tarefas | |
| `jarvis_log` | últimas 40 mensagens do Jarvis Log | |
| `jarvis_digest_cache` / `jarvis_last_digest` | último digest e a data dele | |
| `jarvis_news_cache` / `jarvis_news_topics` | manchetes em cache e assuntos | |
| `jarvis_city` / `jarvis_geo` | cidade do clima e coordenadas | |
| `jarvis_model` / `jarvis_economy` / `jarvis_voice` | preferências | |

O `localStorage` é separado por origem: o app (`http://127.0.0.1:4242`) e o arquivo aberto com dois cliques (`file://`) **não compartilham** dados.

## Testes

| Suíte | Arquivo | Como roda |
|---|---|---|
| Antena (12 testes) | `tests/test_server.py` | `unittest`, servidor real numa porta livre, sem rede externa |
| Parser ICS (24 testes) | `tests/js/ics.spec.js` | navegador headless (Edge/Chrome), fuso `America/Sao_Paulo` |

```bash
python tests/rodar_testes.py
```

O CI (`.github/workflows/ci.yml`) roda tudo em Ubuntu e Windows, checa a sintaxe de todos os scripts e procura chaves de API vazadas.
