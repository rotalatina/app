# Gestão de Parceiros — Rota Latina / Bachatas do Caribe 2027

Módulo administrativo e portal de parceiros (hospedagens, restaurantes, transporte marítimo e outros parceiros).

## Estrutura (Etapa 1)
- `criar-conta/`: Página inicial de cadastro de conta de parceiro (sem convite prévio; aprovação individual por estabelecimento cadastrado posteriormente).
- `componentes/`: Design system compartilhado (`css/base.css`) e cabeçalho/navegação (`js/nav.js`).
- `painel-parceiro/`, `cadastro-estabelecimento/`, `hospedagens/`, `restaurantes/`, `transporte-maritimo/`, `outros-parceiros/`: Pastas reservadas para as próximas etapas.

## Regras desta Etapa
- Nenhuma integração direta com Supabase ou criação de cadastro fictício nesta etapa.
- Ao submeter o formulário de criação de conta, é exibido aviso claro informando que a infraestrutura de autenticação do backend será conectada na próxima etapa.
- Nenhuma senha é salva no navegador (`localStorage` / `sessionStorage`).
