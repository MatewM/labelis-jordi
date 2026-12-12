# panel-jordi · panel de presupuestos de Labelis

> **Dónde vive** (Mateu, 12-dic-2026): se mantiene en `SoftwareLlevant/labelis-agents`, carpeta `panel-jordi/`. El repo `MatewM/labelis-jordi` (privado) es solo una copia de esta carpeta, la que ve Jordi y desde donde se sincroniza su plugin: no se edita allí. Las rutas de este documento son relativas a esta carpeta. Las reglas del panel (`plugins/labelis-jordi/skills/panel/reglas/`) son el subconjunto de los documentos de la raíz del repo que usa Jordi: si una regla cambia allí, se cambia aquí en el mismo commit.

Plugin de Claude para Jordi. Al escribir `/panel`, Claude crea en **su** cuenta un artefacto, «Panel de presupuestos», que trabaja con **sus** conectores (el ERP de Labelis y su Gmail). No lee ningún otro repositorio ni el Drive de nadie.

## Qué hace el panel

- Enseña cada presupuesto abierto del ERP como una tarjeta que avanza por cinco etapas: pedir precio, esperando precio, enviar al cliente, esperando al cliente y aceptado (a producción). Marca lo que le toca a Jordi y lo que lleva días descolgado.
- Enlaza con cada tarjeta los correos de su Gmail que llevan la referencia del pedido (PED), del presupuesto (PTO) o la del cliente. Los que no llevan referencia van a «Correos sin ubicar».
- Al abrir una tarjeta: los correos, los precios y la propuesta de lo que toca, con el correo ya redactado en el estilo de Jordi. Él lo corrige si quiere y pulsa «Enviar». Después el panel deja el ERP al día.
- Entradas que se saltan pasos: clientes que ya vienen aceptados (Blue Sea, Urban Sea, hospitales) van directos a producción; «Ya tengo el precio» empieza en el envío al cliente.
- Reposiciones de stock: pedir precio para varias cantidades, poner los costes, aprobar una (el ERP crea la compra) y confirmar el pedido al productor.
- Precios: se cambian en la tarjeta, escritos o dictados, y se guardan en el ERP solo cuando Jordi lo confirma.
- Memoria propia (la base de datos del artefacto): qué correo se ha leído, qué se ha pedido o enviado, lo aprendido de sus correcciones. No usa hojas de cálculo.

## Seguridad

- **Modo prueba**, puesto de fábrica: no cambia el ERP y los correos solo le llegan a quien usa el panel, con «[PRUEBA]» en el asunto. Se quita en «Ajustes».
- Nada sale sin que Jordi pulse «Enviar», y tiene unos segundos para cancelar.
- Antes de enviar, el panel avisa si un correo al productor lleva un importe de venta (o uno al cliente, un coste), si el adjunto no es el que toca o si falta.
- Un correo que habla de cambiar una cuenta bancaria no lleva respuesta preparada.
- El panel no crea presupuestos, no factura y no paga.

## Instalar (el cliente)

1. En Claude: Customize › Plugins › Add marketplace, con `MatewM/labelis-jordi` (privado: Jordi necesita acceso a ese repo, solo a ese, y la Claude GitHub App). Dejar marcado «Sync automatically». No se instala desde `labelis-agents`: GitHub da acceso al repo entero y Jordi vería todos los documentos.
2. Tener conectados el ERP de Labelis y Gmail (Ajustes › Conectores).
3. Escribir `/panel` en un chat y abrir el enlace. La primera vez Claude pide permiso para que el panel use el ERP, Gmail y a Claude.

## Corregir algo

| Qué | Dónde | Después |
|---|---|---|
| Una regla de presupuestos o del estilo de los correos | `plugins/labelis-jordi/skills/panel/reglas/*.md` | `node build.mjs` |
| Cómo se comporta o se ve el panel | `src/` | `node build.mjs` |

Antes de subir: sube la versión en `plugins/labelis-jordi/.claude-plugin/plugin.json` (el panel de Jordi solo se vuelve a publicar si la versión cambia), `node build.mjs`, pasa las pruebas y haz el commit (con `panel.html` incluido) y el push en `labelis-agents`. Después, `bash panel-jordi/publicar.sh`: copia la carpeta a `MatewM/labelis-jordi`. Sin ese paso a Jordi no le llega nada. Le llega cuando su plugin se sincroniza y escribe `/panel` otra vez.

## Estructura

```
.claude-plugin/marketplace.json           el repositorio como marketplace de un plugin
plugins/labelis-jordi/                    el plugin (lo que se instala)
  .claude-plugin/plugin.json              nombre y versión
  skills/panel/SKILL.md                   qué hace Claude con /panel
  skills/panel/panel.html                 el panel, montado (no se edita a mano)
  skills/panel/reglas/                    reglas de presupuestos y estilo (van dentro del panel)
src/                                      el código del panel
  nucleo.js                               lógica pura: etapas, referencias, comprobaciones
  datos.js                                ERP, Gmail, memoria y Claude
  motor.js                                revisar, proponer, enviar y dejar el ERP al día
  ui.js · panel.css · panel.tmpl.html     la pantalla
build.mjs                                 monta panel.html
publicar.sh                               copia esta carpeta a MatewM/labelis-jordi (lo que ve Jordi)
pruebas/                                  simulador y pruebas
```

## Pruebas

```
node pruebas/nucleo.test.cjs                                  la lógica de etapas
node build.mjs && node pruebas/monta.cjs && node pruebas/prueba.cjs   el panel entero contra un simulador (hace falta Playwright)
```

`pruebas/sim.html` es el panel con un Claude, un ERP y un Gmail de mentira (datos inventados): se puede abrir en un navegador para verlo sin tocar nada real.

## Lo que el panel necesita del conector del ERP

`run_readonly_sql` (toda la lectura va por una consulta), `update_estimation_status`, `approve_product`, `create_production_job`, `update_production_job_status`, `update_production_job_supplier`, `update_product`, `fill_restock_estimation`, `get_supplier_order_pdf` y `get_estimation_pdf`. De Gmail: `search_threads`, `get_thread`, `send_message` y `create_draft`.

Los PDF del ERP llegan hoy como un enlace que caduca a los 10 minutos: Jordi lo abre, lo descarga y lo suelta en el correo. Cuando el conector devuelva el PDF dentro de la respuesta, el panel lo adjuntará solo (ya está previsto en `datos.js`).
