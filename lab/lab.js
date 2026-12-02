/* Debate Stars — Language Lab (간결판)
   홈: 오늘의 문단 · 문단 암기 · 고급 어휘
   문단: 듣기(읽기+듣기+따라 녹음) · 빈칸 · 순서 · 암송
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
const MODES = [["listen", "듣기"], ["blank", "빈칸"], ["recon", "순서"], ["recite", "암송"]];
const CONNECTORS = ["As these arguments show", "In light of these arguments", "All things considered", "Taken together", "To summarize", "In conclusion", "In essence", "On balance", "For instance", "For example", "Consequently", "Accordingly", "Nevertheless", "Ultimately", "Therefore", "However", "Overall", "Although", "Despite", "While", "Hence", "Thus", "Yet"];
const SRS = [1, 3, 7, 14, 30];

/* ---------- 콘텐츠 ---------- */
let P = null, V = null, BY = {}, WP = {}, GOF = {}, loading = null;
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
    if (!synth) { toast("이 기기에서는 영어 음성 재생을 지원하지 않아요."); res(false); return; }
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
  if (!navigator.mediaDevices || !window.MediaRecorder) { toast("이 기기에서는 녹음을 지원하지 않아요."); return false; }
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    const mr = new MediaRecorder(s), chunks = [];
    mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    const p = new Promise(r => { mr.onstop = () => { s.getTracks().forEach(t => t.stop()); r(chunks.length ? URL.createObjectURL(new Blob(chunks, { type: mr.mimeType || "audio/webm" })) : null); }; });
    mr.start(); rec = { mr, p }; return true;
  } catch (e) { toast("마이크 권한을 허용해 주세요."); return false; }
}
function stopRec() { if (!rec) return Promise.resolve(null); const r = rec; rec = null; if (r.mr.state !== "inactive") r.mr.stop(); return r.p; }
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let recog = null, recogOn = false;
function startRecog(onText) {
  if (!SR) { toast("이 기기에서는 음성 인식을 지원하지 않아요. 직접 입력해 주세요."); return false; }
  let fin = "";
  const r = new SR(); r.lang = "en-US"; r.continuous = true; r.interimResults = true;
  r.onresult = e => { let mid = ""; for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript; if (e.results[i].isFinal) fin += t.trim() + " "; else mid += t; } onText(fin + mid); };
  r.onend = () => { if (recogOn && recog === r) { try { r.start(); } catch (e) {} } };
  r.onerror = e => { if (e.error === "not-allowed" || e.error === "service-not-allowed") { stopRecog(); toast("마이크 권한을 허용해 주세요."); } };
  hushOthers(); if (synth) synth.cancel();
  recogOn = true; recog = r; try { r.start(); } catch (e) {}
  return true;
}
function stopRecog() {
  recogOn = false; if (recog) { try { recog.stop(); } catch (e) {} } recog = null;
  const b = document.querySelector('[data-act="rcmic"]'); if (b) { b.classList.remove("on"); b.textContent = "● 말하기"; }
}
let run = 0;
function stopAll() { run++; if (synth) synth.cancel(); stopRec(); stopRecog(); if (myAudio) myAudio.pause(); }

/* ---------- 채점 ---------- */
const toks = s => s.toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9'\s-]/g, " ").replace(/-/g, " ").split(/\s+/).filter(Boolean);
const eqW = (x, y) => x === y || (x.length > 4 && y.length > 4 && x.slice(0, 5) === y.slice(0, 5) && Math.abs(x.length - y.length) <= 3);
function lcs(a, b) {
  const n = a.length, m = b.length, d = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) d[i][j] = eqW(a[i], b[j]) ? d[i + 1][j + 1] + 1 : Math.max(d[i + 1][j], d[i][j + 1]);
  const hit = new Array(n).fill(false), pos = []; let i = 0, j = 0;
  while (i < n && j < m) { if (eqW(a[i], b[j])) { hit[i] = true; pos.push(j); i++; j++; } else if (d[i + 1][j] >= d[i][j + 1]) i++; else j++; }
  return { hit, pos, len: d[0][0] };
}
function usesWord(text, id, surfs) {
  const T = toks(text), t = " " + T.join(" ") + " ";
  if (id.includes(" ")) return t.includes(" " + id + " ");
  for (const s of surfs || []) if (t.includes(" " + toks(s).join(" ") + " ")) return true;
  const root = id.length > 5 ? id.slice(0, -2) : id.replace(/e$/, "");
  return T.some(w => w.startsWith(root));
}
function reciteScore(it, text) {
  const T = toks(text), O = toks(it.sents.map(s => s.plain).join(" "));
  const recall = O.length ? lcs(O, T).len / O.length : 0;
  const vocab = it.vocab.map(id => ({ id, ok: usesWord(text, id, it.surf[id]) }));
  const vr = vocab.filter(v => v.ok).length / Math.max(1, vocab.length);
  const sents = it.sents.map(s => { const a = toks(s.plain), r = lcs(a, T); return { rec: a.length ? r.len / a.length : 0, hit: r.hit, pos: r.pos.length ? r.pos[r.pos.length >> 1] : -1 }; });
  const placed = sents.filter(s => s.rec >= 0.3); let ok = 0; for (let k = 1; k < placed.length; k++) if (placed[k].pos > placed[k - 1].pos) ok++;
  const order = placed.length > 1 ? ok / (placed.length - 1) : placed.length ? 1 : 0;
  return { recall: Math.round(recall * 100), vocab, sents, order: Math.round(order * 100), total: Math.round((0.5 * recall + 0.3 * vr + 0.2 * order) * 100) };
}

/* ---------- 화면 이동 (안드로이드 뒤로가기 지원) ---------- */
let route = { v: "home" }, depth = 0, ps = {};
const visible = () => { const b = BOX(); return b && !b.hidden; };
function nav(r, opt = {}) {
  stopAll(); closeSheet();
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
  stopAll(); closeSheet();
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
  if (!P) { box.innerHTML = '<p class="lb-muted">불러오는 중…</p>'; loadData().then(render).catch(() => { box.innerHTML = '<p class="warn">Language Lab을 불러오지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요.</p>'; }); return; }
  const v = route.v;
  box.innerHTML = v === "paras" ? vParas() : v === "para" ? vPara() : v === "vocab" ? vVocab() : v === "group" ? vGroup() : v === "quiz" ? vQuiz() : v === "daily" ? vDaily() : v === "review" ? vReview() : vHome();
}

/* ---------- 홈 ---------- */
function vHome() {
  const d = curDay(), it = BY[DAYS[Math.min(d, 60) - 1]], done = Object.keys(st.daily).length;
  const mem = P.items.filter(x => isMem(x.id)).length, due = dueParas().length + wrongWords().length;
  return `<div class="lb-hero"><h1 class="lb-title">Language Lab</h1><p class="lb-sub">Master the Language of Persuasion.</p></div>
  <button type="button" class="lb-dcard" data-act="go" data-v="daily">
    <span class="lb-dhead"><span>오늘의 문단</span><span>${d > 60 ? "완주" : "DAY " + d + " / 60"}</span></span>
    <span class="lb-dtitle">${d > 60 ? "60일 과정을 마쳤어요" : `#${pad(it.n)} ${esc(it.topic)}`}</span>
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
  const mode = route.mode || "listen", i = P.items.indexOf(it), prev = P.items[i - 1], next = P.items[i + 1];
  const tabs = MODES.map(([k, l]) => `<button type="button" role="tab" data-act="mode" data-mode="${k}" aria-selected="${k === mode}">${l}</button>`).join("");
  return `${top(TYPE[it.type])}
  <div class="lb-phead"><span class="lb-pnum">#${pad(it.n)}</span><div><h2 class="lb-h2">${esc(it.topic)}</h2><p class="lb-muted">${esc(it.topicKo)} · ${P.roles[it.type].join(" → ")}</p></div></div>
  <div class="lb-modes" role="tablist">${tabs}</div>
  <div id="lbMode">${modeHTML(it, mode)}</div>
  <div class="lb-pfoot">
    <button type="button" class="lb-btn" data-act="para" data-id="${prev ? prev.id : ""}" ${prev ? "" : "disabled"} aria-label="이전 문단">←</button>
    ${route.daily && !st.daily[route.daily] ? `<button type="button" class="lb-btn primary lb-mem" data-act="daydone">오늘 학습 완료</button>` : `<button type="button" class="lb-btn lb-mem" data-act="mem" aria-pressed="${isMem(it.id)}">${isMem(it.id) ? "✓ 암기 완료" : "암기 완료"}</button>`}
    <button type="button" class="lb-btn" data-act="para" data-id="${next ? next.id : ""}" ${next ? "" : "disabled"} aria-label="다음 문단">→</button>
  </div>`;
}
const modeHTML = (it, m) => m === "blank" ? mBlank(it) : m === "recon" ? mRecon(it) : m === "recite" ? mRecite(it) : mListen(it);
function rerenderMode() { const el = document.getElementById("lbMode"); if (el) el.innerHTML = modeHTML(BY[route.id], route.mode || "listen"); }

/* 듣기: 읽기 + 듣기 + 따라 녹음 */
function mListen(it) {
  const ko = pref("ko", "1") === "1", si = ps.si ?? -1, mine = ps.recs && ps.recs[si];
  return `<div class="lb-player">
    <button type="button" class="lb-round primary" data-act="lplay" aria-label="전체 듣기">▶</button>
    <button type="button" class="lb-val" data-act="rate" aria-label="속도">${pref("rate", "1.0")}×</button>
    <button type="button" class="lb-tg" data-act="ko" aria-pressed="${ko}">한글</button>
    <span class="lb-sp"></span>
    <button type="button" class="lb-round lb-rec" data-act="srec" aria-label="따라 말하며 녹음" ${si < 0 ? "disabled" : ""}>●</button>
    <button type="button" class="lb-pill" data-act="smine" ${mine ? "" : "disabled"}>내 녹음</button>
  </div>
  <p class="lb-hint">문장을 누르면 그 문장을 듣고, ●로 따라 말하며 녹음해요. 굵은 단어를 누르면 뜻이 나와요.</p>
  <div class="lb-para">${it.sents.map((s, i) => `<div class="lb-s lb-tap${i === si ? " sel" : ""}" data-act="lsent" data-i="${i}" role="button" tabindex="0">${roleTag(s.role)}<p class="lb-en" lang="en">${sentHTML(s)}</p>${ko ? `<p class="lb-ko">${esc(s.ko)}</p>` : ""}</div>`).join("")}</div>`;
}
async function listenAll(it) {
  stopAll(); const id = run, btn = document.querySelector('[data-act="lplay"]');
  if (btn) btn.textContent = "❚❚";
  const els = [...document.querySelectorAll("#lbMode .lb-s")];
  for (let i = 0; i < it.sents.length; i++) {
    if (id !== run) return;
    els.forEach((e, j) => e.classList.toggle("now", j === i));
    await speak(it.sents[i].plain);
  }
  if (id !== run) return;
  els.forEach(e => e.classList.remove("now")); if (btn) btn.textContent = "▶";
  markMode(it.id, "listen");
}

/* 빈칸 */
function blankSegs(s, lv) {
  const out = [];
  s.toks.forEach((t, ti) => {
    if (t.id) { out.push({ ans: t.w, id: t.id }); return; }
    let txt = t.t;
    if (lv === 3 && ti === 0) { const c = CONNECTORS.find(c => txt.startsWith(c)); if (c) { out.push({ ans: c }); txt = txt.slice(c.length); } }
    if (txt) out.push({ t: txt });
  });
  return out;
}
function mBlank(it) {
  const lv = ps.lv || 1, res = ps.bres; let k = 0;
  const seg = [[1, "첫 글자 힌트"], [2, "힌트 없음"], [3, "연결어까지"]].map(([l, n]) => `<button type="button" data-act="blv" data-l="${l}" aria-pressed="${l === lv}">${n}</button>`).join("");
  const body = it.sents.map(s => `<p class="lb-en lb-blank" lang="en">${blankSegs(s, lv).map(x => {
    if (x.t != null) return esc(x.t);
    const n = k++, r = res && res[n];
    return `<span class="lb-bw"><input class="lb-in${r ? (r.ok ? " ok" : " no") : ""}" data-k="${n}" style="width:${x.ans.length + 2}ch" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="빈칸 ${n + 1}" placeholder="${lv === 1 ? esc(x.ans[0]) + "…" : ""}" value="${esc(r ? r.val : (ps.bval || {})[n] || "")}" ${res ? "readonly" : ""}>${r && !r.ok ? `<small class="lb-ans">${esc(x.ans)}</small>` : ""}</span>`;
  }).join("")}</p>`).join("");
  const sc = res ? Math.round(res.filter(r => r.ok).length / res.length * 100) : 0;
  return `<div class="lb-seg" role="group">${seg}</div><div class="lb-para lb-gapped">${body}</div>
  <div class="lb-actions">${res ? `<span class="lb-score">${sc}%</span><button type="button" class="lb-btn" data-act="bretry">다시</button>` : `<button type="button" class="lb-btn primary" data-act="bcheck">확인</button>`}</div>`;
}
function blankCheck(it) {
  const lv = ps.lv || 1, ans = []; it.sents.forEach(s => blankSegs(s, lv).forEach(x => { if (x.ans) ans.push(x); }));
  const nrm = s => s.toLowerCase().replace(/[^a-z-]/g, "");
  const vals = [...document.querySelectorAll("#lbMode .lb-in")].map(i => i.value);
  ps.bres = ans.map((x, n) => ({ val: vals[n] || "", ok: nrm(vals[n] || "") === nrm(x.ans), id: x.id }));
  const sc = Math.round(ps.bres.filter(r => r.ok).length / ps.bres.length * 100);
  markMode(it.id, "blank" + lv, sc);
  ps.bres.forEach(r => { if (r.id) bumpW(r.id, o => { if (r.ok) o.right = (o.right || 0) + 1; else o.wrong = (o.wrong || 0) + 1; }); });
  reviewResult(it.id, sc); rerenderMode();
}

/* 순서 */
function mRecon(it) {
  if (!ps.order) { let o; do { o = shuffle(it.sents.map((_, i) => i)); } while (o.every((x, i) => x === i)); ps.order = o; ps.pick = []; ps.rres = null; }
  const res = ps.rres, pool = ps.order.filter(i => !ps.pick.includes(i));
  const card = (i, act, pos) => `<button type="button" class="lb-rcard${res ? (res[pos] ? " ok" : " no") : ""}" data-act="${act}" data-i="${i}" ${res ? "disabled" : ""}>${act === "rout" ? `<span class="lb-rpos">${pos + 1}</span>` : ""}${res ? roleTag(it.sents[i].role) : ""}<span lang="en">${esc(it.sents[i].plain)}</span></button>`;
  return `<p class="lb-hint">문장을 논리 순서대로 누르세요 · ${P.roles[it.type].join(" → ")}</p>
  <div class="lb-rans">${ps.pick.map((i, p) => card(i, "rout", p)).join("") || '<p class="lb-empty">여기에 순서대로 쌓여요</p>'}</div>
  ${pool.length ? `<div class="lb-rpool">${pool.map(i => card(i, "rin", 0)).join("")}</div>` : ""}
  <div class="lb-actions">${res ? `<span class="lb-score">${res.every(Boolean) ? "완벽해요" : res.filter(Boolean).length + "/" + res.length}</span><button type="button" class="lb-btn" data-act="rreset">다시</button>` : `<button type="button" class="lb-btn primary" data-act="rcheck" ${pool.length ? "disabled" : ""}>확인</button>`}</div>`;
}

/* 암송 */
function mRecite(it) {
  const r = ps.cres, hint = ps.hint;
  return `<p class="lb-hint">문단을 보지 않고 외운 대로 말하거나 입력하세요.</p>
  <div class="lb-tools"><button type="button" class="lb-pill lb-mic${recogOn ? " on" : ""}" data-act="rcmic">${recogOn ? "■ 멈추기" : "● 말하기"}</button><button type="button" class="lb-tg" data-act="hint" aria-pressed="${!!hint}">힌트</button></div>
  ${hint ? `<ol class="lb-hints">${it.sents.map(s => `<li>${roleTag(s.role)}<span lang="en">${esc(s.plain.split(/\s+/).slice(0, 3).join(" "))} …</span></li>`).join("")}</ol>` : ""}
  <textarea id="lbRecite" class="lb-ta" rows="5" lang="en" placeholder="Speak or type from memory…" autocapitalize="off" spellcheck="false">${esc(ps.ctext || "")}</textarea>
  <div class="lb-actions"><button type="button" class="lb-btn primary" data-act="rccheck">채점</button></div>
  ${r ? `<div class="lb-result">
    <div class="lb-big-score"><b>${r.total}%</b><span>재현 ${r.recall}% · 어휘 ${r.vocab.filter(v => v.ok).length}/${r.vocab.length} · 순서 ${r.order === 100 ? "정확" : r.order + "%"}</span></div>
    <div class="lb-chips">${r.vocab.map(v => `<button type="button" class="lb-chip${v.ok ? " ok" : " no"}" data-act="word" data-w="${esc(v.id)}">${esc(v.id)}</button>`).join("")}</div>
    ${r.sents.some(s => s.rec < 0.85) ? `<ul class="lb-miss">${r.sents.map((s, i) => { if (s.rec >= 0.85) return ""; let k = 0;
      return `<li><span lang="en">${it.sents[i].plain.split(/\s+/).map(w => { const ok = toks(w).map(() => s.hit[k++]).every(Boolean); return ok ? esc(w) : `<mark>${esc(w)}</mark>`; }).join(" ")}</span></li>`; }).join("")}</ul>` : '<p class="lb-good">거의 그대로 외웠어요!</p>'}
    <p class="lb-fine">음성 인식은 참고용이에요. 인식되지 않은 단어가 곧 발음이 틀렸다는 뜻은 아니에요.</p>
  </div>` : ""}`;
}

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
      <button type="button" class="lb-ic" data-act="say" data-t="${esc(id)}" aria-label="발음">🔊</button><button type="button" class="lb-ic${o.fav ? " on" : ""}" data-act="fav" data-w="${esc(id)}" aria-label="즐겨찾기">${o.fav ? "★" : "☆"}</button></div>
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
  if (!qz) return `${top("퀴즈")}<p class="lb-empty">풀 문제가 없어요.</p>`;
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
  ${it ? `<div class="lb-today"><span class="lb-mono">DAY ${d} / 60</span><b>#${pad(it.n)} ${esc(it.topic)}</b><small>${esc(it.topicKo)} · ${TYPE_KO[it.type]}</small><button type="button" class="lb-btn primary" data-act="dayopen" data-d="${d}">시작</button></div>` : '<div class="lb-today"><b>60일 과정을 마쳤어요!</b></div>'}
  <p class="lb-hint">하루 한 문단 · 5일마다 서론 1 → 본론 3 → 결론 1</p>
  <div class="lb-days">${cells}</div>`;
}
function vReview() {
  const due = dueParas(), wr = wrongWords(), fav = favWords();
  return `${top("복습")}
  ${due.length ? `<h3 class="lb-h3">문단</h3><div class="lb-rows">${due.map(it => `<button type="button" class="lb-row" data-act="paramode" data-id="${it.id}" data-mode="recite"><span class="lb-num">${pad(it.n)}</span><span class="lb-rt"><b>${esc(it.topic)}</b><small>암송으로 확인</small></span></button>`).join("")}</div>` : ""}
  ${wr.length ? `<h3 class="lb-h3">틀린 어휘</h3><div class="lb-chips">${wr.map(w => `<button type="button" class="lb-chip no" data-act="word" data-w="${esc(w)}">${esc(w)}</button>`).join("")}</div><button type="button" class="lb-btn primary" data-act="quiz" data-src="wrong">퀴즈로 복습</button>` : ""}
  ${fav.length ? `<h3 class="lb-h3">즐겨찾기</h3><div class="lb-chips">${fav.map(w => `<button type="button" class="lb-chip" data-act="word" data-w="${esc(w)}">★ ${esc(w)}</button>`).join("")}</div><button type="button" class="lb-btn" data-act="quiz" data-src="fav">퀴즈</button>` : ""}
  ${!due.length && !wr.length && !fav.length ? '<p class="lb-empty">지금 복습할 것이 없어요.</p>' : ""}`;
}

/* ---------- 단어 뜻 창 ---------- */
function openSheet(id) {
  if (!V.words[id]) return;
  closeSheet(); const w = word(id), o = st.w[id] || {}, ex = exampleFor(id), gs = GOF[id] || [];
  const el = document.createElement("div"); el.className = "lb-sheet"; el.id = "lbSheet"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true");
  el.innerHTML = `<div class="lb-sbox">
    <div class="lb-shead"><b lang="en">${esc(id)}</b><button type="button" class="lb-ic" data-act="say" data-t="${esc(id)}" aria-label="발음">🔊</button><span class="lb-sp"></span><button type="button" class="lb-ic${o.fav ? " on" : ""}" data-act="fav" data-w="${esc(id)}" aria-label="즐겨찾기">${o.fav ? "★" : "☆"}</button><button type="button" class="lb-ic" data-act="sclose" aria-label="닫기">✕</button></div>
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
    case "para": if (!ds.id) return; ps = {}; return nav({ v: "para", id: ds.id, mode: route.v === "para" ? route.mode : "listen" });
    case "paramode": ps = {}; return nav({ v: "para", id: ds.id, mode: ds.mode });
    case "mode": stopAll(); ps = {}; return nav(Object.assign({}, route, { mode: ds.mode }), { replace: true, keep: true });
    case "word": return openSheet(ds.w);
    case "sclose": return closeSheet();
    case "say": stopAll(); return speak(ds.t);
    case "fav": { let on; bumpW(ds.w, o => { o.fav = o.fav ? 0 : 1; on = o.fav; }); document.querySelectorAll(`[data-act="fav"][data-w="${CSS.escape(ds.w)}"]`).forEach(b => { b.classList.toggle("on", !!on); b.textContent = on ? "★" : "☆"; }); return; }
    case "ko": setPref("ko", pref("ko", "1") === "1" ? "0" : "1"); return rerenderMode();
    case "rate": { const L = ["0.75", "1.0", "1.25"]; setPref("rate", L[(L.indexOf(pref("rate", "1.0")) + 1) % 3]); el.textContent = pref("rate") + "×"; return; }
    case "lplay": if (el.textContent === "❚❚") { stopAll(); el.textContent = "▶"; document.querySelectorAll("#lbMode .lb-s").forEach(e => e.classList.remove("now")); return; } return listenAll(it);
    case "lsent": { stopAll(); ps.si = +ds.i; rerenderMode(); const s = document.querySelectorAll("#lbMode .lb-s")[ps.si]; s.classList.add("now"); speak(it.sents[ps.si].plain).then(() => s.classList.remove("now")); markMode(it.id, "listen"); return; }
    case "srec": {
      if (rec) { stopRec().then(u => { if (u) { (ps.recs ||= {})[ps.si] = u; markMode(it.id, "shadow"); } rerenderMode(); }); return; }
      stopAll(); startRec().then(ok => { if (ok) { el.classList.add("on"); el.textContent = "■"; } }); return;
    }
    case "smine": { const u = (ps.recs || {})[ps.si]; if (u) playUrl(u); return; }
    case "blv": ps.lv = +ds.l; ps.bres = null; ps.bval = {}; return rerenderMode();
    case "bcheck": return blankCheck(it);
    case "bretry": ps.bres = null; ps.bval = {}; return rerenderMode();
    case "rin": ps.pick.push(+ds.i); return rerenderMode();
    case "rout": ps.pick = ps.pick.filter(x => x !== +ds.i); return rerenderMode();
    case "rcheck": ps.rres = ps.pick.map((x, p) => x === p); markMode(it.id, "recon", Math.round(ps.rres.filter(Boolean).length / ps.rres.length * 100)); return rerenderMode();
    case "rreset": ps.order = null; return rerenderMode();
    case "hint": ps.hint = !ps.hint; return rerenderMode();
    case "rcmic": {
      const ta = document.getElementById("lbRecite");
      if (recogOn) { stopRecog(); ps.ctext = ta.value; return; }
      const base = ta.value ? ta.value.trim() + " " : "";
      if (startRecog(t => { ta.value = base + t; ps.ctext = ta.value; })) { el.classList.add("on"); el.textContent = "■ 멈추기"; }
      return;
    }
    case "rccheck": {
      stopRecog(); ps.ctext = document.getElementById("lbRecite").value;
      if (toks(ps.ctext).length < 3) { toast("먼저 문단을 말하거나 입력해 주세요."); return; }
      ps.cres = reciteScore(it, ps.ctext); markMode(it.id, "recite", ps.cres.total); reviewResult(it.id, ps.cres.total); rerenderMode();
      if (ps.cres.total >= 85 && !isMem(it.id)) toast("85% 이상! 아래 '암기 완료'를 눌러 두세요.");
      return;
    }
    case "mem": { const on = !isMem(it.id); setMem(it.id, on); el.setAttribute("aria-pressed", on); el.textContent = on ? "✓ 암기 완료" : "암기 완료"; if (on) toast("내일 복습에서 다시 확인해요."); return; }
    case "daydone": st.daily[route.daily] = { u: Date.now(), at: today(), pid: route.id }; st.days[today()] = 1; save(); toast(`Day ${route.daily} 완료!`); return nav({ v: "home" }, { replace: true });
    case "dayopen": ps = {}; return nav({ v: "para", id: DAYS[+ds.d - 1], mode: "listen", daily: +ds.d });
    case "group": ps = {}; closeSheet(); return nav({ v: "group", gid: ds.g });
    case "wopen": ps.open = ps.open === ds.w ? null : ds.w; render(); return;
    case "quiz": qz = makeQuiz(ds.src); if (!qz) { toast("풀 문제가 없어요."); return; } return nav({ v: "quiz", src: ds.src });
    case "qpick": { const id = qz.ids[qz.i], ok = ds.w === id; qz.ans = ds.w; if (ok) qz.right++; else qz.wrong.push(id);
      bumpW(id, o => { if (ok) { o.right = (o.right || 0) + 1; if (qz.src === "wrong") o.wrong = 0; } else o.wrong = (o.wrong || 0) + 1; }); return render(); }
    case "qnext": qz.i++; qz.ans = null; qz.opts = null; if (qz.i >= qz.ids.length) qz.done = true; return render();
    case "qagain": qz = makeQuiz(qz.src); return render();
  }
}
function onClick(e) {
  const el = e.target.closest("[data-act]"); if (!el || el.disabled) return;
  e.preventDefault(); act(el.dataset.act, el.dataset, el);
}

function show() {
  const box = BOX(); if (!box) return;
  if (!box._wired) {
    box._wired = 1; box.addEventListener("click", onClick);
    box.addEventListener("input", e => { if (e.target.matches(".lb-blank .lb-in")) (ps.bval ||= {})[e.target.dataset.k] = e.target.value; else if (e.target.id === "lbRecite") ps.ctext = e.target.value; });
    box.addEventListener("keydown", e => { const s = e.target.closest('[role="button"][data-act]'); if (s && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); act(s.dataset.act, s.dataset, s); } });
    try { if (!history.state || !history.state.lab) history.replaceState(Object.assign({}, history.state || {}, { lab: route }), ""); } catch (e) {}
  }
  if (route.v === "phrases") route = { v: "home" };
  render();
}
window.Lab = { show, stopAll, back, goHome() { if (route.v !== "home") nav({ v: "home" }); else scrollTop(); } };
if (visible()) show();
})();
