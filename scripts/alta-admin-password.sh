#!/usr/bin/env bash
# Da de alta la contraseña del panel /admin (ADMIN_PASSWORD) en el proyecto
# democlient de Vercel. La contraseña va de tu teclado a Vercel: no se muestra,
# no se guarda en ningún archivo y no pasa por la conversación con Claude.
#
# Uso:  bash ~/demo_last/scripts/alta-admin-password.sh
set -euo pipefail

EQUIPO="team_U03IAEYR8d2Z1vjDcRrSG9t5"
PROYECTO="democlient"

echo "Contraseña del panel /admin de demos-claveai"
echo "Mínimo 16 caracteres. Guárdala en tu gestor de contraseñas antes de seguir."
echo

while true; do
  read -r -s -p "Escribe la contraseña: " P1; echo
  read -r -s -p "Escríbela otra vez:    " P2; echo
  if [[ "$P1" != "$P2" ]]; then echo "No coinciden. Otra vez."; echo; continue; fi
  if (( ${#P1} < 16 )); then echo "Tiene ${#P1} caracteres; necesita 16 o más."; echo; continue; fi
  break
done

for ENTORNO in production preview; do
  if SALIDA=$(printf '%s' "$P1" | vercel env add ADMIN_PASSWORD "$ENTORNO" \
      --sensitive --force --yes --scope "$EQUIPO" --project "$PROYECTO" 2>&1); then
    echo "✔ ADMIN_PASSWORD guardada en $ENTORNO"
  else
    echo "✘ No se pudo guardar en $ENTORNO. Esto dijo Vercel:"
    echo "$SALIDA" | tail -5
    exit 1
  fi
done
unset P1 P2

echo
echo "Listo. Comprobación (solo nombres, sin valores):"
vercel env ls --scope "$EQUIPO" --project "$PROYECTO" 2>/dev/null | grep -E "ADMIN_PASSWORD|DATABASE_URL" || true
echo
echo "Vuelve con Claude y dile: ya quedó la contraseña."
