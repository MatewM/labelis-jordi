/* Monta pruebas/sim.html: el panel de verdad con el simulador delante. Uso: node pruebas/monta.cjs */
const fs = require('fs'), path = require('path');
const raiz = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(raiz, 'plugins/labelis-jordi/skills/panel/panel.html'), 'utf8');
const sim = fs.readFileSync(path.join(__dirname, 'simulador.js'), 'utf8');
const i = html.lastIndexOf('<script>');
fs.writeFileSync(path.join(__dirname, 'sim.html'), html.slice(0, i) + '<script>\n' + sim + '\n</script>\n' + html.slice(i));
console.log('pruebas/sim.html listo');
