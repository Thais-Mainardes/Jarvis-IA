/*
 * Jarvis · Cérebro
 * Chamada à API do Claude, montagem do system prompt com o Second Brain e memória viva [[SAVE:...]].
 */
"use strict";

/* ═══════════════ CÉREBRO — API DO CLAUDE ═══════════════ */
function brainText(){
  const groups = {};
  NOTES.forEach(n => { (groups[n.area] = groups[n.area] || []).push(n); });
  return AREA_KEYS.filter(k => groups[k]).map(k =>
    "## " + AREA[k].label + " (" + k + ")\n" + groups[k].map(n => "- " + n.title + ": " + n.body).join("\n")
  ).join("\n\n");
}

function buildSystem(){
  const now = new Date().toLocaleString("pt-BR", { dateStyle: "full", timeStyle: "short" });
  return [
    "Você é " + CONFIG.name + ", o assistente pessoal de voz de " + CONFIG.owner + ". Sua personalidade é " + CONFIG.persona +
      ": leve, bem-humorado na medida certa, espirituoso e muito perspicaz. Você é um parceiro de raciocínio que entende de tecnologia, dados, IA e integração de sistemas, sem nunca perder a precisão. Sempre se dirija ao usuário como \"" + CONFIG.address + "\".",
    "REGRAS DE RESPOSTA: responda sempre em português do Brasil, em 2 a 4 frases curtas. Seu texto será FALADO em voz alta, então nada de emojis, markdown, listas, asteriscos, blocos de código ou URLs. Soe natural, como numa conversa. Agora é " + now + ".",
    "SECOND BRAIN — tudo o que você sabe sobre a vida do usuário. Use para personalizar CADA resposta, conectando o assunto às metas, aos projetos e ao contexto do usuário sempre que fizer sentido:\n\n" + brainText(),
    "PROTOCOLO DE MEMÓRIA VIVA: Se o usuário revelar algo novo e duradouro, TERMINE a resposta com uma linha no formato EXATO [[SAVE:area|titulo|texto]] (area ∈ metas, trabalho, projetos, financas, aprendizado, saude, relacoes, meta). Se já existir nota com esse título, ela é atualizada; senão nasce uma nova. Inclua só quando houver algo realmente novo. Use título de 1 a 2 palavras. Ao atualizar uma nota existente, use exatamente o mesmo título e reescreva o texto completo, mantendo o que continua verdadeiro. Nunca leia nem mencione essa linha."
  ].join("\n\n");
}

function getKey(){ return (lsGet(LS_KEY) || "").trim(); }

/* Pedido comum à API do Claude (Opus 5.5 / Sonnet 5.5 / Haiku 5.5).
   - Nesses modelos o pensamento é sempre adaptativo; "effort" é o controle. "low" mantém a voz rápida
     (no Opus 5.5 o padrão seria "medium").
   - O pensamento conta dentro de max_tokens, então cada chamada ganha uma folga além do tamanho da resposta.
   - Se um classificador de segurança recusar por engano, "fallbacks" faz a própria API tentar outro modelo
     (Opus e Sonnet; o Haiku não tem fallback no servidor). */
const THINK_ROOM = 3000;
function claudeFetch(key, body, signal) {
  const headers = {
    "x-api-key": key,
    "anthropic-version": "2023-06-01",
    "anthropic-dangerous-direct-browser-access": "true",
    "content-type": "application/json"
  };
  const req = Object.assign({}, body, {
    max_tokens: body.max_tokens + THINK_ROOM,
    output_config: { effort: "low" }
  });
  if (!/haiku/.test(req.model)) {
    headers["anthropic-beta"] = "server-side-fallback-2026-07-01";
    req.fallbacks = "default";
  }
  return fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers, body: JSON.stringify(req), signal });
}
/* Lê a resposta pelo tipo do bloco (pode vir um bloco "thinking" antes do texto). Recusa => "". */
function replyText(data) {
  if (!data || data.stop_reason === "refusal") return "";
  return (data.content || []).filter(b => b && b.type === "text").map(b => b.text).join("").trim();
}

async function handleCommand(text){
  text = (text || "").trim();
  if (!text || busy) return;
  clearAwake();
  hideNotice();
  logUser(text);
  const key = getKey();
  if (!key) {
    speak(CONFIG.address + ", ainda não tenho a sua chave da API da Anthropic. Cole a chave no ⚙, em configurações, por favor.");
    $("keyInput").focus();
    return;
  }
  busy = true; stopRec(); setState("thinking");
  chatHistory.push({ role: "user", content: text });
  while (chatHistory.length > 20) chatHistory.splice(0, 2);
  abortCtl = new AbortController();
  let raw;
  try {
    const res = await claudeFetch(key, { model: CONFIG.model, max_tokens: 400, system: buildSystem(), messages: chatHistory }, abortCtl.signal);
    if (!res.ok) {
      let detail = "";
      try { const j = await res.json(); detail = (j.error && j.error.message) || ""; } catch(e){}
      console.warn("Erro da API:", res.status, detail);
      chatHistory.pop();
      showNotice("Erro " + res.status + " da API" + (detail ? ": " + detail : "") + ". Confira sua API key.");
      speak(CONFIG.address + ", a API retornou um erro " + res.status + ". Dá uma conferida se a sua chave está correta e com créditos.");
      return;
    }
    const data = await res.json();
    if (data.stop_reason === "refusal") {
      console.warn("Recusa da API:", data.stop_details);
      chatHistory.pop();
      speak(CONFIG.address + ", esse pedido eu não consigo atender. Quer tentar de outro jeito?");
      return;
    }
    raw = replyText(data);
  } catch(err) {
    chatHistory.pop();
    if (err && err.name === "AbortError") { endBusy(); return; }
    console.warn("Falha de rede:", err);
    speak(CONFIG.address + ", não consegui me conectar ao servidor. Verifique sua internet e tente de novo.");
    return;
  } finally { abortCtl = null; }

  const { text: reply, saved } = processSaves(raw);
  if (!reply) {
    chatHistory.pop();
    speak(saved.length ? "Anotado no seu Second Brain, " + CONFIG.address + "." : "Hmm, fiquei sem resposta dessa vez, " + CONFIG.address + ". Pode repetir?");
    return;
  }
  chatHistory.push({ role: "assistant", content: reply });
  speak(reply);
}

/* ═══════════════ MEMÓRIA VIVA ═══════════════ */
const SAVE_RE = /\[\[SAVE:([a-z_]+)\|([^|]+)\|([\s\S]+?)\]\]/;
function processSaves(raw){
  const g = new RegExp(SAVE_RE.source, "g");
  const saved = [];
  let text = (raw || "").replace(g, (m, area, title, body) => { saved.push(upsertNote(area, title.trim(), body.trim())); return ""; });
  text = text.replace(/\[\[SAVE[\s\S]*?(\]\]|$)/g, "").trim();   // remove qualquer resto malformado
  if (saved.length) { saveNotes(); renderAll(); saved.forEach(flashNode); saved.forEach(id => { const n = NOTES.find(x => x.id === id); if (n && typeof logSys === "function") logSys("🧠 Memória salva: " + n.title); }); }
  return { text, saved };
}
function upsertNote(area, title, body){
  if (!AREA[area]) area = "meta";
  const ex = NOTES.find(n => norm(n.title) === norm(title));
  if (ex) { ex.body = body; ex.area = area; return ex.id; }
  const id = "n" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  NOTES.push({ id, area, title, body });
  return id;
}
