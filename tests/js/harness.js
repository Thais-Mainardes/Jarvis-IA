/*
 * Mini harness de testes para o navegador (sem dependências).
 * Resultado: escreve em <pre id="out"> e no document.title ("OK" ou "FALHOU").
 */
"use strict";
const T = { pass: 0, fail: 0, lines: [] };
function test(name, fn) {
  try { fn(); T.pass++; T.lines.push("✓ " + name); }
  catch (e) { T.fail++; T.lines.push("✗ " + name + "\n    " + (e && e.message)); }
}
function eq(actual, expected, msg) {
  const a = JSON.stringify(actual), b = JSON.stringify(expected);
  if (a !== b) throw new Error((msg ? msg + ": " : "") + "esperava " + b + ", recebeu " + a);
}
function ok(cond, msg) { if (!cond) throw new Error(msg || "condição falsa"); }
function finish() {
  const summary = (T.fail ? "RESULTADO: FALHOU" : "RESULTADO: OK") + " (" + T.pass + " ok, " + T.fail + " falha(s))";
  document.getElementById("out").textContent = T.lines.join("\n") + "\n\n" + summary;
  document.title = T.fail ? "FALHOU" : "OK";
}
