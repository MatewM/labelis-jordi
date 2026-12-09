/* nucleo.js · lógica pura del panel: sin pantalla y sin conectores. Se prueba con node (pruebas/nucleo.test.mjs). */
const NU = (() => {
  const ETAPAS = [
    { id: 'pedir', n: 'Pedir precio' },
    { id: 'espera_precio', n: 'Esperando precio' },
    { id: 'enviar', n: 'Enviar al cliente' },
    { id: 'espera_cliente', n: 'Esperando al cliente' },
    { id: 'producir', n: 'Aceptado: a producción' }
  ];
  const LANZADA = ['in_progress', 'finished', 'shipping_ordered', 'picked_up'];
  const ABIERTO = ['pending_price', 'pending_client', 'approved'];
  const ESTADO_ERP = { pending_price: 'Pendiente precio', pending_client: 'Pendiente cliente', approved: 'Aprobado', substituted: 'Sustituido', price_rejected: 'Rechazado precio', cancelled: 'Anulado' };
  const AJUSTES = {
    prueba: true,
    firma: 'Jordi Muntaner Gelabert\nDirector comercial\nTel. 670 315 062\njmuntaner@labelis.es\nCarrer Jaume Lladós 22 · 07313 Selva',
    cc: 'admin@labelis.es',
    mios: '',
    internos: 'labelis.es',
    desde: '2026-11-01',
    plazoProd: 3,
    plazoCli: 5,
    diasCorreo: 45,
    espera: 10,
    preaprobados: 'bs, blue sea, bluesea, urban sea, división 60, fundación hospital'
  };

  /* ---------- direcciones ---------- */
  const norm = a => {
    let s = String(a || '').trim().toLowerCase();
    const m = s.match(/<([^>]+)>/); if (m) s = m[1].trim();
    const i = s.lastIndexOf('@');
    return i < 0 ? s : s.slice(0, i).replace(/\./g, '') + s.slice(i);
  };
  const dominio = a => { const s = norm(a); const i = s.lastIndexOf('@'); return i < 0 ? '' : s.slice(i + 1); };
  const emailOk = a => /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(String(a || '').trim());
  const lista = s => String(s || '').split(/[,;\s]+/).map(x => x.trim()).filter(Boolean);

  /* ---------- dinero y fechas ---------- */
  const eur = c => {
    if (c == null || isNaN(c)) return '—';
    const neg = c < 0; c = Math.abs(Math.round(c));
    return (neg ? '-' : '') + String(Math.floor(c / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + String(c % 100).padStart(2, '0') + ' €';
  };
  const num2 = c => (c == null || isNaN(c)) ? '' : (Math.round(c) / 100).toFixed(2).replace('.', ',');
  const parseEur = s => {
    s = String(s ?? '').replace(/[€\s]|eur(os?)?/gi, '');
    if (!s || !/^\d[\d.,]*$/.test(s)) return null;
    if (s.includes(',') && s.includes('.')) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    else if (s.includes(',')) s = s.replace(',', '.');
    else if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    const n = Number(s);
    return isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
  };
  const margen = (venta, coste) => (venta != null && coste) ? Math.round((venta - coste) / coste * 1000) / 10 : null;
  const soloDia = d => { const x = new Date(d); return new Date(x.getFullYear(), x.getMonth(), x.getDate()); };
  const diasLab = (desde, hasta) => {
    if (!desde) return 0;
    let a = soloDia(desde); const b = soloDia(hasta || new Date()); let n = 0;
    if (isNaN(a) || isNaN(b)) return 0;
    while (a < b) { a = new Date(a.getFullYear(), a.getMonth(), a.getDate() + 1); const w = a.getDay(); if (w !== 0 && w !== 6) n++; }
    return n;
  };
  const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const fecha = (iso, hoy) => {
    if (!iso) return '';
    const d = new Date(iso); if (isNaN(d)) return '';
    const h = soloDia(hoy || new Date()), x = soloDia(d), dif = Math.round((h - x) / 864e5);
    const hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    if (dif === 0) return 'hoy ' + hm;
    if (dif === 1) return 'ayer ' + hm;
    return d.getDate() + '-' + MES[d.getMonth()];
  };
  const isoDia = d => { const x = new Date(d || Date.now()); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
  const mayor = (...v) => v.filter(Boolean).map(String).sort().pop() || null;

  /* ---------- tarjetas ---------- */
  const linea = p => ({ id: p.id, name: p.name || '', desc: p.desc || '', sell: p.sell, cost: p.cost, qty: p.qty, calc: p.calc, approved: !!p.approved, cat: p.cat || null, sup: p.sup || null });
  const presu = r => ({
    id: r.id, num: r.num, version: r.version, pto: 'PTO-' + r.num + '-' + r.version, status: r.status, mode: r.mode,
    createdAt: r.createdAt, statusSince: r.statusSince || r.createdAt, approvedAt: r.approvedAt || null, campos: r.campos || null,
    products: (r.products || []).map(linea), suppliers: r.suppliers || [], sent: r.sent || [], prev: r.prev || [], prevSupplier: r.prevSupplier || null
  });
  const esPre = (c, cfg) => {
    const txt = ' ' + (c.client + ' | ' + c.parent).toLowerCase();
    return String(cfg.preaprobados || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean)
      .some(p => { const i = txt.indexOf(p); return i > 0 && !/[a-z0-9áéíóúüñç]/.test(txt[i - 1]); });
  };
  function agrupar(rows, cfg) {
    const por = new Map();
    for (const r of rows || []) { const k = r.orderId || 'e-' + r.id; if (!por.has(k)) por.set(k, []); por.get(k).push(r); }
    const cards = [];
    for (const [k, rs] of por) {
      rs.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      const r0 = rs.find(r => ABIERTO.includes(r.status)) || rs[0];
      const c = {
        id: k, orderId: r0.orderId || null, ped: r0.ped || null, title: r0.title || '', kind: r0.kind || 'sale', ref: r0.ref || '',
        client: r0.client || r0.tempClient || (r0.kind === 'restock' ? 'Reposición de stock' : '(sin cliente)'), clientId: r0.clientId || null, parent: r0.parentClient || '',
        contacts: r0.contacts || [], jobs: r0.jobs || [], albaranes: r0.albaranes || 0, producto: r0.restockName || '', ests: rs.map(presu), estId: r0.id
      };
      c.entrada = c.kind === 'restock' ? 'reposicion' : (esPre(c, cfg) ? 'preaprobado' : 'normal');
      cards.push(c);
    }
    return cards;
  }
  const estDe = c => c.ests.find(e => e.id === c.estId) || c.ests[0] || null;
  const escalado = E => E && E.mode === 'single' && E.products.length > 1;
  const total = E => {
    if (!E || !E.products.length) return null;
    if (escalado(E)) { const a = E.products.find(p => p.approved); return a ? a.sell : null; }
    return E.products.reduce((s, p) => s + (p.sell || 0), 0);
  };
  const totalTxt = E => {
    if (!E || !E.products.length) return '—';
    if (!E.products.some(p => p.sell)) { const cs = E.products.map(p => p.cost || 0).filter(Boolean).sort((a, b) => a - b); return cs.length ? 'coste ' + eur(cs[0]) + (cs.length > 1 ? ' – ' + eur(cs[cs.length - 1]) : '') : 'sin precio'; }
    if (escalado(E) && !E.products.some(p => p.approved)) { const v = E.products.map(p => p.sell || 0).sort((a, b) => a - b); return eur(v[0]) + ' – ' + eur(v[v.length - 1]); }
    return eur(total(E));
  };
  const todoCatalogo = E => !!E && E.products.length > 0 && E.products.every(p => p.cat);
  const fichaTecnica = E => (E && Array.isArray(E.campos) ? E.campos : []).filter(c => c && c.value && !/observ|condic/i.test(c.label || '')).map(c => c.label + ': ' + String(c.value).replace(/\s*\n\s*/g, ' / ')).join(' · ');

  function productor(card, ficha, sups) {
    const E = estDe(card), by = id => (sups || []).find(s => s.id === id);
    const mk = (s, origen) => s ? { id: s.id, name: s.name, emails: s.emails || [], origen } : null;
    const j = (card.jobs || []).filter(x => x.supplierId && x.status !== 'cancelled').sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))[0];
    if (j) return mk(by(j.supplierId) || { id: j.supplierId, name: j.supplier }, 'el de la producción');
    if (ficha && ficha.prod) return mk(by(ficha.prod), 'elegido en el panel');
    if (E && E.suppliers.length === 1) return mk(by(E.suppliers[0].id) || E.suppliers[0], 'el del presupuesto');
    const ps = E ? [...new Set(E.products.map(p => p.sup).filter(Boolean))] : [];
    if (ps.length === 1) return mk(by(ps[0]), 'el del producto');
    if (E && E.prevSupplier) return mk(by(E.prevSupplier), 'el de la última vez');
    if (card.kind === 'restock' || todoCatalogo(E)) return mk((sups || []).find(s => /toral/i.test(s.name)), 'guarda el stock');
    return null;
  }

  /* ---------- lo que dicen los hilos ---------- */
  function senales(f) {
    const r = { mioProd: null, suyoProd: null, mioCli: null, suyoCli: null, novProd: null, novCli: null };
    for (const [tid, t] of Object.entries((f && f.hilos) || {})) {
      if (t.rol !== 'productor' && t.rol !== 'cliente') continue;
      const P = t.rol === 'productor', ms = t.msgs || [];
      for (const m of ms) { const k = (m.mio ? 'mio' : 'suyo') + (P ? 'Prod' : 'Cli'); if (!r[k] || m.f > r[k]) r[k] = m.f; }
      const u = ms[ms.length - 1];
      if (u && !u.mio && ((f.leido || {})[tid] !== u.id)) { const k = P ? 'novProd' : 'novCli'; if (!r[k] || u.f > r[k].f) r[k] = { tid, id: u.id, f: u.f, de: u.de, nom: u.nom || '' }; }
    }
    return r;
  }
  const clave = (card, f) => { const E = estDe(card), s = senales(f || {}); return [E ? E.id : '', E ? E.status : '', s.novProd ? s.novProd.id : '', s.novCli ? s.novCli.id : '', (f && f.entrada) || '', card.entrada].join('|'); };

  function etapaBase(card, f, cfg, hoy, ev) {
    const E = estDe(card), s = senales(f), P = card.prodNombre || 'el productor';
    const out = (etapa, estado, sig, accion, dias) => ({ etapa, estado, sig, accion: accion || null, dias: dias || 0 });
    if (!E) return out('cerrado', '', '', null);
    const st = E.status, repo = card.kind === 'restock';
    /* los correos que salieron desde el propio ERP también cuentan: al productor (precio pedido) o al cliente (presupuesto enviado) */
    const erpProd = mayor(...(E.sent || []).filter(x => x && x.supplierId).map(x => x.at)), erpCli = mayor(...(E.sent || []).filter(x => x && !x.supplierId).map(x => x.at));
    if (!ABIERTO.includes(st)) return out('cerrado', '', ESTADO_ERP[st] || st, null);
    if (f.rechazado && f.rechazado.est === E.id) return out('cerrado', '', 'Rechazado', null);
    /* si la producción ya está en marcha o hay albarán, está encargado aunque el presupuesto vaya atrasado en el ERP */
    if (f.encargado || (!repo && ((card.jobs || []).some(j => LANZADA.includes(j.status)) || card.albaranes > 0))) return out('hecho', '', 'Encargado', null, diasLab(E.approvedAt || E.statusSince, hoy));
    if (st === 'approved') {
      const d = diasLab(E.approvedAt || E.statusSince, hoy);
      if (repo) return d > 5 ? out('hecho', '', 'Aprobada', null, d) : out('producir', 'toca', 'Reposición aprobada: confirmar el pedido a ' + P, 'encargar_repo', d);
      return d >= 1 ? out('producir', 'descolgado', 'Aceptado hace ' + d + ' d y sin encargar', 'encargar', d) : out('producir', 'toca', 'Aceptado: encargar a ' + P, 'encargar', d);
    }
    if (ev === 'sospechoso') return out(st === 'pending_client' ? 'espera_cliente' : 'espera_precio', 'descolgado', 'Correo sospechoso: léelo antes de hacer nada', 'sospechoso');
    /* un presupuesto con varias cantidades a elegir es un presupuesto de verdad, aunque el cliente sea de los preaprobados */
    const elegir = escalado(E) && !E.products.some(p => p.approved);
    if (!repo && (f.entrada === 'preaprobado' || (card.entrada === 'preaprobado' && !f.entrada && !elegir)))
      return out('producir', 'toca', 'Preaprobado: directo a producción', 'encargar', diasLab(E.createdAt, hoy));
    if (st === 'pending_client' && !repo) {
      if (s.novCli) {
        if (ev === 'cliente_acepta') return out('producir', 'toca', 'El cliente acepta: encargar a ' + P, 'encargar');
        if (ev === 'cliente_rechaza') return out('espera_cliente', 'toca', 'El cliente dice que no: marcar rechazado', 'rechazar');
        if (ev === 'cliente_pide_cambio' || ev === 'cliente_pregunta') return out('enviar', 'toca', 'El cliente pide algo: contestar', 'responder_cliente');
        return out('espera_cliente', 'toca', 'El cliente ha contestado', 'leer_cliente');
      }
      const d = diasLab(mayor(E.statusSince, s.mioCli, f.enviadoCliente && f.enviadoCliente.at, erpCli), hoy);
      return d >= cfg.plazoCli ? out('espera_cliente', 'descolgado', 'Sin respuesta del cliente desde hace ' + d + ' d', 'recordar_cliente', d)
        : out('espera_cliente', 'esperando', 'Esperando al cliente' + (d ? ' (' + d + ' d)' : ''), null, d);
    }
    if (f.entrada === 'acordado') return repo ? out('producir', 'toca', 'Precios puestos: elige cantidad y pide', 'aprobar_repo') : out('enviar', 'toca', 'Enviar el presupuesto al cliente', 'enviar_cliente');
    const pedido = mayor(f.pedidoPrecio && f.pedidoPrecio.at, s.mioProd, erpProd);
    if (pedido) {
      if (s.novProd) {
        if (ev === 'productor_pregunta') return out('espera_precio', 'toca', P + ' pregunta algo: contestar', 'responder_productor');
        return repo ? out('producir', 'toca', P + ' ha dado precio: elige cantidad y pide', 'aprobar_repo') : out('enviar', 'toca', P + ' ha contestado: pon el coste y envía al cliente', 'enviar_cliente');
      }
      const d = diasLab(pedido, hoy);
      return d >= cfg.plazoProd ? out('espera_precio', 'descolgado', P + ' no contesta desde hace ' + d + ' d', 'recordar_productor', d)
        : out('espera_precio', 'esperando', 'Esperando precio de ' + P + (d ? ' (' + d + ' d)' : ''), null, d);
    }
    return out('pedir', 'toca', 'Pedir precio a ' + P, 'pedir_precio', diasLab(E.createdAt, hoy));
  }
  function etapa(card, ficha, cfg, hoy) {
    const f = ficha || {}, r0 = etapaBase(card, f, cfg, hoy, null);
    const k = clave(card, f) + '|' + (r0.accion || '');
    const ev = (f.analisis && f.analisis.clave === k && f.analisis.r) ? f.analisis.r.evento : null;
    const r = ev && ev !== 'ninguno' ? etapaBase(card, f, cfg, hoy, ev) : r0;
    r.clave = k; r.ev = ev; r.accion0 = r0.accion;
    if (r.accion && r.estado) {
      if (f.pospuesto && f.pospuesto > isoDia(hoy)) { r.estado = 'esperando'; r.sig = 'Pospuesto · ' + r.sig; r.pausa = true; }
      else if ((f.descartes || []).includes(k + '|' + r.accion)) { r.estado = 'esperando'; r.sig = 'Sin acción · ' + r.sig; r.pausa = true; }
    }
    return r;
  }

  /* ---------- correo ---------- */
  function refs(texto, idx) {
    const out = new Set();
    for (const m of String(texto || '').matchAll(/(?<![\d.,])(\d{5,6})(?![\d])/g)) {
      const n = Number(m[1]);
      if (idx.peds.has(n)) out.add(idx.peds.get(n));
      else if (idx.ptos.has(n)) for (const id of idx.ptos.get(n)) out.add(id);
    }
    if (idx.ext && idx.ext.size) { const t = String(texto || '').toLowerCase(); for (const [r, id] of idx.ext) if (t.includes(r)) out.add(id); }
    return out;
  }
  function indice(cards) {
    const peds = new Map(), ptos = new Map(), ext = new Map(), rep = new Set();
    for (const c of cards) {
      if (c.ped) peds.set(Number(c.ped), c.id);
      /* la referencia del cliente (su número de pedido) también identifica, si es larga y no se repite */
      const r = String(c.ref || '').trim().toLowerCase();
      if (r.length >= 6 && /\d{4}/.test(r)) { if (ext.has(r)) rep.add(r); else ext.set(r, c.id); }
      for (const e of c.ests) { if (!ptos.has(e.num)) ptos.set(e.num, new Set()); ptos.get(e.num).add(c.id); }
    }
    for (const [n, s] of ptos) if (s.size > 1 || peds.has(n)) ptos.delete(n); /* un PTO que sale en varios pedidos no identifica a ninguno */
    for (const r of rep) ext.delete(r);
    return { peds, ptos, ext };
  }
  const CORTE = /^(el .{4,90} escribi[oó]:|on .{4,90} wrote:|el dia .{4,90} va escriure:|missatge de .{2,80}:|-{2,}\s*(original message|mensaje original|missatge original).*|(de|from|enviado el|enviat el|sent):\s.+)$/i;
  function limpia(cuerpo, max) {
    const out = [];
    for (const l of String(cuerpo || '').replace(/\r/g, '').split('\n')) {
      const t = l.trim();
      if (CORTE.test(t)) break;
      if (t.startsWith('>') || /^<file:\/\//i.test(t) || /^\[cid:/i.test(t)) continue;
      out.push(l.replace(/\s+$/, ''));
    }
    let s = out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    if (max && s.length > max) s = s.slice(0, max) + '…';
    return s;
  }
  function sinFirma(cuerpo, firma) {
    const l1 = String(firma || '').split('\n')[0].trim().toLowerCase();
    if (!l1) return cuerpo;
    const ls = String(cuerpo || '').split('\n'); const i = ls.findIndex(l => l.trim().toLowerCase() === l1);
    return (i > 0 ? ls.slice(0, i) : ls).join('\n').trim();
  }
  const desent = s => String(s || '').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  const CA = /\b(amb|gràcies|gracies|bon dia|bones|adjunt|pressupost|feina|això|aquesta|aquest|qualsevol|dubte|dius|comanda|feim|preu|moltes|salutacions|vos|he)\b/gi;
  const ES = /\b(gracias|buenos|buenas|adjunto|presupuesto|trabajo|cualquier|duda|saludos|hola|precio|muchas|con|los|del|quedamos|necesitamos)\b/gi;
  const idioma = t => { const s = String(t || ''); const a = (s.match(CA) || []).length, b = (s.match(ES) || []).length; return a > b ? 'ca' : b > a ? 'es' : null; };

  /* importes que no pueden salir en un correo: devuelve los que aparecen en el texto */
  function fugas(texto, prohibidos) {
    const malos = new Set((prohibidos || []).filter(c => c != null && c >= 100));
    if (!malos.size) return [];
    const out = [];
    for (const m of String(texto || '').matchAll(/\d{1,3}(?:[.\s]\d{3})+(?:,\d{1,4})?|\d+(?:[.,]\d{1,4})?/g)) {
      const c = parseEur(m[0].replace(/\s/g, ''));
      if (c != null && malos.has(c) && !out.includes(m[0])) out.push(m[0]);
    }
    return out;
  }
  function prohibidosPara(dest, E) {
    if (!E) return [];
    const v = [];
    for (const p of E.products) {
      const x = dest === 'productor' ? p.sell : p.cost;
      if (x) { v.push(x); if (p.qty) v.push(Math.round(x / p.qty)); }
    }
    if (dest === 'productor') { const t = total(E); if (t) v.push(t); }
    /* un importe que coincide con el otro lado (coste = venta) o con una cantidad no se puede distinguir: no se marca */
    const otros = new Set(E.products.flatMap(p => [dest === 'productor' ? p.cost : p.sell, p.qty ? p.qty * 100 : null]).filter(Boolean));
    return [...new Set(v)].filter(x => !otros.has(x));
  }
  /* el nombre de un adjunto que no debería ir a ese destinatario */
  function adjuntoDudoso(nombre, dest) {
    const n = String(nombre || '').toLowerCase();
    if (!/\.pdf$/.test(n)) return null;
    if (dest === 'productor' && !/proveedor|petici[oó]n|artes?[ _-]?final|maqueta|prueba|dise[ñn]o/.test(n)) return 'No parece la hoja del pedido. Al productor no le puede llegar el presupuesto, la comanda ni una factura del cliente.';
    if (dest === 'cliente' && /proveedor|petici[oó]n/.test(n)) return 'Parece la hoja para el productor, que puede llevar nuestros costes. Al cliente va el presupuesto.';
    return null;
  }

  /* ---------- textos de reserva (si Claude no está disponible) ---------- */
  function plantilla(accion, lang, d) {
    const ca = lang !== 'es', ref = d.ped ? 'Ref. ' + d.ped : '', G = ca ? 'Gràcies' : 'Gracias', re = d.asuntoHilo ? 'RE: ' + String(d.asuntoHilo).replace(/^(re|rv|fw|fwd):\s*/i, '') : null;
    const T = {
      pedir_precio: [ca ? 'Pressupost ' + ref : 'Presupuesto ' + ref, ca ? 'Bon dia,\nme pots fer preu d\'aquesta feina? Adjunt full de comanda.' : 'Buenos días,\n¿me puedes pasar precio de este trabajo? Adjunto hoja del pedido.'],
      recordar_productor: [re || (ca ? 'Pressupost ' + ref : 'Presupuesto ' + ref), ca ? 'Bon dia,\nhas pogut mirar es preu d\'aquesta feina?' : 'Buenos días,\n¿has podido mirar el precio de este trabajo?'],
      enviar_cliente: [re || (ca ? 'Pressupost ' + ref : 'Presupuesto ' + ref), ca ? 'Bon dia,\nadjunt pressupost sol·licitat. Qualsevol dubte me dius.' : 'Buenos días,\nadjunto el presupuesto solicitado. Cualquier duda me dices.'],
      recordar_cliente: [re || (ca ? 'Pressupost ' + ref : 'Presupuesto ' + ref), ca ? 'Bon dia,\nhas pogut mirar es pressupost? Si vols canviar qualque cosa, me dius.' : 'Buenos días,\n¿has podido mirar el presupuesto? Si quieres cambiar algo, me dices.'],
      encargar: ['Pedido ' + ref, d.stock ? (ca ? 'Pedido per preparar. Adjunt full de comanda.' : 'Pedido para preparar. Adjunto hoja del pedido.') : (ca ? 'Bon dia,\nte pas aquesta feina per fer. Adjunt full de comanda.' : 'Buenos días,\nte paso este trabajo para hacer. Adjunto hoja del pedido.')],
      aprobar_repo: ['Pedido ' + ref, ca ? 'Bon dia,\nd\'aquesta feina en feim ' + (d.cantidad || '…') + ' unitats. Adjunt full de comanda.' : 'Buenos días,\nde este trabajo hacemos ' + (d.cantidad || '…') + ' unidades. Adjunto hoja del pedido.'],
      encargar_repo: ['Pedido ' + ref, ca ? 'Bon dia,\nd\'aquesta feina en feim ' + (d.cantidad || '…') + ' unitats. Adjunt full de comanda.' : 'Buenos días,\nde este trabajo hacemos ' + (d.cantidad || '…') + ' unidades. Adjunto hoja del pedido.'],
      responder_cliente: [re || ref, ''], responder_productor: [re || ref, ''], leer_cliente: [re || ref, ''], rechazar: [re || ref, '']
    };
    const t = T[accion] || [re || ref, ''];
    return { asunto: t[0].trim(), cuerpo: t[1] ? t[1] + '\n\n' + G : '' };
  }

  /* ---------- lista para descargar ---------- */
  function csv(filas) {
    const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const cab = ['Pedido', 'Presupuesto', 'Cliente', 'Trabajo', 'Importe', 'Estado en el ERP', 'Etapa', 'Situación', 'Días', 'Productor', 'Enlace'];
    return '﻿' + [cab, ...filas].map(r => r.map(q).join(';')).join('\r\n');
  }

  return { ETAPAS, LANZADA, ABIERTO, ESTADO_ERP, AJUSTES, norm, dominio, emailOk, lista, eur, num2, parseEur, margen, diasLab, fecha, isoDia, mayor,
    agrupar, estDe, escalado, total, totalTxt, todoCatalogo, fichaTecnica, productor, senales, clave, etapa, refs, indice, limpia, sinFirma, desent, idioma, fugas, prohibidosPara, adjuntoDudoso, plantilla, csv };
})();
if (typeof module !== 'undefined') module.exports = NU;
