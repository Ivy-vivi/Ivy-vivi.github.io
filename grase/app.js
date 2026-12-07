/* A dependency-free, offline-friendly little observation game. */
(() => {
  "use strict";

  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];
  const ROUNDS = 5;
  const POINTS = 20;
  const STORAGE_KEY = "reality-club-v1";
  const library = window.GAME_LIBRARY;
  const pairs = library?.pairs || [];
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const hints = [
    "看看光影：物体贴近桌面或地面时，阴影的过渡是否自然？两张都仔细看看。",
    "看看材质：木纹、墙面和布料里，有没有自然的细微变化？",
    "看看边缘：椅子、桌腿与门框的轮廓，以及它们相互遮挡的地方。",
    "看看小物件：远处的书、标牌和桌上物品，或许藏着线索。",
    "别只凭明暗判断。把纹理、反光和物体细节放在一起观察，再相信你的直觉。",
  ];
  const state = {
    screen: "home", deck: [], index: 0, answers: [], choices: [], ready: false,
    loadToken: 0, sound: false, best: null,
  };
  let audioContext;
  let confettiTimer;
  let preparedDeck = [];
  const preloaded = new Map();

  function icon(name) {
    return `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  }

  function restoreRecord() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (Number.isInteger(saved?.best) && saved.best >= 0 && saved.best <= 100 && saved.best % POINTS === 0) {
        state.best = saved.best;
      }
      state.sound = saved?.sound === true;
    } catch { /* Private browsing and disabled storage still allow play. */ }
    updateBest();
    updateSoundButton();
  }

  function saveRecord() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ best: state.best, sound: state.sound })); }
    catch { /* The current session keeps working if storage is unavailable. */ }
  }

  function updateBest() {
    $("#best-score").textContent = state.best === null ? "—" : state.best;
  }

  function updateSoundButton() {
    const button = $("#sound-toggle");
    const label = state.sound ? "关闭音效" : "开启音效";
    button.innerHTML = icon(state.sound ? "sound" : "mute");
    button.setAttribute("aria-label", label);
    button.setAttribute("aria-pressed", String(state.sound));
    button.title = label;
  }

  function playSound(correct) {
    if (!state.sound) return;
    try {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return;
      audioContext ||= new Context();
      if (audioContext.state === "suspended") audioContext.resume().catch(() => {});
      const notes = correct ? [523.25, 659.25, 783.99] : [392, 329.63];
      notes.forEach((frequency, i) => {
        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();
        const start = audioContext.currentTime + i * 0.1;
        oscillator.type = "sine";
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(0.065, start + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.24);
        oscillator.connect(gain);
        gain.connect(audioContext.destination);
        oscillator.start(start);
        oscillator.stop(start + 0.26);
        oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
      });
    } catch { /* Sound is optional; scoring never depends on audio. */ }
  }

  function shuffled(values) {
    const result = [...values];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  function score() {
    return state.answers.filter((answer) => answer.correct).length * POINTS;
  }

  function showScreen(name) {
    state.screen = name;
    document.body.dataset.screen = name;
    for (const screen of ["home", "play", "result"]) {
      $(`#${screen}-screen`).hidden = screen !== name;
    }
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function renderProgress() {
    const progress = $("#progress-track");
    progress.replaceChildren();
    for (let i = 0; i < ROUNDS; i++) {
      const item = document.createElement("li");
      const answered = state.answers[i];
      if (answered) item.className = answered.correct ? "correct" : "wrong";
      else if (i === state.index) item.className = "active";
      if (i === state.index) item.setAttribute("aria-current", "step");
      const status = answered ? (answered.correct ? "答对，20 分" : "答错，0 分") : i === state.index ? "正在作答" : "待作答";
      item.setAttribute("aria-label", `第 ${i + 1} 题，${status}`);
      progress.append(item);
    }
  }

  function loadImage(img, path) {
    return new Promise((resolve, reject) => {
      let settled = false;
      const finish = (ok) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        img.removeEventListener("load", onLoad);
        img.removeEventListener("error", onError);
        ok ? resolve() : reject(new Error("Image could not be loaded"));
      };
      const onLoad = () => finish(img.naturalWidth > 0);
      const onError = () => finish(false);
      const timer = setTimeout(() => finish(false), 20000);
      img.addEventListener("load", onLoad);
      img.addEventListener("error", onError);
      img.src = path;
      if (img.complete && img.naturalWidth > 0) finish(true);
    });
  }

  function preloadPair(pair) {
    if (!pair) return;
    for (const src of [pair.real, pair.render]) {
      if (preloaded.has(src)) continue;
      const image = new Image();
      image.decoding = "async";
      image.fetchPriority = "low";
      // Start the download on the landing page, before the first answer screen.
      // Failed preloads are retried by the normal, visible image loader.
      const pending = loadImage(image, src)
        .then(() => image.decode?.())
        .catch(() => { preloaded.delete(src); });
      preloaded.set(src, pending);
    }
  }

  function prepareDeck() {
    preparedDeck = shuffled(pairs).slice(0, ROUNDS);
    preloadPair(preparedDeck[0]);
  }

  async function loadRoundImages() {
    const token = ++state.loadToken;
    state.ready = false;
    $("#image-error").hidden = true;
    $("#loading-status").hidden = false;
    $$(".choice-card").forEach((card) => { card.disabled = true; card.classList.add("loading"); });
    $$(".zoom-button").forEach((button) => { button.disabled = true; });
    try {
      await Promise.all(state.choices.map((choice, i) => loadImage($(i === 0 ? "#image-a" : "#image-b"), choice.src)));
      if (token !== state.loadToken || state.screen !== "play") return;
      state.ready = true;
      $("#loading-status").hidden = true;
      $$(".choice-card").forEach((card) => { card.disabled = false; card.classList.remove("loading"); });
      $$(".zoom-button").forEach((button) => { button.disabled = false; });
      // Warm the next pair without affecting the order or the answer for this one.
      preloadPair(state.deck[state.index + 1]);
    } catch {
      if (token !== state.loadToken || state.screen !== "play") return;
      $("#loading-status").hidden = true;
      $("#image-error").hidden = false;
    }
  }

  function renderRound() {
    const pair = state.deck[state.index];
    state.choices = shuffled([{ src: pair.real, real: true }, { src: pair.render, real: false }]);
    $("#round-count").textContent = `第 ${state.index + 1} / ${ROUNDS} 题`;
    $("#scene-name").textContent = `今日观察地点 · ${pair.name}`;
    $("#live-score").textContent = score();
    $("#answer-feedback").hidden = true;
    $("#next-round").disabled = true;
    $("#hint-text").hidden = true;
    $("#hint-text").textContent = hints[state.index];
    $("#hint-toggle").setAttribute("aria-expanded", "false");
    $$(".choice-card").forEach((card, side) => {
      card.className = "choice-card loading";
      card.setAttribute("aria-label", `选择图片 ${side === 0 ? "A" : "B"} 为真实照片`);
      card.querySelector(".choice-label").textContent = "我选这一张";
      card.querySelector(".choice-circle").innerHTML = icon("arrow");
      card.querySelector(".answer-stamp").textContent = "";
    });
    renderProgress();
    window.scrollTo({ top: 0, behavior: "instant" });
    $("#round-title").focus({ preventScroll: true });
    loadRoundImages();
  }

  function startGame() {
    if (pairs.length < ROUNDS) return;
    state.deck = preparedDeck.length === ROUNDS ? preparedDeck : shuffled(pairs).slice(0, ROUNDS);
    preparedDeck = [];
    state.index = 0;
    state.answers = [];
    state.ready = false;
    $("#review-panel").hidden = true;
    $("#review-toggle").setAttribute("aria-expanded", "false");
    $("#confetti").replaceChildren();
    showScreen("play");
    renderRound();
  }

  function answer(side) {
    if (state.screen !== "play" || !state.ready || state.answers.length !== state.index) return;
    // Lock before changing the DOM or playing sound: rapid clicks cannot score twice.
    state.ready = false;
    const correct = state.choices[side].real;
    const realSide = state.choices.findIndex((choice) => choice.real);
    state.answers.push({ pair: state.deck[state.index], choices: [...state.choices], selected: side, correct });
    $$(".choice-card").forEach((card, index) => {
      const real = state.choices[index].real;
      const selected = index === side;
      card.disabled = true;
      card.classList.add(real ? "is-real" : "is-render");
      if (selected && !correct) card.classList.add("is-wrong");
      card.querySelector(".answer-stamp").textContent = real ? "✓ 真实照片" : "电脑渲染";
      card.querySelector(".choice-label").textContent = `${real ? "真实照片" : "电脑渲染"}${selected ? " · 你的选择" : ""}`;
      card.querySelector(".choice-circle").innerHTML = icon(real ? "check" : "close");
      card.setAttribute("aria-label", `图片 ${index === 0 ? "A" : "B"}：${real ? "真实照片" : "电脑渲染"}${selected ? "，你的选择" : ""}`);
    });
    $("#live-score").textContent = score();
    renderProgress();
    $("#answer-feedback").classList.toggle("wrong", !correct);
    $("#feedback-icon").innerHTML = icon(correct ? "check" : "bulb");
    $("#feedback-title").textContent = correct ? "好眼力，真相被你找到啦！" : "哎呀，被渲染图骗到啦！";
    $("#feedback-detail").textContent = `图片 ${realSide === 0 ? "A" : "B"} 是真实照片。${correct ? "把这份观察力带到下一题吧。" : "没关系，猜错不扣分，再看看两张图的细节。"}`;
    $("#earned-score").textContent = correct ? "+20 分" : "+0 分";
    $("#next-round").innerHTML = `${state.index === ROUNDS - 1 ? "查看我的成绩" : "下一题"} ${icon("arrow")}`;
    $("#next-round").disabled = false;
    $("#answer-feedback").hidden = false;
    playSound(correct);
    $("#next-round").focus({ preventScroll: true });
    if (window.innerWidth <= 740) {
      $("#answer-feedback").scrollIntoView({ behavior: reducedMotion.matches ? "instant" : "smooth", block: "nearest" });
    }
  }

  function nextRound() {
    if (state.screen !== "play" || state.answers.length !== state.index + 1) return;
    $("#next-round").disabled = true;
    if (state.index === ROUNDS - 1) finishGame();
    else { state.index++; renderRound(); }
  }

  function celebrate() {
    clearTimeout(confettiTimer);
    const container = $("#confetti");
    container.replaceChildren();
    if (reducedMotion.matches) return;
    const colors = ["#e9ca62", "#8ba476", "#dfa78a", "#b9c995", "#f0dc99"];
    for (let i = 0; i < 48; i++) {
      const piece = document.createElement("i");
      piece.style.left = `${Math.random() * 100}%`;
      piece.style.background = colors[i % colors.length];
      piece.style.animationDelay = `${Math.random() * 0.6}s`;
      piece.style.animationDuration = `${2 + Math.random()}s`;
      piece.style.borderRadius = i % 2 ? "2px" : "50%";
      container.append(piece);
    }
    confettiTimer = setTimeout(() => container.replaceChildren(), 4000);
  }

  function buildReview() {
    const list = $("#review-list");
    list.replaceChildren();
    state.answers.forEach((answer, index) => {
      const row = document.createElement("article");
      row.className = "review-row";
      const title = document.createElement("h4");
      title.textContent = `第 ${index + 1} 题 · ${answer.pair.name}`;
      const outcome = document.createElement("span");
      outcome.textContent = answer.correct ? "猜对啦 · +20 分" : "再看一眼 · +0 分";
      title.append(outcome);
      const images = document.createElement("div");
      images.className = "review-images";
      answer.choices.forEach((choice, side) => {
        const figure = document.createElement("figure");
        figure.className = `review-image${choice.real ? " real" : ""}`;
        const img = document.createElement("img");
        img.src = choice.src;
        img.alt = `第 ${index + 1} 题图片 ${side === 0 ? "A" : "B"}：${choice.real ? "真实照片" : "电脑渲染"}`;
        img.loading = "lazy";
        const caption = document.createElement("figcaption");
        caption.textContent = `${side === 0 ? "A" : "B"} · ${choice.real ? "✓ 真实照片" : "电脑渲染"}`;
        if (side === answer.selected) {
          const selection = document.createElement("b");
          selection.textContent = "← 你的选择";
          caption.append(selection);
        }
        figure.append(img, caption);
        images.append(figure);
      });
      row.append(title, images);
      list.append(row);
    });
  }

  function finishGame() {
    const total = score();
    const previousBest = state.best;
    const newBest = previousBest !== null && total > previousBest;
    state.best = Math.max(previousBest ?? 0, total);
    saveRecord();
    updateBest();
    const ranks = ["好奇心侦探", "初来乍到的侦探", "线索发现者", "细节侦探", "火眼金睛侦探", "满分神探"];
    const messages = [
      "这一局的伪装很成功！带着刚发现的线索，下一局再试试。",
      "你已经找到了第一条线索，再给自己的眼睛一点练习时间。",
      "真假之间的小秘密，正在被你一点点发现。",
      "你捕捉到了不少小细节，离火眼金睛又近了一步！",
      "只差一点就全对了，你的观察力很敏锐！",
      "5 张真实照片全部找出，今天的你就是满分神探！",
    ];
    $("#result-title").textContent = total === 100 ? "满分！伪装逃不过你的眼睛！" : total >= 60 ? "真相，被你发现啦！" : "好奇心，就是最好的开始！";
    $("#result-message").textContent = messages[total / POINTS];
    $("#result-badge").textContent = ranks[total / POINTS];
    $("#final-score").textContent = total;
    $("#correct-count").textContent = total / POINTS;
    $("#result-best").textContent = state.best;
    $("#personal-best").hidden = !newBest;
    $(".score-ring").setAttribute("aria-label", `最终得分 ${total} 分，满分 100 分`);
    const ring = $("#ring-fill");
    ring.style.strokeDashoffset = "571.77";
    ring.style.opacity = total === 0 ? "0" : "1";
    const recap = $("#round-recap");
    recap.replaceChildren();
    state.answers.forEach((answer, index) => {
      const item = document.createElement("div");
      item.className = `recap-item${answer.correct ? "" : " wrong"}`;
      item.innerHTML = `<span class="recap-icon">${icon(answer.correct ? "check" : "close")}</span><span><small>第 ${index + 1} 题</small><b>${answer.correct ? "+20" : "+0"} 分</b></span>`;
      recap.append(item);
    });
    buildReview();
    showScreen("result");
    prepareDeck();
    $("#result-title").focus({ preventScroll: true });
    requestAnimationFrame(() => requestAnimationFrame(() => { ring.style.strokeDashoffset = String(571.77 * (1 - total / 100)); }));
    if (total > 0) celebrate();
  }

  function openZoom(side) {
    if (state.screen !== "play" || (!state.ready && state.answers.length !== state.index + 1)) return;
    const letter = side === 0 ? "A" : "B";
    $("#zoom-title").textContent = `图片 ${letter} · 放大观察`;
    $("#zoom-image").src = state.choices[side].src;
    $("#zoom-image").alt = `放大的候选图片 ${letter}`;
    $("#zoom-dialog").showModal();
  }

  $("#start-game").addEventListener("click", startGame);
  $("#play-again").addEventListener("click", startGame);
  $("#next-round").addEventListener("click", nextRound);
  $("#retry-images").addEventListener("click", loadRoundImages);
  $$(".choice-card").forEach((card) => card.addEventListener("click", () => answer(Number(card.dataset.side))));
  $$(".zoom-button").forEach((button) => button.addEventListener("click", () => openZoom(Number(button.dataset.zoom))));
  $("#hint-toggle").addEventListener("click", () => {
    const hint = $("#hint-text");
    hint.hidden = !hint.hidden;
    $("#hint-toggle").setAttribute("aria-expanded", String(!hint.hidden));
  });
  $("#review-toggle").addEventListener("click", () => {
    const panel = $("#review-panel");
    panel.hidden = !panel.hidden;
    $("#review-toggle").setAttribute("aria-expanded", String(!panel.hidden));
    if (!panel.hidden) panel.scrollIntoView({ behavior: reducedMotion.matches ? "instant" : "smooth", block: "start" });
  });
  $("#back-home").addEventListener("click", () => { showScreen("home"); $("#start-game").focus({ preventScroll: true }); });
  $("#sound-toggle").addEventListener("click", () => {
    state.sound = !state.sound;
    updateSoundButton();
    saveRecord();
    if (state.sound) playSound(true);
  });
  $$(".rules-trigger").forEach((button) => button.addEventListener("click", () => $("#rules-dialog").showModal()));
  $$(".close-dialog").forEach((button) => button.addEventListener("click", () => button.closest("dialog").close()));
  $$("dialog").forEach((dialog) => dialog.addEventListener("click", (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  }));
  document.addEventListener("keydown", (event) => {
    if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || $("dialog[open]") || event.target.closest("input, textarea, select, [contenteditable='true']")) return;
    if (state.screen !== "play" || !state.ready) return;
    if (event.key.toLowerCase() === "a" || event.key.toLowerCase() === "b") {
      event.preventDefault();
      answer(event.key.toLowerCase() === "a" ? 0 : 1);
    }
  });

  restoreRecord();
  if (pairs.length >= ROUNDS) {
    const preview = pairs.find((pair) => pair.scene === 9) || pairs[0];
    $("#preview-a").src = preview.real;
    $("#preview-b").src = preview.render;
    prepareDeck();
  } else {
    $("#start-game").disabled = true;
    $("#library-error").hidden = false;
  }
})();
