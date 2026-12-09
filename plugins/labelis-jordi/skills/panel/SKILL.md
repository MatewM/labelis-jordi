---
name: panel
description: Abre, crea o actualiza el panel de presupuestos de Labelis en la cuenta del usuario. Úsalo cuando el usuario escriba /panel o pida abrir, crear, actualizar o arreglar su panel de presupuestos.
---

# Panel de presupuestos de Labelis

Este skill deja en la cuenta de Claude del usuario un artefacto, «Panel de presupuestos», que trabaja con SUS conectores: el ERP de Labelis y su Gmail. El panel es suyo: queda en su lista de artefactos y se abre siempre desde el mismo enlace.

Tu trabajo aquí es solo publicar el panel y darle sus permisos. No hagas tú lo que hace el panel (leer correos, cambiar el ERP, enviar): eso lo hace el usuario desde el panel, que le enseña cada correo antes de enviarlo.

## Archivos (junto a este SKILL.md)

- `panel.html`: la página entera, lista para publicar (unos 160 KB). Su versión está en la línea `<meta name="panel-version" content="…">`, entre las diez primeras.
- `reglas/presupuestos.md` y `reglas/estilo.md`: las reglas con las que trabaja el panel. Ya van dentro de `panel.html`; están aquí para poder leerlas.

**La página se publica desde el archivo, tal cual.** No la reescribas, no la resumas, no la «mejores» y no la pases por tu respuesta: es grande y un solo carácter cambiado la rompe. No hace falta leerla entera: para saber su versión basta con sus diez primeras líneas.

## Pasos

1. **Mira la versión de `panel.html`** (sus diez primeras líneas).
2. **Busca si el panel ya existe.** `list_artifacts` con `query: "Panel de presupuestos"`: uno del usuario (`mine`) con ese título exacto. Si hay varios, el que cambió más tarde.
3. **Si existe**, lee solo el principio de su página (`read_artifact` con `limit: 12`) y mira su `panel-version`.
   - Si es la misma que la de `panel.html`, no publiques nada: ve al paso 5.
   - Si es otra, primero el paso 5 (los permisos) y después publica encima: `publish_files` con `files: [{"as": "index.html", "path": "<ruta absoluta de panel.html>"}]`, su `slug` y su `base_version`, sin título. Si su `read` es `users`, `org` o `public`, pásalo en `shared_live`.
4. **Si no existe**, publícalo nuevo: `publish_files` con `files: [{"as": "index.html", "path": "<ruta absoluta de panel.html>"}]`, `title: "Panel de presupuestos"` e `icon: "list"`. Después, el paso 5.
5. **Permisos.** Lee su declaración (`read_declaration`). Si no es exactamente la de abajo, declárala con `declare_capabilities` (con la `version` que te ha dado como `base_version`):

   ```json
   {
     "mcp": {"servers": [
       {"server": "Labelis ERP", "tools": ["run_readonly_sql", "update_estimation_status", "approve_product", "create_production_job", "update_production_job_status", "update_production_job_supplier", "update_product", "fill_restock_estimation", "get_supplier_order_pdf", "get_estimation_pdf"]},
       {"server": "Gmail", "tools": ["search_threads", "get_thread", "send_message", "create_draft"]}
     ]},
     "db": {}, "user": {}, "sample": {}, "dictation": {}, "downloads": true
   }
   ```

   **Los nombres de los conectores son los del usuario**, no siempre estos. Míralos en tus propias herramientas: el conector que tiene `run_readonly_sql` es el ERP y el que tiene `search_threads` y `send_message` es Gmail. Si tus herramientas se llaman `mcp__Labelis_ERP__…`, el nombre es «Labelis ERP» (los guiones bajos son espacios). Escribe en la declaración el nombre que veas.
6. **Responde en dos o tres frases, en castellano:** el enlace al panel; que al abrirlo por primera vez Claude le pedirá permiso para que el panel use su ERP, su Gmail y a Claude, y que tiene que aceptarlo; y que el panel empieza en **modo prueba** (no cambia el ERP y los correos solo le llegan a él) hasta que lo quite en «Ajustes». Si has actualizado un panel que ya existía, dile qué versión tiene ahora y que recargue la página.

## Si falta algo

- **No ves el conector del ERP o el de Gmail entre tus herramientas:** publica el panel igualmente, declara el que sí esté, y dile al usuario cuál tiene que conectar en Ajustes › Conectores y que después escriba «/panel» otra vez. El panel también se lo dice.
- **No tienes `publish_files`, o no acepta el archivo:** no copies la página a mano con otra herramienta. Di exactamente qué herramienta falta o qué error da, y que abra Claude en el escritorio (Cowork) o en claude.ai con ejecución de código y vuelva a escribir «/panel».
- **No tienes `declare_capabilities`:** publica el panel y di que falta ese paso; sin él, el panel se abre pero no puede leer nada.

## Si el usuario dice que el panel hace algo mal

No cambies la página ni las reglas en su cuenta: el panel se corrige en su origen y le llega con la actualización del plugin. Apunta qué hizo, qué esperaba y en qué presupuesto (PED), díselo en limpio para que lo pase a quien mantiene el panel, y recuérdale que cuando le avisen de que está corregido basta con escribir «/panel».

## Lo que el panel hace y lo que no

- Lee los presupuestos abiertos del ERP y los correos de su Gmail que hablan de ellos, y enseña en qué punto está cada uno y qué toca.
- Propone el correo que toca (con Claude, con el estilo del usuario) y lo envía solo cuando el usuario pulsa «Enviar». Después deja el ERP al día: estado del presupuesto, producción y, en reposiciones, la aprobación de la cantidad.
- Cambia precios de un presupuesto solo cuando el usuario los escribe o los dicta y los confirma.
- No crea presupuestos, no factura, no paga y no toca datos bancarios. Los adjuntos (la hoja del pedido para el productor, el presupuesto para el cliente) los saca el usuario del ERP con el enlace que le da el panel y los suelta en el correo.
