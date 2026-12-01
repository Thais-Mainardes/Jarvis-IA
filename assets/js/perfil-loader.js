/*
 * Jarvis · Carregador de perfil
 * O config/perfil.exemplo.js sempre carrega antes; o config/perfil.js (pessoal, fora do Git) o sobrescreve.
 * Com ?demo na URL, só o exemplo é usado (prints sem dados pessoais).
 */
if (!/[?&]demo\b/.test(location.search)) document.write('<script src="config/perfil.js"><\/script>');
