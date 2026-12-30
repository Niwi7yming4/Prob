"use strict";

function seededRandom(seed) {
  let value = seed >>> 0;
  return () => {
    value ^= value << 13;
    value ^= value >>> 17;
    value ^= value << 5;
    return (value >>> 0) / 4294967296;
  };
}

function shuffled(values, random) {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function compatible(trials, items) {
  let light = -1, truth = -1, right = null;
  let lightStreak = 0, truthStreak = 0, rightStreak = 0;
  for (const [id, nextLight, nextRight] of trials) {
    const nextTruth = items[id].truth;
    lightStreak = nextLight === light ? lightStreak + 1 : 1;
    truthStreak = nextTruth === truth ? truthStreak + 1 : 1;
    rightStreak = nextRight === right ? rightStreak + 1 : 1;
    if (lightStreak > 2 || truthStreak > 2 || rightStreak > (nextRight ? 3 : 2)) return false;
    light = nextLight;
    truth = nextTruth;
    right = nextRight;
  }
  return true;
}

function formalOrder(blocks, items, seed) {
  const random = seededRandom(seed);
  for (let retry = 0; retry < 40; retry++) {
    const order = [];
    const blockOrder = shuffled(blocks.map((_, i) => i), random);
    for (const index of blockOrder) {
      let next = null;
      for (let attempt = 0; attempt < 1200; attempt++) {
        const candidate = shuffled(blocks[index], random);
        if (compatible([...order.slice(-3), ...candidate], items)) {
          next = candidate;
          break;
        }
      }
      if (!next) break;
      order.push(...next.map(trial => [...trial, index + 1]));
    }
    if (order.length === 48) return order;
  }
  throw new Error("無法產生符合限制的順序，請換一個亂數種子。");
}

if (typeof module !== "undefined") module.exports = { compatible, formalOrder };

if (typeof document !== "undefined") {
  const bank = window.smtBank;
  const byId = id => document.getElementById(id);
  const screens = ["setup", "intro", "trial", "practice-result", "questionnaire", "finish"];
  const choices = [...document.querySelectorAll("[data-answer]")];
  const studyArea = byId("trial");
  const photo = byId("photo");
  const submit = byId("submit-answer");
  const answerLabel = value => value === 1 ? "有偏移" : "無偏移";
  let session, order, trials, row, current, chosen, startedAt, adviceAt;
  let stage = "", index = 0, attempt = 0, phase = "", selectionReady = false;
  let dirty = false;

  function show(screen, focus = true) {
    byId("setup-link").hidden = screen !== "intro" || !!session;
    for (const id of screens) byId(id).hidden = id !== screen;
    if (focus) byId(screen).querySelector("h1").focus();
  }

  function syncAnswers(enabled) {
    selectionReady = enabled;
    for (const choice of choices) {
      choice.disabled = !enabled;
      choice.setAttribute("aria-pressed", String(Number(choice.dataset.answer) === chosen));
    }
    submit.disabled = !enabled || chosen === null;
  }

  async function displayTrial() {
    const [id, light, correct, block] = trials[index];
    current = bank.items[id];
    phase = "initial";
    chosen = null;
    row = null;
    const imageKey = light ? session.exposure : "bright";
    const source = current.files[imageKey];
    show("trial", false);
    byId("trial-count").textContent = stage === "formal"
      ? "預試題 · " + (index + 1) + "／" + trials.length
      : "練習 · " + (index + 1) + "／" + trials.length;
    byId("advice").textContent = "";
    byId("phase").textContent = "第 1 步｜先自己判斷";
    byId("feedback").hidden = true;
    byId("options").hidden = false;
    byId("trial-keys").hidden = false;
    byId("trial-error").hidden = true;
    byId("retry-image").hidden = true;
    submit.textContent = "確認初判";
    syncAnswers(false);
    photo.classList.add("loading");
    photo.src = source;
    try {
      await photo.decode();
      photo.classList.remove("loading");
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    } catch {
      byId("trial-error").hidden = false;
      byId("retry-image").hidden = false;
      return;
    }
    if (studyArea.hidden || phase !== "initial") return;
    const exposureEV = light ? bank.exposures[session.exposure] : 0;
    row = {
      stage, attempt: stage === "practice" ? attempt + 1 : null, order: index + 1, block: block ?? null,
      item: id, position: current.position, original: current.original, image: source,
      exposureEV, light: light ? "dim" : "bright",
      originalExposureEV: Number(((current.brightEV ?? 0) + exposureEV).toFixed(5)),
      truth: current.truth, ai: correct ? current.truth : 1 - current.truth, aiCorrect: correct,
      initial: null, final: null, initialMs: null, finalMs: null, changed: null
    };
    startedAt = performance.now();
    syncAnswers(true);
  }

  function beginPractice() {
    stage = "practice";
    trials = bank.practice[attempt];
    index = 0;
    displayTrial();
  }

  function practiceResult() {
    const answered = session.trials.filter(t => t.stage === "practice" && t.attempt === attempt + 1);
    const score = answered.filter(t => t.initial === t.truth).length;
    const passed = score >= bank.pass;
    const retry = !passed && attempt + 1 < bank.practice.length;
    session.practice.push({attempt: attempt + 1, initialCorrect: score, total: answered.length, passed});
    byId("practice-summary").textContent = "初判答對 " + score + "／" + answered.length + " 題。"
      + (passed ? " 可以開始預試題。 " : retry
        ? " 請先複習元件兩端與焊盤的對齊，再做另一組練習。" : " 請告知施測者，本次作答到此結束。");
    const next = byId("continue-practice");
    next.hidden = !passed && !retry;
    next.textContent = passed ? "開始預試題" : "複習後再練習";
    next.onclick = () => {
      if (passed) {
        stage = "formal";
        trials = order;
        index = 0;
        displayTrial();
      } else {
        attempt++;
        show("intro");
      }
    };
    show("practice-result");
    if (!passed && !retry) finish("practice_not_passed");
  }

  function advance() {
    index++;
    if (index < trials.length) displayTrial();
    else if (stage === "practice") practiceResult();
    else show("questionnaire");
  }

  const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0] || 1;

  function prepareSession(values = null) {
    const seed = Number(values?.get("seed")) || randomSeed();
    const booklet = Number(values?.get("booklet")) || (seed % bank.booklets.length) + 1;
    try {
      order = formalOrder(bank.booklets[booklet - 1], bank.items, seed);
    } catch (error) {
      byId(values ? "setup-error" : "intro-error").textContent = error.message;
      return false;
    }
    session = {
      bank: bank.version, participant: values?.get("participant").trim() || "P-" + seed.toString(16).padStart(8, "0"),
      booklet, seed, exposure: values?.get("exposure") || bank.defaultExposure, setupNote: values?.get("setupNote").trim() || "",
      started: new Date().toISOString(),
      viewport: {width: innerWidth, height: innerHeight, devicePixelRatio}, status: "in_progress",
      plannedOrder: order.map(trial => trial[0]), trials: [], practice: [], tia: null
    };
    dirty = true;
    return true;
  }

  byId("setup-link").hidden = false;
  if (new URLSearchParams(window.location.search).get("setup") === "1") show("setup", false);
  byId("setup-form").addEventListener("submit", event => {
    event.preventDefault();
    if (prepareSession(new FormData(event.currentTarget))) show("intro");
  });
  byId("start-practice").onclick = () => {
    if (session || prepareSession()) beginPractice();
  };
  byId("retry-image").onclick = displayTrial;
  byId("next-practice").onclick = advance;

  function chooseAnswer(answer) {
    if (!selectionReady) return;
    if (chosen === answer) {
      confirmAnswer();
    } else {
      chosen = answer;
      syncAnswers(true);
    }
  }

  for (const button of choices) {
    button.addEventListener("click", () => chooseAnswer(Number(button.dataset.answer)));
  }

  document.addEventListener("keydown", event => {
    if (studyArea.hidden || !selectionReady || stopDialog.open || event.defaultPrevented ||
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      if (!event.repeat) chooseAnswer(event.key === "ArrowRight" ? 1 : 0);
    } else if (event.key === "Enter" && event.target.id !== "stop") {
      event.preventDefault();
      if (!event.repeat && !submit.disabled) confirmAnswer();
    }
  });

  function confirmAnswer() {
    if (!selectionReady || chosen === null) return;
    const now = performance.now();
    if (phase === "initial") {
      row.initial = chosen;
      row.initialMs = Math.round(now - startedAt);
      session.trials.push(row);
      phase = "final";
      chosen = null;
      syncAnswers(false);
      byId("phase").textContent = "第 2 步｜看過建議後再作答";
      byId("advice").textContent = "AI 建議：" + answerLabel(row.ai);
      submit.textContent = "確認終判";
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (phase !== "final" || studyArea.hidden) return;
        adviceAt = performance.now();
        syncAnswers(true);
      }));
      return;
    }
    row.final = chosen;
    row.finalMs = Math.round(now - adviceAt);
    row.changed = row.initial !== row.final;
    phase = "complete";
    syncAnswers(false);
    if (stage === "practice") {
      byId("options").hidden = true;
      byId("trial-keys").hidden = true;
      byId("answer-feedback").textContent = "標準答案：" + answerLabel(row.truth)
        + "。請比較元件兩端與焊盤的位置。";
      byId("feedback").hidden = false;
      byId("next-practice").focus();
    } else {
      advance();
    }
  }

  submit.addEventListener("click", confirmAnswer);

  bank.tia.forEach((text, index) => {
    const field = document.createElement("fieldset");
    const label = document.createElement("legend");
    label.textContent = (index + 1) + "．" + text;
    const select = document.createElement("select");
    select.name = "tia" + (index + 1);
    select.setAttribute("aria-label", label.textContent);
    for (const value of ["", "1", "2", "3", "4", "5"]) {
      select.add(new Option(value || "略過", value));
    }
    field.append(label, select);
    byId("tia-items").append(field);
  });

  function tiaResponses() {
    const values = new FormData(byId("tia-form"));
    return bank.tia.map((_, i) => {
      const value = values.get("tia" + (i + 1));
      return value ? Number(value) : null;
    });
  }

  byId("tia-form").addEventListener("submit", event => {
    event.preventDefault();
    session.tia = tiaResponses();
    finish("complete");
  });

  const stopDialog = byId("stop-dialog");
  for (const button of [byId("stop"), byId("stop-tia"), ...document.querySelectorAll(".end-practice")]) {
    button.addEventListener("click", () => {
      stopDialog.returnValue = "";
      stopDialog.showModal();
    });
  }
  stopDialog.addEventListener("close", () => {
    if (stopDialog.returnValue !== "stop") return;
    if (!byId("questionnaire").hidden) session.tia = tiaResponses();
    finish("stopped");
  });

  function finish(status) {
    session.status = status;
    session.ended = new Date().toISOString();
    byId("finish-title").textContent = status === "complete" ? "作答完成" : "本次作答已結束";
    byId("finish-message").textContent = status === "practice_not_passed"
      ? "兩組練習均未達初判門檻。請告知施測者，依事前說明處理紀錄。"
      : "請告知施測者。經參與者同意保存的紀錄，可在本機下載。";
    const count = session.tia?.filter(x => x != null).length ?? 0;
    byId("survey-count").textContent = session.tia ? "信任問卷已填 " + count + "／" + bank.tia.length + " 題，略過 " + (bank.tia.length-count) + " 題。" : "尚未填寫信任問卷。";
    show("finish");
  }

  function saveFile(text, mime, extension) {
    const blob = new Blob([text], {type: mime});
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "SMT-" + session.participant + "-" + session.seed + "." + extension;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
    byId("download-status").textContent = "已送出下載，請確認瀏覽器的下載資料夾。";
    if (extension === "json") dirty = false;
  }

  byId("download-xlsx").onclick = () => {
    saveFile(studyReport(session,bank), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "xlsx");
  };
  byId("download-json").onclick = () => saveFile(JSON.stringify(session, null, 2), "application/json", "json");
  byId("download-csv").onclick = () => {
    const fields = [
      "stage","attempt","order","block","item","position","original","image","light","exposureEV","originalExposureEV","truth",
      "ai","aiCorrect","initial","final","initialMs","finalMs","changed"
    ];
    const tiaFields = bank.tia.map((_, i) => "tia" + (i + 1));
    const tiaValues = bank.tia.map((_, i) => session.tia?.[i] ?? null);
    const csv = [[ "participant","booklet","seed","status", ...fields, ...tiaFields], ...session.trials.map(t =>
      [session.participant, session.booklet, session.seed, session.status, ...fields.map(key => t[key]), ...tiaValues])]
      .map(r => r.map(v => '"' + String(v ?? "").replaceAll('"', '""') + '"').join(",")).join("\r\n");
    saveFile("\uFEFF" + csv, "text/csv;charset=utf-8", "csv");
  };

  window.addEventListener("beforeunload", event => {
    if (!dirty) return;
    event.preventDefault();
    event.returnValue = "";
  });
}
