/* Debate Stars — Language Lab
   콘텐츠: data/lab/paragraphs.json, data/lab/vocab.json (UI와 분리)
   학습 기록: localStorage "dbs_lab" + 로그인 시 Firebase users/{uid}/lab 에 동기화
   음성: 브라우저 음성(speechSynthesis), 녹음(MediaRecorder), 인식(SpeechRecognition) — 토론배틀과 같은 방식, AI 호출 없음
   확장: MODULES 목록에 화면을 추가하면 홈에 카드가 생김 (Sentence Upgrade, Transition Bank …) */
(function () {
"use strict";

/* ---------- 기본 도구 ---------- */
const BOX = () => document.getElementById("labBox");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pad = n => String(n).padStart(2, "0");
const today = () => { const d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
const DAY = 864e5;
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };

const TYPE_LABEL = { intro: "Introduction", body: "Body", conclusion: "Conclusion" };
const TYPE_KO = { intro: "서론", body: "본론", conclusion: "결론" };
const MODES = [["read", "Read"], ["listen", "Listen"], ["shadow", "Shadowing"], ["blank", "Blanks"], ["recon", "Reconstruct"], ["recite", "Recite"], ["apply", "Apply"]];
const CONNECTORS = ["As these arguments show", "In light of these arguments", "All things considered", "Taken together", "To summarize", "In conclusion", "In essence", "On balance", "For instance", "For example", "Consequently", "Accordingly", "Nevertheless", "Ultimately", "Therefore", "However", "Overall", "Although", "Despite", "While", "Hence", "Thus", "Yet"];
const FUNC = new Set("a an the and or but can may might must should will would could is are be been was were has have had do does not no of to for in on at by with without from into toward than rather that this these those such it its their them they we our us both more most less also as while which who whose very so all".split(" "));
const SRS = [1, 3, 7, 14, 30]; // 암기 후 복습 간격(일)
/* 추후 추가할 하위 메뉴 — 화면을 만들면 ready:true 로 바꾸고 render 에 연결 */
const MODULES = [["Sentence Upgrade", "기본 문장의 고급화"], ["Transition Bank", "논리적 연결 표현"], ["Rebuttal Bank", "반박·재반박 표현"], ["Grammar Upgrade", "문법 고급화"], ["Essay Mastery", "에세이 구성"], ["Collocation Training", "연어 훈련"]];

/* ---------- 콘텐츠 ---------- */
let P = null, V = null, BY = {}, WP = {}, GOF = {}, loading = null;
const TOK = /\[([^\]|]+)(?:\|([^\]]+))?\]/g;
function parseSent(en) { // → [{t}|{w,id}]
  const out = []; let last = 0, m; TOK.lastIndex = 0;
  while ((m = TOK.exec(en))) { if (m.index > last) out.push({ t: en.slice(last, m.index) }); out.push({ w: m[1], id: (m[2] || m[1]).toLowerCase() }); last = TOK.lastIndex; }
  if (last < en.length) out.push({ t: en.slice(last) });
  return out;
}
const plain = en => en.replace(TOK, "$1");
function loadData() {
  if (loading) return loading;
  loading = Promise.all(["data/lab/paragraphs.json", "data/lab/vocab.json"].map(u => fetch(u).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })))
    .then(([p, v]) => {
      P = p; V = v; BY = {}; WP = {}; GOF = {};
      p.items.forEach(it => {
        const roles = p.roles[it.type];
        it.sents = it.s.map(([en, ko], i) => ({ en, ko, toks: parseSent(en), plain: plain(en), role: roles[i] || "" }));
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
const items = type => P.items.filter(x => !type || type === "all" || x.type === type);
const word = id => V.words[id] || { ko: "", nu: "", col: [] };
function exampleFor(id) { // 예문: 어휘 데이터 → 없으면 그 단어가 나오는 문단 문장
  const w = word(id); if (w.ex) return { en: w.ex[0], ko: w.ex[1], basic: w.ex[2] };
  for (const pid of WP[id] || []) for (const s of BY[pid].sents) if (s.toks.some(t => t.id === id)) return { en: s.en.replace(TOK, (m0, a, b) => ((b || a).toLowerCase() === id ? "[" + a + "]" : a)), ko: s.ko, pid };
  return null;
}

/* ---------- Daily Training 커리큘럼 (5일 단위: 서론1 · 본론3 · 결론1, 12세트) ---------- */
const DAYS = (() => { const d = []; for (let k = 0; k < 12; k++) d.push(37 + k, 1 + 3 * k, 2 + 3 * k, 3 + 3 * k, 49 + k); return d.map(n => "pm" + pad(n)); })();
const curDay = () => { for (let i = 0; i < 60; i++) if (!st.daily[i + 1]) return i + 1; return 61; };

/* ---------- 학습 기록 ---------- */
const KEY = "dbs_lab";
const normSt = o => ({ v: 1, p: (o && o.p) || {}, w: (o && o.w) || {}, daily: (o && o.daily) || {}, days: (o && o.days) || {} });
let st = (() => { try { const o = JSON.parse(lsGet(KEY) || "null"); if (o && o.v === 1) return normSt(o); } catch (e) {} return normSt(null); })();
function save() { lsSet(KEY, JSON.stringify(st)); cloudPush(); }
const pm = id => (st.p[id] && st.p[id].m) || {};
const pst = id => { const o = st.p[id] || (st.p[id] = { u: 0 }); o.m ||= {}; return o; };
const wst = id => st.w[id] || (st.w[id] = { u: 0 });
function bumpP(id, fn) { const o = pst(id); fn(o); o.u = Date.now(); st.days[today()] = 1; save(); }
function bumpW(id, fn) { const o = wst(id); fn(o); o.u = Date.now(); save(); }
function markMode(id, mode, score) { bumpP(id, o => { const prev = o.m[mode]; o.m[mode] = score == null ? 1 : Math.max(typeof prev === "number" ? prev : 0, score); }); }
function setMem(id, on) {
  bumpP(id, o => { o.mem = on ? 1 : 0; if (on) { o.rev = 0; o.next = Date.now() + SRS[0] * DAY; o.low = 0; } });
}
function reviewResult(id, score) { // 암송·빈칸 점수로 복습 일정 갱신
  bumpP(id, o => {
    if (score < 60) { o.low = 1; o.next = Date.now(); }
    else if (score >= 80) { o.low = 0; if (o.mem) { o.rev = Math.min((o.rev || 0) + 1, SRS.length - 1); o.next = Date.now() + SRS[o.rev] * DAY; } }
  });
}
const isMem = id => !!(st.p[id] && st.p[id].mem);
const dueParas = () => P ? P.items.filter(it => { const o = st.p[it.id]; return o && (o.low || (o.mem && o.next && o.next <= Date.now())); }) : [];
const wrongWords = () => Object.keys(st.w).filter(k => st.w[k].wrong > 0 && V && V.words[k]);
const favWords = () => Object.keys(st.w).filter(k => st.w[k].fav && V && V.words[k]);
function learnedWords() { const s = new Set(Object.keys(st.w).filter(k => st.w[k].learned && V && V.words[k])); if (P) P.items.forEach(it => { if (isMem(it.id)) it.vocab.forEach(w => s.add(w)); }); return s; }
function streak() {
  let n = 0; const d = new Date(); const key = x => x.getFullYear() + "-" + pad(x.getMonth() + 1) + "-" + pad(x.getDate());
  if (!st.days[key(d)]) d.setDate(d.getDate() - 1);
  while (st.days[key(d)]) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
const bestScore = id => { const m = (st.p[id] || {}).m || {}; const v = [m.recite, m.blank3, m.blank2, m.blank1].filter(x => typeof x === "number"); return v.length ? Math.max(...v) : null; };

/* 계정 동기화: index.html 이 로그인 상태를 dbs-auth 이벤트로 알려 줌 */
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
    if (visible()) render();
  } catch (e) { console.warn("lab sync", e); }
}
function cloudPush() { if (!cloud) return; clearTimeout(pushT); pushT = setTimeout(() => cloud.D.set(cloud.ref, JSON.parse(JSON.stringify(st))).catch(() => {}), 1500); }
addEventListener("dbs-auth", e => cloudInit(e.detail));
if (window.dbsAuthState) cloudInit(window.dbsAuthState);
const signedIn = () => !!(window.dbsAuthState && window.dbsAuthState.user);

/* ---------- 소리: 읽어 주기 · 녹음 · 인식 ---------- */
const synth = window.speechSynthesis;
if (synth) { synth.getVoices(); synth.onvoiceschanged = () => synth.getVoices(); }
let speakId = 0;
function pickVoice() {
  if (!synth) return null;
  const vs = synth.getVoices().filter(v => /^en[-_]/i.test(v.lang)); if (!vs.length) return null;
  const g = (document.getElementById("voice") || {}).value || "f";
  const us = vs.filter(v => /en[-_]US/i.test(v.lang)), pool = us.length ? us : vs;
  const fem = /female|samantha|zira|aria|jenny|karen|moira|tessa|serena|victoria|susan|libby|sonia|michelle|ava|allison/i, mal = /\bmale|daniel|david|alex\b|fred|guy|ryan|mark|george|tom\b|aaron|evan/i;
  return (g === "m" ? pool.find(v => mal.test(v.name)) : pool.find(v => fem.test(v.name))) || pool.find(v => /google/i.test(v.name)) || pool[0];
}
function hushOthers() {
  try { if (typeof player !== "undefined" && player && !player.paused) player.pause(); } catch (e) {}
  const f = document.getElementById("stageFrame"); if (f && f.getAttribute("src")) try { f.contentWindow.postMessage({ hush: 1 }, "*"); } catch (e) {}
  if (myAudio) myAudio.pause();
}
function speak(text, rate) {
  return new Promise(res => {
    if (!synth) { toast("이 기기에서는 영어 음성 재생을 지원하지 않아요."); res(false); return; }
    hushOthers();
    const u = new SpeechSynthesisUtterance(text), v = pickVoice();
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = "en-US";
    u.rate = rate || 1;
    let done = false; const fin = ok => { if (done) return; done = true; clearTimeout(guard); res(ok); };
    const guard = setTimeout(() => fin(true), 2500 + text.length * 120 / (rate || 1));
    u.onend = () => fin(true); u.onerror = () => fin(false);
    synth.speak(u);
  });
}
function stopSpeak() { speakId++; if (synth) synth.cancel(); }
let myAudio = null;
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
  } catch (e) { toast("마이크를 쓸 수 없어요. 마이크 권한을 허용해 주세요."); return false; }
}
function stopRec() { if (!rec) return Promise.resolve(null); const r = rec; rec = null; if (r.mr.state !== "inactive") r.mr.stop(); return r.p; }
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let recog = null, recogOn = false;
function startRecog(onText) {
  if (!SR) { toast("이 기기에서는 음성 인식을 지원하지 않아요. 아래 칸에 직접 입력해 주세요."); return false; }
  let fin = "";
  const r = new SR(); r.lang = "en-US"; r.continuous = true; r.interimResults = true;
  r.onresult = e => { let mid = ""; for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript; if (e.results[i].isFinal) fin += t.trim() + " "; else mid += t; } onText(fin + mid); };
  r.onend = () => { if (recogOn && recog === r) { try { r.start(); } catch (e) {} } };
  r.onerror = e => { if (e.error === "not-allowed" || e.error === "service-not-allowed") { recogOn = false; toast("마이크 권한을 허용해 주세요."); onState(); } };
  const onState = () => { const b = document.querySelector('[data-act="rcmic"]'); if (b) { b.classList.toggle("on", recogOn); b.textContent = recogOn ? "■ 멈추기" : "● 말하기 시작"; } };
  hushOthers(); if (synth) synth.cancel();
  recogOn = true; recog = r; try { r.start(); } catch (e) {}
  return true;
}
function stopRecog() { recogOn = false; if (recog) { try { recog.stop(); } catch (e) {} } recog = null; }
function stopAll() { stopSpeak(); stopRec(); stopRecog(); if (myAudio) myAudio.pause(); autoRun++; listenRun++; }

/* ---------- 채점 도구 ---------- */
const toks = s => s.toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9'\s-]/g, " ").replace(/-/g, " ").split(/\s+/).filter(Boolean);
const eqW = (x, y) => x === y || (x.length > 4 && y.length > 4 && x.slice(0, 5) === y.slice(0, 5) && Math.abs(x.length - y.length) <= 3);
function lcs(a, b) {
  const n = a.length, m = b.length, d = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) d[i][j] = eqW(a[i], b[j]) ? d[i + 1][j + 1] + 1 : Math.max(d[i + 1][j], d[i][j + 1]);
  const hit = new Array(n).fill(false), pos = new Array(n).fill(-1); let i = 0, j = 0;
  while (i < n && j < m) { if (eqW(a[i], b[j])) { hit[i] = true; pos[i] = j; i++; j++; } else if (d[i + 1][j] >= d[i][j + 1]) i++; else j++; }
  return { hit, pos, len: d[0][0] };
}
const root = id => id.length > 5 ? id.slice(0, id.length - 2) : id.replace(/e$/, "");
function usesWord(text, id, surfs) {
  const t = " " + toks(text).join(" ") + " ";
  if (id.includes(" ")) return t.includes(" " + id + " ");
  for (const s of surfs || []) if (t.includes(" " + toks(s).join(" ") + " ")) return true;
  return toks(text).some(w => w.startsWith(root(id)));
}
function skeleton(s) { // Apply: 연결어·고급 어휘·기능어만 남기고 나머지는 ___
  const out = []; let gap = false;
  const con = CONNECTORS.find(c => s.plain.startsWith(c));
  s.toks.forEach((t, ti) => {
    if (t.id) { out.push(t.w); gap = false; return; }
    let txt = t.t;
    if (ti === 0 && con && txt.startsWith(con)) { out.push(con + (txt[con.length] === "," ? "," : "")); txt = txt.slice(con.length + (txt[con.length] === "," ? 1 : 0)); gap = false; }
    txt.split(/(\s+)/).forEach(w => {
      if (!w.trim()) return;
      const core = w.toLowerCase().replace(/[^a-z']/g, ""), punct = (w.match(/[.,;]+$/) || [""])[0];
      if (FUNC.has(core)) { out.push(w.replace(/[.;]+$/, "")); gap = false; }
      else { if (!gap) out.push("___"); gap = true; if (punct === "," ) { out[out.length - 1] += ","; gap = false; } }
    });
  });
  return out.join(" ").replace(/\s+([,.])/g, "$1").replace(/[.]?$/, ".");
}

/* ---------- 화면 이동 (안드로이드 뒤로가기 지원) ---------- */
let route = { v: "home" }, depth = 0;
const visible = () => { const b = BOX(); return b && !b.hidden; };
function nav(r, opt = {}) {
  stopAll(); closeSheet();
  if (r.v === "phrases") { route = r; if (window.labSetView) window.labSetView("phrases"); try { history.pushState({ lab: r }, ""); depth++; } catch (e) {} return; }
  if (route.v === "phrases" && window.labSetView) window.labSetView("lab");
  route = r;
  try { if (opt.replace) history.replaceState({ lab: r }, ""); else { history.pushState({ lab: r }, ""); depth++; } } catch (e) {}
  render(); if (!opt.keepScroll) scrollTop();
}
function back(parent) { if (depth > 0) history.back(); else nav(parent || { v: "home" }, { replace: true }); }
addEventListener("popstate", e => {
  const r = e.state && e.state.lab; if (depth > 0) depth--;
  if (typeof tab !== "undefined" && tab !== "phrases") return;
  stopAll(); closeSheet();
  const nr = r || { v: "home" };
  if (nr.v === "phrases") { route = nr; if (window.labSetView) window.labSetView("phrases"); return; }
  if (route.v === "phrases" && window.labSetView) window.labSetView("lab");
  route = nr; render(); scrollTop();
});
function scrollTop() { const b = BOX(); if (!b) return; const y = b.getBoundingClientRect().top + scrollY - 8; if (scrollY > y) scrollTo({ top: y }); }
const parentOf = r => ({ paras: { v: "home" }, para: r.daily ? { v: "daily" } : { v: "paras", cat: (BY[r.id] || {}).type || "all" }, vocab: { v: "home" }, group: { v: "vocab" }, quiz: r.gid ? { v: "group", gid: r.gid } : { v: "vocab" }, daily: { v: "home" }, review: { v: "home" }, progress: { v: "home" } }[r.v] || { v: "home" });

/* ---------- 공통 조각 ---------- */
function top(crumb) { return `<div class="lb-top"><button type="button" class="lb-back" data-act="back" aria-label="뒤로">←</button><span class="lb-crumb">${crumb}</span></div>`; }
function sentHTML(s, opt = {}) {
  return s.toks.map(t => t.id ? `<b class="lv${opt.focus && opt.focus === t.id ? " focus" : ""}" data-act="word" data-w="${esc(t.id)}">${esc(t.w)}</b>` : esc(t.t)).join("");
}
function exHTML(en) { return esc(en).replace(/\[([^\]]+)\]/g, '<b class="lv">$1</b>'); }
const roleTag = (role, i) => `<span class="lb-role">${esc(role)}<small>${esc((P.roleKo || {})[role] || "")}</small></span>`;
let toastT = 0;
function toast(msg) {
  let t = document.getElementById("lbToast"); if (!t) { t = document.createElement("div"); t.id = "lbToast"; t.className = "lb-toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
  t.textContent = msg; t.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("on"), 2600);
}
const pref = (k, d) => lsGet("dbs_lab_" + k) ?? d;
const setPref = (k, v) => lsSet("dbs_lab_" + k, v);
const RATES = ["0.75", "1.0", "1.25"], REPS = ["1", "2", "3", "∞"];

/* ---------- 렌더 ---------- */
function render() {
  const box = BOX(); if (!box) return;
  if (!P) { box.innerHTML = '<p class="lb-muted">불러오는 중…</p>'; loadData().then(render).catch(() => { box.innerHTML = '<p class="warn">Language Lab 콘텐츠를 불러오지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요.</p>'; }); return; }
  const v = route.v;
  const html = v === "paras" ? vParas() : v === "para" ? vPara() : v === "vocab" ? vVocab() : v === "group" ? vGroup() : v === "quiz" ? vQuiz() : v === "daily" ? vDaily() : v === "review" ? vReview() : v === "progress" ? vProgress() : vHome();
  box.innerHTML = html;
  if (v === "para") afterPara();
  if (v === "quiz") afterQuiz();
}

/* 홈 */
function vHome() {
  const d = curDay(), pid = DAYS[Math.min(d, 60) - 1], it = BY[pid];
  const doneN = Object.keys(st.daily).length, memN = P.items.filter(x => isMem(x.id)).length;
  const cnt = t => { const a = items(t); return `<span class="lb-mini"><b>${{ intro: "Intro", body: "Body", conclusion: "Concl." }[t]}</b><span>${a.filter(x => isMem(x.id)).length}/${a.length}</span></span>`; };
  const due = dueParas().length, wr = wrongWords().length, fav = favWords().length;
  const pv = gid => { const g = V.groups.find(x => x.id === gid); return `<span class="lb-pv"><b>${esc(g.base)}</b> → ${g.words.slice(0, 3).map(w => w[0].toUpperCase() + w.slice(1)).join(" · ")}</span>`; };
  return `
  <div class="lb-hero"><h1 class="lb-title">Language Lab</h1><p class="lb-sub">Master the Language of Persuasion.</p>
    <div class="lb-flow" aria-label="학습 흐름"><b>Language Lab</b><span aria-hidden="true">→</span><button type="button" data-act="tab" data-tab="speech">Practice</button><span aria-hidden="true">→</span><button type="button" data-act="tab" data-tab="battle">Battle</button></div></div>
  <button type="button" class="lb-dcard" data-act="go" data-v="daily">
    <span class="lb-dhead"><span>DAILY TRAINING</span><span>${d > 60 ? "COMPLETE" : "DAY " + pad(d) + " / 60"}</span></span>
    <span class="lb-dtitle">${d > 60 ? "60일 과정을 모두 마쳤어요" : `#${pad(it.n)} ${esc(it.topic)}`}</span>
    <span class="lb-dsub">${d > 60 ? "Review에서 복습을 이어 가세요" : `${esc(it.topicKo)} · ${TYPE_LABEL[it.type]} · Set ${Math.ceil(d / 5)}`}</span>
    <span class="lb-meter"><i style="width:${(doneN / 60 * 100).toFixed(1)}%"></i></span>
    <span class="lb-dfoot"><span>진행률 ${Math.round(doneN / 60 * 100)}% · 연속 ${streak()}일</span><span class="lb-go">${d > 60 ? "커리큘럼 보기" : "오늘의 학습"} →</span></span>
  </button>
  <div class="lb-grid">
    <button type="button" class="lb-card" data-act="go" data-v="paras"><span class="lb-ct">Paragraph Mastery</span><span class="lb-cd">문단 통암기 · 논리 구조 훈련</span><span class="lb-minis">${cnt("intro")}${cnt("body")}${cnt("conclusion")}</span></button>
    <button type="button" class="lb-card" data-act="go" data-v="vocab"><span class="lb-ct">Vocabulary Upgrade</span><span class="lb-cd">기본 어휘에서 정교한 고급 어휘로</span><span class="lb-pvs">${pv("improve")}${pv("reduce")}${pv("harm")}</span></button>
    <button type="button" class="lb-card" data-act="go" data-v="review"><span class="lb-ct">Review</span><span class="lb-cd">복습이 필요한 문단과 어휘</span><span class="lb-stats"><span><b>${due}</b>문단</span><span><b>${wr}</b>오답 어휘</span><span><b>${fav}</b>즐겨찾기</span></span></button>
    <button type="button" class="lb-card" data-act="go" data-v="progress"><span class="lb-ct">My Progress</span><span class="lb-cd">학습 기록과 진행률</span><span class="lb-stats"><span><b>${memN}</b>/60 암기</span><span><b>${learnedWords().size}</b>어휘</span><span><b>${streak()}</b>일 연속</span></span></button>
  </div>
  <button type="button" class="lb-card lb-wide" data-act="phrases"><span class="lb-ct">Debate Phrases <small>토론 핵심 문구</small></span><span class="lb-cd">시작·구조 안내·반박·마무리 등 30문장 쉐도잉 (기존 표현 학습)</span></button>
  <p class="lb-soon"><span>Coming soon</span>${MODULES.map(m => `<span title="${esc(m[1])}">${esc(m[0])}</span>`).join("")}</p>`;
}

/* 문단 목록 */
function vParas() {
  const cat = route.cat || "all", list = items(cat);
  const seg = ["all", "intro", "body", "conclusion"].map(c => `<button type="button" data-act="cat" data-cat="${c}" aria-pressed="${c === cat}">${c === "all" ? "All" : TYPE_LABEL[c]} <small>${items(c).length}</small></button>`).join("");
  const rows = list.map(it => { const sc = bestScore(it.id), o = st.p[it.id];
    return `<button type="button" class="lb-row" data-act="para" data-id="${it.id}"><span class="lb-num">${pad(it.n)}</span><span class="lb-rt"><b>${esc(it.topic)}</b><small>${esc(it.topicKo)} · ${TYPE_LABEL[it.type]}</small></span><span class="lb-st">${o && o.low ? '<em class="lb-due">복습</em>' : ""}${sc != null ? `<span>${sc}%</span>` : ""}${isMem(it.id) ? '<i class="lb-ok" title="암기 완료">✓</i>' : ""}</span></button>`; }).join("");
  const desc = { all: "본론은 PEEL, 서론은 Background·Issue·Position, 결론은 Summary·Significance·Final Position 구조예요.", intro: "Background → Issue → Position: 배경을 깔고, 쟁점을 짚고, 입장을 밝혀요.", body: "Point → Explanation → Example → Link: 주장, 이유, 사례, 미니 결론.", conclusion: "Summary → Significance → Final Position: 요약하고, 의의를 강조하고, 입장을 굳혀요." }[cat];
  return `${top("Paragraph Mastery")}<h2 class="lb-h2">Paragraph Mastery</h2><p class="lb-muted">${desc}</p><div class="lb-seg" role="group" aria-label="카테고리">${seg}</div><div class="lb-rows">${rows}</div>`;
}

/* 문단 학습 */
let ps = {}; // 문단 화면 임시 상태
function vPara() {
  const it = BY[route.id]; if (!it) { route = { v: "paras" }; return vParas(); }
  const mode = route.mode || "read", idx = P.items.indexOf(it);
  const prev = P.items[idx - 1], next = P.items[idx + 1];
  const tabs = MODES.map(([k, l]) => `<button type="button" role="tab" data-act="mode" data-mode="${k}" aria-selected="${k === mode}">${l}${(k === "blank" ? ["blank1", "blank2", "blank3"] : [k]).some(x => pm(it.id)[x] != null) ? '<i aria-label="완료"></i>' : ""}</button>`).join("");
  const dailyBar = route.daily ? `<div class="lb-dailybar"><span>DAY ${pad(route.daily)} · 추천 순서 Read → Listen → Shadowing → Blanks → Reconstruct → Recite</span>${st.daily[route.daily] ? '<b>완료한 날이에요 ✓</b>' : `<button type="button" class="lb-btn primary" data-act="daydone">오늘 학습 완료</button>`}</div>` : "";
  return `${top(`Paragraph Mastery · ${TYPE_LABEL[it.type]}`)}
  <div class="lb-phead"><span class="lb-pnum">#${pad(it.n)}</span><div><h2 class="lb-h2">${esc(it.topic)}</h2><p class="lb-muted">${esc(it.topicKo)} · ${TYPE_LABEL[it.type]} (${TYPE_KO[it.type]}) · ${P.roles[it.type].join(" → ")}</p></div></div>
  <div class="lb-modes" role="tablist" aria-label="학습 모드">${tabs}</div>
  <div id="lbMode" class="lb-mode">${modeHTML(it, mode)}</div>
  ${dailyBar}
  <div class="lb-pfoot">
    <button type="button" class="lb-btn" data-act="para" data-id="${prev ? prev.id : ""}" ${prev ? "" : "disabled"}>← ${prev ? "#" + pad(prev.n) : ""}</button>
    <button type="button" class="lb-btn lb-mem" data-act="mem" aria-pressed="${isMem(it.id)}">${isMem(it.id) ? "✓ 암기 완료" : "암기 완료로 표시"}</button>
    <button type="button" class="lb-btn" data-act="para" data-id="${next ? next.id : ""}" ${next ? "" : "disabled"}>${next ? "#" + pad(next.n) : ""} →</button>
  </div>`;
}
function modeHTML(it, mode) {
  switch (mode) {
    case "listen": return mListen(it);
    case "shadow": return mShadow(it);
    case "blank": return mBlank(it);
    case "recon": return mRecon(it);
    case "recite": return mRecite(it);
    case "apply": return mApply(it);
    default: return mRead(it);
  }
}
function afterPara() {
  const it = BY[route.id], mode = route.mode || "read";
  const tb = document.querySelector(".lb-modes [aria-selected=\"true\"]"), bar = tb && tb.parentElement;
  if (bar) bar.scrollLeft = Math.max(0, tb.offsetLeft - (bar.clientWidth - tb.offsetWidth) / 2);
  if (mode === "read") markMode(it.id, "read");
  if (mode === "apply") applyLive();
}

/* Read */
function mRead(it) {
  const ko = pref("ko", "1") === "1", role = pref("role", "1") === "1";
  const sents = it.sents.map((s, i) => `<div class="lb-s">${role ? roleTag(s.role, i) : ""}<p class="lb-en" lang="en">${sentHTML(s)}</p>${ko ? `<p class="lb-ko">${esc(s.ko)}</p>` : ""}</div>`).join("");
  const vrows = it.vocab.map(id => { const w = word(id), gs = GOF[id] || [];
    return `<button type="button" class="lb-vrow" data-act="word" data-w="${esc(id)}"><b lang="en">${esc(id)}</b><span>${esc(w.ko)}</span>${gs.length ? `<em>${gs.map(g => esc(g.base)).join(" · ")} → ${esc(id)}</em>` : ""}</button>`; }).join("");
  return `<div class="lb-tools"><button type="button" class="lb-tg" data-act="pref" data-k="ko" aria-pressed="${ko}">한글</button><button type="button" class="lb-tg" data-act="pref" data-k="role" aria-pressed="${role}">구조</button><button type="button" class="lb-tg" data-act="readall">▶ 전체 듣기</button><span class="lb-hint">고급 어휘를 누르면 뜻·뉘앙스</span></div>
  <div class="lb-para">${sents}</div>
  <h3 class="lb-h3">핵심 고급 어휘 <small>${it.vocab.length}개 · 기본 어휘 → 고급 어휘</small></h3><div class="lb-vlist">${vrows}</div>`;
}

/* Listen */
let listenRun = 0;
function mListen(it) {
  const rate = pref("rate", "1.0"), rep = pref("rep", "1");
  return `<div class="lb-player"><button type="button" class="lb-round primary" data-act="lplay" aria-label="전체 재생">▶</button><button type="button" class="lb-val" data-act="cyc" data-k="rate" aria-label="속도">${rate}×</button><button type="button" class="lb-val" data-act="cyc" data-k="rep" aria-label="반복">반복 ${rep}</button><span class="lb-hint">문장을 누르면 그 문장만 반복해서 들어요</span></div>
  <div class="lb-para">${it.sents.map((s, i) => `<div class="lb-s lb-tap" data-act="lsent" data-i="${i}" tabindex="0" role="button">${roleTag(s.role, i)}<p class="lb-en" lang="en">${sentHTML(s)}</p>${pref("ko", "1") === "1" ? `<p class="lb-ko">${esc(s.ko)}</p>` : ""}</div>`).join("")}</div>`;
}
async function listen(it, from, to) {
  stopSpeak(); const id = ++listenRun; const rate = parseFloat(pref("rate", "1.0")), repS = pref("rep", "1"), reps = repS === "∞" ? 1e9 : parseInt(repS, 10);
  const btn = document.querySelector('[data-act="lplay"]'); if (btn) { btn.textContent = "❚❚"; btn.setAttribute("aria-label", "멈춤"); }
  const els = [...document.querySelectorAll("#lbMode .lb-s")];
  outer: for (let r = 0; r < reps; r++) for (let i = from; i <= to; i++) {
    if (id !== listenRun) break outer;
    els.forEach((e, j) => e.classList.toggle("now", j === i));
    await speak(it.sents[i].plain, rate);
    if (id !== listenRun) break outer;
    await new Promise(r2 => setTimeout(r2, 250));
  }
  if (id !== listenRun) return;
  markMode(it.id, "listen");
  els.forEach(e => e.classList.remove("now"));
  if (btn && btn.isConnected) { btn.textContent = "▶"; btn.setAttribute("aria-label", "전체 재생"); }
}

/* Shadowing */
let autoRun = 0;
function mShadow(it) {
  const i = ps.si || 0, s = it.sents[i], recs = ps.recs || {};
  return `<div class="lb-shadow">
    <div class="lb-scount"><span>문장 ${i + 1} / ${it.sents.length}</span>${roleTag(s.role, i)}</div>
    <p class="lb-en lb-big" lang="en">${sentHTML(s)}</p><p class="lb-ko">${esc(s.ko)}</p>
    <div class="lb-sctl">
      <button type="button" class="lb-round" data-act="snav" data-d="-1" aria-label="이전 문장" ${i ? "" : "disabled"}>⏮</button>
      <button type="button" class="lb-pill" data-act="sorig">▶ 원본</button>
      <button type="button" class="lb-round lb-rec" data-act="srec" aria-label="녹음">●</button>
      <button type="button" class="lb-pill" data-act="smine" ${recs[i] ? "" : "disabled"}>▶ 내 녹음</button>
      <button type="button" class="lb-pill" data-act="scomp" ${recs[i] ? "" : "disabled"}>비교 듣기</button>
      <button type="button" class="lb-round" data-act="snav" data-d="1" aria-label="다음 문장" ${i < it.sents.length - 1 ? "" : "disabled"}>⏭</button>
    </div>
    <p class="lb-hint lb-c">원본을 듣고 ● 녹음으로 따라 말한 뒤, 비교 듣기로 원본 → 내 목소리를 이어서 들어 보세요.</p>
    <div class="lb-tools lb-c"><button type="button" class="lb-tg" data-act="sauto">자동 쉐도잉 · 듣고 바로 따라 말하기</button><button type="button" class="lb-val" data-act="cyc" data-k="rate">${pref("rate", "1.0")}×</button></div>
    <ol class="lb-slist">${it.sents.map((x, j) => `<li class="${j === i ? "now" : ""}" data-act="sgo" data-i="${j}">${recs[j] ? '<i class="lb-ok">●</i>' : ""}<span lang="en">${esc(x.plain)}</span></li>`).join("")}</ol>
  </div>`;
}
function rerenderMode() { const it = BY[route.id], el = document.getElementById("lbMode"); if (el) el.innerHTML = modeHTML(it, route.mode || "read"); if ((route.mode || "read") === "apply") applyLive(); }
async function shadowRecord(it, i, auto) {
  const btn = document.querySelector('[data-act="srec"]');
  if (rec && !auto) { const url = await stopRec(); if (url) { (ps.recs ||= {})[i] = url; markMode(it.id, "shadow"); } rerenderMode(); return; }
  stopSpeak(); if (!(await startRec())) return false;
  if (btn) { btn.classList.add("on"); btn.textContent = "■"; btn.setAttribute("aria-label", "녹음 멈추기"); }
  return true;
}
async function shadowAuto(it) {
  const id = ++autoRun; const rate = parseFloat(pref("rate", "1.0"));
  for (let i = ps.si || 0; i < it.sents.length; i++) {
    if (id !== autoRun) return;
    ps.si = i; rerenderMode(); const b = document.querySelector('[data-act="sauto"]'); if (b) { b.textContent = "■ 자동 쉐도잉 멈추기"; b.setAttribute("aria-pressed", "true"); }
    await speak(it.sents[i].plain, rate); if (id !== autoRun) return;
    if (!(await shadowRecord(it, i, true))) return;
    const words = it.sents[i].plain.split(/\s+/).length;
    await new Promise(r => setTimeout(r, Math.max(2500, words * 520 / rate + 1200)));
    const url = await stopRec(); if (url) (ps.recs ||= {})[i] = url;
    if (id !== autoRun) return;
  }
  autoRun++; markMode(it.id, "shadow"); rerenderMode(); toast("자동 쉐도잉을 마쳤어요. 문장별로 비교 듣기를 해 보세요.");
}

/* Fill in the Blanks */
function blankSegs(s, level) { // → [{t}|{ans,id}]
  const out = [];
  s.toks.forEach((t, ti) => {
    if (t.id) { out.push({ ans: t.w, id: t.id }); return; }
    let txt = t.t;
    if (level === 3 && ti === 0) { const c = CONNECTORS.find(c => txt.startsWith(c)); if (c) { out.push({ ans: c }); txt = txt.slice(c.length); } }
    if (txt) out.push({ t: txt });
  });
  return out;
}
function mBlank(it) {
  const lv = ps.lv || 1, res = ps.bres;
  const seg = [1, 2, 3].map(l => `<button type="button" data-act="blv" data-l="${l}" aria-pressed="${l === lv}">Level ${l}</button>`).join("");
  const desc = { 1: "첫 글자 힌트가 있어요.", 2: "고급 어휘 전체가 빈칸이에요.", 3: "고급 어휘와 연결어(For instance, Therefore …)까지 빈칸이에요." }[lv];
  let k = 0;
  const body = it.sents.map((s, si) => `<div class="lb-s">${roleTag(s.role, si)}<p class="lb-en lb-blank" lang="en">${blankSegs(s, lv).map(x => {
    if (x.t != null) return esc(x.t);
    const n = k++, r = res && res[n], w = Math.max(4, x.ans.length + 1);
    const ph = lv === 1 ? x.ans[0] + "…" : "";
    return `<span class="lb-bw"><input class="lb-in${r ? (r.ok ? " ok" : " no") : ""}" data-k="${n}" style="width:${w + 1}ch" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="빈칸 ${n + 1}" placeholder="${esc(ph)}" value="${esc(r ? r.val : (ps.bval || {})[n] || "")}" ${res ? "readonly" : ""}>${r && !r.ok ? `<small class="lb-ans">${esc(x.ans)}</small>` : ""}</span>`;
  }).join("")}</p>${pref("ko", "1") === "1" ? `<p class="lb-ko">${esc(s.ko)}</p>` : ""}</div>`).join("");
  const score = res ? Math.round(res.filter(r => r.ok).length / res.length * 100) : null;
  return `<div class="lb-seg" role="group" aria-label="난이도">${seg}</div><p class="lb-hint">${desc}</p><div class="lb-para">${body}</div>
  <div class="lb-actions">${res ? `<span class="lb-score">${score}%<small>${res.filter(r => r.ok).length}/${res.length} 정답</small></span><button type="button" class="lb-btn" data-act="bretry">다시 풀기</button>` : `<button type="button" class="lb-btn" data-act="pref" data-k="ko" aria-pressed="${pref("ko", "1") === "1"}">한글</button><button type="button" class="lb-btn primary" data-act="bcheck">정답 확인</button>`}</div>`;
}
function blankCheck(it) {
  const lv = ps.lv || 1, ans = []; it.sents.forEach(s => blankSegs(s, lv).forEach(x => { if (x.ans) ans.push(x); }));
  const nrm = s => s.toLowerCase().replace(/[^a-z-]/g, "");
  const vals = [...document.querySelectorAll("#lbMode .lb-in")].map(i => i.value);
  ps.bres = ans.map((x, n) => ({ val: vals[n] || "", ok: nrm(vals[n] || "") === nrm(x.ans), id: x.id }));
  const score = Math.round(ps.bres.filter(r => r.ok).length / ps.bres.length * 100);
  markMode(it.id, "blank" + lv, score);
  ps.bres.forEach(r => { if (r.id) bumpW(r.id, o => { if (r.ok) o.right = (o.right || 0) + 1; else o.wrong = (o.wrong || 0) + 1; o.seen = 1; }); });
  reviewResult(it.id, score);
  rerenderMode();
}

/* Reconstruct */
function mRecon(it) {
  if (!ps.order) { let o; do { o = shuffle(it.sents.map((_, i) => i)); } while (o.every((x, i) => x === i) && it.sents.length > 1); ps.order = o; ps.pick = []; ps.rres = null; }
  const pool = ps.order.filter(i => !ps.pick.includes(i)), res = ps.rres;
  const card = (i, where, pos) => { const s = it.sents[i], ok = res && res[pos];
    return `<button type="button" class="lb-rcard${res ? (ok ? " ok" : " no") : ""}" data-act="${where}" data-i="${i}" ${res ? "disabled" : ""}>${where === "rout" || res ? `<span class="lb-rpos">${pos + 1}</span>` : ""}${res ? `<span class="lb-role">${esc(s.role)}<small>${esc(P.roleKo[s.role])}</small></span>` : ""}<span lang="en">${esc(s.plain)}</span></button>`; };
  const score = res ? Math.round(res.filter(Boolean).length / res.length * 100) : null;
  return `<p class="lb-hint">섞인 문장을 논리 순서대로 눌러 쌓으세요. ${it.type === "body" ? "Point → Explanation → Example → Link" : P.roles[it.type].join(" → ")}</p>
  <div class="lb-rans" aria-label="내가 고른 순서">${ps.pick.map((i, p) => card(i, "rout", p)).join("") || '<p class="lb-empty">여기에 순서대로 쌓여요</p>'}</div>
  ${pool.length ? `<div class="lb-rpool" aria-label="남은 문장">${pool.map(i => card(i, "rin", 0)).join("")}</div>` : ""}
  <div class="lb-actions">${res ? `<span class="lb-score">${score}%<small>${score === 100 ? "논리 순서 완벽!" : "틀린 자리를 확인해 보세요"}</small></span><button type="button" class="lb-btn" data-act="rreset">다시 섞기</button>` : `<button type="button" class="lb-btn" data-act="rclear" ${ps.pick.length ? "" : "disabled"}>처음부터</button><button type="button" class="lb-btn primary" data-act="rcheck" ${pool.length ? "disabled" : ""}>순서 확인</button>`}</div>
  ${res && it.type === "body" ? `<div class="lb-note"><b>PEEL</b> 중심 주장(Point)을 먼저 말하고, 왜 그런지(Explanation) 인과를 밝힌 뒤, For instance로 사례(Example)를 들고, Therefore·Consequently로 주장에 다시 연결(Link)해요.</div>` : ""}`;
}

/* Recite */
function mRecite(it) {
  const hint = ps.hint || "none", res = ps.cres;
  const seg = [["none", "힌트 없음"], ["start", "첫 단어"], ["vocab", "어휘"]].map(([k, l]) => `<button type="button" data-act="rchint" data-h="${k}" aria-pressed="${k === hint}">${l}</button>`).join("");
  const hints = it.sents.map((s, i) => `<li>${roleTag(s.role, i)}${hint === "start" ? `<span lang="en">${esc(s.plain.split(/\s+/).slice(0, 3).join(" "))} …</span>` : hint === "vocab" ? `<span lang="en">${s.toks.filter(t => t.id).map(t => esc(t.w)).join(" · ") || "—"}</span>` : ""}</li>`).join("");
  return `<p class="lb-hint">영어 문단을 보지 않고 외운 대로 말해 보세요. 인식된 문장은 아래 칸에 적히고, 직접 고쳐 쓸 수도 있어요.</p>
  <div class="lb-seg" role="group" aria-label="힌트">${seg}</div><ol class="lb-hints">${hints}</ol>
  <div class="lb-reccall"><button type="button" class="lb-pill lb-mic${recogOn ? " on" : ""}" data-act="rcmic">${recogOn ? "■ 멈추기" : "● 말하기 시작"}</button>${SR ? "" : '<span class="lb-hint">이 기기는 음성 인식을 지원하지 않아요. 직접 입력해 주세요.</span>'}</div>
  <textarea id="lbRecite" class="lb-ta" rows="5" lang="en" placeholder="Speak or type the paragraph from memory…" autocapitalize="off" spellcheck="false">${esc(ps.ctext || "")}</textarea>
  <div class="lb-actions"><button type="button" class="lb-btn" data-act="rcclear">지우기</button><button type="button" class="lb-btn primary" data-act="rccheck">채점하기</button></div>
  ${res ? reciteResult(it, res) : ""}`;
}
function reciteScore(it, text) {
  const T = toks(text), O = toks(it.sents.map(s => s.plain).join(" "));
  const all = lcs(O, T), recall = O.length ? all.len / O.length : 0;
  const vocab = it.vocab.map(id => ({ id, ok: usesWord(text, id, it.surf[id]) }));
  const vr = vocab.filter(v => v.ok).length / Math.max(1, vocab.length);
  const sents = it.sents.map(s => { const st2 = toks(s.plain), r = lcs(st2, T); const pos = r.pos.filter(p => p >= 0); return { rec: st2.length ? r.len / st2.length : 0, hit: r.hit, words: s.plain.split(/\s+/), pos: pos.length ? pos[Math.floor(pos.length / 2)] : -1 }; });
  const placed = sents.map((s, i) => ({ i, p: s.pos, ok: s.rec >= 0.3 })).filter(x => x.ok);
  let inOrder = 0; for (let k = 1; k < placed.length; k++) if (placed[k].p > placed[k - 1].p) inOrder++;
  const order = placed.length > 1 ? inOrder / (placed.length - 1) : placed.length ? 1 : 0;
  const total = Math.round((0.5 * recall + 0.3 * vr + 0.2 * order) * 100);
  return { recall: Math.round(recall * 100), vocab, vr: Math.round(vr * 100), sents, order: Math.round(order * 100), total };
}
function reciteResult(it, r) {
  const missing = r.sents.map((s, i) => ({ s, i })).filter(x => x.s.rec < 0.85);
  const miss = missing.map(({ s, i }) => {
    const ws = it.sents[i].plain.split(/\s+/); let k = 0;
    const html = ws.map(w => { const nt = toks(w); const hit = nt.map(() => s.hit[k++]).every(Boolean); return hit ? esc(w) : `<mark>${esc(w)}</mark>`; }).join(" ");
    return `<li>${roleTag(it.sents[i].role, i)}<span lang="en">${html}</span><small>${Math.round(s.rec * 100)}% 재현</small></li>`;
  }).join("");
  return `<div class="lb-result">
    <div class="lb-big-score"><b>${r.total}%</b><span>전체 암기 완성도</span></div>
    <div class="lb-kpis"><span><b>${r.recall}%</b>원문 재현율</span><span><b>${r.vocab.filter(v => v.ok).length}/${r.vocab.length}</b>핵심 어휘</span><span><b>${r.order === 100 ? "정확" : r.order + "%"}</b>문장 순서</span></div>
    <h3 class="lb-h3">핵심 고급 어휘 사용</h3><div class="lb-chips">${r.vocab.map(v => `<button type="button" class="lb-chip${v.ok ? " ok" : " no"}" data-act="word" data-w="${esc(v.id)}">${v.ok ? "✓" : "✗"} ${esc(v.id)}</button>`).join("")}</div>
    ${miss ? `<h3 class="lb-h3">누락되거나 다르게 말한 표현 <small>노란 부분</small></h3><ul class="lb-miss">${miss}</ul>` : '<p class="lb-good">모든 문장을 거의 그대로 재현했어요.</p>'}
    ${r.order < 100 ? '<p class="lb-hint">문장 순서가 원문과 다른 부분이 있어요. 문단 구조(역할 순서)를 다시 떠올려 보세요.</p>' : ""}
    <p class="lb-fine">음성 인식 결과는 참고용이에요. 인식되지 않은 단어가 곧 발음이 틀렸다는 뜻은 아니에요.</p>
    ${r.total >= 85 && !isMem(it.id) ? `<button type="button" class="lb-btn primary" data-act="mem">암기 완료로 표시</button>` : ""}
  </div>`;
}

/* Apply */
function applyTopic(it) {
  const T = typeof TOPICS !== "undefined" ? TOPICS : [];
  if (!T.length) return ["", "This House would ban smartphones in schools.", "본 의회는 학교 내 스마트폰 사용을 금지할 것이다."];
  const seed = ps.aseed || 0; const t = T[(it.n * 7 + seed * 3) % T.length];
  return [t[0], t[2], t[3]];
}
function mApply(it) {
  const [, en, ko] = applyTopic(it), d = JSON.parse(lsGet("dbs_lab_apply_" + it.id) || "{}");
  return `<div class="lb-motion"><small>NEW MOTION</small><b lang="en">${esc(en)}</b><span>${esc(ko)}</span><button type="button" class="lb-val" data-act="anew">다른 주제</button></div>
  <p class="lb-hint">#${pad(it.n)} 문단의 논리 구조와 고급 어휘를 그대로 활용해, 새 논제에 대한 ${TYPE_KO[it.type]} 발언을 써 보세요. 회색 틀은 원문 문장의 뼈대예요.</p>
  <div class="lb-chips" id="lbAvocab">${it.vocab.map(id => `<span class="lb-chip" data-w="${esc(id)}">${esc(id)}</span>`).join("")}</div>
  ${it.sents.map((s, i) => `<div class="lb-aitem">${roleTag(s.role, i)}<p class="lb-frame" lang="en">${esc(skeleton(s))}</p><textarea class="lb-ta" data-i="${i}" rows="2" lang="en" placeholder="${esc(s.role)} — write your sentence" autocapitalize="sentences">${esc(d[i] || "")}</textarea></div>`).join("")}
  <div class="lb-actions"><button type="button" class="lb-btn" data-act="aspeak">▶ 내 발언 듣기</button><button type="button" class="lb-btn primary" data-act="acheck">점검하기</button></div>
  <div id="lbAres">${ps.ares || ""}</div>
  <p class="lb-next">다음 단계 → <button type="button" data-act="tab" data-tab="speech">Practice: 말하기</button> · <button type="button" data-act="tab" data-tab="battle">Battle</button></p>`;
}
function applyTexts() { return [...document.querySelectorAll("#lbMode .lb-aitem textarea")].map(t => t.value); }
function applyLive() {
  const it = BY[route.id], txt = applyTexts().join(" ");
  document.querySelectorAll("#lbAvocab .lb-chip").forEach(c => c.classList.toggle("ok", usesWord(txt, c.dataset.w, it.surf[c.dataset.w])));
}
function applyCheck(it) {
  const ts = applyTexts(), all = ts.join(" ");
  const used = it.vocab.filter(id => usesWord(all, id, it.surf[id]));
  const filled = ts.filter(t => t.trim().split(/\s+/).length >= 4).length;
  const words = all.trim() ? all.trim().split(/\s+/).length : 0;
  const tips = [];
  it.sents.forEach((s, i) => { const con = CONNECTORS.find(c => s.plain.startsWith(c)); if (con && !new RegExp("^\\s*" + con.split(" ")[0], "i").test(ts[i] || "")) tips.push(`${s.role} 문장을 <b>${esc(con)}</b>(으)로 시작해 보세요.`); });
  if (used.length < Math.min(3, it.vocab.length)) tips.push(`고급 어휘를 ${Math.min(3, it.vocab.length)}개 이상 써 보세요.`);
  if (filled < it.sents.length) tips.push(`비어 있거나 너무 짧은 역할 문장이 ${it.sents.length - filled}개 있어요.`);
  if (words && (words < 25 || words > 60)) tips.push(`지금 ${words}단어예요. 30~45단어가 외우고 말하기 좋은 길이예요.`);
  const ok = !tips.length;
  ps.ares = `<div class="lb-result"><div class="lb-kpis"><span><b>${used.length}/${it.vocab.length}</b>고급 어휘</span><span><b>${filled}/${it.sents.length}</b>역할 문장</span><span><b>${words}</b>단어</span></div>${ok ? '<p class="lb-good">구조와 어휘를 잘 적용했어요. 이제 소리 내어 말해 보세요.</p>' : `<ul class="lb-tips">${tips.map(t => `<li>${t}</li>`).join("")}</ul>`}<p class="lb-fine">문법·내용 평가는 하지 않고 구조와 어휘 사용만 점검해요.</p></div>`;
  document.getElementById("lbAres").innerHTML = ps.ares;
  if (used.length >= Math.min(3, it.vocab.length) && filled === it.sents.length) markMode(it.id, "apply");
}

/* ---------- Vocabulary Upgrade ---------- */
function vVocab() {
  const L = learnedWords();
  const cards = V.groups.map(g => `<button type="button" class="lb-gcard" data-act="group" data-g="${g.id}"><span class="lb-gbase">${esc(g.base)}</span><span class="lb-gko">${esc(g.ko)}</span><span class="lb-gw" lang="en">${g.words.map(w => esc(w)).join(" · ")}</span><span class="lb-gprog">${g.words.filter(w => L.has(w)).length}/${g.words.length}</span></button>`).join("");
  const wr = wrongWords().length, fav = favWords().length;
  return `${top("Vocabulary Upgrade")}<h2 class="lb-h2">Vocabulary Upgrade</h2><p class="lb-muted">같은 '줄이다'라도 위험은 mitigate, 고통은 alleviate, 나쁜 현상은 curb. 뜻이 아니라 문맥으로 고르는 연습을 해요.</p>
  <div class="lb-qrow"><button type="button" class="lb-btn" data-act="quizpick" data-src="all">전체 퀴즈</button><button type="button" class="lb-btn" data-act="quizpick" data-src="wrong" ${wr ? "" : "disabled"}>오답 복습 ${wr}</button><button type="button" class="lb-btn" data-act="quizpick" data-src="fav" ${fav ? "" : "disabled"}>즐겨찾기 ${fav}</button></div>
  <div class="lb-ggrid">${cards}</div>`;
}
function vGroup() {
  if (route.gid === "__") { const src = route.src || "all", L = src === "all" ? "전체 어휘" : src === "wrong" ? "오답 복습" : "즐겨찾기";
    return `${top("Vocabulary Upgrade")}<h2 class="lb-h2">${L} 퀴즈</h2><p class="lb-muted">${quizPool(src).length}개 어휘에서 출제해요.</p>${quizMenu(src)}`; }
  const g = V.groups.find(x => x.id === route.gid); if (!g) { route = { v: "vocab" }; return vVocab(); }
  const sub = route.sub || "explore";
  const seg = [["explore", "탐색"], ["compare", "뉘앙스 비교"], ["quiz", "퀴즈"]].map(([k, l]) => `<button type="button" data-act="gsub" data-s="${k}" aria-pressed="${k === sub}">${l}</button>`).join("");
  let body = "";
  if (sub === "explore") body = g.words.map(id => wordCard(id, g)).join("");
  else if (sub === "compare") body = `<div class="lb-cmp">${g.words.map(id => { const w = word(id); return `<div class="lb-cmprow"><button type="button" class="lb-cw" data-act="word" data-w="${esc(id)}" lang="en">${esc(id)}</button><span class="lb-cko">${esc(w.ko)}</span><p>${esc(w.nu)}</p><span class="lb-ccol" lang="en">${esc((w.col || []).slice(0, 2).join(" · "))}</span></div>`; }).join("")}</div>
    <p class="lb-hint">고르는 기준: 대상이 무엇인지(사람·위험·과정), 정도가 어느 만큼인지(줄이기 vs 없애기), 좋은 쪽인지 나쁜 쪽인지.</p>`;
  else body = quizMenu("g:" + g.id);
  return `${top("Vocabulary Upgrade")}<div class="lb-ghead"><span class="lb-gbase">${esc(g.base)}</span><span class="lb-gko">${esc(g.ko)} → ${g.words.length}개의 고급 어휘</span></div><div class="lb-seg" role="group">${seg}</div>${body}`;
}
function wordCard(id, g) {
  const w = word(id), o = st.w[id] || {}, ex = exampleFor(id), open = ps.open === id;
  return `<div class="lb-wcard${open ? " open" : ""}">
    <div class="lb-whead"><button type="button" class="lb-wname" data-act="wopen" data-w="${esc(id)}" aria-expanded="${open}"><b lang="en">${esc(id)}</b><span>${esc(w.ko)}</span></button>
      <span class="lb-wbtns"><button type="button" class="lb-ic" data-act="say" data-t="${esc(id)}" aria-label="발음 듣기">🔊</button><button type="button" class="lb-ic${o.fav ? " on" : ""}" data-act="fav" data-w="${esc(id)}" aria-pressed="${!!o.fav}" aria-label="즐겨찾기">${o.fav ? "★" : "☆"}</button><button type="button" class="lb-ic lb-learn${o.learned ? " on" : ""}" data-act="learned" data-w="${esc(id)}" aria-pressed="${!!o.learned}">${o.learned ? "✓ 암기" : "암기"}</button></span></div>
    <p class="lb-wnu">${esc(w.nu)}</p>
    ${open ? `<div class="lb-wmore">
      ${(w.col || []).length ? `<div class="lb-kv"><span>Collocations</span><p lang="en">${w.col.map(esc).join(" · ")}</p></div>` : ""}
      ${ex ? `<div class="lb-kv"><span>Debate</span><p lang="en">${exHTML(ex.en)} <button type="button" class="lb-ic" data-act="say" data-t="${esc(ex.en.replace(/[\[\]]/g, ""))}" aria-label="예문 듣기">🔊</button></p><p class="lb-ko">${esc(ex.ko)}</p></div>` : ""}
      ${ex && ex.basic ? `<div class="lb-kv"><span>Upgrade</span><p lang="en"><s>${esc(ex.basic)}</s></p><p lang="en">${exHTML(ex.en)}</p></div>` : ""}
      ${(WP[id] || []).length ? `<div class="lb-kv"><span>문단</span><p>${WP[id].map(pid => `<button type="button" class="lb-chip" data-act="para" data-id="${pid}">#${pad(BY[pid].n)} ${esc(BY[pid].topicKo)}</button>`).join("")}</p></div>` : ""}
      ${(GOF[id] || []).filter(x => !g || x.id !== g.id).length ? `<div class="lb-kv"><span>다른 그룹</span><p>${GOF[id].filter(x => !g || x.id !== g.id).map(x => `<button type="button" class="lb-chip" data-act="group" data-g="${x.id}">${esc(x.base)}</button>`).join("")}</p></div>` : ""}
    </div>` : ""}
  </div>`;
}
function quizMenu(src) {
  return `<div class="lb-qmenu">${[["ctx", "문맥 선택", "빈칸에 가장 알맞은 어휘 고르기"], ["upg", "문장 업그레이드", "기본 문장을 고급 문장으로 바꾸기"], ["blank", "빈칸 채우기", "첫 글자 힌트로 직접 쓰기"], ["match", "뜻 연결", "영어 단어와 의미 짝짓기"]].map(([t, l, d]) => `<button type="button" class="lb-card" data-act="quiz" data-src="${esc(src)}" data-t="${t}"><span class="lb-ct">${l}</span><span class="lb-cd">${d}</span></button>`).join("")}</div>`;
}

/* 퀴즈 */
let qz = null;
function quizPool(src) {
  let ids;
  if (src === "wrong") ids = wrongWords(); else if (src === "fav") ids = favWords();
  else if (src.startsWith("g:")) ids = (V.groups.find(g => g.id === src.slice(2)) || { words: [] }).words.slice();
  else ids = [...new Set(V.groups.flatMap(g => g.words))];
  return ids;
}
function makeQuiz(src, type) {
  let ids = quizPool(src);
  if (type === "upg") ids = ids.filter(id => word(id).ex);
  if (type !== "match") ids = ids.filter(id => exampleFor(id));
  ids = shuffle(ids);
  if (!ids.length) return null;
  return { src, type, ids: ids.slice(0, Math.min(ids.length, type === "match" ? 15 : 10)), i: 0, right: 0, wrong: [], ans: null, match: null };
}
function startQuiz(src, type) {
  qz = makeQuiz(src, type);
  if (!qz) { toast("이 범위에는 풀 문제가 없어요."); return; }
  nav({ v: "quiz", src, type, gid: src.startsWith("g:") ? src.slice(2) : undefined });
}
function distractors(id, k) {
  const out = shuffle([...new Set((GOF[id] || []).flatMap(g => g.words))].filter(w => w !== id)).slice(0, k);
  if (out.length < k) out.push(...shuffle(Object.keys(V.words).filter(w => w !== id && !out.includes(w) && V.words[w].ex)).slice(0, k - out.length));
  return out;
}
function vQuiz() {
  if (!qz || qz.src !== route.src || qz.type !== route.type) { qz = makeQuiz(route.src, route.type); if (!qz) return `${top("Quiz")}<p class="lb-muted">풀 문제가 없어요.</p>`; }
  const title = { ctx: "문맥 선택", upg: "문장 업그레이드", blank: "빈칸 채우기", match: "뜻 연결" }[qz.type];
  const srcL = qz.src === "all" ? "전체" : qz.src === "wrong" ? "오답 복습" : qz.src === "fav" ? "즐겨찾기" : (V.groups.find(g => "g:" + g.id === qz.src) || {}).base;
  if (qz.done) return `${top("Vocabulary Upgrade")}<h2 class="lb-h2">${title} <small class="lb-muted">${esc(srcL)}</small></h2>${quizEnd()}`;
  if (qz.type === "match") return `${top("Vocabulary Upgrade")}<h2 class="lb-h2">${title} <small class="lb-muted">${esc(srcL)}</small></h2>${matchHTML()}`;
  const id = qz.ids[qz.i], ex = exampleFor(id), w = word(id);
  if (!qz.opts) qz.opts = shuffle([id, ...distractors(id, 3)]);
  const blankEn = esc(ex.en).replace(/\[([^\]]+)\]/, (m, a) => qz.ans ? `<b class="lv">${a}</b>` : `<span class="lb-gap">${qz.type === "blank" ? a[0] + "_".repeat(Math.max(2, a.length - 1)) : "_____"}</span>`);
  let q = "";
  if (qz.type === "upg") q = `<p class="lb-qlab">기본 문장</p><p class="lb-qs lb-basic" lang="en">${esc(ex.basic)}</p><p class="lb-qlab">밑줄 대신 더 정확한 고급 어휘는?</p><p class="lb-qs" lang="en">${blankEn}</p>`;
  else q = `<p class="lb-qs" lang="en">${blankEn}</p>`;
  const ko = `<p class="lb-ko">${esc(ex.ko)}</p>`;
  let answer = "";
  if (qz.type === "blank") answer = qz.ans ? "" : `<div class="lb-qin"><input id="lbQin" class="lb-in" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${esc(ex.en.match(/\[([^\]]+)\]/)[1][0])}…" aria-label="정답 입력"><button type="button" class="lb-btn primary" data-act="qtype">확인</button></div>`;
  else answer = `<div class="lb-opts">${qz.opts.map(o => `<button type="button" class="lb-opt${qz.ans ? (o === id ? " ok" : o === qz.ans ? " no" : "") : ""}" data-act="qpick" data-w="${esc(o)}" ${qz.ans ? "disabled" : ""} lang="en">${esc(o)}</button>`).join("")}</div>`;
  const fb = qz.ans ? `<div class="lb-fb ${qz.ans === id ? "ok" : "no"}"><b>${qz.ans === id ? "정답" : "오답"} · <span lang="en">${esc(id)}</span></b> ${esc(w.ko)}<p>${esc(w.nu)}</p>${qz.ans !== id && V.words[qz.ans] ? `<p><span lang="en">${esc(qz.ans)}</span>: ${esc(word(qz.ans).nu)}</p>` : ""}<button type="button" class="lb-btn primary" data-act="qnext">${qz.i + 1 < qz.ids.length ? "다음 문제" : "결과 보기"}</button></div>` : "";
  return `${top("Vocabulary Upgrade")}<div class="lb-qhead"><h2 class="lb-h2">${title} <small class="lb-muted">${esc(srcL)}</small></h2><span class="lb-mono">${qz.i + 1} / ${qz.ids.length}</span></div><div class="lb-meter thin"><i style="width:${qz.i / qz.ids.length * 100}%"></i></div>
  <div class="lb-q">${q}${ko}${answer}${fb}</div>`;
}
function afterQuiz() { const i = document.getElementById("lbQin"); if (i) { i.focus(); i.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); act("qtype", {}); } }); } }
function quizAnswer(id, ok, given) {
  qz.ans = given; if (ok) qz.right++; else qz.wrong.push(id);
  bumpW(id, o => { o.seen = 1; if (ok) { o.right = (o.right || 0) + 1; if (qz.src === "wrong") o.wrong = 0; } else o.wrong = (o.wrong || 0) + 1; });
}
function matchHTML() {
  if (!qz.match) { const chunk = qz.ids.slice(qz.i, qz.i + 5); qz.match = { words: chunk, kos: shuffle(chunk), sel: null, done: [], bad: null }; }
  const m = qz.match;
  return `<p class="lb-hint">영어 단어를 누른 뒤 알맞은 뜻을 누르세요. (${Math.floor(qz.i / 5) + 1} / ${Math.ceil(qz.ids.length / 5)}세트)</p>
  <div class="lb-match"><div>${m.words.map(w => `<button type="button" class="lb-opt${m.done.includes(w) ? " ok" : m.sel === w ? " sel" : ""}" data-act="mw" data-w="${esc(w)}" ${m.done.includes(w) ? "disabled" : ""} lang="en">${esc(w)}</button>`).join("")}</div>
  <div>${m.kos.map(w => `<button type="button" class="lb-opt lb-mko${m.done.includes(w) ? " ok" : m.bad === w ? " no" : ""}" data-act="mk" data-w="${esc(w)}" ${m.done.includes(w) ? "disabled" : ""}>${esc(word(w).ko)}</button>`).join("")}</div></div>`;
}
function quizEnd() {
  const n = qz.type === "match" ? qz.ids.length : qz.ids.length, sc = Math.round(qz.right / Math.max(1, n) * 100);
  const wr = [...new Set(qz.wrong)];
  return `<div class="lb-result"><div class="lb-big-score"><b>${sc}%</b><span>${qz.right} / ${n} 정답</span></div>
  ${wr.length ? `<h3 class="lb-h3">틀린 어휘 <small>오답 복습에 저장됐어요</small></h3><div class="lb-chips">${wr.map(w => `<button type="button" class="lb-chip no" data-act="word" data-w="${esc(w)}">${esc(w)}</button>`).join("")}</div>` : '<p class="lb-good">모두 맞혔어요.</p>'}
  <div class="lb-actions"><button type="button" class="lb-btn" data-act="qagain">다시 풀기</button>${wrongWords().length ? '<button type="button" class="lb-btn primary" data-act="quizpick" data-src="wrong">오답 복습</button>' : ""}</div></div>`;
}

/* ---------- Daily / Review / Progress ---------- */
function vDaily() {
  const d = curDay();
  const cells = DAYS.map((pid, i) => { const it = BY[pid], done = !!st.daily[i + 1], cur = i + 1 === d;
    return `<button type="button" class="lb-day${done ? " done" : ""}${cur ? " cur" : ""}" data-act="dayopen" data-d="${i + 1}" title="Day ${i + 1} · #${pad(it.n)} ${esc(it.topic)}"><b>${i + 1}</b><span>${it.type === "intro" ? "I" : it.type === "body" ? "B" : "C"}</span></button>`; });
  const rows = []; for (let k = 0; k < 12; k++) rows.push(`<div class="lb-set"><span class="lb-mono">SET ${pad(k + 1)}</span>${cells.slice(k * 5, k * 5 + 5).join("")}</div>`);
  let today_ = "";
  if (d <= 60) {
    const it = BY[DAYS[d - 1]], m = pm(it.id);
    const steps = [["read", "Read", m.read], ["listen", "Listen", m.listen], ["shadow", "Shadowing", m.shadow], ["blank", "Blanks", m.blank1 != null || m.blank2 != null || m.blank3 != null], ["recon", "Reconstruct", m.recon != null], ["recite", "Recite", m.recite != null]];
    today_ = `<div class="lb-today"><span class="lb-mono">TODAY · DAY ${pad(d)} · SET ${Math.ceil(d / 5)}</span><b>#${pad(it.n)} ${esc(it.topic)}</b><small>${esc(it.topicKo)} · ${TYPE_LABEL[it.type]}</small>
      <ol class="lb-steps">${steps.map(([k, l, ok]) => `<li class="${ok ? "ok" : ""}"><button type="button" data-act="dstep" data-mode="${k}">${ok ? "✓ " : ""}${l}</button></li>`).join("")}</ol>
      <button type="button" class="lb-btn primary" data-act="dstep" data-mode="read">오늘의 학습 시작</button></div>`;
  } else today_ = `<div class="lb-today"><b>60일 커리큘럼을 완주했어요!</b><small>Review에서 복습 일정에 맞춰 문단을 다시 암송해 보세요.</small><button type="button" class="lb-btn primary" data-act="go" data-v="review">Review로 가기</button></div>`;
  return `${top("Daily Training")}<h2 class="lb-h2">Daily Training</h2><p class="lb-muted">하루 한 문단, 60일 과정. 5일마다 서론 1 → 본론 3 → 결론 1 순서로 반복해요. 카테고리별 자유 학습은 Paragraph Mastery에서 할 수 있어요.</p>
  ${today_}<div class="lb-days">${rows.join("")}</div><p class="lb-fine">I = Introduction · B = Body · C = Conclusion. 칸을 누르면 그날의 문단을 열어요.</p>`;
}
function vReview() {
  const due = dueParas(), wr = wrongWords(), fav = favWords();
  return `${top("Review")}<h2 class="lb-h2">Review</h2><p class="lb-muted">암기한 문단은 1 · 3 · 7 · 14 · 30일 간격으로 다시 암송하도록 알려 드려요. 점수가 낮았던 문단과 틀린 어휘도 여기 모여요.</p>
  <h3 class="lb-h3">복습이 필요한 문단 <small>${due.length}</small></h3>
  ${due.length ? `<div class="lb-rows">${due.map(it => `<button type="button" class="lb-row" data-act="paramode" data-id="${it.id}" data-mode="recite"><span class="lb-num">${pad(it.n)}</span><span class="lb-rt"><b>${esc(it.topic)}</b><small>${st.p[it.id].low ? "점수가 낮았어요 · 다시 연습" : "복습 시기예요 · Recite로 확인"}</small></span><span class="lb-st">${bestScore(it.id) != null ? bestScore(it.id) + "%" : ""}</span></button>`).join("")}</div>` : '<p class="lb-empty">지금 복습할 문단이 없어요.</p>'}
  <h3 class="lb-h3">복습이 필요한 어휘 <small>${wr.length}</small></h3>
  ${wr.length ? `<div class="lb-chips">${wr.map(w => `<button type="button" class="lb-chip no" data-act="word" data-w="${esc(w)}">${esc(w)}</button>`).join("")}</div>${quizMenu("wrong")}` : '<p class="lb-empty">틀린 어휘가 없어요.</p>'}
  <h3 class="lb-h3">즐겨찾기 어휘 <small>${fav.length}</small></h3>
  ${fav.length ? `<div class="lb-chips">${fav.map(w => `<button type="button" class="lb-chip" data-act="word" data-w="${esc(w)}">★ ${esc(w)}</button>`).join("")}</div>${quizMenu("fav")}` : '<p class="lb-empty">어휘 카드의 ☆를 누르면 여기 모여요.</p>'}`;
}
function vProgress() {
  const d = curDay(), doneN = Object.keys(st.daily).length, memN = P.items.filter(x => isMem(x.id)).length, L = learnedWords().size, total = Object.keys(V.words).length;
  const bar = t => { const a = items(t), m = a.filter(x => isMem(x.id)).length; return `<div class="lb-pbar"><span>${TYPE_LABEL[t]}</span><span class="lb-meter thin"><i style="width:${m / a.length * 100}%"></i></span><b>${m}/${a.length}</b></div>`; };
  const days = []; for (let i = 13; i >= 0; i--) { const x = new Date(Date.now() - i * DAY), k = x.getFullYear() + "-" + pad(x.getMonth() + 1) + "-" + pad(x.getDate()); days.push(`<span class="${st.days[k] ? "on" : ""}" title="${k}">${x.getDate()}</span>`); }
  const todayIt = d <= 60 ? BY[DAYS[d - 1]] : null;
  return `${top("My Progress")}<h2 class="lb-h2">My Progress</h2>
  <div class="lb-tiles">
    <div class="lb-tile wide"><span>오늘의 학습 문단</span><b>${todayIt ? `#${pad(todayIt.n)} ${esc(todayIt.topic)}` : "완주!"}</b><small>${todayIt ? `Day ${d} · ${TYPE_LABEL[todayIt.type]}` : ""}</small></div>
    <div class="lb-tile"><span>전체 진행률</span><b>${Math.round(doneN / 60 * 100)}%</b><small>${doneN} / 60일</small></div>
    <div class="lb-tile"><span>암기 완료 문단</span><b>${memN}</b><small>/ 60</small></div>
    <div class="lb-tile"><span>학습한 고급 어휘</span><b>${L}</b><small>/ ${total}</small></div>
    <div class="lb-tile"><span>연속 학습</span><b>${streak()}일</b><small>오늘 ${st.days[today()] ? "완료" : "아직"}</small></div>
    <div class="lb-tile"><span>복습 필요 문단</span><b>${dueParas().length}</b><small>Review</small></div>
    <div class="lb-tile"><span>복습 필요 어휘</span><b>${wrongWords().length}</b><small>오답</small></div>
  </div>
  <h3 class="lb-h3">카테고리별 암기</h3>${bar("intro")}${bar("body")}${bar("conclusion")}
  <h3 class="lb-h3">최근 14일</h3><div class="lb-cal">${days.join("")}</div>
  <p class="lb-fine">${signedIn() ? "로그인되어 있어 학습 기록이 계정에 저장되고 다른 기기와 동기화돼요." : "학습 기록은 이 기기에 저장돼요. 오른쪽 위에서 로그인하면 계정에 저장되어 다른 기기에서도 이어서 할 수 있어요."}</p>`;
}

/* ---------- 어휘 상세 시트 ---------- */
function openSheet(id) {
  const w = word(id); if (!V.words[id]) return;
  closeSheet(); const o = st.w[id] || {}, ex = exampleFor(id), gs = GOF[id] || [];
  const el = document.createElement("div"); el.className = "lb-sheet"; el.id = "lbSheet"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", id);
  el.innerHTML = `<div class="lb-sbox">
    <div class="lb-shead"><b lang="en">${esc(id)}</b><button type="button" class="lb-ic" data-act="say" data-t="${esc(id)}" aria-label="발음 듣기">🔊</button><span class="lb-sp"></span><button type="button" class="lb-ic${o.fav ? " on" : ""}" data-act="fav" data-w="${esc(id)}" aria-pressed="${!!o.fav}" aria-label="즐겨찾기">${o.fav ? "★" : "☆"}</button><button type="button" class="lb-ic lb-learn${o.learned ? " on" : ""}" data-act="learned" data-w="${esc(id)}" aria-pressed="${!!o.learned}">${o.learned ? "✓ 암기" : "암기"}</button><button type="button" class="lb-ic" data-act="sclose" aria-label="닫기">✕</button></div>
    <p class="lb-sko">${esc(w.ko)}</p><p class="lb-wnu">${esc(w.nu)}</p>
    ${gs.length ? `<div class="lb-kv"><span>Upgrade</span><p>${gs.map(g => `<b>${esc(g.base)}</b> → ${g.words.map(x => x === id ? `<b class="lv">${esc(x)}</b>` : `<button type="button" class="lb-link" data-act="word" data-w="${esc(x)}">${esc(x)}</button>`).join(" · ")}`).join("<br>")}</p></div>` : ""}
    ${(w.col || []).length ? `<div class="lb-kv"><span>Collocations</span><p lang="en">${w.col.map(esc).join(" · ")}</p></div>` : ""}
    ${ex ? `<div class="lb-kv"><span>Debate</span><p lang="en">${exHTML(ex.en)}</p><p class="lb-ko">${esc(ex.ko)}</p></div>` : ""}
    ${(WP[id] || []).length ? `<div class="lb-kv"><span>문단</span><p>${WP[id].map(pid => `<button type="button" class="lb-chip" data-act="para" data-id="${pid}">#${pad(BY[pid].n)} ${esc(BY[pid].topicKo)}</button>`).join("")}</p></div>` : ""}
  </div>`;
  el.addEventListener("click", e => { if (e.target === el) closeSheet(); else onClick(e); });
  document.body.appendChild(el); bumpW(id, o2 => { o2.seen = 1; });
  const k = e => { if (e.key === "Escape") closeSheet(); }; el._k = k; addEventListener("keydown", k);
}
function closeSheet() { const s = document.getElementById("lbSheet"); if (s) { removeEventListener("keydown", s._k); s.remove(); } }

/* ---------- 클릭 처리 ---------- */
function act(a, ds, el) {
  const it = route.v === "para" ? BY[route.id] : null;
  switch (a) {
    case "back": return back(parentOf(route));
    case "go": return nav({ v: ds.v });
    case "tab": { stopAll(); let t = ds.tab; if (t === "battle") { const m = document.getElementById("matchTab"); t = m && !m.hidden ? "match" : "stage"; } const b = document.querySelector(`.tabs button[data-tab="${t}"]`); if (b) b.click(); return; }
    case "phrases": return nav({ v: "phrases" });
    case "cat": return nav({ v: "paras", cat: ds.cat }, { replace: true, keepScroll: true });
    case "para": if (!ds.id) return; ps = {}; closeSheet(); return nav({ v: "para", id: ds.id, mode: route.v === "para" ? route.mode : "read" });
    case "paramode": ps = {}; return nav({ v: "para", id: ds.id, mode: ds.mode });
    case "mode": stopAll(); ps = { si: ps.si }; return nav(Object.assign({}, route, { mode: ds.mode }), { replace: true, keepScroll: true });
    case "word": return openSheet(ds.w);
    case "sclose": return closeSheet();
    case "pref": setPref(ds.k, pref(ds.k, "1") === "1" ? "0" : "1"); return rerenderMode();
    case "readall": { stopAll(); const id = ++listenRun; (async () => { for (const s of it.sents) { if (id !== listenRun) return; await speak(s.plain, parseFloat(pref("rate", "1.0"))); } })(); return; }
    case "cyc": { const L = ds.k === "rate" ? RATES : REPS, cur = pref(ds.k, L === RATES ? "1.0" : "1"); setPref(ds.k, L[(L.indexOf(cur) + 1) % L.length]); el.textContent = ds.k === "rate" ? pref("rate") + "×" : "반복 " + pref("rep"); return; }
    case "lplay": if (el.textContent === "❚❚") { stopAll(); el.textContent = "▶"; document.querySelectorAll("#lbMode .lb-s").forEach(e => e.classList.remove("now")); return; } return listen(it, 0, it.sents.length - 1);
    case "lsent": { const i = +ds.i; return listen(it, i, i); }
    case "snav": stopAll(); ps.si = Math.max(0, Math.min(it.sents.length - 1, (ps.si || 0) + +ds.d)); return rerenderMode();
    case "sgo": stopAll(); ps.si = +ds.i; return rerenderMode();
    case "sorig": stopRec(); return speak(it.sents[ps.si || 0].plain, parseFloat(pref("rate", "1.0")));
    case "srec": autoRun++; return shadowRecord(it, ps.si || 0, false);
    case "smine": { const u = (ps.recs || {})[ps.si || 0]; if (u) playUrl(u); return; }
    case "scomp": { const u = (ps.recs || {})[ps.si || 0]; if (!u) return; (async () => { await speak(it.sents[ps.si || 0].plain, parseFloat(pref("rate", "1.0"))); await new Promise(r => setTimeout(r, 300)); await playUrl(u); })(); return; }
    case "sauto": if (el.getAttribute("aria-pressed") === "true") { stopAll(); rerenderMode(); return; } return shadowAuto(it);
    case "blv": ps.lv = +ds.l; ps.bres = null; ps.bval = {}; return rerenderMode();
    case "bcheck": return blankCheck(it);
    case "bretry": ps.bres = null; ps.bval = {}; return rerenderMode();
    case "rin": ps.pick.push(+ds.i); return rerenderMode();
    case "rout": ps.pick = ps.pick.filter(x => x !== +ds.i); return rerenderMode();
    case "rclear": ps.pick = []; return rerenderMode();
    case "rcheck": { ps.rres = ps.pick.map((x, p) => x === p); const sc = Math.round(ps.rres.filter(Boolean).length / ps.rres.length * 100); markMode(it.id, "recon", sc); return rerenderMode(); }
    case "rreset": ps.order = null; return rerenderMode();
    case "rchint": ps.hint = ds.h; ps.ctext = (document.getElementById("lbRecite") || {}).value || ps.ctext; return rerenderMode();
    case "rcmic": {
      const ta = document.getElementById("lbRecite");
      if (recogOn) { stopRecog(); el.classList.remove("on"); el.textContent = "● 말하기 시작"; ps.ctext = ta.value; return; }
      const base = ta.value ? ta.value.trim() + " " : "";
      if (startRecog(t => { ta.value = base + t; ps.ctext = ta.value; })) { el.classList.add("on"); el.textContent = "■ 멈추기"; }
      return;
    }
    case "rcclear": stopRecog(); ps.ctext = ""; ps.cres = null; return rerenderMode();
    case "rccheck": { stopRecog(); const ta = document.getElementById("lbRecite"); ps.ctext = ta.value; if (toks(ps.ctext).length < 3) { toast("먼저 문단을 말하거나 입력해 주세요."); return; } ps.cres = reciteScore(it, ps.ctext); markMode(it.id, "recite", ps.cres.total); reviewResult(it.id, ps.cres.total); rerenderMode(); const r = document.querySelector("#lbMode .lb-result"); if (r) r.scrollIntoView({ block: "start", behavior: "smooth" }); return; }
    case "anew": ps.aseed = (ps.aseed || 0) + 1; return rerenderMode();
    case "aspeak": { const t = applyTexts().filter(Boolean).join(" "); if (!t.trim()) { toast("먼저 발언을 써 주세요."); return; } return speak(t, parseFloat(pref("rate", "1.0"))); }
    case "acheck": return applyCheck(it);
    case "mem": { const on = !isMem(it.id); setMem(it.id, on); toast(on ? "암기 완료! 1일 뒤 Review에서 다시 확인해요." : "암기 완료를 취소했어요."); const b = document.querySelector('.lb-pfoot [data-act="mem"]'); if (b) { b.setAttribute("aria-pressed", on); b.textContent = on ? "✓ 암기 완료" : "암기 완료로 표시"; } if (el && !el.closest(".lb-pfoot")) el.remove(); return; }
    case "daydone": st.daily[route.daily] = { u: Date.now(), at: today(), pid: route.id }; st.days[today()] = 1; save(); toast(`Day ${route.daily} 완료! 내일도 이어서 해요.`); return nav({ v: "daily" }, { replace: true });
    case "dayopen": { const d = +ds.d; ps = {}; return nav({ v: "para", id: DAYS[d - 1], mode: "read", daily: d }); }
    case "dstep": { const d = curDay(); ps = {}; return nav({ v: "para", id: DAYS[d - 1], mode: ds.mode, daily: d }); }
    case "group": ps = {}; closeSheet(); return nav({ v: "group", gid: ds.g, sub: "explore" });
    case "gsub": return nav(Object.assign({}, route, { sub: ds.s }), { replace: true, keepScroll: true });
    case "wopen": ps.open = ps.open === ds.w ? null : ds.w; { const y = el.getBoundingClientRect().top; render(); const n = document.querySelector(`.lb-wname[data-w="${CSS.escape(ds.w)}"]`); if (n) scrollBy(0, n.getBoundingClientRect().top - y); } bumpW(ds.w, o => { o.seen = 1; }); return;
    case "say": stopAll(); return speak(ds.t, parseFloat(pref("rate", "1.0")));
    case "fav": { let on; bumpW(ds.w, o => { o.fav = o.fav ? 0 : 1; on = o.fav; }); document.querySelectorAll(`[data-act="fav"][data-w="${CSS.escape(ds.w)}"]`).forEach(b => { b.classList.toggle("on", !!on); b.textContent = on ? "★" : "☆"; b.setAttribute("aria-pressed", !!on); }); return; }
    case "learned": { let on; bumpW(ds.w, o => { o.learned = o.learned ? 0 : 1; on = o.learned; }); st.days[today()] = 1; save(); document.querySelectorAll(`[data-act="learned"][data-w="${CSS.escape(ds.w)}"]`).forEach(b => { b.classList.toggle("on", !!on); b.textContent = on ? "✓ 암기" : "암기"; b.setAttribute("aria-pressed", !!on); }); return; }
    case "quizpick": return nav({ v: "group", gid: "__", sub: "quiz", src: ds.src });
    case "quiz": return startQuiz(ds.src, ds.t);
    case "qpick": { const id = qz.ids[qz.i]; quizAnswer(id, ds.w === id, ds.w); return render(); }
    case "qtype": { const id = qz.ids[qz.i], inp = document.getElementById("lbQin"); if (!inp) return; const ans = exampleFor(id).en.match(/\[([^\]]+)\]/)[1]; const ok = inp.value.trim().toLowerCase() === ans.toLowerCase(); quizAnswer(id, ok, ok ? id : inp.value.trim() || "?"); return render(); }
    case "qnext": qz.i++; qz.ans = null; qz.opts = null; if (qz.i >= qz.ids.length) qz.done = true; st.days[today()] = 1; save(); return render();
    case "qagain": qz = makeQuiz(qz.src, qz.type); return render();
    case "mw": qz.match.sel = ds.w; qz.match.bad = null; return render();
    case "mk": { const m = qz.match; if (!m.sel) { toast("먼저 영어 단어를 고르세요."); return; } const ok = m.sel === ds.w; if (ok) { m.done.push(ds.w); qz.right++; bumpW(ds.w, o => { o.seen = 1; o.right = (o.right || 0) + 1; if (qz.src === "wrong") o.wrong = 0; }); m.sel = null; m.bad = null; } else { m.bad = ds.w; qz.wrong.push(m.sel); bumpW(m.sel, o => { o.wrong = (o.wrong || 0) + 1; }); }
      if (m.done.length === m.words.length) { qz.i += m.words.length; qz.match = null; if (qz.i >= qz.ids.length) { qz.right = Math.max(0, qz.ids.length - new Set(qz.wrong).size); qz.done = true; } }
      return render(); }
  }
}
function onClick(e) {
  const el = e.target.closest("[data-act]"); if (!el || el.disabled) return;
  if (el.closest(".lb-sheet") && el.dataset.act === "para") closeSheet();
  e.preventDefault(); act(el.dataset.act, el.dataset, el);
}


/* ---------- 외부에 공개 ---------- */
function show() {
  const box = BOX(); if (!box) return;
  if (!box._wired) { box._wired = 1; box.addEventListener("click", onClick);
    box.addEventListener("input", e => { if (e.target.matches(".lb-aitem textarea")) { const it = BY[route.id], d = JSON.parse(lsGet("dbs_lab_apply_" + it.id) || "{}"); d[e.target.dataset.i] = e.target.value; lsSet("dbs_lab_apply_" + it.id, JSON.stringify(d)); applyLive(); } else if (e.target.matches(".lb-blank .lb-in")) { (ps.bval ||= {})[e.target.dataset.k] = e.target.value; } else if (e.target.id === "lbRecite") ps.ctext = e.target.value; });
    box.addEventListener("keydown", e => { const s = e.target.closest('[role="button"][data-act]'); if (s && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); act(s.dataset.act, s.dataset, s); } });
    try { if (!history.state || !history.state.lab) history.replaceState(Object.assign({}, history.state || {}, { lab: route }), ""); } catch (e) {}
  }
  if (route.v === "phrases") { route = { v: "home" }; }
  render();
}
window.Lab = { show, stopAll, back() { back({ v: "home" }); }, goHome() { if (route.v !== "home") nav({ v: "home" }); else scrollTop(); } };
if (visible()) show(); // index.html 이 먼저 Lab 탭을 열어 둔 경우
})();
