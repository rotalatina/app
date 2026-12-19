# Cloudflare — três sites, um repositório

Fluxo novo Workers static assets. Criar **três projetos** do mesmo
repositório `rotalatina/app`, mudando só nome e comandos:

## 1. Site principal → rotalatina.com.br
- Nome do projeto: `rotalatina`
- Comando da build: `bash cloudflare/build.sh main`
- Comando de implantação: `npx wrangler deploy --config cloudflare/wrangler-main.jsonc`
- Comando de preview: `npx wrangler versions upload --config cloudflare/wrangler-main.jsonc`
- Depois: Configurações → Domínios → adicionar `rotalatina.com.br` e `www.rotalatina.com.br`

## 2. Admin → admin.rotalatina.com.br
- Nome do projeto: `rotalatina-admin`
- Comando da build: `bash cloudflare/build.sh admin`
- Comando de implantação: `npx wrangler deploy --config cloudflare/wrangler-admin.jsonc`
- Comando de preview: `npx wrangler versions upload --config cloudflare/wrangler-admin.jsonc`
- Depois: adicionar domínio `admin.rotalatina.com.br`
- O `js/config.js` do admin nasce no build, da chave pública das vendas.
  Nunca entra no GitHub.

## 3. Parceiros → parceiros.rotalatina.com.br
- Nome do projeto: `rotalatina-parceiros`
- Comando da build: `bash cloudflare/build.sh parceiros`
- Comando de implantação: `npx wrangler deploy --config cloudflare/wrangler-parceiros.jsonc`
- Comando de preview: `npx wrangler versions upload --config cloudflare/wrangler-parceiros.jsonc`
- Depois: adicionar domínio `parceiros.rotalatina.com.br`

## Observações
- Mídia `img-videos` sobe uma vez só, no site principal. Admin e
  parceiros chamam `https://rotalatina.com.br/img-videos/...`.
- O vídeo de domingo de 54 MB fica fora do deploy (limite 25 MiB por
  arquivo) até ir para o R2; a build apaga qualquer arquivo acima do
  limite e imprime o nome no log.
- Pastas indevidas fora do main: `painel-admin`, `supabase`,
  `cloudflare`, scripts locais.
