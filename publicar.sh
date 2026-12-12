#!/usr/bin/env bash
# Copia panel-jordi/ (tal como está en el último commit de labelis-agents) al repo de Jordi,
# MatewM/labelis-jordi, que es lo único que ve Jordi y desde donde se sincroniza su plugin (Mateu, 12-dic-2026).
# Uso, después del commit y el push en labelis-agents:   bash panel-jordi/publicar.sh
# El repo de Jordi es solo una copia: no se edita a mano; lo que tenga se sustituye por esta carpeta.
set -euo pipefail

ORIGEN="$(cd "$(dirname "$0")" && pwd)"
RAIZ="$(git -C "$ORIGEN" rev-parse --show-toplevel)"
DESTINO="${PANEL_JORDI_REPO:-https://github.com/MatewM/labelis-jordi}"

if ! git -C "$RAIZ" diff --quiet HEAD -- panel-jordi || [ -n "$(git -C "$RAIZ" ls-files --others --exclude-standard -- panel-jordi)" ]; then
  echo "panel-jordi/ tiene cambios sin commit: haz antes el commit y el push en labelis-agents." >&2
  exit 1
fi
SHA="$(git -C "$RAIZ" rev-parse --short HEAD)"

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
git clone -q --depth 1 "$DESTINO" "$TMP/repo"
find "$TMP/repo" -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
git -C "$RAIZ" archive HEAD:panel-jordi | tar -x -C "$TMP/repo"

cd "$TMP/repo"
git add -A
if git diff --cached --quiet; then
  echo "labelis-jordi ya estaba al día con labelis-agents $SHA."
  exit 0
fi
git commit -q -m "Copia de labelis-agents $SHA (carpeta panel-jordi/). No se edita aquí."
for i in 1 2 3 4; do
  git push -q origin HEAD:main && { echo "labelis-jordi al día con labelis-agents $SHA."; exit 0; }
  sleep $((2 ** i))
done
echo "No se pudo subir a labelis-jordi." >&2
exit 1
