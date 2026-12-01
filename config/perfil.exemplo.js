/*
 * PERFIL DE EXEMPLO — copie para "config/perfil.js" e personalize com os seus dados.
 *
 *   copy config\perfil.exemplo.js config\perfil.js        (Windows)
 *
 * O perfil.js fica fora do Git (.gitignore), então seus dados pessoais nunca vão para o GitHub.
 * Sem perfil.js, o Jarvis usa este exemplo.
 *
 * Áreas do Second Brain: metas · trabalho · projetos · financas · aprendizado · saude · relacoes · meta (você)
 */
window.JARVIS_PROFILE = {
  config: {
    name: "Jarvis",                 // nome do assistente
    owner: "Alex Souza",            // seu nome (usado no system prompt)
    address: "chefe",               // como o Jarvis te chama
    themeColor: "#a855f7",
    persona: "descontraído e inteligente",   // ex.: "formal britânico", "sarcástico"
    wakeWord: "ei jarvis",          // minúsculo, sem acento
    voiceGender: "masculina",       // "masculina" | "feminina"
    model: "claude-sonnet-5-5"      // trocável no ⚙: claude-haiku-5-5 · claude-sonnet-5-5 · claude-opus-5-5
  },

  city: "São Paulo",                // previsão do tempo (Open-Meteo)
  timezone: "America/Sao_Paulo",

  // contas de e-mail (a senha de app é colada pela interface ⚙, nunca aqui)
  emails: [
    { email: "", senhaApp: "", apelido: "Pessoal", cor: "#a855f7" }
  ],

  newsTopics: ["Inteligência Artificial", "Tecnologia", "Economia"],

  // notas iniciais do Second Brain (depois o Jarvis aprende sozinho com a memória viva)
  notes: [
    { id: "eu", area: "meta", title: "Alex",
      body: "Alex Souza, 28 anos, desenvolvedor full-stack em São Paulo. Gosta de automação, café e projetos open source." },
    { id: "metas", area: "metas", title: "Metas",
      body: "Curto prazo: lançar um projeto pessoal no GitHub e treinar 3x por semana. Longo prazo: virar tech lead em até 2 anos." },
    { id: "trabalho", area: "trabalho", title: "Trabalho",
      body: "Desenvolvedor na Empresa Exemplo, focado em APIs e integrações com Node e Python." },
    { id: "jarvis", area: "projetos", title: "Jarvis",
      body: "Assistente de voz pessoal com Second Brain, agenda, e-mails e notícias." },
    { id: "app", area: "projetos", title: "App Finanças",
      body: "App de controle de gastos pessoais, em fase de protótipo." },
    { id: "reserva", area: "financas", title: "Reserva",
      body: "Montar uma reserva de emergência de 6 meses." },
    { id: "ingles", area: "aprendizado", title: "Inglês",
      body: "Inglês intermediário, estudando conversação 30 minutos por dia." },
    { id: "treino", area: "saude", title: "Treino",
      body: "Musculação 3x por semana, tentando dormir 7 horas por noite." },
    { id: "familia", area: "relacoes", title: "Família",
      body: "Mora com a parceira, Bia. Os pais moram em Campinas." }
  ],

  // ligações entre notas no grafo (pares de ids)
  rel: [
    ["metas","jarvis"], ["metas","app"], ["metas","treino"], ["metas","trabalho"], ["metas","reserva"],
    ["eu","trabalho"], ["eu","familia"], ["eu","metas"], ["trabalho","jarvis"], ["app","reserva"],
    ["ingles","trabalho"], ["jarvis","app"]
  ]
};
