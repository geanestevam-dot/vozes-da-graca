(() => {
  const CFG = window.APP_CONFIG;
  const PRAYERS = window.PRAYERS_DATA || [];
  const CATEGORIES = window.PRAYER_CATEGORIES || [];
  const DEV_PLANS = window.DEVOTIONAL_PLANS || [];

  const STORAGE = {
    fontScale: "co_font_scale",
    nightMode: "co_night_mode",
    memberEmail: "co_member_email",
    memberActive: "co_member_active",
    streak: "co_streak",
    lastAmenDate: "co_last_amen_date",
    requests: "co_prayer_requests",
    devProgress: "co_dev_progress"
  };

  let state = {
    fontScale: parseFloat(localStorage.getItem(STORAGE.fontScale) || "1.05"),
    nightMode: localStorage.getItem(STORAGE.nightMode) !== "0", // Abre SEMPRE na tela escura por padrão!
    isMember: localStorage.getItem(STORAGE.memberActive) === "1",
    memberEmail: localStorage.getItem(STORAGE.memberEmail) || "",
    selectedCategory: "todos",
    searchQuery: "",
    visibleLimit: 18,
    speechRate: 1.0,
    playingId: null,
    activeAudio: null,
    modalPrayer: null,
    activePlanId: null,
    activeDayNum: null,
    cardIndex: 0
  };

  // --- Helpers ---
  const $ = (id) => document.getElementById(id);
  const todayKey = () => new Date().toISOString().slice(0, 10);

  function getTodayPrayer() {
    const dayOfYear = Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0)) / 86400000);
    // For visitors, always rotate among the free prayers so "Hoje" is 100% open and welcoming
    const pool = state.isMember ? PRAYERS : PRAYERS.filter((p) => p.free);
    return pool[dayOfYear % pool.length] || PRAYERS[0];
  }

  function applyAccessibility() {
    state.fontScale = Math.min(1.45, Math.max(0.9, state.fontScale));
    document.documentElement.style.setProperty("--font-scale", state.fontScale.toFixed(2));
    localStorage.setItem(STORAGE.fontScale, state.fontScale.toFixed(2));

    document.body.classList.toggle("night-mode", state.nightMode);
    localStorage.setItem(STORAGE.nightMode, state.nightMode ? "1" : "0");
    $("btnTheme").textContent = state.nightMode ? "☀️" : "🌙";
  }

  function updateGreeting() {
    const h = new Date().getHours();
    let msg = "Bom dia com Deus ☀️";
    if (h >= 12 && h < 18) msg = "Boa tarde de paz 🌿";
    else if (h >= 18 || h < 5) msg = "Boa noite abençoada 🌙";
    $("greetingTime").textContent = msg;

    const formatted = new Date().toLocaleDateString("pt-BR", {
      weekday: "long",
      day: "numeric",
      month: "long"
    });
    $("todayDateTitle").textContent = formatted.charAt(0).toUpperCase() + formatted.slice(1);

    const streak = parseInt(localStorage.getItem(STORAGE.streak) || "0", 10);
    $("streakBadge").textContent = streak === 1 ? "🔥 1 dia de fé" : `🔥 ${streak} dias de fé`;
  }

  function updateMembershipUI() {
    if (state.isMember) {
      $("memberStatusText").textContent = `✨ Clube VIP Ativo (${state.memberEmail || "Assinante"})`;
      $("btnBannerAction").textContent = "Minha Conta";
      $("todayUpgradeCard").classList.add("hidden");
      $("memberAccessBox").classList.add("hidden");
      $("activeMemberBox").classList.remove("hidden");
      $("activeMemberEmail").textContent = `Conta liberada: ${state.memberEmail || "Assinante Vozes da Graça"}`;
      $("plansSection").classList.add("hidden");
      $("pdfUnlockedWrap").classList.remove("hidden");
      $("pdfLockedWrap").classList.add("hidden");
    } else {
      $("memberStatusText").textContent = `✨ Amostra gratuita (${CFG.freePreviewCount} de ${PRAYERS.length} orações abertas)`;
      $("btnBannerAction").textContent = "Assinar R$ 9,90";
      $("todayUpgradeCard").classList.remove("hidden");
      $("memberAccessBox").classList.remove("hidden");
      $("activeMemberBox").classList.add("hidden");
      $("plansSection").classList.remove("hidden");
      $("pdfUnlockedWrap").classList.add("hidden");
      $("pdfLockedWrap").classList.remove("hidden");
    }
    renderLibrary();
    renderDevotionalPlans();
    if (state.activePlanId) renderPlanDetail(state.activePlanId);
  }

  function formatParagraphs(text) {
    return text
      .split(/\n\n+/)
      .map((p) => `<p>${p.trim()}</p>`)
      .join("");
  }

  // --- Audio Engine (MP3 real se configurado OU Voz PT-BR do celular) ---
  function stopAudio() {
    if (state.activeAudio) {
      state.activeAudio.pause();
      state.activeAudio.currentTime = 0;
      state.activeAudio = null;
    }
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    state.playingId = null;
    syncPlayButtons();
  }

  function syncPlayButtons() {
    const today = getTodayPrayer();
    const isTodayPlaying = state.playingId === `today-${today.id}`;
    $("btnPlayToday").classList.toggle("playing", isTodayPlaying);
    $("playTodayIcon").textContent = isTodayPlaying ? "⏹" : "▶";
    $("playTodayLabel").textContent = isTodayPlaying ? "PAUSAR ORAÇÃO" : "OUVIR ORAÇÃO DE HOJE";
    $("audioStatusMsg").textContent = isTodayPlaying
      ? "Ouvindo em voz calma... feche os olhos e receba esta paz"
      : "Toque para ouvir em voz calma e clara";

    if (state.modalPrayer) {
      const isModalPlaying = state.playingId === `modal-${state.modalPrayer.id}`;
      $("btnPlayModal").classList.toggle("playing", isModalPlaying);
      $("playModalIcon").textContent = isModalPlaying ? "⏹" : "▶";
      $("playModalLabel").textContent = isModalPlaying ? "PAUSAR ORAÇÃO" : "OUVIR ESTA ORAÇÃO";
    }
  }

  function fmtSec(sec) {
    if (!isFinite(sec) || sec < 0) return "0:00";
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, "0")}`;
  }

  function resetProgressUI(prefix) {
    const rng = $(`${prefix}Progress`);
    const cur = $(`${prefix}CurTime`);
    const dur = $(`${prefix}DurTime`);
    if (rng) rng.value = "0";
    if (cur) cur.textContent = "0:00";
    if (dur) dur.textContent = "--:--";
  }

  function playPrayer(prayer, keyPrefix) {
    const playKey = `${keyPrefix}-${prayer.id}`;
    if (state.playingId === playKey) {
      stopAudio();
      resetProgressUI(keyPrefix);
      return;
    }
    stopAudio();
    resetProgressUI("today");
    resetProgressUI("modal");
    state.playingId = playKey;
    syncPlayButtons();

    if (prayer.audioUrl) {
      const audio = new Audio(prayer.audioUrl);
      audio.playbackRate = state.speechRate;
      const rng = $(`${keyPrefix}Progress`);
      const cur = $(`${keyPrefix}CurTime`);
      const dur = $(`${keyPrefix}DurTime`);

      audio.addEventListener("loadedmetadata", () => {
        if (dur) dur.textContent = fmtSec(audio.duration);
      });
      audio.addEventListener("timeupdate", () => {
        if (audio.duration > 0) {
          if (rng) rng.value = String(Math.round((audio.currentTime / audio.duration) * 100));
          if (cur) cur.textContent = fmtSec(audio.currentTime);
          if (dur) dur.textContent = fmtSec(audio.duration);
        }
      });
      audio.onended = () => {
        stopAudio();
        resetProgressUI(keyPrefix);
      };
      audio.onerror = () => speakFallback(prayer);
      state.activeAudio = audio;
      audio.play().catch(() => speakFallback(prayer));
    } else {
      speakFallback(prayer);
    }
  }

  function speakFallback(prayer) {
    if (!("speechSynthesis" in window)) {
      alert("Seu navegador não suporta leitura automática. Você pode ler a oração em letra grande logo abaixo.");
      stopAudio();
      return;
    }
    const fullText = `${prayer.title}. ${prayer.verseText}. ${prayer.reflection}. Vamos orar. ${prayer.prayer}`;
    const utter = new SpeechSynthesisUtterance(fullText);
    utter.lang = "pt-BR";
    utter.rate = state.speechRate;
    utter.pitch = 0.96;

    const voices = window.speechSynthesis.getVoices();
    const ptVoice = voices.find((v) => v.lang && v.lang.toLowerCase().startsWith("pt-br")) ||
                    voices.find((v) => v.lang && v.lang.toLowerCase().startsWith("pt"));
    if (ptVoice) utter.voice = ptVoice;

    utter.onend = () => stopAudio();
    utter.onerror = () => stopAudio();
    window.speechSynthesis.speak(utter);
  }

  // --- Render Today ---
  function renderToday() {
    const p = getTodayPrayer();
    $("todayCategory").textContent = p.categoryLabel;
    $("todayDuration").textContent = `🎧 ${p.duration}`;
    $("todayTitle").textContent = p.title;
    $("todayVerseText").textContent = `"${p.verseText}"`;
    $("todayVerseRef").textContent = `— ${p.verseRef}`;
    $("todayReflection").textContent = p.reflection;
    $("todayPrayerBody").innerHTML = formatParagraphs(p.prayer);

    const alreadyAmen = localStorage.getItem(STORAGE.lastAmenDate) === todayKey();
    const btnAmen = $("btnAmenToday");
    btnAmen.classList.toggle("done", alreadyAmen);
    btnAmen.textContent = alreadyAmen
      ? "✅ Amém! Oração de hoje concluída"
      : "🙏 Já fiz minha oração de hoje (Amém)";
  }

  // --- Render Library ---
  function renderCategoryChips() {
    const wrap = $("categoryChips");
    wrap.innerHTML = CATEGORIES.map((c) => {
      const cnt = c.id === "todos" ? PRAYERS.length : PRAYERS.filter((p) => p.category === c.id).length;
      return `<button class="chip-btn ${state.selectedCategory === c.id ? "active" : ""}" data-cat="${c.id}" type="button">${c.icon} ${c.label} (${cnt})</button>`;
    }).join("");
    wrap.querySelectorAll(".chip-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.selectedCategory = btn.dataset.cat;
        state.visibleLimit = 18;
        renderCategoryChips();
        renderLibrary();
      });
    });
  }

  function renderLibrary() {
    const list = $("prayerList");
    const q = state.searchQuery.trim().toLowerCase();
    const filtered = PRAYERS.filter((p) => {
      if (state.selectedCategory !== "todos" && p.category !== state.selectedCategory) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.verseRef.toLowerCase().includes(q) ||
        p.verseText.toLowerCase().includes(q) ||
        p.categoryLabel.toLowerCase().includes(q)
      );
    });

    const shown = filtered.slice(0, state.visibleLimit);
    const countEl = $("libraryCount");
    if (countEl) {
      countEl.textContent = `Mostrando ${shown.length} de ${filtered.length} orações disponíveis`;
    }

    const loadMoreBtn = $("btnLoadMore");
    if (loadMoreBtn) {
      if (filtered.length > shown.length) {
        loadMoreBtn.classList.remove("hidden");
        loadMoreBtn.textContent = `Carregar mais orações (faltam ${filtered.length - shown.length})`;
      } else {
        loadMoreBtn.classList.add("hidden");
      }
    }

    list.innerHTML = shown
      .map((p) => {
        const unlocked = state.isMember || p.free;
        return `
          <article class="prayer-list-item ${unlocked ? "" : "locked"}" data-id="${p.id}">
            <div class="item-top">
              <span class="tag-pill">${p.categoryLabel} · 🎧 ${p.duration}</span>
              <span class="${unlocked ? "free-pill" : "lock-pill"}">
                ${unlocked ? (p.free && !state.isMember ? "Grátis" : "Liberada") : "🔒 Clube VIP"}
              </span>
            </div>
            <h3 class="item-title">${p.title}</h3>
            <p class="item-verse">${p.verseRef} — "${p.verseText.slice(0, 92)}..."</p>
          </article>
        `;
      })
      .join("");

    list.querySelectorAll(".prayer-list-item").forEach((el) => {
      el.addEventListener("click", () => {
        const id = parseInt(el.dataset.id, 10);
        const p = PRAYERS.find((x) => x.id === id);
        if (!p) return;
        if (!state.isMember && !p.free) {
          switchTab("clube");
          window.scrollTo({ top: 0, behavior: "smooth" });
          return;
        }
        openPrayerModal(p);
      });
    });
  }

  function openPrayerModal(p) {
    state.modalPrayer = p;
    $("modalCategory").textContent = `${p.categoryLabel} · 🎧 ${p.duration}`;
    $("modalTitle").textContent = p.title;
    $("modalVerseText").textContent = `"${p.verseText}"`;
    $("modalVerseRef").textContent = `— ${p.verseRef}`;
    $("modalReflection").textContent = p.reflection;
    $("modalPrayerBody").innerHTML = formatParagraphs(p.prayer);
    $("prayerModal").classList.remove("hidden");
    syncPlayButtons();
  }

  function closePrayerModal() {
    stopAudio();
    $("prayerModal").classList.add("hidden");
    state.modalPrayer = null;
  }

  // --- Devotional Plans (Dia do Discípulo style) ---
  function loadDevProgress() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE.devProgress) || "{}");
    } catch {
      return {};
    }
  }

  function saveDevProgress(obj) {
    localStorage.setItem(STORAGE.devProgress, JSON.stringify(obj));
  }

  function renderDevotionalPlans() {
    const wrap = $("plansListView");
    if (!wrap) return;
    const prog = loadDevProgress();
    wrap.innerHTML = DEV_PLANS.map((pl) => {
      const doneArr = prog[pl.id] || [];
      const pct = Math.round((doneArr.length / pl.daysCount) * 100);
      return `
        <article class="dev-plan-card" data-plan="${pl.id}">
          <div class="item-top" style="margin-bottom:8px;">
            <span class="tag-pill">${pl.icon} ${pl.daysCount} Dias</span>
            <span class="free-pill">${doneArr.length}/${pl.daysCount} concluídos</span>
          </div>
          <h3 class="item-title" style="margin-bottom:6px;">${pl.title}</h3>
          <p class="small-help" style="margin-bottom:10px;">${pl.subtitle}</p>
          <div class="progress-bar-track"><div class="progress-bar-fill" style="width:${pct}%;"></div></div>
        </article>
      `;
    }).join("");

    wrap.querySelectorAll(".dev-plan-card").forEach((el) => {
      el.addEventListener("click", () => {
        state.activePlanId = el.dataset.plan;
        $("plansListView").classList.add("hidden");
        $("dayReaderView").classList.add("hidden");
        $("planDetailView").classList.remove("hidden");
        renderPlanDetail(state.activePlanId);
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    });
  }

  function renderPlanDetail(planId) {
    const pl = DEV_PLANS.find((x) => x.id === planId);
    if (!pl) return;
    const prog = loadDevProgress();
    const doneArr = prog[pl.id] || [];
    const pct = Math.round((doneArr.length / pl.daysCount) * 100);

    $("planDetailBadge").textContent = `${pl.icon} Plano de ${pl.daysCount} Dias`;
    $("planDetailTitle").textContent = pl.title;
    $("planDetailSub").textContent = pl.subtitle;
    $("planDetailBar").style.width = `${pct}%`;
    $("planDetailProgressText").textContent = `Seu progresso: ${doneArr.length} de ${pl.daysCount} dias (${pct}%)`;

    const grid = $("planDaysGrid");
    grid.innerHTML = pl.days.map((d) => {
      const isDone = doneArr.includes(d.day);
      const unlocked = state.isMember || d.free;
      return `
        <div class="day-row-card ${isDone ? "done" : ""} ${unlocked ? "" : "locked"}" data-day="${d.day}">
          <div>
            <div class="request-date" style="margin-bottom:2px;">DIA ${d.day} DE ${pl.daysCount} · ${d.verseRef}</div>
            <div style="font-weight:700; font-family:'Lora',serif;">${d.title}</div>
          </div>
          <span class="${unlocked ? "free-pill" : "lock-pill"}">
            ${isDone ? "✅ Feito" : (unlocked ? "Ler" : "🔒 VIP")}
          </span>
        </div>
      `;
    }).join("");

    grid.querySelectorAll(".day-row-card").forEach((el) => {
      el.addEventListener("click", () => {
        const dayNum = parseInt(el.dataset.day, 10);
        const dayObj = pl.days.find((x) => x.day === dayNum);
        if (!dayObj) return;
        if (!state.isMember && !dayObj.free) {
          switchTab("clube");
          return;
        }
        openDayReader(pl, dayObj);
      });
    });
  }

  function openDayReader(pl, dayObj) {
    state.activeDayNum = dayObj.day;
    const prog = loadDevProgress();
    const isDone = (prog[pl.id] || []).includes(dayObj.day);

    $("planDetailView").classList.add("hidden");
    $("dayReaderView").classList.remove("hidden");
    $("dayReaderBadge").textContent = `${pl.icon} Dia ${dayObj.day} de ${pl.daysCount}`;
    $("dayReaderTitle").textContent = dayObj.title;
    $("dayReaderVerseText").textContent = `"${dayObj.verseText}"`;
    $("dayReaderVerseRef").textContent = `— ${dayObj.verseRef}`;
    $("dayReaderMeditation").innerHTML = formatParagraphs(dayObj.meditation);
    $("dayReaderAction").textContent = dayObj.actionStep;
    $("dayReaderPrayer").innerHTML = formatParagraphs(dayObj.prayer);

    $("dayReaderStatus").classList.toggle("hidden", !isDone);
    const btn = $("btnCompleteDay");
    btn.classList.toggle("done", isDone);
    btn.textContent = isDone ? "✅ Dia concluído! (Amém)" : `✅ Concluir Dia ${dayObj.day} (Amém)`;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // --- Prayer Requests Notebook ---
  function loadRequests() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE.requests) || "[]");
    } catch {
      return [];
    }
  }

  function saveRequests(items) {
    localStorage.setItem(STORAGE.requests, JSON.stringify(items));
  }

  function renderRequests() {
    const items = loadRequests();
    const wrap = $("requestsList");
    if (!items.length) {
      wrap.innerHTML = `<div class="card-box"><p class="small-help" style="margin:0;">Seu caderno ainda está vazio. Escreva acima o primeiro pedido pela sua família — Deus ouve cada oração.</p></div>`;
      return;
    }
    wrap.innerHTML = items
      .map(
        (r) => `
        <div class="request-item ${r.answered ? "answered" : ""}">
          <div class="request-date">${r.date} ${r.answered ? "· ✨ Graça Alcançada!" : ""}</div>
          <p class="request-text">${r.text.replace(/</g, "&lt;")}</p>
          <div class="request-actions">
            <button class="btn-small grace" data-toggle="${r.id}" type="button">
              ${r.answered ? "💛 Reabrir pedido" : "✨ Marcar Graça Alcançada"}
            </button>
            <button class="btn-small" data-del="${r.id}" type="button">🗑️ Apagar</button>
          </div>
        </div>
      `
      )
      .join("");

    wrap.querySelectorAll("[data-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.toggle;
        const arr = loadRequests().map((x) => (x.id === id ? { ...x, answered: !x.answered } : x));
        saveRequests(arr);
        renderRequests();
      });
    });
    wrap.querySelectorAll("[data-del]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.del;
        saveRequests(loadRequests().filter((x) => x.id !== id));
        renderRequests();
      });
    });
  }

  // --- WhatsApp Blessing Card Canvas Generator ---
  function drawBlessingCard() {
    const canvas = $("blessingCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const p = PRAYERS[state.cardIndex % PRAYERS.length];

    // Background gradient (deep sacred green)
    const grad = ctx.createLinearGradient(0, 0, 1080, 1080);
    grad.addColorStop(0, "#1E3A2F");
    grad.addColorStop(1, "#11221B");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1080);

    // Subtle gold border frame
    ctx.strokeStyle = "#D6A128";
    ctx.lineWidth = 8;
    ctx.strokeRect(48, 48, 984, 984);
    ctx.strokeStyle = "rgba(214, 161, 40, 0.35)";
    ctx.lineWidth = 2;
    ctx.strokeRect(68, 68, 944, 944);

    // Top cross & kicker
    ctx.fillStyle = "#F6D776";
    ctx.textAlign = "center";
    ctx.font = "bold 54px Georgia, serif";
    ctx.fillText("✝", 540, 165);
    ctx.font = "600 28px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText("PALAVRA DE BÊNÇÃO PARA O SEU DIA", 540, 225);

    // Wrapped verse text (auto-fit so it never overlaps top kicker or bottom footer)
    const fontSize = p.verseText.length > 130 ? 40 : 46;
    const lineH = fontSize + 18;
    ctx.fillStyle = "#FAF6EE";
    ctx.font = `italic 600 ${fontSize}px Georgia, serif`;
    const words = `"${p.verseText}"`.split(" ");
    let line = "";
    const lines = [];
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > 820) {
        lines.push(line);
        line = w;
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);

    const blockH = lines.length * lineH;
    const startY = Math.max(325, 535 - blockH / 2);
    lines.forEach((ln, idx) => {
      ctx.fillText(ln, 540, startY + idx * lineH);
    });

    // Reference
    ctx.fillStyle = "#F6D776";
    ctx.font = "bold 36px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText(`— ${p.verseRef}`, 540, Math.min(875, startY + blockH + 46));

    // Footer signature
    ctx.fillStyle = "rgba(250, 246, 238, 0.78)";
    ctx.font = "500 28px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText("Cantinho de Oração · Vozes da Graça", 540, 965);
  }

  // --- Navigation ---
  function switchTab(tabName) {
    document.querySelectorAll(".tab-panel").forEach((s) => s.classList.remove("active"));
    document.querySelectorAll(".nav-item").forEach((b) => b.classList.remove("active"));
    const target = $(`tab-${tabName}`);
    if (target) target.classList.add("active");
    const navBtn = document.querySelector(`.nav-item[data-tab="${tabName}"]`);
    if (navBtn) navBtn.classList.add("active");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // --- Subscription Email Check (API + Demo fallback) ---
  async function checkMemberEmail(email) {
    const clean = email.trim().toLowerCase();
    const fb = $("loginFeedback");
    fb.textContent = "Verificando sua assinatura...";
    fb.style.color = "var(--ink-muted)";

    if (CFG.apiBaseUrl) {
      try {
        const res = await fetch(`${CFG.apiBaseUrl.replace(/\/$/, "")}/api/check-access?email=${encodeURIComponent(clean)}`);
        const data = await res.json();
        if (data.active) {
          activateMember(clean);
          return;
        }
        fb.textContent = "Ainda não encontramos assinatura ativa para este e-mail. Se acabou de pagar via Pix, aguarde 1 minutinho ou chame nosso WhatsApp abaixo.";
        fb.style.color = "#B91C1C";
        return;
      } catch {
        fb.textContent = "Não foi possível verificar agora. Tente novamente em instantes.";
        fb.style.color = "#B91C1C";
        return;
      }
    }

    // Local/demo mode before Worker URL is connected
    if (CFG.demoMemberEmails.includes(clean)) {
      activateMember(clean);
    } else {
      fb.textContent = "E-mail não encontrado na lista de assinantes. Para testar o modo VIP agora, use vip@vozesdagraca.com ou ative ?admin=1.";
      fb.style.color = "#B45309";
    }
  }

  function activateMember(email) {
    state.isMember = true;
    state.memberEmail = email;
    localStorage.setItem(STORAGE.memberActive, "1");
    localStorage.setItem(STORAGE.memberEmail, email);
    $("loginFeedback").textContent = "";
    updateMembershipUI();
    renderToday();
  }

  // --- Init ---
  function init() {
    applyAccessibility();
    updateGreeting();
    renderToday();
    renderCategoryChips();
    updateMembershipUI();
    renderRequests();
    renderDevotionalPlans();
    drawBlessingCard();

    if ($("btnBackPlans")) {
      $("btnBackPlans").addEventListener("click", () => {
        state.activePlanId = null;
        $("planDetailView").classList.add("hidden");
        $("dayReaderView").classList.add("hidden");
        $("plansListView").classList.remove("hidden");
        renderDevotionalPlans();
      });
    }
    if ($("btnBackDays")) {
      $("btnBackDays").addEventListener("click", () => {
        $("dayReaderView").classList.add("hidden");
        $("planDetailView").classList.remove("hidden");
        if (state.activePlanId) renderPlanDetail(state.activePlanId);
      });
    }
    if ($("btnCompleteDay")) {
      $("btnCompleteDay").addEventListener("click", () => {
        const pl = DEV_PLANS.find((x) => x.id === state.activePlanId);
        if (!pl || !state.activeDayNum) return;
        const prog = loadDevProgress();
        const arr = new Set(prog[pl.id] || []);
        arr.add(state.activeDayNum);
        prog[pl.id] = Array.from(arr).sort((a, b) => a - b);
        saveDevProgress(prog);
        const dayObj = pl.days.find((x) => x.day === state.activeDayNum);
        if (dayObj) openDayReader(pl, dayObj);
        renderDevotionalPlans();
      });
    }
    if ($("btnShareDayWa")) {
      $("btnShareDayWa").addEventListener("click", () => {
        const pl = DEV_PLANS.find((x) => x.id === state.activePlanId);
        const dayObj = pl && pl.days.find((x) => x.day === state.activeDayNum);
        if (!pl || !dayObj) return;
        const msg = `📖 *Devocional Vozes da Graça — Dia ${dayObj.day}*\n*${dayObj.title}*\n\n"${dayObj.verseText}" (${dayObj.verseRef})\n\n🙏 Que Deus abençoe o seu dia!`;
        window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank");
      });
    }

    // Wire plan links & support WhatsApp from config.js
    $("monthlyPrice").textContent = CFG.plans.monthly.price;
    $("monthlyBadge").textContent = CFG.plans.monthly.badge;
    $("btnCheckoutMonthly").href = CFG.plans.monthly.checkoutUrl;

    $("annualPrice").textContent = CFG.plans.annual.price;
    $("annualBadge").textContent = CFG.plans.annual.badge;
    $("btnCheckoutAnnual").href = CFG.plans.annual.checkoutUrl;

    $("btnSupportWa").href = `https://wa.me/${CFG.supportWhatsApp}?text=${encodeURIComponent(CFG.supportMessage)}`;
    if ($("btnDownloadPdf") && CFG.pdfBookletUrl) {
      $("btnDownloadPdf").href = CFG.pdfBookletUrl;
    }

    if ($("librarySearch")) {
      $("librarySearch").addEventListener("input", (e) => {
        state.searchQuery = e.target.value;
        state.visibleLimit = 18;
        renderLibrary();
      });
    }
    if ($("btnLoadMore")) {
      $("btnLoadMore").addEventListener("click", () => {
        state.visibleLimit += 24;
        renderLibrary();
      });
    }
    document.querySelectorAll(".js-scroll-plans").forEach((b) =>
      b.addEventListener("click", () => {
        const el = $("plansSection");
        if (el) el.scrollIntoView({ behavior: "smooth" });
      })
    );

    // Magic link support: ?email=cliente@email.com (sent automatically after purchase!)
    const params = new URLSearchParams(window.location.search);
    if (params.get("admin") === "1") {
      $("adminBar").classList.remove("hidden");
    }
    if (params.get("email")) {
      checkMemberEmail(params.get("email"));
    }

    // Events
    $("btnFontDown").addEventListener("click", () => {
      state.fontScale -= 0.1;
      applyAccessibility();
    });
    $("btnFontUp").addEventListener("click", () => {
      state.fontScale += 0.1;
      applyAccessibility();
    });
    $("btnTheme").addEventListener("click", () => {
      state.nightMode = !state.nightMode;
      applyAccessibility();
    });

    $("btnBannerAction").addEventListener("click", () => switchTab("clube"));
    document.querySelectorAll(".js-open-club").forEach((b) => b.addEventListener("click", () => switchTab("clube")));
    document.querySelectorAll(".nav-item").forEach((b) =>
      b.addEventListener("click", () => switchTab(b.dataset.tab))
    );

    $("btnPlayToday").addEventListener("click", () => playPrayer(getTodayPrayer(), "today"));
    $("btnPlayModal").addEventListener("click", () => {
      if (state.modalPrayer) playPrayer(state.modalPrayer, "modal");
    });

    ["today", "modal"].forEach((prefix) => {
      const rng = $(`${prefix}Progress`);
      if (rng) {
        rng.addEventListener("input", () => {
          if (state.activeAudio && state.activeAudio.duration > 0) {
            state.activeAudio.currentTime = (parseFloat(rng.value) / 100) * state.activeAudio.duration;
          }
        });
      }
    });

    document.querySelectorAll(".speed-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".speed-btn").forEach((x) => x.classList.remove("active"));
        btn.classList.add("active");
        state.speechRate = parseFloat(btn.dataset.rate);
        if (state.activeAudio) state.activeAudio.playbackRate = state.speechRate;
      });
    });

    $("btnAmenToday").addEventListener("click", () => {
      const today = todayKey();
      if (localStorage.getItem(STORAGE.lastAmenDate) !== today) {
        const cur = parseInt(localStorage.getItem(STORAGE.streak) || "0", 10) + 1;
        localStorage.setItem(STORAGE.streak, String(cur));
        localStorage.setItem(STORAGE.lastAmenDate, today);
      }
      updateGreeting();
      renderToday();
    });

    $("btnShareTodayWa").addEventListener("click", () => {
      const p = getTodayPrayer();
      window.open(`https://wa.me/?text=${encodeURIComponent(p.whatsappText)}`, "_blank");
    });

    $("btnShareModalWa").addEventListener("click", () => {
      if (!state.modalPrayer) return;
      window.open(`https://wa.me/?text=${encodeURIComponent(state.modalPrayer.whatsappText)}`, "_blank");
    });

    $("btnPrintToday").addEventListener("click", () => window.print());

    $("btnCloseModal").addEventListener("click", closePrayerModal);
    $("btnCloseModalBottom").addEventListener("click", closePrayerModal);
    $("prayerModal").addEventListener("click", (e) => {
      if (e.target === $("prayerModal")) closePrayerModal();
    });

    $("requestForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const txt = $("requestInput").value.trim();
      if (!txt) return;
      const items = loadRequests();
      items.unshift({
        id: String(Date.now()),
        text: txt,
        date: new Date().toLocaleDateString("pt-BR"),
        answered: false
      });
      saveRequests(items);
      $("requestInput").value = "";
      renderRequests();
    });

    $("emailLoginForm").addEventListener("submit", (e) => {
      e.preventDefault();
      checkMemberEmail($("memberEmailInput").value);
    });

    $("btnLogout").addEventListener("click", () => {
      state.isMember = false;
      state.memberEmail = "";
      localStorage.removeItem(STORAGE.memberActive);
      localStorage.removeItem(STORAGE.memberEmail);
      updateMembershipUI();
      renderToday();
    });

    $("btnNextCardVerse").addEventListener("click", () => {
      state.cardIndex = (state.cardIndex + 1) % PRAYERS.length;
      drawBlessingCard();
    });

    $("btnDownloadCard").addEventListener("click", () => {
      const link = document.createElement("a");
      link.download = `cartao-bencao-vozes-da-graca.png`;
      link.href = $("blessingCanvas").toDataURL("image/png");
      link.click();
    });

    // Admin controls
    $("btnToggleVipDemo").addEventListener("click", () => {
      if (state.isMember) {
        $("btnLogout").click();
      } else {
        activateMember("vip@vozesdagraca.com");
      }
    });

    $("btnResetDemo").addEventListener("click", () => {
      localStorage.clear();
      location.reload();
    });

    if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
