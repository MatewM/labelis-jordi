/* ui.js · la pantalla. Lo que se pinta sale de M.S; lo que Jordi escribe vive en U hasta que pulsa. */
(() => {
  const S = M.S;
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const VERSION = (document.querySelector('meta[name="panel-version"]') || {}).content || '';
  const U = { listo: false, abierta: null, q: '', solo: false, b: {}, vistaP: {}, pidiendo: {}, errProp: {}, env: {}, hecho: null, precios: {}, menu: false, confirma: null, busca: null, bcq: '', indica: '', aviso: null, pdf: {}, ocupado: {}, dictando: null, verSuelto: null, quitaPrueba: false };
  const cache = {};
  const ROL = { productor: 'Productor', cliente: 'Cliente', otro: 'Otro', interno: 'De casa' };
  const PASO = { pend: 'Pendiente', haciendo: 'Haciendo…', ok: 'Hecho', ya: 'Ya estaba', sim: 'Simulado', error: 'Error' };
  const ORDEN = { descolgado: 0, toca: 1, esperando: 2, '': 3 };
  const cant = q => q != null ? Number(q).toLocaleString('es-ES') + ' u' : 'sin cantidad';
  const kb = n => n > 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
  const hace = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'ahora mismo' : m < 60 ? 'hace ' + m + ' min' : 'hace ' + Math.round(m / 60) + ' h'; };
  const nota = (tipo, html) => `<div class="note ${tipo}">${html}</div>`;
  const pedTxt = c => c.ped ? 'PED-' + c.ped : NU.estDe(c).pto;

  /* pinta una zona solo si ha cambiado, y devuelve el foco a donde estaba */
  function pon(id, html) {
    const el = $(id); if (!el || cache[id] === html) return;
    const a = document.activeElement; let foco = null;
    if (a && el.contains(a)) foco = a.id ? { sel: '#' + CSS.escape(a.id), s: a.selectionStart, e: a.selectionEnd } : a.dataset && a.dataset.a ? { sel: '[data-a="' + a.dataset.a + '"]' + ['q', 'tid', 'id', 't'].filter(k => a.dataset[k]).map(k => '[data-' + k + '="' + CSS.escape(a.dataset[k]) + '"]').join('') } : null;
    el.innerHTML = html; cache[id] = html;
    if (foco) { const n = el.querySelector(foco.sel); if (n) { n.focus({ preventScroll: true }); try { if (foco.s != null) n.setSelectionRange(foco.s, foco.e); } catch (e) { /* no todos los campos tienen selección */ } } }
  }
  const pone = (id, v) => { const el = $(id); if (el && el.value !== v) el.value = v; };
  async function hacer(fn) { try { await fn(); } catch (e) { U.aviso = { tipo: 'bad', t: (e && e.message) || String(e) }; } pintar(); }

  /* ---------- cabecera y avisos ---------- */
  function cabecera() {
    const n = e => S.cards.filter(c => c.et && c.et.estado === e).length;
    const hoy = S.hoy.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
    const rev = S.revisando ? (S.paso || 'Revisando…') : S.ultima ? 'revisado ' + hace(S.ultima) + (S.con && S.con.gmail ? ' (ERP y Gmail)' : ' (solo el ERP)') : 'sin revisar todavía';
    pon('cab', `<div class="top"><div><h1>Presupuestos</h1><p class="sub">${esc(hoy[0].toUpperCase() + hoy.slice(1))} · ${esc(rev)}</p></div>
      <div class="counts"><div class="cnt hot"><b>${n('toca')}</b><span>me toca a mí</span></div><div class="cnt red"><b>${n('descolgado')}</b><span>descolgados</span></div><div class="cnt"><b>${n('esperando')}</b><span>esperando</span></div></div></div>
      ${S.cfg.prueba ? '<p class="prueba"><span><b>Modo prueba.</b> Nada cambia en el ERP y los correos solo te llegan a ti.</span><button class="lnk" data-a="ajustes">Quitarlo en Ajustes</button></p>' : ''}`);
    const r = $('b-revisar'); if (r) { r.disabled = S.revisando || !(S.con && S.con.erp); r.textContent = S.revisando ? 'Revisando…' : 'Revisar ahora'; }
    const d = $('b-lista'); if (d) d.hidden = !(D.dl && S.cards.length);
  }
  function avisos() {
    const c = S.con, h = [];
    if (!U.listo) h.push(nota('ok', '<span class="spin"></span> Conectando con Claude…'));
    else if (!c || !c.claude) h.push(nota('bad', '<p><b>Este panel funciona dentro de Claude.</b></p><p>Ábrelo desde tu cuenta de Claude: escribe «/panel» en un chat y abre el panel que te enseña.</p>'));
    else if (!c.erp) h.push(nota('bad', '<p><b>Falta el conector del ERP de Labelis.</b></p><ol><li>En Claude, entra en Ajustes › Conectores y conecta el ERP de Labelis.</li><li>Vuelve a un chat y escribe «/panel».</li></ol>' + (c.error ? '<p class="meta">' + esc(c.error) + '</p>' : '')));
    else {
      if (c.faltanErp.length) h.push(nota(c.faltanErp.includes('run_readonly_sql') ? 'bad' : '', '<p><b>Al panel le faltan permisos del ERP</b> (' + esc(c.faltanErp.join(', ')) + ').</p><p>Escribe «/panel» en Claude para que los vuelva a pedir.</p>'));
      if (!c.gmail) h.push(nota('', '<p><b>Gmail no está conectado.</b> El panel enseña los presupuestos del ERP, pero no ve los correos ni puede enviar.</p><p>Conéctalo en Claude (Ajustes › Conectores) y escribe «/panel».</p>'));
      else if (c.faltanGmail.length) h.push(nota('', '<p><b>Al panel le faltan permisos de Gmail</b> (' + esc(c.faltanGmail.join(', ')) + ').</p><p>Escribe «/panel» en Claude para que los vuelva a pedir.</p>'));
      if (!c.sample) h.push(nota('', 'Claude no está disponible en esta vista: el panel propone los correos con plantillas y no lee por ti los correos nuevos.'));
      if (!c.db) h.push(nota('', 'La memoria del panel no está disponible en esta vista: lo que marques no se guardará al cerrar.'));
      else if (c.memoriaRota) h.push(nota('bad', '<p><b>No se ha podido leer bien la memoria del panel.</b> Para no pisarla, hoy no se guarda nada y el panel trabaja en modo prueba.</p><p>Recarga la página; si sigue igual, escribe «/panel» en Claude.</p>'));
    }
    if (S.error) h.push(nota('bad', esc(S.error) + ' <button class="lnk" data-a="revisar">Reintentar</button>'));
    if (S.avisoCorreo) h.push(nota('', esc(S.avisoCorreo)));
    if (U.aviso) h.push(nota(U.aviso.tipo, '<span role="status">' + esc(U.aviso.t) + '</span> <button class="lnk" data-a="cerraraviso">Vale</button>'));
    pon('avisos', h.join(''));
  }

  /* ---------- la lista ---------- */
  function visibles() {
    const q = U.q.trim().toLowerCase();
    return S.cards.filter(c => c.et && NU.ETAPAS.some(e => e.id === c.et.etapa))
      .filter(c => !U.solo || c.et.estado === 'toca' || c.et.estado === 'descolgado')
      .filter(c => !q || [c.client, c.parent, 'PED-' + c.ped, c.title, NU.estDe(c).pto, c.ref, c.prod ? c.prod.name : ''].join(' ').toLowerCase().includes(q));
  }
  function ticket(c) {
    const E = NU.estDe(c), et = c.et, f = M.ficha(c.id), tags = [];
    if (c.sen && (c.sen.novProd || c.sen.novCli)) tags.push('<span class="tag nuevo">Correo nuevo</span>');
    if (c.kind === 'restock') tags.push('<span class="tag">Reposición</span>');
    else if (f.entrada === 'preaprobado' || (c.entrada === 'preaprobado' && !f.entrada && et.accion === 'encargar')) tags.push('<span class="tag">Preaprobado</span>');
    if (c.ests.filter(e => NU.ABIERTO.includes(e.status)).length > 1) tags.push('<span class="tag">Varios presupuestos</span>');
    return `<button class="tk ${esc(et.estado)}" data-a="abrir" data-id="${esc(c.id)}" ${c.id === U.abierta ? 'aria-current="true"' : ''}>
      <span class="r1"><span>${esc(pedTxt(c))}</span><span>${et.dias ? et.dias + ' d' : 'hoy'}</span></span>
      <span class="t">${esc(c.client)}</span><span class="n">${esc(c.title)} · ${esc(NU.totalTxt(E))}</span>
      <span class="n ${esc(et.estado)}">${esc(et.sig)}</span>${tags.length ? '<span class="tags">' + tags.join('') + '</span>' : ''}</button>`;
  }
  function rail() {
    if (!S.cards.some(c => c.et && NU.ETAPAS.some(e => e.id === c.et.etapa))) { pon('rail', S.ultima ? '<p class="vacio">No hay presupuestos abiertos desde el ' + esc(NU.fecha(S.cfg.desde + 'T12:00:00', new Date(0))) + '. Los presupuestos se crean en el ERP y aparecen aquí solos.</p>' : ''); return; }
    const vis = visibles();
    pon('rail', NU.ETAPAS.map(e => {
      const its = vis.filter(c => c.et.etapa === e.id).sort((a, b) => (ORDEN[a.et.estado] - ORDEN[b.et.estado]) || (b.et.dias - a.et.dias) || (b.ped - a.ped));
      return `<div class="col ${its.length ? '' : 'vacia'}"><h2>${esc(e.n)} <b>${its.length}</b></h2>${its.map(ticket).join('') || '<p class="nada">Nada</p>'}</div>`;
    }).join(''));
  }

  /* ---------- la tarjeta abierta ---------- */
  function abrir(id) {
    const antes = U.abierta;
    if (antes && antes !== id && U.env[antes] && U.env[antes].fase === 'cuenta') cancelaEnvio(antes);
    U.abierta = id; U.menu = false; U.confirma = null; U.busca = null; U.bcq = ''; U.indica = '';
    if (U.hecho && U.hecho.id !== id) U.hecho = null;
    pintar();
    const h = $('hoja'); if (h && !h.hidden) h.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }
  /* pide la propuesta de la tarjeta abierta cuando no la hay o ha dejado de valer */
  function asegura(id) {
    const c = M.card(id); if (!c || U.pidiendo[id] || U.env[id]) return;
    if (U.errProp[id] && U.errProp[id].clave === c.et.clave) return;
    U.pidiendo[id] = true;
    M.preparar(id).then(p => { U.pidiendo[id] = false; delete U.errProp[id]; if (U.vistaP[id] !== p) { U.vistaP[id] = p; pintar(); } },
      e => { U.pidiendo[id] = false; U.errProp[id] = { clave: (M.card(id) || { et: {} }).et.clave, t: (e && e.message) || String(e) }; pintar(); });
  }
  function forzar(id) {
    delete U.errProp[id]; delete U.b[id]; U.pidiendo[id] = true; pintar();
    M.preparar(id, true).then(p => { U.pidiendo[id] = false; U.vistaP[id] = p; pintar(); },
      e => { U.pidiendo[id] = false; U.errProp[id] = { clave: (M.card(id) || { et: {} }).et.clave, t: (e && e.message) || String(e) }; pintar(); });
  }
  /* el borrador que Jordi tiene delante: sale de la propuesta y conserva lo que él haya escrito */
  function borr(id, p) {
    let b = U.b[id];
    if (b && (b.p === p || U.env[id])) return b;
    if (b && b.accion === p.accion && (b.tocado || b.enviado)) { b.p = p; return b; }
    b = U.b[id] = { p, accion: p.accion, para: (p.para || []).join(', '), cc: (p.cc || []).join(', '), asunto: p.asunto || '', cuerpo: String(p.cuerpo || '').replace(/\r\n?/g, '\n'), files: b && b.accion === p.accion ? b.files : [], ok: {}, tier: p.tier || null, enviado: null, tocado: false };
    return b;
  }

  function menuHtml(c) {
    const E = NU.estDe(c), et = c.et, f = M.ficha(c.id), it = [], repo = c.kind === 'restock';
    const add = (q, t) => it.push(`<button role="menuitem" data-a="marcar" data-q="${q}">${esc(t)}</button>`);
    if (et.etapa !== 'hecho') {
      if (E.status === 'pending_price') {
        if (et.etapa === 'pedir') add('pedido', 'Ya he pedido precio por mi cuenta');
        if (f.entrada !== 'acordado') add('acordado', repo ? 'Ya tengo los precios' : 'Ya tengo el precio: toca enviar al cliente');
        if (!repo) add('enviado', 'Ya lo he enviado al cliente');
      }
      if (!repo && E.status !== 'approved') {
        if (f.entrada === 'preaprobado' || (c.entrada === 'preaprobado' && !f.entrada && et.accion === 'encargar')) add('normal', 'No está aceptado: seguir el camino normal');
        else add('preaprobado', 'Ya está aceptado: directo a producción');
      }
      add('encargado', 'Ya está encargado al productor');
      if (!repo) add('rechazado', 'El cliente dice que no');
      if (c.sen && (c.sen.novProd || c.sen.novCli)) add('leido', 'Marcar los correos como leídos');
    }
    add('cero', 'Olvidar lo marcado en esta tarjeta');
    return it.join('');
  }
  function correoHtml(c) {
    if (!S.con || !S.con.gmail) return '<h3>Correos</h3><p class="meta">Gmail no está conectado: el panel trabaja solo con el ERP.</p>';
    const hs = M.hilosDe(c.id), f = M.ficha(c.id);
    let h = '<h3>Correos de este pedido</h3>';
    if (!hs.length) h += `<p class="meta">No he encontrado correos con la referencia ${esc(String(c.ped || NU.estDe(c).num))}. Si hay alguno, búscalo aquí abajo y añádelo.</p>`;
    hs.forEach((t, i) => {
      const ms = D.hiloEnMemoria(t.tid);
      h += `<div class="hilo"><div class="hilo-cab"><b>${esc(t.asunto || '(sin asunto)')}</b>
        <select data-a="rol" data-tid="${esc(t.tid)}" aria-label="Con quién es este hilo">${Object.keys(ROL).map(r => `<option value="${r}" ${t.rol === r ? 'selected' : ''}>${ROL[r]}</option>`).join('')}</select>
        <button class="mini" data-a="quitar" data-tid="${esc(t.tid)}">No es de este pedido</button></div>`;
      if (!ms) h += `<p class="meta">${t.n} ${t.n === 1 ? 'mensaje' : 'mensajes'} · leyendo…</p>`;
      else ms.slice().reverse().slice(0, 10).forEach((m, j) => {
        const yo = M.esMio(m), nuevo = j === 0 && !yo && (f.leido || {})[t.tid] !== m.id;
        const quien = (yo ? 'Tú' : (m.nom || m.deReal)) + ' · ' + NU.fecha(m.f, S.hoy);
        const cuerpo = `<div class="mail">${esc(NU.limpia(m.cuerpo, 8000) || '(sin texto)')}</div>` + (m.adj.length ? `<p class="adjs">Adjuntos: ${esc(m.adj.join(', '))}</p>` : '') + (m.url && /^https:\/\//.test(m.url) ? `<p class="adjs"><a href="${esc(m.url)}" target="_blank" rel="noopener">Abrir en Gmail ↗</a></p>` : '');
        h += (i === 0 && j === 0) || nuevo ? `<div class="msg ${nuevo ? 'nuevo' : ''}"><p class="meta">${nuevo ? '<b>Nuevo</b> · ' : ''}${esc(quien)}</p>${cuerpo}</div>` : `<details class="msg"><summary>${esc(quien)}</summary>${cuerpo}</details>`;
      });
      h += '</div>';
    });
    h += `<div class="hilo"><div class="dicta"><input type="search" id="bc-q" placeholder="Buscar en Gmail para añadir un correo" aria-label="Buscar en Gmail"><button data-a="buscacorreo" ${U.busca && U.busca.cargando ? 'disabled' : ''}>Buscar</button></div>`;
    if (U.busca && U.busca.id === c.id) {
      if (U.busca.cargando) h += '<p class="meta"><span class="spin"></span> Buscando…</p>';
      else if (U.busca.err) h += `<p class="meta">${esc(U.busca.err)}</p>`;
      else if (!U.busca.res.length) h += '<p class="meta">No he encontrado correos que no estén ya en este pedido.</p>';
      else h += `<ul class="lista">${U.busca.res.map(r => `<li><span class="x"><b>${esc(r.asunto || '(sin asunto)')}</b><br><span class="meta">${r.n} ${r.n === 1 ? 'mensaje' : 'mensajes'}</span></span><button class="mini" data-a="anadir" data-tid="${esc(r.id)}">Añadir</button></li>`).join('')}</ul>`;
    }
    return h + '</div>';
  }

  /* ---------- precios ---------- */
  const pst = id => U.precios[id] || (U.precios[id] = { v: {}, conf: null, msg: '', dict: '' });
  const editaPrecios = c => { const E = NU.estDe(c); return !!E && (E.status === 'pending_price' || E.status === 'pending_client') && c.et.etapa !== 'hecho' && c.et.etapa !== 'cerrado'; };
  function preciosHtml(c) {
    const E = NU.estDe(c); if (!E || !E.products.length) return '';
    const P = pst(c.id), ed = editaPrecios(c), p0 = S.prop[c.id] && S.prop[c.id].p, sug = (p0 && p0.precios) || [];
    let h = '<h3>Precios</h3>';
    if (sug.length && ed) h += `<p class="resumen"><b>${esc(c.prodNombre)} da:</b> ${esc(sug.map(x => (x.cantidad ? cant(x.cantidad) + ': ' : '') + NU.eur(Math.round(x.coste * 100))).join(' · '))} <button class="lnk" data-a="ponercostes">Poner estos costes</button></p>`;
    h += '<div class="tablaw"><table class="pr"><thead><tr><th scope="col">Línea</th><th scope="col">Coste €</th><th scope="col">Venta €</th><th scope="col">Margen</th></tr></thead><tbody>' + E.products.map((p, i) => {
      const e = ed && p.calc !== 'unit';
      return `<tr><td>${esc(cant(p.qty))}${p.name ? ' · ' + esc(p.name) : ''}${p.approved ? ' ✓' : ''}${ed && !e ? '<br><span class="meta">Precio por unidad: se cambia en el ERP</span>' : ''}</td>` +
        (e ? `<td><input type="text" inputmode="decimal" autocomplete="off" id="pc-${i}" data-pid="${esc(p.id)}" data-k="cost" aria-label="Coste de la línea ${i + 1}"></td><td><input type="text" inputmode="decimal" autocomplete="off" id="pv-${i}" data-pid="${esc(p.id)}" data-k="sell" aria-label="Venta de la línea ${i + 1}"></td>`
          : `<td class="mg">${esc(NU.eur(p.cost))}</td><td class="mg">${esc(NU.eur(p.sell))}</td>`) + `<td class="mg" id="mg-${i}"></td></tr>`;
    }).join('') + '</tbody></table></div>';
    if (E.products.length > 1 && !NU.escalado(E)) h += '<p class="antes" id="pr-total"></p>';
    for (const x of (E.prev || []).slice(0, 2)) if (x && x.lineas && x.lineas.length) h += `<p class="antes">La última vez${x.ped ? ' (PED-' + esc(x.ped) + (x.at ? ', ' + esc(NU.fecha(x.at, new Date(0))) : '') + ')' : ''}: ${esc(x.lineas.map(l => cant(l.qty) + ' · coste ' + NU.eur(l.cost) + ' · venta ' + NU.eur(l.sell)).join(' / '))}</p>`;
    if (!ed) return h;
    h += `<div class="dicta"><input type="text" id="pr-dicta" autocomplete="off" placeholder="Escribe o dicta: «coste 62, venta 95»" aria-label="Cambio de precios en palabras">${micHtml('pr-dicta')}<button data-a="aplicardictado" ${U.ocupado.dictado ? 'disabled' : ''}>${U.ocupado.dictado ? '<span class="spin"></span> ' : ''}Aplicar</button></div>`;
    if (P.conf) h += `<div class="dudas"><p><b>Vas a cambiar en el ERP${S.cfg.prueba ? ' (modo prueba: solo en el panel)' : ''}:</b></p>${P.conf.map(x => '<p>' + esc(x) + '</p>').join('')}<div class="acts"><button class="main" data-a="guardarprecios" data-q="si">Confirmar</button><button data-a="cancelarprecios">Cancelar</button></div></div>`;
    else h += `<div class="acts"><button data-a="guardarprecios" ${U.ocupado.precios ? 'disabled' : ''}>${U.ocupado.precios ? '<span class="spin"></span> ' : ''}Guardar precios en el ERP</button></div>`;
    if (P.msg) h += `<p class="origen" role="status">${esc(P.msg)}</p>`;
    return h;
  }
  function rellenaPrecios(c) {
    const E = NU.estDe(c); if (!E) return;
    const P = pst(c.id); let tc = 0, tv = 0;
    E.products.forEach((p, i) => {
      const v = P.v[p.id] || {}, val = {};
      for (const [k, pre] of [['cost', 'pc-'], ['sell', 'pv-']]) {
        const el = $(pre + i), txt = v[k] != null ? v[k] : NU.num2(p[k]), n = NU.parseEur(txt);
        val[k] = txt.trim() === '' ? p[k] : (n != null ? n : p[k]);
        if (el) { if (el.value !== txt) el.value = txt; el.classList.toggle('cambiado', v[k] != null && txt.trim() !== '' && n !== p[k]); el.setAttribute('aria-invalid', txt.trim() !== '' && n == null ? 'true' : 'false'); }
      }
      const m = NU.margen(val.sell, val.cost), mg = $('mg-' + i);
      if (mg) mg.textContent = m == null ? '—' : String(m).replace('.', ',') + ' % · ' + NU.eur(val.sell - val.cost);
      tc += val.cost || 0; tv += val.sell || 0;
    });
    const t = $('pr-total'); if (t) { const m = NU.margen(tv, tc); t.textContent = 'Total: coste ' + NU.eur(tc) + ' · venta ' + NU.eur(tv) + (m == null ? '' : ' · margen ' + String(m).replace('.', ',') + ' %'); }
    pone('pr-dicta', P.dict || '');
  }
  function cambiosPrecios(c) {
    const E = NU.estDe(c), P = pst(c.id), out = [], err = [], txt = [];
    E.products.forEach((p, i) => {
      const v = P.v[p.id]; if (!v) return;
      const k = { pid: p.id, cost: null, sell: null }, t = [];
      for (const [x, n] of [['cost', 'coste'], ['sell', 'venta']]) {
        if (v[x] == null || v[x].trim() === '') continue;
        const c2 = NU.parseEur(v[x]);
        if (c2 == null) { err.push('Línea ' + (i + 1) + ': «' + v[x] + '» no es un importe.'); continue; }
        if (c2 !== p[x]) { k[x] = c2; t.push(n + ' ' + NU.eur(p[x]) + ' → ' + NU.eur(c2)); }
      }
      if (!t.length) return;
      const cs = k.cost != null ? k.cost : p.cost, ve = k.sell != null ? k.sell : p.sell, m = NU.margen(ve, cs);
      out.push(k); txt.push('Línea ' + (i + 1) + ' (' + cant(p.qty) + '): ' + t.join('; ') + (m == null ? '' : ' · margen ' + String(m).replace('.', ',') + ' %') + (cs && ve != null && ve < cs ? ' · OJO: la venta queda por debajo del coste' : ''));
    });
    return { out, err, txt };
  }

  /* ---------- la propuesta ---------- */
  const micHtml = t => D.dict ? `<button class="mic" data-a="mic" data-t="${t}" aria-pressed="${U.dictando === t}">${U.dictando === t ? 'Parar' : 'Dictar'}</button>` : '';
  const pasoLi = x => `<li class="${esc(x.e)}"><span class="e">${x.e === 'haciendo' ? '<span class="spin"></span> ' : ''}${PASO[x.e] || esc(x.e)}</span><span>${esc(x.t)}${x.m ? '<br><b>' + esc(x.m) + '</b>' : ''}</span></li>`;
  function adjuntosHtml(c, p, b) {
    let h = '<p class="lbl">Adjuntos</p>';
    if (b.files.length) h += `<div class="att">${b.files.map((f, i) => `<span class="f">${esc(f.name)} · ${kb(f.size)} <button data-a="quitaradj" data-q="${i}" aria-label="Quitar ${esc(f.name)}">×</button></span>`).join('')}</div>`;
    const X = U.pdf[c.id] || {};
    h += '<div class="suelta" id="suelta">';
    for (const a of p.adjuntos || []) {
      const x = X[a.tipo + a.pto];
      h += `<p><b>${esc(a.etiqueta)}</b></p>`;
      if (x && x.adjunto) h += '<p>Adjuntado.</p>';
      else if (x && x.url && Date.now() - x.at < 9 * 60000) h += `<p><a class="btn mini" href="${esc(x.url)}" target="_blank" rel="noopener">Abrir el PDF ↗</a> Descárgalo y suéltalo aquí. El enlace vale 10 minutos.</p>`;
      else h += `<p><button class="mini" data-a="pdf" data-q="${esc(a.tipo)}" ${x && x.cargando ? 'disabled' : ''}>${x && x.cargando ? '<span class="spin"></span> ' : ''}Sacar el PDF del ERP</button>${x && x.err ? ' <span class="meta">' + esc(x.err) + '</span>' : ''}</p>`;
    }
    return h + '<p><label class="btn mini" for="f-file">Elegir archivo</label><input type="file" id="f-file" multiple hidden> o suelta aquí los archivos.</p></div>';
  }
  function envioHtml(c, p, b) {
    const env = U.env[c.id]; let h = '';
    if (env && env.err.length) h += `<div class="dudas bad" role="alert">${env.err.map(e => '<p>' + esc(e) + '</p>').join('')}</div>`;
    if (env && env.dud.length) h += `<div class="dudas"><p><b>Antes de enviar, comprueba:</b></p>${env.dud.map(d => `<label><input type="checkbox" data-a="okduda" data-q="${esc(d.k)}" ${b.ok[d.k] ? 'checked' : ''}><span>${esc(d.t)} <b>Lo he comprobado.</b></span></label>`).join('')}</div>`;
    if (env && env.fase === 'cuenta') return h + `<p class="cuenta" role="status">${p.soloErp ? 'Se hace' : 'Se envía'} en ${env.quedan} s…</p><div class="acts"><button data-a="cancelarenvio">Cancelar</button><button class="main" data-a="enviarya">${p.soloErp ? 'Hacerlo ya' : 'Enviar ya'}</button></div>`;
    if (env && (env.fase === 'pasos' || env.fase === 'fallo')) {
      h += `<ul class="pasos" role="status">${env.pasos.map(pasoLi).join('') || '<li><span class="e"><span class="spin"></span></span><span>Mirando cómo está el ERP…</span></li>'}</ul>`;
      if (env.fase === 'fallo') h += `<div class="dudas bad" role="alert"><p>${esc(env.general || (b.enviado ? 'El correo ya ha salido, pero falta un paso del ERP.' : 'Se ha parado antes de terminar. No ha salido ningún correo.'))}</p></div>
        <div class="acts"><button class="main" data-a="enviarya">Reintentar lo que falta</button>${b.enviado ? '<button data-a="yolohago">Lo acabo yo en el ERP</button>' : '<button data-a="cancelarenvio">Dejarlo</button>'}</div>`;
      return h;
    }
    const sinGmail = !p.soloErp && !(S.con && S.con.gmail);
    return h + `<div class="acts"><button class="main" data-a="enviar" ${sinGmail ? 'disabled' : ''}>${p.soloErp ? 'Marcar rechazado' : S.cfg.prueba ? 'Enviar prueba (me llega a mí)' : 'Enviar'}</button>
      ${p.soloErp || sinGmail ? '' : `<button data-a="borrador" ${U.ocupado.borrador ? 'disabled' : ''}>Guardar borrador en Gmail</button>`}
      ${c.et.pausa ? '<button data-a="marcar" data-q="reanudar">Quitar la pausa</button>' : '<button data-a="marcar" data-q="manana">Mañana</button><button data-a="marcar" data-q="notoca">No toca</button>'}</div>${sinGmail ? '<p class="origen">Conecta Gmail para enviar desde el panel.</p>' : ''}`;
  }
  function propHtml(c) {
    const id = c.id, pr = S.prop[id], p = (U.env[id] && U.b[id] && U.b[id].p) || (pr && pr.p);
    if (!p) {
      if (U.errProp[id]) return `<h3>No he podido preparar la propuesta</h3><p class="meta">${esc(U.errProp[id].t)}</p><div class="acts"><button data-a="otravez">Reintentar</button></div>`;
      return `<h3><span class="spin"></span> Preparando la propuesta…</h3><p class="meta">${D.conClaude ? 'Claude está leyendo los correos de este pedido.' : 'Leyendo los correos de este pedido.'}</p>`;
    }
    const b = borr(id, p), E = NU.estDe(c);
    let h = `<h3>${p.accion && p.accion !== 'sospechoso' ? 'Propuesta: ' : ''}${esc(p.titulo)}</h3>`;
    if (S.preparando[id] && !U.env[id]) h += '<p class="origen"><span class="spin"></span> Actualizando la propuesta…</p>';
    if (p.resumen) h += `<p class="resumen"><b>Lo que dice el correo:</b> ${esc(p.resumen)}</p>`;
    if (p.plazo) h += `<p class="resumen"><b>Plazo:</b> ${esc(p.plazo)}</p>`;
    if (p.aviso) h += `<p class="resumen aviso"><b>Ojo:</b> ${esc(p.aviso)}</p>`;
    if (p.banco) h += '<p class="resumen aviso"><b>Ojo:</b> el correo recibido habla de cuentas bancarias. Los datos de pago no se cambian nunca por un correo.</p>';
    if (!p.accion) return h + `<p class="meta" style="margin-top:8px">${esc(p.nota || '')}</p>`;
    if (p.accion === 'sospechoso') return h + `<p class="meta" style="margin-top:8px">${esc(p.nota || '')}</p><div class="acts"><button data-a="marcar" data-q="leido">Ya lo he leído: seguir</button></div>`;
    if (!p.soloErp) {
      h += '<label for="f-para">Para</label><input type="text" id="f-para" data-b="para" autocomplete="off" autocapitalize="off" spellcheck="false">';
      h += '<label for="f-cc">Copia</label><input type="text" id="f-cc" data-b="cc" autocomplete="off" autocapitalize="off" spellcheck="false">';
      h += '<label for="f-asunto">Asunto</label><input type="text" id="f-asunto" data-b="asunto" autocomplete="off">';
      h += '<label for="f-cuerpo">Texto</label><textarea id="f-cuerpo" data-b="cuerpo"></textarea>';
      h += `<p class="origen">${p.origen === 'claude' ? 'Redactado por Claude con tu estilo. Cámbialo si quieres: el panel aprende de tus cambios.' : p.errIA ? 'Texto de plantilla. ' + esc(p.errIA) : D.conClaude ? 'Texto de plantilla.' : 'Texto de plantilla (Claude no está disponible en esta vista).'}${D.conClaude && !U.env[id] ? ' <button class="lnk" data-a="otravez">Proponer otra vez</button>' : ''}</p>`;
      if (D.conClaude) h += `<div class="dicta"><input type="text" id="f-indica" autocomplete="off" placeholder="Dile a Claude qué cambiar: «más corto», «dile que el viernes»…" aria-label="Qué cambiar en el texto">${micHtml('f-indica')}<button data-a="rehacer" ${U.ocupado.rehacer ? 'disabled' : ''}>${U.ocupado.rehacer ? '<span class="spin"></span> ' : ''}Rehacer</button></div>`;
      h += adjuntosHtml(c, p, b);
    }
    if ((p.accion === 'encargar' || p.accion === 'aprobar_repo') && NU.escalado(E) && !E.products.some(x => x.approved))
      h += `<fieldset class="tiers"><legend>Cantidad que se aprueba</legend>${E.products.map(x => `<label><input type="radio" name="tier" value="${esc(x.id)}" data-a="tier" ${b.tier === x.id ? 'checked' : ''}> ${esc(cant(x.qty))} · ${esc(c.kind === 'restock' ? 'coste ' + NU.eur(x.cost) : NU.eur(x.sell))}</label>`).join('')}</fieldset>`;
    h += `<p class="erp">${esc(p.erp || '')}${S.cfg.prueba ? ' <b>En modo prueba no se hace.</b>' : ''}</p>`;
    return h + envioHtml(c, p, b);
  }
  function rellenaProp(id) {
    const b = U.b[id]; if (!b) return;
    pone('f-para', b.para); pone('f-cc', b.cc); pone('f-asunto', b.asunto); pone('f-cuerpo', b.cuerpo); pone('f-indica', U.indica); pone('bc-q', U.bcq);
    const fijo = !!(U.env[id] && (U.env[id].fase === 'pasos' || U.env[id].fase === 'fallo'));
    for (const k of ['f-para', 'f-cc', 'f-asunto', 'f-cuerpo']) { const el = $(k); if (el) el.readOnly = fijo; }
  }
  function hechoHtml(id) {
    const h = U.hecho; if (!h || h.id !== id) return '';
    return `<div class="note ok"><p role="status"><b>${h.prueba ? 'Prueba hecha' : 'Hecho'}: ${esc(h.t)}.</b></p><ul class="pasos">${h.pasos.map(pasoLi).join('')}</ul>${h.prueba ? '<p>En modo prueba el correo te llega a ti y el ERP no cambia. La tarjeta se mueve solo hasta que recargues el panel.</p>' : ''}<p><button class="lnk" data-a="cerrarhecho">Vale</button></p></div>`;
  }
  function hoja() {
    const c = U.abierta ? M.card(U.abierta) : null, el = $('hoja');
    if (!c) { el.hidden = true; return; }
    el.hidden = false; asegura(c.id);
    const id = c.id, E = NU.estDe(c), et = c.et, f = M.ficha(id);
    const idx = NU.ETAPAS.findIndex(e => e.id === et.etapa), hecho = et.etapa === 'hecho', cerr = et.etapa === 'cerrado';
    const steps = cerr ? `<li class="now">${esc(et.sig || 'Cerrado')}</li>` : NU.ETAPAS.map((e, i) => `<li class="${hecho || i < idx ? 'done' : i === idx ? 'now' : ''}">${hecho || i < idx ? '✓ ' : ''}${esc(e.n)}</li>`).join('') + `<li class="${hecho ? 'now' : ''}">Encargado</li>`;
    const abiertos = c.ests.filter(e => NU.ABIERTO.includes(e.status));
    const selPresu = abiertos.length > 1 ? `<label for="s-presu">Presupuesto</label><select id="s-presu" data-a="presu">${abiertos.map(e => `<option value="${esc(e.id)}" ${e.id === c.estId ? 'selected' : ''}>${esc(e.pto + ' · ' + NU.totalTxt(e) + ' · ' + (NU.ESTADO_ERP[e.status] || e.status))}</option>`).join('')}</select>` : '';
    const fijo = (c.jobs || []).some(j => j.supplierId && j.status !== 'cancelled');
    const selProd = cerr || hecho ? '' : '<label for="s-prod">Productor</label>' + (fijo ? `<span id="s-prod">${esc(c.prod ? c.prod.name : '')}</span>` : `<select id="s-prod" data-a="prod"><option value="">(elige)</option>${S.sups.map(s => `<option value="${esc(s.id)}" ${c.prod && c.prod.id === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>`) + (c.prod ? `<span class="meta">${esc(c.prod.origen)}</span>` : '');
    const ft = NU.fichaTecnica(E);
    let cab = `<div class="sh-head"><div><p class="meta">${esc(pedTxt(c))} · ${esc(E.pto)} · ${esc(NU.totalTxt(E))} · ${esc(NU.ESTADO_ERP[E.status] || E.status)}${c.ref ? ' · su referencia: ' + esc(c.ref) : ''}</p><h2>${esc(c.client)}: ${esc(c.title)}</h2>${ft ? '<p class="meta">' + esc(ft.slice(0, 400)) + '</p>' : ''}</div>
      <div class="sh-acts"><a class="btn" href="${esc(M.enlaceErp(c))}" target="_blank" rel="noopener">Abrir en el ERP ↗</a>${cerr ? '' : `<button data-a="menu" aria-expanded="${U.menu}" aria-haspopup="true">Más ▾</button>`}<button data-a="cerrar" aria-label="Cerrar la tarjeta">✕</button>${U.menu && !cerr ? '<div class="menu" role="menu">' + menuHtml(c) + '</div>' : ''}</div></div>
      <ul class="steps">${steps}</ul>`;
    const sel = [selPresu, selProd].filter(Boolean); if (sel.length) cab += `<div class="fila sel">${sel.join('')}</div>`;
    if (U.confirma && U.confirma.id === id) cab += nota('', `<p>${esc(U.confirma.t)}</p><div class="acts"><button class="main" data-a="marcar" data-q="${esc(U.confirma.q)}" data-t="si">Confirmar</button><button data-a="noconfirma">Cancelar</button></div>`);
    pon('h-cab', cab);
    pon('h-hecho', hechoHtml(id));
    pon('h-correo', correoHtml(c));
    pon('h-precios', preciosHtml(c)); rellenaPrecios(c);
    pon('h-prop', propHtml(c)); rellenaProp(id);
    const log = (f.log || []).slice().reverse();
    pon('h-log', log.length ? `<details class="log"><summary>Lo hecho en esta tarjeta (${log.length})</summary><ul>${log.map(x => `<li>${esc(NU.fecha(x.at, S.hoy))} · ${esc(x.t)}</li>`).join('')}</ul></details>` : '');
  }

  /* ---------- correos sin ubicar y lo ya encargado ---------- */
  function sueltos() {
    if (!S.sueltos.length) return pon('sueltos', '');
    const ops = S.cards.filter(c => c.et && c.et.etapa !== 'cerrado' && c.et.etapa !== 'hecho').map(c => ({ id: c.id, t: (pedTxt(c) + ' · ' + c.client + ' · ' + c.title).slice(0, 80) }));
    pon('sueltos', `<h2 class="sec">Correos sin ubicar (${S.sueltos.length})</h2><p class="meta">Correos recientes de clientes o productores que no llevan la referencia de ningún presupuesto. Di de cuál son o descártalos.</p><ul class="lista">${S.sueltos.map(s => {
      const ms = U.verSuelto === s.id ? D.hiloEnMemoria(s.id) : null, u = ms && ms[ms.length - 1];
      return `<li><span class="x"><b>${esc(s.asunto)}</b><br><span class="meta">${esc(s.prod ? 'De un productor' : 'De un cliente')}</span>${u ? `<span class="mail">${esc((u.nom || u.deReal) + ' · ' + NU.fecha(u.f, S.hoy) + '\n' + (NU.limpia(u.cuerpo, 1500) || '(sin texto)'))}</span>` : ''}</span>
        <button class="mini" data-a="versuelto" data-tid="${esc(s.id)}">${U.verSuelto === s.id ? 'Ocultar' : 'Ver'}</button>
        <select aria-label="Presupuesto de este correo" id="su-${esc(s.id)}"><option value="">(elige presupuesto)</option>${ops.map(o => `<option value="${esc(o.id)}" ${o.id === s.sug ? 'selected' : ''}>${esc(o.t)}</option>`).join('')}</select>
        <button class="mini" data-a="asignar" data-tid="${esc(s.id)}">Añadir</button><button class="mini" data-a="descartar" data-tid="${esc(s.id)}">No es de un presupuesto</button></li>`;
    }).join('')}</ul>`);
  }
  function hechos() {
    const hs = S.cards.filter(c => c.et && c.et.etapa === 'hecho').slice(0, 15);
    pon('hechos', hs.length ? `<h2 class="sec">Encargado hace poco</h2><p class="meta">Desde aquí lo lleva administración.</p><ul class="lista">${hs.map(c => `<li><span class="x">${esc(pedTxt(c))} · ${esc(c.client)} · ${esc(c.title)}${c.prod ? ' · ' + esc(c.prodNombre) : ''}</span><button class="mini" data-a="abrir" data-id="${esc(c.id)}">Ver</button></li>`).join('')}</ul>` : '');
  }
  function pintar() { cabecera(); avisos(); rail(); hoja(); sueltos(); hechos(); }

  /* ---------- enviar ---------- */
  function cancelaEnvio(id) { const e = U.env[id]; if (e && e.timer) clearInterval(e.timer); delete U.env[id]; }
  function enviar() {
    const id = U.abierta, b = U.b[id]; if (!b) return;
    const e0 = U.env[id]; if (e0 && (e0.fase === 'cuenta' || e0.fase === 'pasos' || e0.fase === 'fallo')) return;
    const v = M.revisarEnvio(id, b);
    if (v.err.length || v.dud.length) { U.env[id] = { fase: 'avisos', err: v.err, dud: v.err.length ? [] : v.dud, pasos: [] }; return pintar(); }
    const n = S.cfg.espera | 0;
    if (n <= 0) return ejecutar(id);
    const e = U.env[id] = { fase: 'cuenta', quedan: n, err: [], dud: [], pasos: [] };
    e.timer = setInterval(() => { if (U.env[id] !== e) return clearInterval(e.timer); e.quedan--; if (e.quedan <= 0) { clearInterval(e.timer); ejecutar(id); } else pintar(); }, 1000);
    pintar();
  }
  async function ejecutar(id) {
    const b = U.b[id]; if (!b || (U.env[id] && U.env[id].fase === 'pasos')) return;
    cancelaEnvio(id);
    const env = U.env[id] = { fase: 'pasos', pasos: [], err: [], dud: [] }; pintar();
    try {
      const ps = await M.pasos(id, b);
      env.pasos = ps.map(p => ({ t: p.t, e: 'pend' })); pintar();
      for (let i = 0; i < ps.length; i++) {
        env.pasos[i].e = 'haciendo'; pintar();
        try { env.pasos[i].e = await ps[i].fn(); } catch (e) { env.pasos[i].e = 'error'; env.pasos[i].m = (e && e.message) || String(e); env.fase = 'fallo'; return pintar(); }
      }
      await M.cerrarAccion(id, b);
      U.hecho = { id, t: b.p.titulo, pasos: env.pasos, prueba: S.cfg.prueba };
      if (U.env[id] === env) delete U.env[id];
      delete U.b[id];
    } catch (e) { env.fase = 'fallo'; env.general = (e && e.message) || String(e); }
    pintar();
  }

  /* ---------- dictado ---------- */
  let dictListo = false, dictBase = '';
  function alDictar(texto) { const el = U.dictando && $(U.dictando); if (!el) return; el.value = texto; alEscribir(el); }
  function mic(el) {
    const d = D.dict; if (!d) return;
    if (U.dictando) { d.stop().catch(() => {}); return; }
    if (!dictListo) {
      dictListo = true;
      d.onPartial(({ text }) => alDictar(dictBase + (text || '')));
      d.onFinal(({ text }) => { dictBase = (dictBase + (text || '')).replace(/\s+/g, ' ').trimStart() + ' '; alDictar(dictBase); });
      d.onState(({ state }) => { if (state === 'idle' && U.dictando) { U.dictando = null; pintar(); } });
    }
    const t = $(el.dataset.t); dictBase = t && t.value.trim() ? t.value.trim() + ' ' : ''; U.dictando = el.dataset.t;
    d.start().catch(e => { U.dictando = null; U.aviso = { tipo: '', t: e && e.code === 'not_granted' ? 'No has dado permiso para dictar. Puedes escribirlo.' : 'El dictado no está disponible ahora. Puedes escribirlo.' }; pintar(); });
    pintar();
  }

  /* ---------- lo que hace cada botón ---------- */
  const CONF = { encargado: 'El panel lo da por encargado y no te lo vuelve a proponer. Si su producción tiene productor y sigue pendiente en el ERP, pasa a «En curso».', enviado: 'Si ya lo has enviado al cliente, el presupuesto pasa a «Pendiente cliente» en el ERP.', rechazado: 'El presupuesto pasa a «Rechazado precio» en el ERP y la tarjeta se cierra.' };
  const A = {
    abrir: el => abrir(el.dataset.id),
    cerrar() { if (U.abierta && U.env[U.abierta] && U.env[U.abierta].fase === 'cuenta') cancelaEnvio(U.abierta); U.abierta = null; U.menu = false; pintar(); },
    revisar() { if (S.con && S.con.erp && !S.revisando) M.revisar(); },
    solo(el) { U.solo = !U.solo; el.setAttribute('aria-pressed', U.solo); rail(); },
    ajustes: () => abreAjustes(),
    cerrardlg() { U.quitaPrueba = false; $('dlg').close(); },
    cerraraviso() { U.aviso = null; pintar(); },
    cerrarhecho() { U.hecho = null; pintar(); },
    menu() { U.menu = !U.menu; pintar(); },
    noconfirma() { U.confirma = null; pintar(); },
    marcar(el) {
      const id = U.abierta, q = el.dataset.q; U.menu = false;
      if (U.env[id] && U.env[id].fase !== 'avisos') return pintar();
      if (CONF[q] && el.dataset.t !== 'si') { U.confirma = { id, q, t: CONF[q] + (S.cfg.prueba ? ' (Modo prueba: en el ERP no cambia nada.)' : '') }; return pintar(); }
      U.confirma = null; cancelaEnvio(id); delete U.b[id];
      hacer(() => M.marcar(id, q));
    },
    presu: el => hacer(() => M.elegirPresu(U.abierta, el.value)),
    prod: el => { if (el.value) hacer(() => M.elegirProd(U.abierta, el.value)); },
    rol: el => hacer(() => M.rolHilo(U.abierta, el.dataset.tid, el.value)),
    quitar: el => hacer(() => M.quitarHilo(U.abierta, el.dataset.tid)),
    otravez: () => forzar(U.abierta),
    async buscacorreo() {
      const id = U.abierta, q = (U.bcq || '').trim(); if (!q) return;
      U.busca = { id, cargando: true, res: [] }; pintar();
      try { const ts = await D.buscar(q, 1), ya = new Set(M.hilosDe(id).map(h => h.tid)); U.busca = { id, res: ts.filter(t => !ya.has(t.id)).slice(0, 8) }; }
      catch (e) { U.busca = { id, err: e.message, res: [] }; }
      pintar();
    },
    anadir: el => hacer(async () => { await M.asignar(el.dataset.tid, U.abierta); if (U.busca) U.busca.res = U.busca.res.filter(r => r.id !== el.dataset.tid); }),
    asignar: el => { const s = $('su-' + el.dataset.tid), id = s && s.value; if (!id) { U.aviso = { tipo: '', t: 'Elige primero de qué presupuesto es el correo.' }; return pintar(); } hacer(() => M.asignar(el.dataset.tid, id)); },
    descartar: el => hacer(() => M.descartarHilo(el.dataset.tid)),
    versuelto: el => { const tid = el.dataset.tid; if (U.verSuelto === tid) { U.verSuelto = null; return pintar(); } U.verSuelto = tid; hacer(() => D.hilo(tid)); },
    quitaradj(el) { const b = U.b[U.abierta]; if (b) { b.files.splice(+el.dataset.q, 1); pintar(); } },
    async pdf(el) {
      const id = U.abierta, b = U.b[id], p = b && b.p; if (!p) return;
      const a = (p.adjuntos || []).find(x => x.tipo === el.dataset.q); if (!a) return;
      const X = U.pdf[id] || (U.pdf[id] = {}), k = a.tipo + a.pto; X[k] = { cargando: true }; pintar();
      try {
        const r = await D.pdf(a.tipo, a.pto, a.conCliente);
        if (r.b64) { b.files.push(D.b64aArchivo(r.b64, r.nombre || (a.tipo === 'proveedor' ? 'pedido-proveedor-' : 'presupuesto-') + a.pto + '.pdf')); X[k] = { adjunto: true }; }
        else if (r.url) X[k] = { url: r.url, at: Date.now() };
        else X[k] = { err: 'El ERP no ha devuelto el PDF. Ábrelo desde el ERP y adjúntalo.' };
      } catch (e) { X[k] = { err: e.message }; }
      pintar();
    },
    tier(el) { const b = U.b[U.abierta]; if (b) { b.tier = el.value; pintar(); } },
    okduda(el) { const b = U.b[U.abierta]; if (b) { if (el.checked) b.ok[el.dataset.q] = true; else delete b.ok[el.dataset.q]; } },
    enviar,
    enviarya: () => ejecutar(U.abierta),
    cancelarenvio() { cancelaEnvio(U.abierta); pintar(); },
    yolohago() { const id = U.abierta, b = U.b[id]; hacer(async () => { await M.cerrarAccion(id, b); cancelaEnvio(id); delete U.b[id]; U.aviso = { tipo: '', t: 'Apuntado. Acaba el paso que falta en el ERP.' }; }); },
    borrador() {
      const id = U.abierta, b = U.b[id]; if (!b || U.ocupado.borrador) return;
      if (!NU.lista(b.para).length || !b.asunto.trim()) { U.aviso = { tipo: '', t: 'Para guardar el borrador hacen falta el destinatario y el asunto.' }; return pintar(); }
      U.ocupado.borrador = true; pintar();
      hacer(async () => { try { await M.borrador(id, b); U.aviso = { tipo: 'ok', t: 'Borrador guardado en tu Gmail. El panel no lo da por enviado.' }; } finally { U.ocupado.borrador = false; } });
    },
    async rehacer() {
      const id = U.abierta, b = U.b[id], ind = (U.indica || '').trim(); if (!b || !ind || U.ocupado.rehacer) return;
      U.ocupado.rehacer = true; pintar();
      try { b.cuerpo = await M.reescribir(id, b.cuerpo, ind); b.tocado = true; U.indica = ''; } catch (e) { U.aviso = { tipo: '', t: e.message }; }
      U.ocupado.rehacer = false; pintar();
    },
    mic,
    ponercostes() {
      const id = U.abierta, c = M.card(id), E = NU.estDe(c), P = pst(id), sug = (S.prop[id] && S.prop[id].p && S.prop[id].p.precios) || []; let n = 0;
      for (const s of sug) {
        const p = E.products.length === 1 && sug.length === 1 ? E.products[0] : E.products.find(x => x.qty === s.cantidad);
        if (p && p.calc !== 'unit') { (P.v[p.id] = P.v[p.id] || {}).cost = NU.num2(Math.round(s.coste * 100)); n++; }
      }
      P.conf = null; P.msg = n ? 'Costes puestos en la tabla. Pon la venta y pulsa «Guardar precios en el ERP».' : 'Las cantidades del correo no coinciden con las líneas del presupuesto. Escribe el coste a mano.';
      pintar();
    },
    async aplicardictado() {
      const id = U.abierta, P = pst(id), t = (P.dict || '').trim(); if (!t || U.ocupado.dictado) return;
      U.ocupado.dictado = true; pintar();
      try {
        const cs = await M.dictado(id, t);
        if (!cs.length) P.msg = 'No he entendido qué precio cambiar. Escríbelo en la tabla.';
        else { for (const k of cs) { const v = P.v[k.pid] = P.v[k.pid] || {}; if (k.cost != null) v.cost = NU.num2(k.cost); if (k.sell != null) v.sell = NU.num2(k.sell); } P.dict = ''; P.conf = null; P.msg = 'Puesto en la tabla. Revísalo y pulsa «Guardar precios en el ERP».'; }
      } catch (e) { P.msg = e.message; }
      U.ocupado.dictado = false; pintar();
    },
    cancelarprecios() { pst(U.abierta).conf = null; pintar(); },
    async guardarprecios(el) {
      const id = U.abierta, c = M.card(id), P = pst(id), r = cambiosPrecios(c);
      if (U.env[id] && U.env[id].fase !== 'avisos') return;
      if (r.err.length) { P.conf = null; P.msg = r.err.join(' '); return pintar(); }
      if (!r.out.length) { P.conf = null; P.msg = 'No has cambiado ningún precio.'; return pintar(); }
      if (el.dataset.q !== 'si') { P.conf = r.txt; P.msg = ''; return pintar(); }
      P.conf = null; U.ocupado.precios = true; pintar();
      try { const n = await M.guardarPrecios(id, r.out); P.v = {}; P.msg = S.cfg.prueba ? 'Modo prueba: cambiados solo en el panel, no en el ERP.' : 'Guardado en el ERP (' + n + (n === 1 ? ' línea' : ' líneas') + ').'; }
      catch (e) { P.msg = 'No se han podido guardar: ' + ((e && e.message) || e); }
      U.ocupado.precios = false; pintar();
    },
    lista() { if (D.dl) D.dl.save({ filename: 'presupuestos-' + NU.isoDia() + '.csv', data: M.lista() }).catch(e => { if (e && e.code !== 'declined') { U.aviso = { tipo: '', t: 'No se ha podido descargar la lista.' }; pintar(); } }); }
  };

  function alEscribir(el) {
    const id = U.abierta;
    if (el.id === 'q') { U.q = el.value; return rail(); }
    if (el.dataset.b && id && U.b[id]) {
      const b = U.b[id]; b[el.dataset.b] = el.value; b.tocado = true;
      if (U.env[id] && (U.env[id].fase === 'cuenta' || U.env[id].fase === 'avisos')) { cancelaEnvio(id); pintar(); }
      return;
    }
    if (el.dataset.pid && id) { const P = pst(id), habia = P.conf || P.msg; (P.v[el.dataset.pid] = P.v[el.dataset.pid] || {})[el.dataset.k] = el.value; P.conf = null; P.msg = ''; if (habia) pintar(); else rellenaPrecios(M.card(id)); return; }
    if (el.id === 'f-indica') U.indica = el.value;
    else if (el.id === 'pr-dicta' && id) pst(id).dict = el.value;
    else if (el.id === 'bc-q') U.bcq = el.value;
  }
  function anadeArchivos(fs) {
    const b = U.abierta && U.b[U.abierta]; if (!b || !fs || !fs.length) return;
    for (const f of fs) { if (f.size > 16 * 1048576) { U.aviso = { tipo: '', t: '«' + f.name + '» pesa más de 16 MB y no se puede adjuntar desde el panel.' }; continue; } if (!b.files.some(x => x.name === f.name && x.size === f.size)) b.files.push(f); }
    delete b.ok.sinadj; if (U.env[U.abierta] && U.env[U.abierta].fase === 'avisos') cancelaEnvio(U.abierta);
    pintar();
  }

  /* ---------- ajustes ---------- */
  function abreAjustes() {
    const c = S.cfg, d = $('dlg'), con = S.con || {}, si = v => v ? 'sí' : 'no';
    U.quitaPrueba = false;
    d.innerHTML = `<form id="f-ajustes" method="dialog"><h2>Ajustes</h2>
      <label class="chk"><input type="checkbox" id="a-prueba" ${c.prueba ? 'checked' : ''}><span><b>Modo prueba.</b> No cambia nada en el ERP y los correos solo te llegan a ti, con «[PRUEBA]» en el asunto. Quítalo cuando hayas visto que el panel propone bien.</span></label>
      <p class="note bad" id="a-aviso" hidden>Vas a quitar el modo prueba: desde ahora el panel envía los correos de verdad y cambia el ERP cuando pulses «Enviar». Pulsa «Guardar» otra vez para confirmarlo.</p>
      <label for="a-mios">Mis direcciones de correo</label><input type="text" id="a-mios" value="${esc(c.mios)}" autocomplete="off"><p class="ay">Separadas por comas. A la primera llegan los correos de prueba. Si lo dejas vacío, el panel la saca de tu Gmail.</p>
      <label for="a-firma">Firma</label><textarea id="a-firma" style="min-height:120px">${esc(c.firma)}</textarea>
      <label for="a-cc">Copia en los correos a productores</label><input type="text" id="a-cc" value="${esc(c.cc)}" autocomplete="off">
      <div class="g2"><div><label for="a-pp">Recordar al productor a los… (días laborables)</label><input type="number" id="a-pp" min="1" max="60" value="${esc(c.plazoProd)}"></div>
      <div><label for="a-pc">Recordar al cliente a los… (días laborables)</label><input type="number" id="a-pc" min="1" max="60" value="${esc(c.plazoCli)}"></div>
      <div><label for="a-desde">Presupuestos desde</label><input type="date" id="a-desde" value="${esc(c.desde)}"></div>
      <div><label for="a-dias">Días de correo que se miran</label><input type="number" id="a-dias" min="1" max="120" value="${esc(c.diasCorreo)}"></div>
      <div><label for="a-espera">Segundos para cancelar un envío</label><input type="number" id="a-espera" min="0" max="60" value="${esc(c.espera)}"></div>
      <div><label for="a-int">Dominios de la casa</label><input type="text" id="a-int" value="${esc(c.internos)}" autocomplete="off"></div></div>
      <label for="a-pre">Clientes que ya vienen aceptados (directos a producción)</label><input type="text" id="a-pre" value="${esc(c.preaprobados)}" autocomplete="off"><p class="ay">Cómo empieza el nombre del cliente o de su grupo, separado por comas.</p>
      <p class="ay">ERP: ${esc(con.erp || 'sin conectar')} · Gmail: ${esc(con.gmail || 'sin conectar')} · Claude: ${si(con.sample)} · Memoria: ${si(con.db)} · Dictado: ${si(con.dict)} · Versión ${esc(VERSION)}<br>Correos enviados desde el panel: ${S.estilo.enviados || 0} (${S.estilo.sinTocar || 0} sin tocar el texto de Claude).</p>
      <div class="acts"><button class="main" type="submit">Guardar</button><button type="button" data-a="cerrardlg">Cancelar</button></div></form>`;
    if (d.showModal) d.showModal(); else d.setAttribute('open', '');
  }
  function guardaAjustes() {
    const v = id => $(id).value, n = { prueba: $('a-prueba').checked, mios: v('a-mios').trim(), firma: v('a-firma').replace(/\r\n?/g, '\n').trim(), cc: v('a-cc').trim(), plazoProd: v('a-pp'), plazoCli: v('a-pc'), desde: v('a-desde'), diasCorreo: v('a-dias'), espera: v('a-espera'), internos: v('a-int').trim(), preaprobados: v('a-pre').trim() };
    if (S.cfg.prueba && !n.prueba && !U.quitaPrueba) { U.quitaPrueba = true; $('a-aviso').hidden = false; return; }
    const releer = n.desde !== S.cfg.desde || String(n.diasCorreo) !== String(S.cfg.diasCorreo) || n.preaprobados !== S.cfg.preaprobados || n.mios !== S.cfg.mios || n.internos !== S.cfg.internos;
    U.quitaPrueba = false; $('dlg').close();
    for (const id of Object.keys(U.env)) if (U.env[id].fase === 'cuenta' || U.env[id].fase === 'avisos') cancelaEnvio(id);
    hacer(async () => { await M.guardarAjustes(n); for (const id of Object.keys(U.b)) if (!U.env[id]) delete U.b[id]; U.hecho = null; if (releer && S.con && S.con.erp) M.revisar(); });
  }

  /* ---------- eventos ---------- */
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-a]');
    if (U.menu && !(el && (el.dataset.a === 'menu' || el.dataset.a === 'marcar'))) { U.menu = false; if (!el) pintar(); }
    if (!el || el.tagName === 'SELECT' || el.type === 'checkbox' || el.type === 'radio') return;
    const fn = A[el.dataset.a]; if (fn) { e.preventDefault(); fn(el); }
  });
  document.addEventListener('change', e => {
    const el = e.target;
    if (el.id === 'f-file') { anadeArchivos([...el.files]); el.value = ''; return; }
    if (el.id === 'a-prueba') { U.quitaPrueba = false; const a = $('a-aviso'); if (a) a.hidden = true; return; }
    if (el.dataset.a && (el.tagName === 'SELECT' || el.type === 'checkbox' || el.type === 'radio')) { const fn = A[el.dataset.a]; if (fn) fn(el); }
  });
  document.addEventListener('input', e => alEscribir(e.target));
  document.addEventListener('submit', e => { e.preventDefault(); if (e.target.id === 'f-ajustes') guardaAjustes(); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && U.menu) { U.menu = false; pintar(); }
    if (e.key === 'Enter' && !e.isComposing) { const a = { 'f-indica': 'rehacer', 'pr-dicta': 'aplicardictado', 'bc-q': 'buscacorreo' }[e.target.id]; if (a) { e.preventDefault(); A[a](e.target); } }
  });
  document.addEventListener('dragover', e => { e.preventDefault(); const s = $('suelta'); if (s) s.classList.toggle('sobre', s.contains(e.target)); });
  document.addEventListener('dragleave', e => { const s = $('suelta'); if (s && !s.contains(e.relatedTarget)) s.classList.remove('sobre'); });
  document.addEventListener('drop', e => { e.preventDefault(); const s = $('suelta'); if (s) { s.classList.remove('sobre'); if (s.contains(e.target) && e.dataTransfer) anadeArchivos([...e.dataTransfer.files]); } });

  /* ---------- arranque ---------- */
  async function arrancar() {
    M.alCambiar(pintar); pintar();
    for (let i = 0; i < 50 && !(window.claude && window.claude.use); i++) await new Promise(r => setTimeout(r, 100));
    try { await M.iniciar(); } catch (e) { S.error = 'El panel no ha podido arrancar: ' + ((e && e.message) || e); }
    U.listo = true; pintar();
    if (S.con && S.con.erp && !S.con.faltanErp.includes('run_readonly_sql')) await M.revisar();
    setInterval(cabecera, 30000);
    setInterval(() => { if (document.visibilityState === 'visible' && !S.revisando && !Object.keys(U.env).length && S.ultima && Date.now() - S.ultima > 15 * 60000 && S.con && S.con.erp) M.revisar(); }, 60000);
  }
  arrancar();
})();
