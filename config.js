// Configuração Central — Clube Cantinho de Oração (Vozes da Graça)
// Troque os links abaixo pelos seus links reais de assinatura mensal/anual (Kiwify, Hotmart, Kirvano, Cakto ou Mercado Pago).
window.APP_CONFIG = {
  brandName: "Cantinho de Oração",
  channelName: "Vozes da Graça",
  tagline: "Sua companhia diária de fé, paz e oração em áudio",

  // Planos de Assinatura Recorrente (Oferta de Lançamento para Testar Conversão)
  plans: {
    monthly: {
      id: "mensal",
      name: "Plano Mensal",
      price: "9,90",
      period: "/mês",
      badge: "Oferta de Lançamento · + PDF Inédito",
      description: "Acesso imediato às 450 orações (90 por tema), salmos para dormir, cartões de WhatsApp e o Livreto em Letra Gigante com os Próximos Testemunhos Inéditos do Canal + 15 Orações (PDF). Cancele quando quiser.",
      // >>> TROQUE AQUI PELO SEU LINK DE CHECKOUT MENSAL (Kiwify / Kirvano / Cakto / Hotmart / Mercado Pago) <<<
      checkoutUrl: "https://pay.kiwify.com.br/SEU-LINK-MENSAL-AQUI"
    },
    annual: {
      id: "anual",
      name: "Plano Anual",
      price: "79,90",
      period: "/ano",
      monthlyEquivalent: "6,65",
      badge: "Economize 33% · 12 Meses",
      description: "Equivale a apenas R$ 6,65 por mês com tudo liberado o ano inteiro + Livreto em Letra Gigante de Testemunhos Inéditos & Orações (PDF).",
      // >>> TROQUE AQUI PELO SEU LINK DE CHECKOUT ANUAL <<<
      checkoutUrl: "https://pay.kiwify.com.br/SEU-LINK-ANUAL-AQUI"
    }
  },

  // Caminho do PDF de Testemunhos Inéditos + 15 Orações em Letra Gigante (liberado no Mensal e no Anual!)
  pdfBookletUrl: "./pdf/Livreto_Testemunhos_Ineditos_e_Oracoes_Vozes_da_Graca.pdf",

  // >>> TROQUE AQUI PELO SEU WHATSAPP DE SUPORTE (55 + DDD + número, só dígitos) <<<
  supportWhatsApp: "5511999999999",
  supportMessage: "Olá! Sou do canal Vozes da Graça e preciso de ajuda com meu Cantinho de Oração.",

  // URL da API de verificação de assinatura (opcional — quando publicar o worker em /worker)
  apiBaseUrl: "",

  // E-mails de demonstração para testar o modo assinante instantaneamente
  demoMemberEmails: ["vip@vozesdagraca.com", "assinante@vozesdagraca.com"],

  // Quantos itens ficam abertos gratuitamente antes de assinar
  freePreviewCount: 3
};
