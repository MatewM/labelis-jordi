/* Monta panel.html (una sola página, con su CSS, su código y las reglas dentro) a partir de src/ y de las reglas.
   Uso: node build.mjs   ·   La versión sale de plugins/labelis-jordi/.claude-plugin/plugin.json */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const raiz = dirname(fileURLToPath(import.meta.url));
const lee = (...p) => readFileSync(join(raiz, ...p), 'utf8');
const skill = ['plugins', 'labelis-jordi', 'skills', 'panel'];
const version = JSON.parse(lee('plugins', 'labelis-jordi', '.claude-plugin', 'plugin.json')).version;
const textos = { reglas: lee(...skill, 'reglas', 'presupuestos.md').trim(), estilo: lee(...skill, 'reglas', 'estilo.md').trim() };
const js = ['const TEXTOS = ' + JSON.stringify(textos).replace(/</g, '\\u003c') + ';']
  .concat(['nucleo.js', 'datos.js', 'motor.js', 'ui.js'].map(f => lee('src', f).trim())).join('\n\n');
if (/<\/script/i.test(js)) throw new Error('El código lleva un cierre de script dentro: rompería la página.');
const css = lee('src', 'panel.css').trim();
const html = lee('src', 'panel.tmpl.html')
  .replace('__VERSION__', () => version).replace('__CSS__', () => css).replace('__JS__', () => js);
writeFileSync(join(raiz, ...skill, 'panel.html'), html);
console.log('panel.html ' + version + ' · ' + Math.round(Buffer.byteLength(html) / 1024) + ' KB');
