# Cantinho de Oração — Vozes da Graça (WebApp PWA por Assinatura Mensal)

WebApp pensado 100% para o público **55+ / 65+ do canal Vozes da Graça**:
- **Zero atrito:** abre direto no navegador do celular (sem Play Store, sem senha difícil) e pode ser salvo na tela inicial como aplicativo (PWA).
- **Acessibilidade AAA:** botões `A-` / `A+` (letra gigante), `🌙 Modo Noite` para ouvir na cama antes de dormir, e botão gigante de áudio.
- **Modelo de Assinatura Recorrente:** 3 orações abertas grátis para encantar a visitante + Clube Mensal (**R$ 19,90/mês**) e Anual (**R$ 149,90/ano**) desbloqueando toda a biblioteca de áudio, salmos para dormir e cartões de WhatsApp.

## Como publicar e ativar o pagamento mensal em 4 passos

1. **Crie o produto de Assinatura Mensal** na **Kiwify**, **Kirvano**, **Cakto** ou **Hotmart**:
   - Plano Mensal: `R$ 19,90/mês` (recorrente)
   - Plano Anual (opcional): `R$ 149,90/ano`
2. **Cole os links de checkout e seu WhatsApp** em `config.js` (`checkoutUrl` e `supportWhatsApp`).
3. **Publique grátis na Cloudflare Pages** (basta arrastar a pasta `cantinho-de-oracao` para o Cloudflare Pages).
4. **Ative a liberação automática 24h (opcional, grátis):**
   - Publique a pasta `worker/` no Cloudflare Workers com um KV `MEMBERS_KV` e defina o segredo `WEBHOOK_SECRET`.
   - Cadastre `https://SEU-WORKER.workers.dev/api/webhook?token=SEU_SEGREDO` como Webhook na Kiwify/Hotmart e coloque `apiBaseUrl` em `config.js`.
   - Na mensagem de boas-vindas pós-compra, envie o link mágico: `https://SEU-SITE.pages.dev/?email={{email}}` — a cliente toca no link e já entra logada!

## Como testar agora no seu computador
- Abra `index.html?admin=1` para alternar entre **Visitante Grátis** e **Assinante VIP** com 1 clique, ou digite `vip@vozesdagraca.com` na aba **Clube VIP**.
