/* datos.js · lo que el panel lee y escribe: ERP, Gmail, memoria del panel y Claude. Nada de pantalla aquí. */
const D = (() => {
  let mcp = null, db = null, sample = null, dict = null, dl = null, ERP = null, GM = null, fileArgs = false;
  const HILOS = new Map();               /* hilos ya leídos en esta sesión: id → mensajes */
  const ERP_TOOLS = ['run_readonly_sql', 'update_estimation_status', 'approve_product', 'create_production_job', 'update_production_job_status', 'update_production_job_supplier', 'update_product', 'fill_restock_estimation', 'get_supplier_order_pdf', 'get_estimation_pdf'];
  const GM_TOOLS = ['search_threads', 'get_thread', 'send_message', 'create_draft'];

  /* ---------- errores, en claro ---------- */
  const MSG = {
    needs_reauth: s => 'Hay que volver a conectar ' + s + ' en Claude (Ajustes > Conectores).',
    server_not_connected: s => s + ' no está conectado en esta cuenta de Claude (Ajustes > Conectores).',
    selection_required: s => 'Hay más de un conector llamado ' + s + '. Elige uno cuando Claude lo pregunte.',
    not_in_manifest: s => 'El panel no tiene permiso para usar ' + s + '. Ábrelo de nuevo y acepta el permiso, o escribe «/panel» en Claude.',
    blocked_by_policy: s => 'Esa acción de ' + s + ' no está disponible en esta cuenta.',
    approval_required: s => 'Claude necesita tu permiso para esta acción de ' + s + '. Vuelve a pulsar y acepta.',
    server_unavailable: s => s + ' no ha contestado. Puede que la acción sí se haya hecho: compruébalo antes de repetir.',
    upstream_error: s => 'No se ha podido hablar con ' + s + '. Prueba otra vez en un momento.',
    response_too_large: s => 'La respuesta de ' + s + ' es demasiado grande.',
    held_export: () => 'Los conectores no están disponibles en esta vista del panel.',
    not_granted: () => 'El panel no tiene permiso para usar los conectores en esta vista.'
  };
  function fallo(e, serv) {
    const code = (e && e.code) || 'upstream_error';
    let msg = code === 'tool_error' ? (serv + ' ha contestado con un error: ' + String((e && e.message) || '').slice(0, 300)) : (MSG[code] ? MSG[code](serv) : ('Error de ' + serv + ' (' + code + '): ' + String((e && e.message) || '').slice(0, 200)));
    const x = new Error(msg); x.code = code; x.serv = serv; x.dudoso = code === 'server_unavailable' || code === 'upstream_error' || code === 'response_too_large' || code === 'cancelled';
    x.retryable = !!(e && e.retryable); return x;
  }
  const pausa = ms => new Promise(r => setTimeout(r, ms));
  async function llamar(serv, tool, input, lectura) {
    try { const r = await mcp.callTool(serv, tool, input); return r && r.payload !== undefined ? r.payload : r; }
    catch (e) {
      if (lectura && e && e.retryable) { await pausa(Math.min(e.retryAfterMs || 1500, 8000) + Math.random() * 500); try { const r = await mcp.callTool(serv, tool, input); return r && r.payload !== undefined ? r.payload : r; } catch (e2) { throw fallo(e2, serv); } }
      throw fallo(e, serv);
    }
  }
  const erp = (tool, input, lectura) => llamar(ERP, tool, input, lectura);
  const gm = (tool, input, lectura) => llamar(GM, tool, input, lectura);

  /* ---------- conexión ---------- */
  async function conectar() {
    const cl = window.claude;
    const r = { claude: !!(cl && cl.use), erp: null, gmail: null, faltanErp: [], faltanGmail: [], db: false, sample: false, dict: false, dl: false, error: null };
    if (!r.claude) return r;
    const uso = n => Promise.resolve().then(() => cl.use(n)).catch(() => null);
    [mcp, db, sample, dict, dl] = await Promise.all(['mcp', 'db', 'sample', 'dictation', 'downloads'].map(uso));
    r.db = !!db; r.sample = !!sample; r.dict = !!dict; r.dl = !!dl;
    if (!mcp) return r;
    try {
      const lt = await mcp.listTools();
      fileArgs = !!lt.fileArgs;
      const con = (lt.servers || []).filter(s => s.kind !== 'artifact');
      const tiene = (s, t) => (s.tools || []).some(x => x.name === t);
      const e = con.find(s => tiene(s, 'run_readonly_sql')) || con.find(s => tiene(s, 'update_estimation_status'));
      const g = con.find(s => tiene(s, 'search_threads') && tiene(s, 'get_thread'));
      if (e) { ERP = e.server; r.erp = e.server; r.faltanErp = ERP_TOOLS.filter(t => !tiene(e, t)); r.erpAuth = e.authStatus; }
      if (g) { GM = g.server; r.gmail = g.server; r.faltanGmail = GM_TOOLS.filter(t => !tiene(g, t)); r.gmailAuth = g.authStatus; }
    } catch (e) { r.error = fallo(e, 'Claude').message; }
    return r;
  }

  /* ---------- ERP: lectura ---------- */
  const Q_PRESUS = donde => `SELECT e.id, e."estimationNumber" AS num, e.version, s.code AS status, e."productSelectionMode" AS mode, e."createdAt", e."approvedAt", e."descriptionFields" AS campos,
 (SELECT max(h."createdAt") FROM "EstimationStatusHistory" h WHERE h."estimationId"=e.id) AS "statusSince",
 o.id AS "orderId", o."orderNumber" AS ped, o.title, o.kind, o."externalReference" AS ref, o."temporaryClientName" AS "tempClient",
 (SELECT pr.name FROM "Product" pr WHERE pr.id=o."restockProductId") AS "restockName",
 (SELECT count(*)::int FROM "OrderProduct" op JOIN "DeliveryNoteItem" di ON di."orderProductId"=op.id WHERE op."orderId"=o.id) AS albaranes,
 c.id AS "clientId", c.name AS client, pc.name AS "parentClient",
 (SELECT json_agg(json_build_object('name',cc.name,'email',cc.email,'type',cc.type)) FROM "ClientContact" cc WHERE cc."clientId"=c.id AND cc.email IS NOT NULL AND cc.email<>'') AS contacts,
 (SELECT json_agg(json_build_object('id',p.id,'name',p.name,'desc',left(p.description,200),'sell',p."sellingPrice",'cost',p.cost,'qty',p.quantity,'calc',p."calculationMode",'approved',p."approvedIn",'cat',p."catalogProductId",'sup',(SELECT ps."supplierId" FROM "ProductSupplier" ps WHERE ps."productId"=p."catalogProductId" LIMIT 1)) ORDER BY p."sortOrder") FROM "EstimationProduct" p WHERE p."estimationId"=e.id) AS products,
 (SELECT json_agg(json_build_object('id',su.id,'name',su.name)) FROM "EstimationSupplier" es JOIN "Supplier" su ON su.id=es."supplierId" WHERE es."estimationId"=e.id) AS suppliers,
 (SELECT json_agg(json_build_object('id',j.id,'status',js.code,'supplierId',j."supplierId",'supplier',jsu.name,'createdAt',j."createdAt")) FROM "ProductionJob" j JOIN "ProductionJobStatus" js ON js.id=j."statusId" LEFT JOIN "Supplier" jsu ON jsu.id=j."supplierId" WHERE j."orderId"=o.id) AS jobs,
 (SELECT json_agg(json_build_object('at',m."sentAt",'to',m.recipient,'supplierId',m."supplierId") ORDER BY m."sentAt") FROM "SentEmail" m WHERE m."estimationId"=e.id) AS sent,
 (SELECT j2."supplierId" FROM "Estimation" e2 JOIN "ProductionJob" j2 ON j2."orderId"=e2."orderId" WHERE e2."estimationNumber"=e."estimationNumber" AND e2.id<>e.id AND j2."supplierId" IS NOT NULL ORDER BY j2."createdAt" DESC LIMIT 1) AS "prevSupplier",
 (SELECT json_agg(x) FROM (SELECT o3."orderNumber" AS ped, e3."approvedAt" AS at, (SELECT json_agg(json_build_object('qty',p3.quantity,'sell',p3."sellingPrice",'cost',p3.cost)) FROM "EstimationProduct" p3 WHERE p3."estimationId"=e3.id AND p3."approvedIn" IS NOT NULL) AS lineas FROM "Estimation" e3 JOIN "EstimationStatus" s3 ON s3.id=e3."statusId" LEFT JOIN "Order" o3 ON o3.id=e3."orderId" WHERE e3."estimationNumber"=e."estimationNumber" AND e3.id<>e.id AND s3.code='approved' ORDER BY e3."approvedAt" DESC NULLS LAST LIMIT 2) x) AS prev
FROM "Estimation" e JOIN "EstimationStatus" s ON s.id=e."statusId" LEFT JOIN "Order" o ON o.id=e."orderId" LEFT JOIN "Client" c ON c.id=o."clientId" LEFT JOIN "Client" pc ON pc.id=c."parentId"
WHERE ${donde} ORDER BY e."createdAt" DESC`;
  const Q_SUPS = `SELECT s.id, s.name, (SELECT json_agg(sc.email) FROM "SupplierContact" sc WHERE sc."supplierId"=s.id AND sc.email IS NOT NULL AND sc.email<>'') AS emails FROM "Supplier" s WHERE s."isActive" ORDER BY s.name`;
  async function sql(q, max) {
    let p = await erp('run_readonly_sql', { sql: q, maxRows: max || 400 }, true);
    if (typeof p === 'string') { try { p = JSON.parse(p); } catch (e) { throw new Error('El ERP ha contestado algo que el panel no entiende: ' + p.slice(0, 200)); } }
    return (p && p.rows) || [];
  }
  async function presupuestos(desde) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(desde)) desde = NU.AJUSTES.desde;
    return sql(Q_PRESUS(`e."createdAt" >= '${desde}' AND (s.code IN ('pending_price','pending_client') OR (s.code='approved' AND e."approvedAt" > now() - interval '21 days'))`));
  }
  async function presupuestosDe(orderId) {
    if (!/^[A-Za-z0-9_-]+$/.test(String(orderId))) return [];
    return sql(Q_PRESUS(`o.id = '${orderId}' AND s.code NOT IN ('substituted','cancelled')`), 20);
  }
  async function proveedores() { return (await sql(Q_SUPS, 200)).map(s => ({ id: s.id, name: s.name, emails: (s.emails || []).filter(NU.emailOk) })); }

  /* ---------- ERP: PDF ---------- */
  async function pdf(tipo, pto, conCliente) {
    const p = tipo === 'proveedor' ? await erp('get_supplier_order_pdf', { estimationNumber: pto, includeClient: !!conCliente, showPrices: false, format: 'base64' }, true) : await erp('get_estimation_pdf', { estimationNumber: pto, format: 'base64' }, true);
    const r = { url: null, b64: null, nombre: null };
    const mira = v => {
      if (typeof v === 'string') {
        if (!r.url) { const m = v.match(/https:\/\/[^\s"'<>)\]]+/); if (m) r.url = m[0]; }
        if (!r.b64 && v.length > 800 && /^[A-Za-z0-9+/=\s]+$/.test(v.slice(0, 400)) && v.replace(/\s/g, '').startsWith('JVBER')) r.b64 = v.replace(/\s/g, '');
      } else if (v && typeof v === 'object') { for (const [k, x] of Object.entries(v)) { if (/file.?name|nombre/i.test(k) && typeof x === 'string') r.nombre = x; mira(x); } }
    };
    mira(p);
    return r;
  }
  function b64aArchivo(b64, nombre) {
    const bin = atob(b64), u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return new File([u], nombre, { type: 'application/pdf' });
  }

  /* ---------- Gmail ---------- */
  async function buscar(query, paginas) {
    const out = []; let tok = null;
    for (let i = 0; i < (paginas || 1); i++) {
      const p = await gm('search_threads', Object.assign({ query, pageSize: 50, view: 'THREAD_VIEW_SUMMARY' }, tok ? { pageToken: tok } : {}), true);
      for (const t of ((p && p.threads) || [])) {
        const m = (t.messages || [])[(t.messages || []).length - 1] || {};
        out.push({ id: t.id, n: t.messageCount || (t.messages || []).length || 1, lastId: m.id || null, asunto: m.subject || '', snippet: NU.desent(m.snippet || ''), partes: [m.sender, ...(m.toRecipients || []), ...(m.ccRecipients || [])].filter(Boolean).map(NU.norm) });
      }
      tok = p && p.nextPageToken; if (!tok) break;
    }
    return out;
  }
  function mensaje(m) {
    const nombres = new Map((m.addressDisplayNames || []).map(a => [NU.norm(a.emailAddress), a.displayName]));
    const de = NU.norm(m.sender);
    return {
      id: m.id, de, deReal: String(m.sender || '').replace(/^.*<([^>]+)>.*$/, '$1').trim(), nom: nombres.get(de) || '',
      para: (m.toRecipients || []).map(x => String(x).replace(/^.*<([^>]+)>.*$/, '$1').trim()), cc: (m.ccRecipients || []).map(x => String(x).replace(/^.*<([^>]+)>.*$/, '$1').trim()),
      f: m.date || (m.internalDate ? new Date(+m.internalDate).toISOString() : ''), asunto: m.subject || '', cuerpo: m.plaintextBody || NU.desent(m.snippet || ''),
      adj: (m.attachments || []).map(a => a.filename).filter(n => n && !/\.(png|jpe?g|gif)$/i.test(n)), enviado: (m.labelIds || []).includes('SENT'), url: m.viewUrl || null
    };
  }
  async function hilo(id, fresco) {
    if (!fresco && HILOS.has(id)) return HILOS.get(id);
    const p = await gm('get_thread', { threadId: id, messageFormat: 'PLAIN_TEXT' }, true);
    const ms = ((p && p.messages) || []).map(mensaje).sort((a, b) => String(a.f).localeCompare(String(b.f)));
    HILOS.set(id, ms); return ms;
  }
  const hiloEnMemoria = id => HILOS.get(id) || null;

  async function adjuntos(files) {
    const out = []; if (!files || !files.length) return out;
    const orden = files.slice().sort((a, b) => b.size - a.size); let inline = 0;
    for (let i = 0; i < orden.length; i++) {
      const f = orden[i], tipo = f.type || 'application/octet-stream';
      if (i === 0 && fileArgs) { out.push({ content: { $file: { data: f, name: f.name, type: tipo } }, filename: f.name, mimeType: tipo }); continue; }
      inline += f.size;
      if (inline > 600000) throw new Error('Los adjuntos pesan demasiado para mandarlos juntos desde el panel' + (fileArgs ? ' (cabe uno grande y el resto pequeños)' : ' (máximo 600 KB en total)') + '. Quita alguno o mándalo aparte.');
      const b64 = await new Promise((ok, ko) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(',')[1] || ''); fr.onerror = () => ko(new Error('No se ha podido leer ' + f.name)); fr.readAsDataURL(f); });
      out.push({ content: b64, filename: f.name, mimeType: tipo });
    }
    return out;
  }
  async function enviar(c) {
    const input = { to: c.to, subject: c.subject, body: c.body };
    if (c.cc && c.cc.length) input.cc = c.cc;
    if (c.replyTo) input.replyToMessageId = c.replyTo;
    const at = await adjuntos(c.files); if (at.length) input.attachments = at;
    const p = await gm(c.borrador ? 'create_draft' : 'send_message', input, false);
    return { id: p && p.id, threadId: p && p.threadId, url: p && p.viewUrl };
  }
  /* si Gmail no contesta al enviar, mira en Enviados si salió */
  async function salio(asunto, desdeMs) {
    try {
      const pal = String(asunto || '').replace(/^(re|rv|fw|fwd):\s*/i, '').replace(/["(){}]/g, ' ').trim();
      const ts = await buscar('in:sent newer_than:1d subject:(' + pal + ')', 1);
      for (const t of ts.slice(0, 3)) { const ms = await hilo(t.id, true); const u = ms[ms.length - 1]; if (u && u.enviado && new Date(u.f).getTime() >= desdeMs - 120000) return { id: u.id, threadId: t.id }; }
    } catch (e) { /* si tampoco se puede mirar, queda como dudoso */ }
    return null;
  }

  /* ---------- memoria del panel ---------- */
  const copia = o => JSON.parse(JSON.stringify(o ?? null));
  let escribe = true;                   /* si la memoria no se ha podido leer bien, no se escribe encima */
  const conPlazo = (p, ms) => Promise.race([p, new Promise((_, ko) => setTimeout(() => ko(new Error('La memoria del panel no contesta.')), ms))]);
  const dudosa = s => !!(s && s.metadata && s.metadata.fromCache);
  /* lee toda la memoria de una vez. Si algo falla o viene de una copia vieja y vacía, devuelve fiable:false */
  async function memoria() {
    const r = { fiable: true, ajustes: null, estilo: null, descartados: null, fichas: {} };
    if (!db) return r;
    try {
      const lee = async () => Promise.all([db.doc('panel/ajustes').get(), db.doc('panel/estilo').get(), db.doc('panel/descartados').get(), db.collection('fichas').limit(1000).get()]);
      let [a, e, d, f] = await conPlazo(lee(), 10000);
      if ((dudosa(a) && !a.exists) || (dudosa(f) && !f.docs.length)) { await pausa(1500); [a, e, d, f] = await conPlazo(lee(), 10000); }
      if ((dudosa(a) && !a.exists) || (dudosa(f) && !f.docs.length)) r.fiable = false;
      r.ajustes = a.exists ? copia(a.data()) : null; r.estilo = e.exists ? copia(e.data()) : null; r.descartados = d.exists ? copia(d.data()) : null;
      for (const x of f.docs) r.fichas[x.id] = copia(x.data());
    } catch (x) { r.fiable = false; }
    escribe = r.fiable;
    return r;
  }
  const colas = new Map();              /* una escritura cada vez por documento */
  function enCola(ruta, fn) { const p = (colas.get(ruta) || Promise.resolve()).catch(() => {}).then(fn); colas.set(ruta, p); return p; }
  function guardarDoc(ruta, obj) { if (!db || !escribe) return Promise.resolve(false); const v = copia(obj); return enCola(ruta, () => db.doc(ruta).set(v)); }
  function guardarFicha(id, f) { return guardarDoc('fichas/' + id, f); }
  function borrarFicha(id) { if (!db || !escribe) return Promise.resolve(false); return enCola('fichas/' + id, () => db.doc('fichas/' + id).delete()); }

  /* ---------- Claude ---------- */
  let claudeHasta = 0;                  /* si Claude dice que está al límite, no se insiste durante un rato */
  async function pensar(prompt, nivel, fresco) {
    if (!sample) { const e = new Error('Claude no está disponible en esta vista.'); e.code = 'sin_claude'; throw e; }
    if (Date.now() < claudeHasta) { const e = new Error('Claude está ocupado o has llegado al límite de uso. Prueba más tarde.'); e.code = 'rate_limited'; throw e; }
    try { return await sample.json(prompt, Object.assign({ modelTier: nivel || 'default' }, fresco ? { cache: false } : {})); }
    catch (e) {
      if (e && e.code === 'not_granted') sample = null;
      if (e && e.code === 'rate_limited') claudeHasta = Date.now() + 5 * 60000;
      const M = { not_granted: 'No has dado permiso al panel para usar Claude.', rate_limited: 'Claude está ocupado o has llegado al límite de uso. Prueba más tarde.', refused: 'Claude no ha querido contestar a este correo.', invalid_json: 'Claude ha contestado algo que el panel no entiende. Prueba otra vez.', session_expired: 'Hay que volver a iniciar sesión en Claude.', sampling_disabled: 'Claude no está disponible para esta cuenta.' };
      const x = new Error(M[e && e.code] || 'Claude no ha podido preparar la propuesta. Prueba otra vez.'); x.code = (e && e.code) || 'upstream_error'; throw x;
    }
  }

  return { conectar, erp, sql, presupuestos, presupuestosDe, proveedores, pdf, b64aArchivo, buscar, hilo, hiloEnMemoria, enviar, salio, memoria, guardarDoc, guardarFicha, borrarFicha, pensar, copia,
    get dict() { return dict; }, get dl() { return dl; }, get conClaude() { return !!sample; }, get conMemoria() { return !!db && escribe; }, get nombreErp() { return ERP; }, get nombreGmail() { return GM; } };
})();
