#!/usr/bin/env bash
# Build dos tres sites no Cloudflare Workers (static assets).
# Uso: bash cloudflare/build.sh main|admin|parceiros
set -eu
SITE="${1:?informe main, admin ou parceiros}"

case "$SITE" in
  main)
    rm -rf dist-main && mkdir -p dist-main
    cp index.html bc.html galeria-bc.html termos.html home.html \
       gallery-data.js nav-global.js dist-main/
    cp -R vendas-bc-2027 dist-main/
    rm -f dist-main/vendas-bc-2027/serve.js
    if [ -d img-videos ]; then cp -R img-videos dist-main/; fi
    # Video de 54 MB acima do limite de 25 MiB por arquivo: fora do deploy.
    rm -f "dist-main/img-videos/BC/videos/2026/domingo/video-domingo-horizontal.mp4"
    # Trava de seguranca: nenhum arquivo acima do limite sobe.
    find dist-main -type f -size +25M -print -delete
    ;;
  admin)
    rm -rf dist-admin && mkdir -p dist-admin
    cp -R painel-admin/. dist-admin/
    rm -f dist-admin/serve.js \
          dist-admin/gestao-parceiros/ABRIR-PORTAL-PARCEIROS.bat \
          dist-admin/gestao-parceiros/README.md \
          dist-admin/gestao-parceiros/iniciar-portal-local.js
    # config.js do admin gerado no build a partir da chave publica das
    # vendas (publishable, protegida por RLS). Nunca vai para o GitHub.
    URL=$(sed -n "s/.*SUPABASE_URL = '\([^']*\)'.*/\1/p" vendas-bc-2027/js/config.js | head -1)
    KEY=$(sed -n "s/.*SUPABASE_ANON_KEY = '\([^']*\)'.*/\1/p" vendas-bc-2027/js/config.js | head -1)
    case "$KEY" in sb_publishable_*) ;; *) echo "chave publica nao encontrada" >&2; exit 1;; esac
    [ -n "$URL" ] || { echo "URL nao encontrada" >&2; exit 1; }
    mkdir -p dist-admin/js
    printf "window.ADMIN_CONFIG = { SUPABASE_URL: '%s', SUPABASE_ANON_KEY: '%s' };\n" \
      "$URL" "$KEY" > dist-admin/js/config.js
    find dist-admin -type f -size +25M -print -delete
    ;;
  parceiros)
    rm -rf dist-parceiros && mkdir -p dist-parceiros
    cp -R painel-admin/gestao-parceiros/. dist-parceiros/
    rm -f dist-parceiros/ABRIR-PORTAL-PARCEIROS.bat \
          dist-parceiros/README.md \
          dist-parceiros/iniciar-portal-local.js
    # Raiz do subdominio cai no dashboard do parceiro.
    printf '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta http-equiv="refresh" content="0; url=painel-parceiro/index.html"><title>Gestao de Parceiros — Rota Latina</title></head><body></body></html>\n' \
      > dist-parceiros/index.html
    find dist-parceiros -type f -size +25M -print -delete
    ;;
  *) echo "site invalido: $SITE" >&2; exit 1;;
esac
echo "build $SITE pronto"
