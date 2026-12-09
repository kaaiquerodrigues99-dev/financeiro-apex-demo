# Financeiro APEX 3.1 — demonstração isolada

Não utilizar dados reais. Sem login, D1 ou sincronização remota. Armazenamento local do navegador. OCR depende de CDN e reconhecimento de voz da compatibilidade do navegador. Notificações não são push em segundo plano.

Cloudflare Workers: projeto separado `financeiro-apex-demo`, branch `main`, raiz `/`, build vazio, deploy `npx wrangler deploy`. Não usar o Worker ou banco de produção existentes. Ativos em public/. O repositório meu-financeiro-pro permanece intacto.
