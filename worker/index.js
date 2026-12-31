/**
 * Cloudflare Worker — Controle Automático de Assinaturas Mensais
 * Compatível com Webhooks da Kiwify, Hotmart, Kirvano, Cakto e Mercado Pago.
 *
 * Endpoints:
 * - GET  /api/check-access?email=cliente@email.com  -> { active: true/false }
 * - POST /api/webhook?token=SEU_TOKEN_SECRETO       -> ativa/desativa assinatura no KV
 */

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const cors = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Content-Type": "application/json; charset=utf-8"
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: cors });
    }

    // 1. Verificação de acesso pelo WebApp (1 clique sem senha)
    if (url.pathname === "/api/check-access" && request.method === "GET") {
      const email = (url.searchParams.get("email") || "").trim().toLowerCase();
      if (!email) {
        return new Response(JSON.stringify({ active: false, error: "email_required" }), { status: 400, headers: cors });
      }
      const record = await env.MEMBERS_KV.get(`member:${email}`, "json");
      return new Response(
        JSON.stringify({
          active: Boolean(record && record.active),
          plan: record?.plan || null
        }),
        { headers: cors }
      );
    }

    // 2. Webhook automático de pagamento recorrente (Kiwify / Hotmart / Kirvano / Cakto)
    if (url.pathname === "/api/webhook" && request.method === "POST") {
      const token = url.searchParams.get("token") || request.headers.get("x-webhook-token") || "";
      if (env.WEBHOOK_SECRET && token !== env.WEBHOOK_SECRET) {
        return new Response(JSON.stringify({ ok: false, error: "unauthorized" }), { status: 401, headers: cors });
      }

      const payload = await request.json().catch(() => ({}));

      // Extrai e-mail em qualquer formato (Kiwify, Hotmart, Kirvano, Cakto)
      const rawEmail =
        payload?.Customer?.email ||
        payload?.customer?.email ||
        payload?.data?.buyer?.email ||
        payload?.buyer?.email ||
        payload?.email ||
        "";
      const email = String(rawEmail).trim().toLowerCase();

      // Extrai evento/status
      const rawStatus = String(
        payload?.webhook_event_type ||
        payload?.order_status ||
        payload?.event ||
        payload?.status ||
        ""
      ).toLowerCase();

      if (!email) {
        return new Response(JSON.stringify({ ok: false, error: "email_not_found" }), { status: 400, headers: cors });
      }

      const activateEvents = ["paid", "approved", "order_approved", "purchase_approved", "subscription_renewed", "subscription_active"];
      const deactivateEvents = ["refunded", "chargedback", "canceled", "cancelled", "subscription_canceled", "subscription_late", "expired"];

      let active = null;
      if (activateEvents.some((k) => rawStatus.includes(k))) active = true;
      if (deactivateEvents.some((k) => rawStatus.includes(k))) active = false;

      if (active !== null) {
        await env.MEMBERS_KV.put(
          `member:${email}`,
          JSON.stringify({
            active,
            status: rawStatus,
            updatedAt: new Date().toISOString()
          })
        );
      }

      return new Response(JSON.stringify({ ok: true, email, active }), { headers: cors });
    }

    return new Response(JSON.stringify({ ok: true, service: "cantinho-de-oracao-api" }), { headers: cors });
  }
};
