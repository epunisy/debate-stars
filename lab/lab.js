/* Debate Stars — Language Lab (간결판)
   홈: 오늘의 문단 · 문단 암기 · 고급 어휘
   문단: 한 화면(읽기+듣기+따라 녹음+빈칸) + 슬라이드(역할·한글·어휘 단서로 순서대로 떠올리기)
   어휘: 기본 어휘 그룹 → 단어 카드 + 문맥 퀴즈
   콘텐츠: data/lab/paragraphs.json, data/lab/vocab.json / 기록: localStorage "dbs_lab" + 로그인 시 users/{uid}/lab */
(function () {
"use strict";

const BOX = () => document.getElementById("labBox");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pad = n => String(n).padStart(2, "0");
const dkey = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const today = () => dkey(new Date());
const DAY = 864e5;
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };

const TYPE = { intro: "Introduction", body: "Body", conclusion: "Conclusion" };
const TYPE_KO = { intro: "서론", body: "본론", conclusion: "결론" };
const CONNECTORS = ["As these arguments show", "In light of these arguments", "All things considered", "Taken together", "To summarize", "In conclusion", "In essence", "On balance", "For instance", "For example", "Consequently", "Accordingly", "Nevertheless", "Ultimately", "Therefore", "However", "Overall", "Although", "Despite", "While", "Hence", "Thus", "Yet"];
const SRS = [1, 3, 7, 14, 30];
const SPK = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M15.5 9.5a3.5 3.5 0 0 1 0 5"/><path d="M18 7a7 7 0 0 1 0 10"/></svg>';

/* ---------- 콘텐츠 ---------- */
let SL = {}, P = null, V = null, BY = {}, WP = {}, GOF = {}, loading = null;
const TOK = /\[([^\]|]+)(?:\|([^\]]+))?\]/g;
function parseSent(en) {
  const out = []; let last = 0, m; TOK.lastIndex = 0;
  while ((m = TOK.exec(en))) { if (m.index > last) out.push({ t: en.slice(last, m.index) }); out.push({ w: m[1], id: (m[2] || m[1]).toLowerCase() }); last = TOK.lastIndex; }
  if (last < en.length) out.push({ t: en.slice(last) });
  return out;
}
function loadData() {
  if (loading) return loading;
  loading = Promise.all(["data/lab/paragraphs.json", "data/lab/vocab.json"].map(u => fetch(u).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })))
    .then(([p, v]) => {
      P = p; V = v;
      p.items.forEach(it => {
        const roles = p.roles[it.type];
        it.sents = it.s.map(([en, ko], i) => ({ ko, toks: parseSent(en), plain: en.replace(TOK, "$1"), role: roles[i] || "" }));
        it.vocab = []; it.surf = {};
        it.sents.forEach(s => s.toks.forEach(t => { if (t.id) { if (!it.vocab.includes(t.id)) it.vocab.push(t.id); (it.surf[t.id] ||= new Set()).add(t.w.toLowerCase()); } }));
        it.vocab.forEach(w => (WP[w] ||= []).push(it.id));
        BY[it.id] = it;
      });
      v.groups.forEach(g => g.words.forEach(w => (GOF[w] ||= []).push(g)));
      fetch("data/lab/slides.json").then(r => r.ok ? r.json() : null).then(j => { if (j) SL = j.items || {}; }).catch(() => {});
    })
    .catch(e => { loading = null; throw e; });
  return loading;
}
const word = id => V.words[id] || { ko: "", nu: "", col: [] };
function exampleFor(id) {
  const w = word(id); if (w.ex) return { en: w.ex[0], ko: w.ex[1] };
  for (const pid of WP[id] || []) for (const s of BY[pid].sents) if (s.toks.some(t => t.id === id))
    return { en: s.toks.map(t => t.id ? (t.id === id ? "[" + t.w + "]" : t.w) : t.t).join(""), ko: s.ko };
  return null;
}

/* 60일: 5일마다 서론1 · 본론3 · 결론1 */
const DAYS = (() => { const d = []; for (let k = 0; k < 12; k++) d.push(37 + k, 1 + 3 * k, 2 + 3 * k, 3 + 3 * k, 49 + k); return d.map(n => "pm" + pad(n)); })();
const curDay = () => { for (let i = 0; i < 60; i++) if (!st.daily[i + 1]) return i + 1; return 61; };

/* ---------- 학습 기록 ---------- */
const KEY = "dbs_lab";
const normSt = o => ({ v: 1, p: (o && o.p) || {}, w: (o && o.w) || {}, daily: (o && o.daily) || {}, days: (o && o.days) || {} });
let st = (() => { try { const o = JSON.parse(lsGet(KEY) || "null"); if (o && o.v === 1) return normSt(o); } catch (e) {} return normSt(null); })();
function save() { lsSet(KEY, JSON.stringify(st)); cloudPush(); }
const pm = id => (st.p[id] && st.p[id].m) || {};
function bumpP(id, fn) { const o = st.p[id] || (st.p[id] = { u: 0 }); o.m ||= {}; fn(o); o.u = Date.now(); st.days[today()] = 1; save(); }
function bumpW(id, fn) { const o = st.w[id] || (st.w[id] = { u: 0 }); fn(o); o.u = Date.now(); save(); }
const markMode = (id, mode, score) => bumpP(id, o => { const p = o.m[mode]; o.m[mode] = score == null ? 1 : Math.max(typeof p === "number" ? p : 0, score); });
const isMem = id => !!(st.p[id] && st.p[id].mem);
function setMem(id, on) { bumpP(id, o => { o.mem = on ? 1 : 0; if (on) { o.rev = 0; o.next = Date.now() + SRS[0] * DAY; o.low = 0; } }); }
function reviewResult(id, score) {
  bumpP(id, o => {
    if (score < 60) { o.low = 1; o.next = Date.now(); }
    else if (score >= 80) { o.low = 0; if (o.mem) { o.rev = Math.min((o.rev || 0) + 1, SRS.length - 1); o.next = Date.now() + SRS[o.rev] * DAY; } }
  });
}
const dueParas = () => P.items.filter(it => { const o = st.p[it.id]; return o && (o.low || (o.mem && o.next && o.next <= Date.now())); });
const wrongWords = () => Object.keys(st.w).filter(k => st.w[k].wrong > 0 && V.words[k]);
const favWords = () => Object.keys(st.w).filter(k => st.w[k].fav && V.words[k]);
function streak() { let n = 0; const d = new Date(); if (!st.days[dkey(d)]) d.setDate(d.getDate() - 1); while (st.days[dkey(d)]) { n++; d.setDate(d.getDate() - 1); } return n; }
const bestScore = id => { const m = pm(id), v = [m.recite, m.blank3, m.blank2, m.blank1].filter(x => typeof x === "number"); return v.length ? Math.max(...v) : null; };

/* 계정 동기화 (index.html 이 dbs-auth 이벤트로 로그인 상태를 알려 줌) */
let cloud = null, pushT = 0;
function merge(a, b) {
  const out = normSt(null);
  for (const k of ["p", "w", "daily"]) { const A = a[k] || {}, B = b[k] || {}; for (const id of new Set([...Object.keys(A), ...Object.keys(B)])) { const x = A[id], y = B[id]; out[k][id] = !x ? y : !y ? x : ((y.u || 0) > (x.u || 0) ? y : x); } }
  out.days = Object.assign({}, a.days, b.days); return out;
}
async function cloudInit(d) {
  cloud = null; if (!d || !d.user || !d.app) return;
  try {
    const D = await import(`https://www.gstatic.com/firebasejs/${d.V}/firebase-database.js`);
    const ref = D.ref(D.getDatabase(d.app), `users/${d.user.uid}/lab`);
    const snap = await D.get(ref);
    st = merge(st, normSt(snap.exists() ? snap.val() : null));
    lsSet(KEY, JSON.stringify(st)); cloud = { D, ref };
    await D.set(ref, JSON.parse(JSON.stringify(st)));
    if (visible() && P) render();
  } catch (e) { console.warn("lab sync", e); }
}
function cloudPush() { if (!cloud) return; clearTimeout(pushT); pushT = setTimeout(() => cloud.D.set(cloud.ref, JSON.parse(JSON.stringify(st))).catch(() => {}), 1500); }
addEventListener("dbs-auth", e => cloudInit(e.detail));
if (window.dbsAuthState) cloudInit(window.dbsAuthState);

/* ---------- 소리 ---------- */
const synth = window.speechSynthesis;
if (synth) { synth.getVoices(); synth.onvoiceschanged = () => synth.getVoices(); }
function pickVoice() {
  if (!synth) return null;
  const vs = synth.getVoices().filter(v => /^en[-_]/i.test(v.lang)); if (!vs.length) return null;
  const g = (document.getElementById("voice") || {}).value || "f";
  const us = vs.filter(v => /en[-_]US/i.test(v.lang)), pool = us.length ? us : vs;
  const fem = /female|samantha|zira|aria|jenny|karen|moira|tessa|serena|victoria|susan|libby|sonia|michelle|ava|allison/i, mal = /\bmale|daniel|david|alex\b|fred|guy|ryan|mark|george|tom\b|aaron|evan/i;
  return (g === "m" ? pool.find(v => mal.test(v.name)) : pool.find(v => fem.test(v.name))) || pool.find(v => /google/i.test(v.name)) || pool[0];
}
let myAudio = null;
function hushOthers() {
  try { if (typeof player !== "undefined" && player && !player.paused) player.pause(); } catch (e) {}
  const f = document.getElementById("stageFrame"); if (f && f.getAttribute("src")) try { f.contentWindow.postMessage({ hush: 1 }, "*"); } catch (e) {}
  if (myAudio) myAudio.pause();
}
function speak(text) {
  return new Promise(res => {
    if (!synth) { toast("영어 음성 재생 미지원 기기"); res(false); return; }
    hushOthers();
    const rate = parseFloat(pref("rate", "1.0")), u = new SpeechSynthesisUtterance(text), v = pickVoice();
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = "en-US";
    u.rate = rate;
    let done = false; const fin = ok => { if (done) return; done = true; clearTimeout(g); res(ok); };
    const g = setTimeout(() => fin(true), 2500 + text.length * 120 / rate);
    u.onend = () => fin(true); u.onerror = () => fin(false);
    synth.speak(u);
  });
}
function playUrl(url) { return new Promise(res => { hushOthers(); if (synth) synth.cancel(); myAudio = new Audio(url); myAudio.onended = () => res(true); myAudio.onerror = () => res(false); myAudio.play().catch(() => res(false)); }); }
let rec = null;
async function startRec() {
  if (!navigator.mediaDevices || !window.MediaRecorder) { toast("녹음 미지원 기기"); return false; }
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    const mr = new MediaRecorder(s), chunks = [];
    mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    const p = new Promise(r => { mr.onstop = () => { s.getTracks().forEach(t => t.stop()); r(chunks.length ? URL.createObjectURL(new Blob(chunks, { type: mr.mimeType || "audio/webm" })) : null); }; });
    mr.start(); rec = { mr, p }; return true;
  } catch (e) { toast("마이크 권한 필요"); return false; }
}
function stopRec() { if (!rec) return Promise.resolve(null); const r = rec; rec = null; if (r.mr.state !== "inactive") r.mr.stop(); return r.p; }
let run = 0;
function stopAll() { run++; if (synth) synth.cancel(); stopRec(); if (myAudio) myAudio.pause(); }

/* ---------- 화면 이동 (안드로이드 뒤로가기 지원) ---------- */
let route = { v: "home" }, depth = 0, ps = {};
const visible = () => { const b = BOX(); return b && !b.hidden; };
function nav(r, opt = {}) {
  stopAll(); closeSheet(); closeSlides();
  if (r.v === "phrases") { route = r; if (window.labSetView) window.labSetView("phrases"); try { history.pushState({ lab: r }, ""); depth++; } catch (e) {} return; }
  if (route.v === "phrases" && window.labSetView) window.labSetView("lab");
  route = r;
  try { if (opt.replace) history.replaceState({ lab: r }, ""); else { history.pushState({ lab: r }, ""); depth++; } } catch (e) {}
  render(); if (!opt.keep) scrollTop();
}
function back() { if (depth > 0) history.back(); else nav(parentOf(route), { replace: true }); }
addEventListener("popstate", e => {
  if (depth > 0) depth--;
  if (typeof tab !== "undefined" && tab !== "phrases") return;
  stopAll(); closeSheet(); closeSlides();
  const r = (e.state && e.state.lab) || { v: "home" };
  if (r.v === "phrases") { route = r; if (window.labSetView) window.labSetView("phrases"); return; }
  if (route.v === "phrases" && window.labSetView) window.labSetView("lab");
  route = r; render(); scrollTop();
});
function scrollTop() { const b = BOX(); if (!b) return; const y = b.getBoundingClientRect().top + scrollY - 8; if (scrollY > y) scrollTo({ top: y }); }
const parentOf = r => r.v === "para" ? (r.daily ? { v: "daily" } : { v: "paras", cat: BY[r.id] ? BY[r.id].type : "all" }) : r.v === "group" || r.v === "quiz" ? { v: "vocab" } : { v: "home" };

/* ---------- 공통 ---------- */
const top = t => `<div class="lb-top"><button type="button" class="lb-back" data-act="back" aria-label="뒤로">←</button><span class="lb-crumb">${t}</span></div>`;
const sentHTML = s => s.toks.map(t => t.id ? `<b class="lv" data-act="word" data-w="${esc(t.id)}">${esc(t.w)}</b>` : esc(t.t)).join("");
const exHTML = en => esc(en).replace(/\[([^\]]+)\]/g, '<b class="lv">$1</b>');
const roleTag = r => `<span class="lb-role">${esc(r)}<small>${esc((P.roleKo || {})[r] || "")}</small></span>`;
const pref = (k, d) => lsGet("dbs_lab_" + k) ?? d;
const setPref = (k, v) => lsSet("dbs_lab_" + k, v);
let toastT = 0;
function toast(msg) {
  let t = document.getElementById("lbToast"); if (!t) { t = document.createElement("div"); t.id = "lbToast"; t.className = "lb-toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
  t.textContent = msg; t.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("on"), 2600);
}

function render() {
  const box = BOX(); if (!box) return;
  if (!P) { box.innerHTML = '<p class="lb-muted">불러오는 중…</p>'; loadData().then(render).catch(() => { box.innerHTML = '<p class="warn">Language Lab을 불러오지 못함. 인터넷 연결 확인 후 새로고침.</p>'; }); return; }
  const v = route.v;
  box.innerHTML = v === "paras" ? vParas() : v === "para" ? vPara() : v === "vocab" ? vVocab() : v === "group" ? vGroup() : v === "quiz" ? vQuiz() : v === "daily" ? vDaily() : v === "review" ? vReview() : vHome();
}

/* ---------- 홈 ---------- */
function vHome() {
  const d = curDay(), it = BY[DAYS[Math.min(d, 60) - 1]], done = Object.keys(st.daily).length;
  const mem = P.items.filter(x => isMem(x.id)).length, due = dueParas().length + wrongWords().length;
  return `
  <button type="button" class="lb-dcard" data-act="go" data-v="daily">
    <span class="lb-dhead"><span>오늘의 문단</span><span>${d > 60 ? "완주" : "DAY " + d + " / 60"}</span></span>
    <span class="lb-dtitle">${d > 60 ? "60일 과정 완주" : `#${pad(it.n)} ${esc(it.topic)}`}</span>
    <span class="lb-meter"><i style="width:${done / 60 * 100}%"></i></span>
  </button>
  <div class="lb-grid">
    <button type="button" class="lb-card" data-act="go" data-v="paras"><span class="lb-ct">문단 암기</span><span class="lb-cd">서론 · 본론 · 결론 60개</span></button>
    <button type="button" class="lb-card" data-act="go" data-v="vocab"><span class="lb-ct">고급 어휘</span><span class="lb-cd">improve → enhance</span></button>
  </div>
  <p class="lb-status"><span>연속 ${streak()}일</span><span>암기 ${mem}/60</span>${due ? `<button type="button" data-act="go" data-v="review">복습 ${due}</button>` : "<span>복습 0</span>"}</p>
  <button type="button" class="lb-textlink" data-act="phrases">토론 핵심 문구 30 →</button>`;
}

/* ---------- 문단 ---------- */
function vParas() {
  const cat = route.cat || "all", list = P.items.filter(x => cat === "all" || x.type === cat);
  const seg = ["all", "intro", "body", "conclusion"].map(c => `<button type="button" data-act="cat" data-cat="${c}" aria-pressed="${c === cat}">${c === "all" ? "전체" : TYPE_KO[c]}</button>`).join("");
  return `${top("문단 암기")}<div class="lb-seg" role="group">${seg}</div><div class="lb-rows">${list.map(it => { const sc = bestScore(it.id);
    return `<button type="button" class="lb-row" data-act="para" data-id="${it.id}"><span class="lb-num">${pad(it.n)}</span><span class="lb-rt"><b>${esc(it.topic)}</b><small>${esc(it.topicKo)} · ${TYPE_KO[it.type]}</small></span><span class="lb-st">${sc != null ? sc + "%" : ""}${isMem(it.id) ? '<i class="lb-ok">✓</i>' : ""}</span></button>`; }).join("")}</div>`;
}
function vPara() {
  const it = BY[route.id]; if (!it) { route = { v: "paras" }; return vParas(); }
  const i = P.items.indexOf(it), prev = P.items[i - 1], next = P.items[i + 1];
  return `${top(TYPE[it.type])}
  <div class="lb-phead"><span class="lb-pnum">#${pad(it.n)}</span><div><h2 class="lb-h2">${esc(it.topic)}</h2><p class="lb-muted">${esc(it.topicKo)} · ${P.roles[it.type].join(" → ")}</p></div></div>
  <button type="button" class="lb-slidebtn" data-act="slides"><b>슬라이드로 떠올리기</b><span>역할 · 한글 · 핵심 어휘 단서로 순서대로 말하기</span></button>
  <div id="lbMode">${mPara(it)}</div>
  <div class="lb-pfoot">
    <button type="button" class="lb-btn" data-act="para" data-id="${prev ? prev.id : ""}" ${prev ? "" : "disabled"} aria-label="이전 문단">←</button>
    ${route.daily && !st.daily[route.daily] ? `<button type="button" class="lb-btn primary lb-mem" data-act="daydone">오늘 학습 완료</button>` : `<button type="button" class="lb-btn lb-mem" data-act="mem" aria-pressed="${isMem(it.id)}">${isMem(it.id) ? "✓ 암기 완료" : "암기 완료"}</button>`}
    <button type="button" class="lb-btn" data-act="para" data-id="${next ? next.id : ""}" ${next ? "" : "disabled"} aria-label="다음 문단">→</button>
  </div>`;
}
function rerenderMode() { const el = document.getElementById("lbMode"); if (el) el.innerHTML = mPara(BY[route.id]); }

/* 문단 한 화면: 읽기 + 듣기(일시정지·이어 듣기) + 따라 녹음 + 빈칸 */
function mPara(it) {
  const ko = pref("ko", "1") === "1", si = ps.si ?? -1, mine = ps.recs && ps.recs[si], bl = !!ps.blank, res = ps.bres; let k = 0;
  const playing = !!ps.playing, paused = !playing && (ps.lpos || 0) > 0;
  const sent = s => !bl ? sentHTML(s) : s.toks.map(t => {
    if (!t.id) return esc(t.t);
    const n = k++, r = res && res[n];
    return `<span class="lb-bw"><input class="lb-in${r ? (r.ok ? " ok" : " no") : ""}" data-k="${n}" style="width:${t.w.length + 2}ch" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="빈칸 ${n + 1}" placeholder="${esc(t.w[0])}…" value="${esc(r ? r.val : (ps.bval || {})[n] || "")}" ${res ? "readonly" : ""}>${r && !r.ok ? `<small class="lb-ans">${esc(t.w)}</small>` : ""}</span>`;
  }).join("");
  const sc = res ? Math.round(res.filter(r => r.ok).length / res.length * 100) : 0;
  const cur = playing && ps.one ? si : playing || paused ? ps.lpos : -1;
  return `<div class="lb-player">
    <button type="button" class="lb-round primary" data-act="lplay" aria-label="${playing ? "일시정지" : paused ? "이어 듣기" : "전체 듣기"}">${playing ? "❚❚" : "▶"}</button>
    ${playing || paused ? `<button type="button" class="lb-round" data-act="lstop" aria-label="처음으로">■</button>` : ""}
    <button type="button" class="lb-val" data-act="rate" aria-label="속도">${pref("rate", "1.0")}×</button>
    <button type="button" class="lb-tg" data-act="ko" aria-pressed="${ko}">한글</button>
    <button type="button" class="lb-tg" data-act="blank" aria-pressed="${bl}">빈칸</button>
    <span class="lb-sp"></span>
    <button type="button" class="lb-round lb-rec" data-act="srec" aria-label="${si < 0 ? "1번" : si + 1 + "번"} 문장 따라 녹음">●</button>
    <button type="button" class="lb-round" data-act="smine" aria-label="내 녹음 듣기" title="내 녹음 듣기" ${mine ? "" : "disabled"}>▷</button>
  </div>
  <p class="lb-hint">${paused ? `${cur + 1}번째 문장에서 일시정지 · ▶ 이어 듣기` : bl ? "굵은 어휘 자리 채우기 · 첫 글자 힌트" : "문장 터치: 듣기·선택 · ●: 선택한 문장 따라 녹음(처음엔 1번) · ▷: 내 녹음 · 굵은 단어: 뜻"}</p>
  <div class="lb-para${bl ? " lb-gapped" : ""}">${it.sents.map((s, i) => `<div class="lb-s lb-tap${i === cur ? " now" : i === si ? " sel" : ""}" data-act="lsent" data-i="${i}" role="button" tabindex="0">${roleTag(s.role)}<p class="lb-en${bl ? " lb-blank" : ""}" lang="en">${sent(s)}</p>${ko ? `<p class="lb-ko">${esc(s.ko)}</p>` : ""}</div>`).join("")}</div>
  ${bl ? `<div class="lb-actions">${res ? `<span class="lb-score">${sc}%</span><button type="button" class="lb-btn" data-act="bretry">다시</button>` : `<button type="button" class="lb-btn primary" data-act="bcheck">확인</button>`}</div>` : ""}`;
}
async function listenAll(it, from) {
  stopAll(); const id = run; ps.playing = true; ps.one = false; ps.si = -1; ps.lpos = from; rerenderMode();
  for (let i = from; i < it.sents.length; i++) {
    if (id !== run) return;
    ps.lpos = i;
    document.querySelectorAll("#lbMode .lb-s").forEach((e, j) => e.classList.toggle("now", j === i));
    await speak(it.sents[i].plain);
  }
  if (id !== run) return;
  ps.playing = false; ps.lpos = 0; rerenderMode();
  markMode(it.id, "listen");
}
function pauseListen() { stopAll(); ps.playing = false; if (ps.one) { ps.one = false; ps.lpos = 0; } rerenderMode(); }

function blankCheck(it) {
  const ans = []; it.sents.forEach(s => s.toks.forEach(t => { if (t.id) ans.push({ ans: t.w, id: t.id }); }));
  const nrm = x => x.toLowerCase().replace(/[^a-z-]/g, "");
  const vals = [...document.querySelectorAll("#lbMode .lb-in")].map(i => i.value);
  ps.bres = ans.map((x, n) => ({ val: vals[n] || "", ok: nrm(vals[n] || "") === nrm(x.ans), id: x.id }));
  const sc = Math.round(ps.bres.filter(r => r.ok).length / ps.bres.length * 100);
  markMode(it.id, "blank1", sc);
  ps.bres.forEach(r => bumpW(r.id, o => { if (r.ok) o.right = (o.right || 0) + 1; else o.wrong = (o.wrong || 0) + 1; }));
  reviewResult(it.id, sc); rerenderMode();
}

/* 슬라이드: 한 장에 한 문장. 역할 · 한글 · 핵심 어휘를 보고 영어로 말한 뒤 [영어 보기] */
function slideHTML(it) {
  const n = it.sents.length, i = ps.sl || 0;
  if (i >= n) return `<div class="lb-slide lb-end"><div class="lb-sl-top"><span class="lb-sl-k">#${pad(it.n)} ${esc(it.topic)}</span><button type="button" class="lb-ic" data-act="slclose" aria-label="닫기">✕</button></div><b class="lb-sl-done">완료</b><div class="lb-sl-flow">${it.sents.map(s => `<span>${esc(s.role)}</span>`).join("<i>→</i>")}</div><div class="lb-sl-nav"><button type="button" class="lb-btn" data-act="sl" data-d="restart">처음부터</button><button type="button" class="lb-btn primary" data-act="slclose">닫기</button></div></div>`;
  const s = it.sents[i], shown = ps.rev, vocab = s.toks.filter(t => t.id), sl = SL[it.id] && SL[it.id].pics && SL[it.id].pics[i];
  return `<div class="lb-slide">
    <div class="lb-sl-top"><span class="lb-sl-k">#${pad(it.n)} ${esc(it.topic)} · ${i + 1} / ${n}</span><button type="button" class="lb-ic" data-act="slclose" aria-label="닫기">✕</button></div>
    <div class="lb-sl-dots">${it.sents.map((x, j) => `<i class="${j < i ? "done" : j === i ? "cur" : ""}"></i>`).join("")}</div>
    ${sl ? `<figure class="lb-sl-pic"><img src="${esc(sl.img)}" alt="" loading="eager"><figcaption><a href="${esc(sl.url)}" target="_blank" rel="noopener">${sl.by ? "Photo: " + esc(sl.by) : "Photo"}${sl.lic === "by" ? " · CC BY" : ""}</a></figcaption></figure>` : ""}
    <div class="lb-sl-role">${esc(s.role)}<small>${esc((P.roleKo || {})[s.role] || "")}</small></div>
    ${ps.slko ? `<p class="lb-sl-ko">${esc(s.ko)}</p>` : ""}
    <div class="lb-sl-words">${vocab.map(t => `<span lang="en">${esc(t.w)}</span>`).join("")}</div>
    ${shown ? `<p class="lb-sl-en" lang="en">${sentHTML(s)}</p>` : `<p class="lb-sl-hide">영어로 말한 뒤 확인</p>`}
    <div class="lb-sl-nav">
      <button type="button" class="lb-round" data-act="sl" data-d="-1" aria-label="이전" ${i ? "" : "disabled"}>←</button>
      <button type="button" class="lb-pill" data-act="slko" aria-pressed="${!!ps.slko}">한글</button>
      ${shown ? `<button type="button" class="lb-pill" data-act="slsay">${SPK}</button>` : `<button type="button" class="lb-pill lb-primary-pill" data-act="slrev">영어 보기</button>`}
      <button type="button" class="lb-round primary" data-act="sl" data-d="1" aria-label="다음">→</button>
    </div>
  </div>`;
}
function openSlides() {
  closeSlides(); ps.sl = 0; ps.rev = false;
  const el = document.createElement("div"); el.className = "lb-deck"; el.id = "lbDeck"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "슬라이드");
  el.addEventListener("click", onClick);
  el._k = e => { if (e.key === "Escape") closeSlides(); else if (e.key === "ArrowRight") act("sl", { d: "1" }); else if (e.key === "ArrowLeft") act("sl", { d: "-1" }); };
  addEventListener("keydown", el._k);
  let x0 = null;
  el.addEventListener("touchstart", e => { x0 = e.touches[0].clientX; }, { passive: true });
  el.addEventListener("touchend", e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 60) act("sl", { d: dx < 0 ? "1" : "-1" }); });
  document.body.appendChild(el); document.body.style.overflow = "hidden"; drawSlide();
}
function drawSlide() { const el = document.getElementById("lbDeck"); if (!el) return; el.innerHTML = slideHTML(BY[route.id]);
  const nx = SL[route.id] && SL[route.id].pics && SL[route.id].pics[(ps.sl || 0) + 1]; if (nx) new Image().src = nx.img; } /* 다음 사진 미리 받기 */
function closeSlides() { const el = document.getElementById("lbDeck"); if (el) { removeEventListener("keydown", el._k); el.remove(); document.body.style.overflow = ""; } }

/* ---------- 어휘 ---------- */
function vVocab() {
  const wr = wrongWords().length;
  return `${top("고급 어휘")}<p class="lb-muted">기본 어휘 하나를 문맥에 맞는 고급 어휘로.</p>
  ${wr ? `<button type="button" class="lb-btn lb-wrongbtn" data-act="quiz" data-src="wrong">틀린 어휘 복습 ${wr}</button>` : ""}
  <div class="lb-ggrid">${V.groups.map(g => `<button type="button" class="lb-gcard" data-act="group" data-g="${g.id}"><span class="lb-gbase">${esc(g.base)}</span><span class="lb-gw" lang="en">${g.words.slice(0, 3).join(" · ")}${g.words.length > 3 ? " …" : ""}</span></button>`).join("")}</div>`;
}
function vGroup() {
  const g = V.groups.find(x => x.id === route.gid); if (!g) { route = { v: "vocab" }; return vVocab(); }
  return `${top("고급 어휘")}<div class="lb-ghead"><span class="lb-gbase">${esc(g.base)}</span><span class="lb-gko">${esc(g.ko)}</span><button type="button" class="lb-btn primary" data-act="quiz" data-src="g:${g.id}">퀴즈</button></div>
  ${g.words.map(id => { const w = word(id), o = st.w[id] || {}, open = ps.open === id, ex = open && exampleFor(id);
    return `<div class="lb-wcard${open ? " open" : ""}"><div class="lb-whead"><button type="button" class="lb-wname" data-act="wopen" data-w="${esc(id)}" aria-expanded="${open}"><b lang="en">${esc(id)}</b><span>${esc(w.ko)}</span></button>
      <button type="button" class="lb-ic" data-act="say" data-t="${esc(id)}" aria-label="발음">${SPK}</button><button type="button" class="lb-ic${o.fav ? " on" : ""}" data-act="fav" data-w="${esc(id)}" aria-label="즐겨찾기">${o.fav ? "★" : "☆"}</button></div>
      <p class="lb-wnu">${esc(w.nu)}</p>
      ${open ? `<div class="lb-wmore">${(w.col || []).length ? `<p class="lb-col" lang="en">${w.col.map(esc).join(" · ")}</p>` : ""}${ex ? `<p lang="en">${exHTML(ex.en)}</p><p class="lb-ko">${esc(ex.ko)}</p>` : ""}</div>` : ""}</div>`; }).join("")}`;
}

/* 문맥 퀴즈 (한 종류) */
let qz = null;
function makeQuiz(src) {
  let ids = src === "wrong" ? wrongWords() : src === "fav" ? favWords() : (V.groups.find(g => "g:" + g.id === src) || { words: [] }).words;
  ids = shuffle(ids.filter(id => exampleFor(id))).slice(0, 10);
  return ids.length ? { src, ids, i: 0, right: 0, wrong: [], ans: null, opts: null } : null;
}
function distractors(id) {
  const out = shuffle([...new Set((GOF[id] || []).flatMap(g => g.words))].filter(w => w !== id)).slice(0, 3);
  if (out.length < 3) out.push(...shuffle(Object.keys(V.words).filter(w => w !== id && !out.includes(w) && V.words[w].ex)).slice(0, 3 - out.length));
  return out;
}
function vQuiz() {
  if (!qz || qz.src !== route.src) qz = makeQuiz(route.src);
  if (!qz) return `${top("퀴즈")}<p class="lb-empty">문제 없음</p>`;
  if (qz.done) { const wr = [...new Set(qz.wrong)];
    return `${top("퀴즈")}<div class="lb-result"><div class="lb-big-score"><b>${qz.right}/${qz.ids.length}</b><span>정답</span></div>${wr.length ? `<div class="lb-chips">${wr.map(w => `<button type="button" class="lb-chip no" data-act="word" data-w="${esc(w)}">${esc(w)}</button>`).join("")}</div>` : ""}<div class="lb-actions"><button type="button" class="lb-btn primary" data-act="qagain">다시 풀기</button></div></div>`; }
  const id = qz.ids[qz.i], ex = exampleFor(id), w = word(id);
  qz.opts ||= shuffle([id, ...distractors(id)]);
  const en = esc(ex.en).replace(/\[([^\]]+)\]/, (m, a) => qz.ans ? `<b class="lv">${a}</b>` : '<span class="lb-gap">_____</span>');
  return `${top("퀴즈 " + (qz.i + 1) + " / " + qz.ids.length)}<div class="lb-q"><p class="lb-qs" lang="en">${en}</p><p class="lb-ko">${esc(ex.ko)}</p>
  <div class="lb-opts">${qz.opts.map(o => `<button type="button" class="lb-opt${qz.ans ? (o === id ? " ok" : o === qz.ans ? " no" : "") : ""}" data-act="qpick" data-w="${esc(o)}" ${qz.ans ? "disabled" : ""} lang="en">${esc(o)}</button>`).join("")}</div>
  ${qz.ans ? `<div class="lb-fb ${qz.ans === id ? "ok" : "no"}"><b lang="en">${esc(id)}</b> ${esc(w.ko)}<p>${esc(w.nu)}</p><button type="button" class="lb-btn primary" data-act="qnext">${qz.i + 1 < qz.ids.length ? "다음" : "결과"}</button></div>` : ""}</div>`;
}

/* ---------- 오늘의 문단 · 복습 ---------- */
function vDaily() {
  const d = curDay(), it = d <= 60 ? BY[DAYS[d - 1]] : null;
  const cells = DAYS.map((pid, i) => `<button type="button" class="lb-day${st.daily[i + 1] ? " done" : ""}${i + 1 === d ? " cur" : ""}" data-act="dayopen" data-d="${i + 1}" title="#${pad(BY[pid].n)} ${esc(BY[pid].topic)}"><b>${i + 1}</b></button>`).join("");
  return `${top("오늘의 문단")}
  ${it ? `<div class="lb-today"><span class="lb-mono">DAY ${d} / 60</span><b>#${pad(it.n)} ${esc(it.topic)}</b><small>${esc(it.topicKo)} · ${TYPE_KO[it.type]}</small><button type="button" class="lb-btn primary" data-act="dayopen" data-d="${d}">시작</button></div>` : '<div class="lb-today"><b>60일 과정 완주</b></div>'}
  <p class="lb-hint">하루 한 문단 · 5일마다 서론 1 → 본론 3 → 결론 1</p>
  <div class="lb-days">${cells}</div>`;
}
function vReview() {
  const due = dueParas(), wr = wrongWords(), fav = favWords();
  return `${top("복습")}
  ${due.length ? `<h3 class="lb-h3">문단</h3><div class="lb-rows">${due.map(it => `<button type="button" class="lb-row" data-act="paramode" data-id="${it.id}" data-mode="recite"><span class="lb-num">${pad(it.n)}</span><span class="lb-rt"><b>${esc(it.topic)}</b><small>다시 보기</small></span></button>`).join("")}</div>` : ""}
  ${wr.length ? `<h3 class="lb-h3">틀린 어휘</h3><div class="lb-chips">${wr.map(w => `<button type="button" class="lb-chip no" data-act="word" data-w="${esc(w)}">${esc(w)}</button>`).join("")}</div><button type="button" class="lb-btn primary" data-act="quiz" data-src="wrong">퀴즈로 복습</button>` : ""}
  ${fav.length ? `<h3 class="lb-h3">즐겨찾기</h3><div class="lb-chips">${fav.map(w => `<button type="button" class="lb-chip" data-act="word" data-w="${esc(w)}">★ ${esc(w)}</button>`).join("")}</div><button type="button" class="lb-btn" data-act="quiz" data-src="fav">퀴즈</button>` : ""}
  ${!due.length && !wr.length && !fav.length ? '<p class="lb-empty">복습할 항목 없음</p>' : ""}`;
}

/* ---------- 단어 뜻 창 ---------- */
function openSheet(id) {
  if (!V.words[id]) return;
  closeSheet(); const w = word(id), o = st.w[id] || {}, ex = exampleFor(id), gs = GOF[id] || [];
  const el = document.createElement("div"); el.className = "lb-sheet"; el.id = "lbSheet"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true");
  el.innerHTML = `<div class="lb-sbox">
    <div class="lb-shead"><b lang="en">${esc(id)}</b><button type="button" class="lb-ic" data-act="say" data-t="${esc(id)}" aria-label="발음">${SPK}</button><span class="lb-sp"></span><button type="button" class="lb-ic${o.fav ? " on" : ""}" data-act="fav" data-w="${esc(id)}" aria-label="즐겨찾기">${o.fav ? "★" : "☆"}</button><button type="button" class="lb-ic" data-act="sclose" aria-label="닫기">✕</button></div>
    <p class="lb-sko">${esc(w.ko)}${gs.length ? ` <span class="lb-up">${gs.map(g => esc(g.base)).join(" · ")} → ${esc(id)}</span>` : ""}</p>
    <p class="lb-wnu">${esc(w.nu)}</p>
    ${(w.col || []).length ? `<p class="lb-col" lang="en">${w.col.map(esc).join(" · ")}</p>` : ""}
    ${ex ? `<p lang="en">${exHTML(ex.en)}</p><p class="lb-ko">${esc(ex.ko)}</p>` : ""}
  </div>`;
  el.addEventListener("click", e => { if (e.target === el) closeSheet(); else onClick(e); });
  document.body.appendChild(el);
  el._k = e => { if (e.key === "Escape") closeSheet(); }; addEventListener("keydown", el._k);
}
function closeSheet() { const s = document.getElementById("lbSheet"); if (s) { removeEventListener("keydown", s._k); s.remove(); } }

/* ---------- 클릭 ---------- */
function act(a, ds, el) {
  const it = route.v === "para" ? BY[route.id] : null;
  switch (a) {
    case "back": return back();
    case "go": return nav({ v: ds.v });
    case "phrases": return nav({ v: "phrases" });
    case "cat": return nav({ v: "paras", cat: ds.cat }, { replace: true, keep: true });
    case "para": case "paramode": if (!ds.id) return; ps = {}; return nav({ v: "para", id: ds.id });
    case "word": return openSheet(ds.w);
    case "sclose": return closeSheet();
    case "say": stopAll(); return speak(ds.t);
    case "fav": { let on; bumpW(ds.w, o => { o.fav = o.fav ? 0 : 1; on = o.fav; }); document.querySelectorAll(`[data-act="fav"][data-w="${CSS.escape(ds.w)}"]`).forEach(b => { b.classList.toggle("on", !!on); b.textContent = on ? "★" : "☆"; }); return; }
    case "ko": setPref("ko", pref("ko", "1") === "1" ? "0" : "1"); return rerenderMode();
    case "rate": { const L = ["0.75", "1.0", "1.25"]; setPref("rate", L[(L.indexOf(pref("rate", "1.0")) + 1) % 3]); el.textContent = pref("rate") + "×"; return; }
    case "lplay": if (ps.playing) return pauseListen(); return listenAll(it, ps.lpos || 0);
    case "lstop": stopAll(); ps.playing = false; ps.one = false; ps.lpos = 0; return rerenderMode();
    case "lsent": { stopAll(); const id = run; ps.playing = true; ps.one = true; ps.lpos = 0; ps.si = +ds.i; rerenderMode(); speak(it.sents[ps.si].plain).then(() => { if (id !== run) return; ps.playing = false; ps.one = false; rerenderMode(); }); markMode(it.id, "listen"); return; }
    case "srec": {
      if (ps.si == null || ps.si < 0) { ps.si = ps.playing || ps.lpos ? ps.lpos || 0 : 0; ps.playing = false; }
      if (rec) { stopRec().then(u => { if (u) { (ps.recs ||= {})[ps.si] = u; markMode(it.id, "shadow"); } rerenderMode(); }); return; }
      stopAll(); ps.playing = false; rerenderMode(); const b = document.querySelector('#lbMode [data-act="srec"]');
      startRec().then(ok => { if (ok && b) { b.classList.add("on"); b.textContent = "■"; } }); return;
    }
    case "smine": { const u = (ps.recs || {})[ps.si]; if (u) playUrl(u); return; }
    case "blank": stopAll(); ps.playing = false; ps.blank = !ps.blank; ps.bres = null; ps.bval = {}; return rerenderMode();
    case "bcheck": return blankCheck(it);
    case "bretry": ps.bres = null; ps.bval = {}; return rerenderMode();
    case "slides": stopAll(); ps.playing = false; return openSlides();
    case "slclose": stopAll(); return closeSlides();
    case "slrev": ps.rev = true; return drawSlide();
    case "slko": ps.slko = !ps.slko; return drawSlide();
    case "slsay": stopAll(); return speak(BY[route.id].sents[ps.sl].plain);
    case "sl": { const n = BY[route.id].sents.length; stopAll();
      if (ds.d === "restart") ps.sl = 0; else ps.sl = Math.max(0, Math.min(n, (ps.sl || 0) + +ds.d));
      ps.rev = false; if (ps.sl === n) markMode(route.id, "slides"); return drawSlide(); }
    case "mem": { const on = !isMem(it.id); setMem(it.id, on); el.setAttribute("aria-pressed", on); el.textContent = on ? "✓ 암기 완료" : "암기 완료"; if (on) toast("암기 완료 · 내일 복습"); return; }
    case "daydone": st.daily[route.daily] = { u: Date.now(), at: today(), pid: route.id }; st.days[today()] = 1; save(); toast(`Day ${route.daily} 완료`); return nav({ v: "home" }, { replace: true });
    case "dayopen": ps = {}; return nav({ v: "para", id: DAYS[+ds.d - 1], daily: +ds.d });
    case "group": ps = {}; closeSheet(); return nav({ v: "group", gid: ds.g });
    case "wopen": ps.open = ps.open === ds.w ? null : ds.w; render(); return;
    case "quiz": qz = makeQuiz(ds.src); if (!qz) { toast("문제 없음"); return; } return nav({ v: "quiz", src: ds.src });
    case "qpick": { const id = qz.ids[qz.i], ok = ds.w === id; qz.ans = ds.w; if (ok) qz.right++; else qz.wrong.push(id);
      bumpW(id, o => { if (ok) { o.right = (o.right || 0) + 1; if (qz.src === "wrong") o.wrong = 0; } else o.wrong = (o.wrong || 0) + 1; }); return render(); }
    case "qnext": qz.i++; qz.ans = null; qz.opts = null; if (qz.i >= qz.ids.length) qz.done = true; return render();
    case "qagain": qz = makeQuiz(qz.src); return render();
  }
}
function onClick(e) {
  if (e.target.matches("input,textarea")) return;
  const el = e.target.closest("[data-act]"); if (!el || el.disabled) return;
  e.preventDefault(); act(el.dataset.act, el.dataset, el);
}

function show() {
  const box = BOX(); if (!box) return;
  if (!box._wired) {
    box._wired = 1; box.addEventListener("click", onClick);
    box.addEventListener("input", e => { if (e.target.matches(".lb-blank .lb-in")) (ps.bval ||= {})[e.target.dataset.k] = e.target.value; });
    box.addEventListener("keydown", e => { const s = e.target.closest('[role="button"][data-act]'); if (s && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); act(s.dataset.act, s.dataset, s); } });
    try { if (!history.state || !history.state.lab) history.replaceState(Object.assign({}, history.state || {}, { lab: route }), ""); } catch (e) {}
  }
  if (route.v === "phrases") route = { v: "home" };
  render();
}
window.Lab = { show, stopAll, back, goHome() { if (route.v !== "home") nav({ v: "home" }); else scrollTop(); } };
if (visible()) show();
})();
