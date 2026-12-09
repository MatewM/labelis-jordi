/* Pruebas de la lógica pura: node pruebas/nucleo.test.cjs */
const NU = require('../src/nucleo.js');
let fallos = 0;
const ok = (c, t) => { if (!c) { fallos++; console.log('  FALLA ' + t); } };
const eq = (a, b, t) => ok(JSON.stringify(a) === JSON.stringify(b), t + ' → ' + JSON.stringify(a) + ' (esperado ' + JSON.stringify(b) + ')');
const hoy = new Date(2026, 11, 9, 12);            /* miércoles 9-dic-2026 */
const dia = n => new Date(2026, 11, 9 - n, 10).toISOString();
const cfg = NU.AJUSTES;

/* dinero */
eq(NU.parseEur('1.240,50'), 124050, 'miles con punto y decimales con coma');
eq(NU.parseEur('62'), 6200, 'entero'); eq(NU.parseEur('0,09'), 9, 'céntimos'); eq(NU.parseEur('1.240'), 124000, 'punto de miles sin decimales');
eq(NU.parseEur('62.5'), 6250, 'punto decimal'); eq(NU.parseEur('abc'), null, 'no es un importe'); eq(NU.parseEur('-3'), null, 'negativo no');
eq(NU.eur(124050), '1.240,50 €', 'formato'); eq(NU.margen(9900, 6200), 59.7, 'margen sobre coste');
/* días laborables: del viernes 4 al miércoles 9 hay 3 */
eq(NU.diasLab(new Date(2026, 11, 4, 18), hoy), 3, 'salta el fin de semana'); eq(NU.diasLab(hoy, hoy), 0, 'el mismo día');
/* direcciones */
eq(NU.norm('Jordi M. <J.Muntaner@Labelis.es>'), 'jmuntaner@labelis.es', 'normaliza nombre, mayúsculas y puntos');
ok(NU.emailOk('a@b.es') && !NU.emailOk('a@b') && !NU.emailOk('a b@c.es'), 'valida direcciones');

/* tarjetas y etapas */
const fila = o => Object.assign({ id: 'e1', num: 117000, version: 1, status: 'pending_price', mode: 'multiple', createdAt: dia(1), statusSince: dia(1), orderId: 'o1', ped: 78000, title: 'Trabajo', kind: 'sale', client: 'Cliente', parentClient: null, contacts: [], products: [{ id: 'p1', sell: 10000, cost: 6000, qty: 250, calc: 'total', approved: null }], suppliers: [], jobs: [], albaranes: 0 }, o);
const una = (o, f) => { const c = NU.agrupar([fila(o)], cfg)[0]; c.prodNombre = 'Toral'; return NU.etapa(c, f || {}, cfg, hoy); };
const hilo = (rol, ...ms) => ({ rol, msgs: ms.map(([mio, d], i) => ({ id: 'm' + i + rol, mio, f: dia(d), de: mio ? 'yo' : 'otro' })) });
eq(una({}).accion, 'pedir_precio', 'nuevo: pedir precio');
eq(una({}, { hilos: { t: hilo('productor', [true, 1]) } }).etapa, 'espera_precio', 'pedido: esperando precio');
eq(una({}, { hilos: { t: hilo('productor', [true, 6]) } }).accion, 'recordar_productor', 'el productor no contesta: recordatorio');
eq(una({}, { hilos: { t: hilo('productor', [true, 2], [false, 1]) } }).accion, 'enviar_cliente', 'el productor contesta: enviar al cliente');
eq(una({}, { hilos: { t: hilo('productor', [true, 2], [false, 1]) }, leido: { t: 'm1productor' }, pedidoPrecio: { at: dia(2) } }).etapa, 'espera_precio', 'contestación ya leída y sin acción: sigue esperando');
eq(una({ sent: [{ at: dia(1), supplierId: 's1' }] }).etapa, 'espera_precio', 'precio pedido desde el propio ERP');
eq(una({ sent: [{ at: dia(1), supplierId: null }] }).accion, 'pedir_precio', 'un correo del ERP al cliente no es pedir precio');
eq(una({}, { entrada: 'acordado' }).accion, 'enviar_cliente', 'precio acordado: directo al cliente');
eq(una({ status: 'pending_client', statusSince: dia(2) }).estado, 'esperando', 'enviado hace poco: esperando');
eq(una({ status: 'pending_client', statusSince: dia(9) }).accion, 'recordar_cliente', 'el cliente no contesta: recordatorio');
eq(una({ status: 'pending_client' }, { hilos: { t: hilo('cliente', [true, 2], [false, 0]) } }).accion, 'leer_cliente', 'el cliente contesta');
{ const c = NU.agrupar([fila({ status: 'pending_client' })], cfg)[0]; c.prodNombre = 'Toral'; const f = { hilos: { t: hilo('cliente', [true, 2], [false, 0]) } };
  const k = NU.etapa(c, f, cfg, hoy).clave; f.analisis = { clave: k, r: { evento: 'cliente_acepta' } };
  eq(NU.etapa(c, f, cfg, hoy).accion, 'encargar', 'Claude lee que acepta: encargar'); eq(NU.etapa(c, f, cfg, hoy).clave, k, 'la clave no cambia al leerlo');
  f.analisis.r.evento = 'cliente_rechaza'; eq(NU.etapa(c, f, cfg, hoy).accion, 'rechazar', 'Claude lee que no: rechazar');
  f.analisis.r.evento = 'sospechoso'; eq(NU.etapa(c, f, cfg, hoy).accion, 'sospechoso', 'sospechoso: sin respuesta'); }
eq(una({ status: 'approved', approvedAt: dia(0) }).estado, 'toca', 'aprobado hoy: toca encargar');
eq(una({ status: 'approved', approvedAt: dia(6) }).estado, 'descolgado', 'aprobado hace días sin encargar: descolgado');
eq(una({ status: 'approved', approvedAt: dia(6), jobs: [{ id: 'j', status: 'in_progress', supplierId: 's' }] }).etapa, 'hecho', 'producción en curso: hecho');
eq(una({ status: 'pending_price', jobs: [{ id: 'j', status: 'in_progress', supplierId: 's' }] }).etapa, 'hecho', 'producción en curso aunque el presupuesto vaya atrasado');
eq(una({ client: 'BS Alyssa', parentClient: 'Blue Sea Hotels' }).accion, 'encargar', 'Blue Sea: directo a producción');
eq(una({ client: 'División 60x Hospital' , mode: 'single', products: [{ id: 'a', qty: 1, sell: 1 }, { id: 'b', qty: 2, sell: 2 }] }).accion, 'pedir_precio', 'preaprobado con cantidades a elegir: camino normal');
eq(una({ client: 'Bar Abs' }).accion, 'pedir_precio', '«bs» dentro de otra palabra no es Blue Sea');
eq(una({ client: 'BS Alyssa' }, { entrada: 'normal' }).accion, 'pedir_precio', 'se puede quitar el preaprobado');
eq(una({ status: 'price_rejected' }).etapa, 'cerrado', 'rechazado: cerrado');
eq(una({ status: 'pending_client' }, { rechazado: { est: 'e1' } }).etapa, 'cerrado', 'rechazado en el panel: cerrado');
eq(una({ kind: 'restock', client: null, mode: 'single' }).accion, 'pedir_precio', 'reposición: pedir precio');
eq(una({ kind: 'restock', client: null }, { hilos: { t: hilo('productor', [true, 2], [false, 1]) } }).accion, 'aprobar_repo', 'reposición con precio: aprobar y pedir');
eq(una({ kind: 'restock', client: null, status: 'approved', approvedAt: dia(1) }).accion, 'encargar_repo', 'reposición aprobada: confirmar');
{ const f = { pospuesto: '2026-12-10' }; eq(una({}, f).estado, 'esperando', 'pospuesto hasta mañana'); f.pospuesto = '2026-12-09'; eq(una({}, f).estado, 'toca', 'y vuelve al día siguiente'); }

/* correo */
const cards = NU.agrupar([fila({}), fila({ id: 'e2', num: 117001, orderId: 'o2', ped: 78001, ref: 'BS117432-1' })], cfg), idx = NU.indice(cards);
eq([...NU.refs('RE: Pressupost Ref. 78000', idx)], ['o1'], 'encuentra el pedido en el asunto');
eq([...NU.refs('PTO-117001-1 adjunto', idx)], ['o2'], 'y por número de presupuesto');
eq([...NU.refs('Pedido bs117432-1', idx)], ['o2'], 'y por la referencia del cliente');
eq([...NU.refs('Tel. 678000123 y 1.780.001', idx)], [], 'no confunde teléfonos ni importes');
eq(NU.limpia('Hola\n\nEl 7 dic 2026, Jordi escribió:\n> antes'), 'Hola', 'quita lo citado');
eq(NU.sinFirma('Bon dia\n\nJordi Muntaner Gelabert\nTel', cfg.firma), 'Bon dia', 'quita la firma');
eq(NU.idioma('Bon dia, adjunt pressupost. Gràcies'), 'ca', 'catalán'); eq(NU.idioma('Buenos días, adjunto presupuesto. Gracias'), 'es', 'castellano');
const E = NU.estDe(cards[0]);
eq(NU.fugas('Son 100,00 € al cliente', NU.prohibidosPara('productor', E)), ['100,00'], 'venta en un correo al productor');
eq(NU.fugas('Son 250 unidades', NU.prohibidosPara('productor', E)), [], 'una cantidad no es un importe');
eq(NU.fugas('Nos cuesta 60 €', NU.prohibidosPara('cliente', E)), ['60'], 'coste en un correo al cliente');
ok(NU.adjuntoDudoso('presupuesto-PTO-1.pdf', 'productor') && !NU.adjuntoDudoso('pedido-proveedor-PTO-1.pdf', 'productor') && NU.adjuntoDudoso('pedido-proveedor-1.pdf', 'cliente') && !NU.adjuntoDudoso('foto.jpg', 'productor'), 'adjuntos que no tocan');
ok(NU.csv([['a;b', 'c"d']]).includes('"a;b";"c""d"'), 'CSV con comillas');
console.log(fallos ? fallos + ' FALLOS' : 'nucleo: todo bien');
process.exit(fallos ? 1 : 0);
