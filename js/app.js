// Shared helpers (included in both app.js and admin.js).
"use strict";
const $ = (sel, root) => (root || document).querySelector(sel);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const lines = (v) => String(v || "").split("\n").map((s) => s.trim()).filter(Boolean);
let LANG = localStorage.getItem("intake-lang") || "en";
if (!["en", "ta", "si"].includes(LANG)) LANG = "en";
const t = (key, vars) => window.tr(LANG, key, vars);
function toast(msg) {
  const el = $("#toast");
  el.innerHTML = `<div class="toast" role="status">${esc(msg)}</div>`;
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => { el.innerHTML = ""; }, 3500);
}
function normalisePhone(raw) {
  const digits = String(raw || "").replace(/[^\d]/g, "");
  if (/^947\d{8}$/.test(digits)) return "+94" + digits.slice(2);
  if (/^07\d{8}$/.test(digits)) return "+94" + digits.slice(1);
  if (/^7\d{8}$/.test(digits)) return "+94" + digits;
  return null;
}
const maskPhone = (phone) => { const local = "0" + phone.slice(3); return `${local.slice(0, 3)} ••• ••${local.slice(-2)}`; };
function colomboToday() { return new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10); }
function calendarDaysUntil(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return null;
  return Math.round((new Date(value + "T00:00:00Z") - new Date(colomboToday() + "T00:00:00Z")) / 864e5);
}
function statusOf(d) {
  if (d.archived) return "closed";
  if (d.statusOverride && d.statusOverride !== "auto") return d.statusOverride;
  const closing = calendarDaysUntil(d.closingDate);
  const opens = calendarDaysUntil(d.applicationOpenDate);
  if (closing !== null && closing < 0) return "closed";
  if (opens !== null && opens > 0) return "coming_soon";
  if (closing !== null && closing <= 7) return "closing_soon";
  return "open";
}
function urgencyOf(d) {
  const days = calendarDaysUntil(d.closingDate);
  if (days === null || days < 0 || d.archived || d.statusOverride === "closed" || d.statusOverride === "full") return { level: null, days };
  if (days === 0) return { level: "today", days };
  if (days === 1) return { level: "tomorrow", days };
  if (days <= 3) return { level: "soon3", days };
  if (days <= 7) return { level: "soon7", days };
  return { level: null, days };
}
function urgencyLabel(d) {
  const u = urgencyOf(d);
  if (!u.level) return "";
  if (u.level === "today") return t("closesToday");
  if (u.level === "tomorrow") return t("closingTomorrow");
  return t("closingInDays", { n: u.days });
}
function fmtDate(value) {
  if (!value) return "—";
  const d = new Date(value + "T00:00:00");
  if (isNaN(d)) return value;
  const locale = LANG === "ta" ? "ta-LK" : LANG === "si" ? "si-LK" : "en-GB";
  try { return d.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" }); }
  catch { return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }); }
}
function fmtTime(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return iso || "—";
  const locale = LANG === "ta" ? "ta-LK" : LANG === "si" ? "si-LK" : "en-GB";
  return d.toLocaleString(locale, { timeZone: "Asia/Colombo", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
}
const findCategory = (cats, value) => cats.find((c) => c.id.toLowerCase() === String(value || "").toLowerCase() || c.nameEn.toLowerCase() === String(value || "").toLowerCase());
function categoryLabel(cats, value) {
  const cat = findCategory(cats, value);
  if (!cat) return value || "";
  if (LANG === "ta" && cat.nameTa) return cat.nameTa;
  if (LANG === "si" && cat.nameSi) return cat.nameSi;
  return cat.nameEn;
}
const tagLabel = (tag) => (LANG === "ta" && tag.nameTa) ? tag.nameTa : (LANG === "si" && tag.nameSi) ? tag.nameSi : tag.nameEn;
const instLabel = (inst) => (LANG === "ta" && inst.nameTa) ? inst.nameTa : (LANG === "si" && inst.nameSi) ? inst.nameSi : inst.nameEn;
function findInstitution(insts, d) {
  return insts.find((i) => i.id === d.institutionId && d.institutionId) ||
    insts.find((i) => i.nameEn.toLowerCase() === String(d.institution || "").toLowerCase());
}
function waLink(phone, text) {
  let digits = String(phone || "").replace(/\D/g, "");
  if (digits.startsWith("0")) digits = "94" + digits.slice(1);
  return "https://wa.me/" + digits + (text ? "?text=" + encodeURIComponent(text) : "");
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch {
    const ta = document.createElement("textarea");
    ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand("copy"); } catch {}
    ta.remove(); return ok;
  }
}
function downloadBlob(filename, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
function buildCaption(course, cats) {
  const d = course.data; const out = [];
  out.push("📢 NEW INTAKE ANNOUNCEMENT" + (course.isSample ? " (SAMPLE)" : ""));
  out.push("🎓 " + d.title);
  out.push("🏛️ " + d.institution + (d.intakeName ? " — " + d.intakeName : ""));
  out.push("🏷️ Category: " + categoryLabel(cats, d.category));
  if (d.qualification) out.push("📜 Qualification: " + d.qualification);
  if (d.eligibility) out.push("✅ Eligibility: " + d.eligibility);
  out.push("🗣️ Medium: " + d.medium + " | Mode: " + d.mode + (d.location ? " | 📍 " + d.location : ""));
  if (d.duration) out.push("⏳ Duration: " + d.duration);
  if (d.closingDate) out.push("⏰ Application closing date: " + fmtDate(d.closingDate));
  if (d.applicationFee) out.push("💳 Application fee: " + d.applicationFee);
  if (d.courseFee) out.push("💰 Course fee: " + d.courseFee);
  if (d.seatsAnnounced) out.push("🪑 " + d.seatsAnnounced);
  const steps = lines(d.properSteps);
  if (steps.length) { out.push("", "📌 Proper way to apply (official):"); steps.forEach((s, i) => out.push((i + 1) + ". " + s)); }
  if (d.officialLink) out.push("🔗 Official application link: " + d.officialLink);
  if (d.noticeLink) out.push("📄 Official notice: " + d.noticeLink);
  if (d.officialPhone) out.push("📞 Official contact: " + d.officialPhone);
  out.push("", "⚠️ " + t("disclaimer"));
  return out.join("\n");
}
const QUALITY_CHECKS = ["officialLink", "closingDate", "eligibility", "fee", "institution", "category", "documents", "properSteps"];
function qualityIssues(d) {
  const issues = [];
  if (!String(d.officialLink || "").trim()) issues.push("officialLink");
  if (!d.closingDate) issues.push("closingDate");
  if (!String(d.eligibility || "").trim()) issues.push("eligibility");
  if (!String(d.courseFee || "").trim() && !String(d.applicationFee || "").trim()) issues.push("fee");
  if (!String(d.institution || "").trim()) issues.push("institution");
  if (!d.category) issues.push("category");
  if (!String(d.documents || "").trim()) issues.push("documents");
  if (!String(d.properSteps || "").trim()) issues.push("properSteps");
  return issues;
}
const qualityScore = (d) => Math.round(((QUALITY_CHECKS.length - qualityIssues(d).length) / QUALITY_CHECKS.length) * 100);
function findDuplicate(courses, form, editingId) {
  const norm = (v) => String(v || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  const title = norm(form.title);
  if (!title) return null;
  const words = new Set(title.split(" ").filter((w) => w.length > 2));
  return courses.find((c) => {
    if (editingId !== null && c.id === editingId) return false;
    const sameInst = (form.institutionId && c.data.institutionId === form.institutionId) || norm(c.data.institution) === norm(form.institution);
    if (!sameInst) return false;
    const other = norm(c.data.title);
    const otherWords = other.split(" ").filter((w) => w.length > 2);
    const shared = otherWords.filter((w) => words.has(w)).length;
    const similar = other === title || (otherWords.length && shared / Math.max(otherWords.length, words.size) >= 0.7);
    if (!similar) return false;
    if (!form.closingDate || !c.data.closingDate) return other === title;
    return Math.abs((new Date(form.closingDate) - new Date(c.data.closingDate)) / 864e5) <= 14;
  }) || null;
}

// ---- Backend API (Google Sheets via Apps Script, or device-only demo) ----
let CONFIG = { googleSheetsWebAppUrl: "" };
let DEMO = true;
async function loadConfig() {
  try {
    const res = await fetch("data/config.json", { cache: "no-store" });
    if (res.ok) CONFIG = await res.json();
  } catch {}
  DEMO = !String(CONFIG.googleSheetsWebAppUrl || "").trim();
  return CONFIG;
}
async function api(action, payload) {
  if (DEMO) return demoApi(action, payload || {});
  const res = await fetch(CONFIG.googleSheetsWebAppUrl, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action, ...(payload || {}) }),
  });
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || "Request failed. Please try again.");
  return data.result;
}
// Device-only demo backend: same actions, stored in this browser only.
// Used only when data/config.json has no /exec URL yet.
const DEMO_KEY = "intake-demo-state-v1";
async function demoState() {
  let raw = localStorage.getItem(DEMO_KEY);
  if (!raw) {
    const res = await fetch("data/data.json");
    const seed = await res.json();
    const state = { ...seed, students: [], events: [], searchReport: [], marks: {}, annReads: {}, pinHash: "", pinGuard: { fails: 0, lockedUntil: 0 }, adminSessions: {}, studentSessions: {} };
    localStorage.setItem(DEMO_KEY, JSON.stringify(state));
    return state;
  }
  return JSON.parse(raw);
}
const demoSave = (state) => localStorage.setItem(DEMO_KEY, JSON.stringify(state));
async function sha256(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("intake-announcements:" + text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function publicState(state) {
  return {
    settings: state.settings, categories: state.categories,
    hideEmptyCategories: !!state.hideEmptyCategories, tags: state.tags || [],
    institutions: state.institutions,
    courses: state.courses.filter((c) => c.published),
    pinSet: !!state.pinHash,
  };
}
async function demoApi(action, p) {
  const state = await demoState();
  const now = new Date().toISOString();
  const requireAdmin = () => {
    const exp = state.adminSessions[p.token];
    if (!exp || exp < Date.now()) throw new Error("Admin session expired. Please enter again.");
  };
  const studentOf = () => {
    const id = state.studentSessions[p.token];
    return state.students.find((s) => s.id === id) || null;
  };
  switch (action) {
    case "getSite": return publicState(state);
    case "studentLogin": {
      const phone = normalisePhone(p.phone);
      if (!phone) throw new Error("Please enter a valid Sri Lanka WhatsApp number, e.g. 072 123 4567.");
      let st = state.students.find((s) => s.phone === phone);
      const isNew = !st;
      if (!st) {
        st = { id: Date.now(), phone, loginCount: 0, totalViews: 0, firstLoginAt: now, lastLoginAt: now, lastActiveAt: now, language: p.lang || "en", device: p.device || "", eligibility: "", savedIds: [] };
        state.students.push(st);
      }
      st.loginCount++; st.lastLoginAt = now; st.lastActiveAt = now;
      st.language = p.lang || st.language; if (p.device) st.device = p.device;
      state.events.push({ studentId: st.id, type: "login", courseId: null, courseTitle: "", institution: "", category: "", detail: isNew ? "first entry" : "entry", at: now });
      const token = crypto.randomUUID();
      state.studentSessions[token] = st.id;
      demoSave(state);
      return { token, phone, masked: maskPhone(phone), loginCount: st.loginCount, isNew, savedIds: st.savedIds, eligibility: st.eligibility };
    }
    case "studentSession": {
      const st = studentOf();
      return st ? { valid: true, phone: st.phone, masked: maskPhone(st.phone), loginCount: st.loginCount, savedIds: st.savedIds, eligibility: st.eligibility }
        : { valid: false, phone: "", masked: "", loginCount: 0, savedIds: [], eligibility: "" };
    }
    case "studentLogout": delete state.studentSessions[p.token]; demoSave(state); return { ok: true };
    case "track": {
      const st = studentOf(); if (!st) return { ok: false };
      const course = state.courses.find((c) => c.id === p.courseId);
      const recent = state.events.some((e) => e.studentId === st.id && e.type === p.type && e.courseId === p.courseId && Date.now() - new Date(e.at) < 10000);
      if ((p.type === "course_view" || p.type === "official_apply" || p.type === "official_notice") && recent) return { ok: true };
      if (p.type === "course_view" && course) { course.data.views = (course.data.views || 0) + 1; st.totalViews++; }
      state.events.push({ studentId: st.id, type: p.type, courseId: p.courseId ?? null, courseTitle: course ? course.data.title : "", institution: course ? course.data.institution : "", category: course ? course.data.category : "", detail: String(p.detail || "").slice(0, 200), at: now });
      st.lastActiveAt = now; if (p.lang) st.language = p.lang;
      if (p.type === "search") {
        const [rawTerm, rawCount] = String(p.detail || "").split("\t");
        const term = (rawTerm || "").trim().toLowerCase().replace(/\s+/g, " ").slice(0, 80);
        const results = parseInt(rawCount, 10);
        if (term.length >= 2) {
          let entry = state.searchReport.find((x) => x.term === term);
          if (!entry) { entry = { term, count: 0, lastAt: now, lastResults: -1, noResultCount: 0 }; state.searchReport.push(entry); }
          entry.count++; entry.lastAt = now;
          if (Number.isFinite(results)) { entry.lastResults = results; if (results === 0) entry.noResultCount++; }
        }
      }
      demoSave(state); return { ok: true };
    }
    case "syncPrefs": {
      const st = studentOf(); if (!st) return { ok: false };
      st.savedIds = [...new Set(p.savedIds || [])]; st.eligibility = p.eligibility || ""; st.language = p.lang || st.language;
      demoSave(state); return { ok: true };
    }
    case "announcements": {
      const st = studentOf(); if (!st) return { announcements: [], unread: 0 };
      const today = colomboToday();
      const read = state.annReads[st.id] || [];
      const list = (state.announcements || [])
        .filter((a) => a.published && (!a.publishDate || a.publishDate <= today) && (!a.expiryDate || a.expiryDate >= today))
        .sort((a, b) => Number(b.pinned) - Number(a.pinned) || String(b.publishDate || b.createdAt).localeCompare(String(a.publishDate || a.createdAt)))
        .map((a) => ({ ...a, read: read.includes(a.id) }));
      return { announcements: list, unread: list.filter((a) => !a.read).length };
    }
    case "markRead": {
      const st = studentOf(); if (!st) return { ok: true };
      const read = state.annReads[st.id] || (state.annReads[st.id] = []);
      if (!read.includes(p.id)) read.push(p.id);
      demoSave(state); return { ok: true };
    }
    case "adminSetup": {
      if (state.pinHash) throw new Error("Admin PIN is already set. Please enter with your PIN.");
      state.pinHash = await sha256(p.pin);
      const token = crypto.randomUUID();
      state.adminSessions[token] = Date.now() + 12 * 3600e3;
      demoSave(state); return { token };
    }
    case "adminLogin": {
      if (!state.pinHash) throw new Error("Admin PIN is not set yet.");
      if (state.pinGuard.lockedUntil > Date.now()) throw new Error("Too many incorrect PIN attempts. Admin entry is locked for 15 minutes.");
      if ((await sha256(p.pin)) !== state.pinHash) {
        state.pinGuard.fails++;
        if (state.pinGuard.fails >= 5) { state.pinGuard = { fails: 0, lockedUntil: Date.now() + 15 * 60e3 }; demoSave(state); throw new Error("Too many incorrect PIN attempts. Admin entry is locked for 15 minutes."); }
        demoSave(state); throw new Error("Incorrect PIN. Please try again.");
      }
      state.pinGuard = { fails: 0, lockedUntil: 0 };
      const token = crypto.randomUUID();
      state.adminSessions[token] = Date.now() + 12 * 3600e3;
      demoSave(state); return { token };
    }
    case "adminLogout": delete state.adminSessions[p.token]; demoSave(state); return { ok: true };
    case "adminChangePin": {
      requireAdmin();
      if ((await sha256(p.currentPin)) !== state.pinHash) throw new Error("Current PIN is incorrect.");
      state.pinHash = await sha256(p.newPin); demoSave(state); return { ok: true };
    }
    case "adminData": {
      requireAdmin();
      return {
        settings: state.settings, categories: state.categories, hideEmptyCategories: !!state.hideEmptyCategories,
        tags: state.tags || [], institutions: state.institutions, announcements: state.announcements || [],
        courses: state.courses, students: state.students, events: state.events,
        searchReport: state.searchReport, marks: state.marks,
      };
    }
    case "adminSave": {
      requireAdmin();
      for (const key of ["settings", "categories", "hideEmptyCategories", "tags", "institutions", "announcements", "courses"]) {
        if (key in p.state) state[key] = p.state[key];
      }
      demoSave(state); return { ok: true };
    }
    case "adminMark": {
      requireAdmin();
      for (const id of p.studentIds) {
        const key = p.context + ":" + id;
        if (p.messaged) state.marks[key] = now; else delete state.marks[key];
      }
      demoSave(state); return { marks: state.marks };
    }
    case "adminClearSearch": requireAdmin(); state.searchReport = []; demoSave(state); return { ok: true };
    case "adminDeleteStudent": {
      requireAdmin();
      state.students = state.students.filter((s) => s.id !== p.studentId);
      state.events = state.events.filter((e) => e.studentId !== p.studentId);
      demoSave(state); return { ok: true };
    }
    default: throw new Error("Unknown action: " + action);
  }
}

// ================= Student page =================
const THEME_BG = {
  navy: "linear-gradient(135deg,#0b2a5b,#1450a8)", crimson: "linear-gradient(135deg,#7f0d16,#d9232e)",
  teal: "linear-gradient(135deg,#065f5b,#0d9488)", violet: "linear-gradient(135deg,#3b1470,#7c3aed)",
  amber: "linear-gradient(135deg,#92400e,#d97706)", green: "linear-gradient(135deg,#14532d,#16a34a)",
};
const MEDIUMS = ["Tamil", "Sinhala", "English", "Tamil / Sinhala", "Tamil / English", "Sinhala / English", "All mediums"];
const MODES = ["Physical", "Online", "Hybrid"];
const LEVELS = ["grade-9-10", "ol", "al", "nvq", "diploma", "degree", "other"];
const levelKey = (lv) => "level_" + (lv === "grade-9-10" ? "grade910" : lv);

let site = null;
let session = null;
try { session = JSON.parse(localStorage.getItem("intake-student-session") || "null"); } catch {}
let remembered = normalisePhone(localStorage.getItem("intake-remembered-phone") || "") || "";
let showEnterForm = false;
let view = "home"; // home | saved | announcements | institution | detail
let detailId = null;
let institutionId = null;
let query = "", fCategory = "all", fInstitution = "all", fTag = "all", fMedium = "all", fMode = "all", fStatus = "all", sortBy = "closing";
let level = localStorage.getItem("intake-level") || "";
let onlyEligible = false, newOnly = false;
let favourites = [];
let compareIds = [];
try { favourites = JSON.parse(localStorage.getItem("intake-favourites") || "[]"); } catch {}
try { compareIds = JSON.parse(localStorage.getItem("intake-compare") || "[]"); } catch {}
let docTicks = {};
try { docTicks = JSON.parse(localStorage.getItem("intake-doc-ticks") || "{}"); } catch {}
let announcements = [], unreadAnn = 0, openAnn = null;
let showCompare = false;
let lastVisit = Number(localStorage.getItem("intake-last-visit") || 0) || null;
if (!lastVisit) { localStorage.setItem("intake-last-visit", String(Date.now())); }
let countdownTimer = null;
let lastSearchTracked = "", searchTimer = null;

const courses = () => (site ? site.courses : []);
const categories = () => (site ? site.categories : []);
const tags = () => (site ? site.tags || [] : []);
const institutions = () => (site ? site.institutions : []);
const settings = () => (site ? site.settings : { pageName: t("heroTitle"), bannerOn: false, followOn: false });

function deviceLabel() {
  const ua = navigator.userAgent;
  const os = /Android/i.test(ua) ? "Android" : /iPhone/i.test(ua) ? "iPhone" : /iPad/i.test(ua) ? "iPad" : /Windows/i.test(ua) ? "Windows" : /Macintosh/i.test(ua) ? "Mac" : "Device";
  const browser = /Edg\//i.test(ua) ? "Edge" : /SamsungBrowser/i.test(ua) ? "Samsung Internet" : /Firefox/i.test(ua) ? "Firefox" : /Chrome|CriOS/i.test(ua) ? "Chrome" : /Safari/i.test(ua) ? "Safari" : "Browser";
  return os + " · " + browser;
}
function track(type, courseId, detail) {
  if (!session) return;
  api("track", { token: session.token, type, courseId: courseId ?? null, detail: String(detail || "").slice(0, 200), lang: LANG }).catch(() => {});
}
function syncPrefs() {
  if (!session) return;
  api("syncPrefs", { token: session.token, savedIds: favourites, eligibility: level, lang: LANG }).catch(() => {});
}
function langButtons() {
  return `<div class="langs" role="group" aria-label="${esc(t("language"))}">
    ${[["en", "English"], ["ta", "தமிழ்"], ["si", "සිංහල"]].map(([code, label]) =>
      `<button type="button" data-action="lang" data-lang="${code}" class="${LANG === code ? "on" : ""}" aria-pressed="${LANG === code}">${label}</button>`).join("")}
  </div>`;
}
function headerHtml() {
  const s = settings();
  return `<header class="top">
    <div class="wrap topbar">
      <button type="button" data-action="home" style="display:flex;align-items:center;gap:.6rem;border:0;background:none;text-align:left;min-width:0;flex:1;padding:0" aria-label="${esc(s.pageName || t("home"))}">
        <span class="logo" aria-hidden="true">🎓</span>
        <span class="brand"><b>${esc(s.pageName || t("heroTitle"))}</b><span>${esc(s.tagline || "")}</span></span>
      </button>
      ${langButtons()}
    </div>
    ${session ? `<div class="wrap"><nav class="mainnav" aria-label="Main">
      <button type="button" data-action="home" class="${view === "home" && !detailId ? "on" : ""}"${view === "home" && !detailId ? ' aria-current="page"' : ""}>${esc(t("home"))}</button>
      <button type="button" data-action="nav-saved" class="${view === "saved" ? "on" : ""}"${view === "saved" ? ' aria-current="page"' : ""}>${esc(t("saved"))} (${favourites.length})</button>
      <button type="button" data-action="nav-compare">${esc(t("compare"))} (${compareIds.length})</button>
      <button type="button" data-action="nav-announcements" class="${view === "announcements" ? "on" : ""}"${view === "announcements" ? ' aria-current="page"' : ""}>${esc(t("announcements"))}${unreadAnn ? ` <span class="badge">${unreadAnn}</span>` : ""}</button>
      <button type="button" data-action="nav-admin" class="dim">${esc(t("admin"))}</button>
    </nav></div>` : ""}
    ${s.bannerOn && s.bannerText ? `<div class="banner">${esc(s.bannerText)}</div>` : ""}
    ${session ? `<div class="sessionbar"><div class="wrap">
      <span>💬 ${esc(t("enteredAs", { n: session.masked }))}</span>
      <button type="button" data-action="nav-announcements" style="margin-left:auto">🔔 ${esc(t("announcements"))}${unreadAnn ? ` <span class="badge">${unreadAnn}</span>` : ""}</button>
      <button type="button" data-action="change-number">${esc(t("changeNumber"))}</button>
      <button type="button" data-action="logout">↪ ${esc(t("logout"))}</button>
    </div></div>` : ""}
  </header>`;
}
function bottomNav() {
  if (!session) return "";
  const item = (action, icon, label, active, count) =>
    `<button type="button" data-action="${action}" class="${active ? "on" : ""}"><span class="ic" aria-hidden="true">${icon}</span>${esc(label)}${count ? ` (${count})` : ""}</button>`;
  return `<nav class="bottomnav" aria-label="Main">
    ${item("home", "⌂", t("home"), view === "home" && !detailId)}
    ${item("nav-saved", "🔖", t("saved"), view === "saved", favourites.length)}
    ${item("nav-compare", "⇄", t("compare"), false, compareIds.length)}
    ${item("nav-announcements", "🔔", t("announcements"), view === "announcements", unreadAnn)}
    ${item("nav-admin", "🛡", t("admin"), false)}
  </nav>`;
}
function pillsHtml(course) {
  const d = course.data;
  const status = statusOf(d);
  const u = urgencyOf(d);
  let html = `<span class="pill ${status}">${esc(t("status_" + status))}</span>`;
  if (u.level) html += `<span class="pill urg-${u.level}">⏰ ${esc(urgencyLabel(d))}</span>`;
  if (d.featured) html += `<span class="pill featured">★ ${esc(t("featured"))}</span>`;
  if (course.isSample) html += `<span class="pill sample">${esc(t("sample"))}</span>`;
  if (isNew(course)) html += `<span class="pill new">${esc(t("newBadge"))}</span>`;
  if (d.archived) html += `<span class="pill closed">${esc(t("archivedLabel"))}</span>`;
  if (d.verified) html += `<span class="pill verified">✓ ${esc(t("verified"))}</span>`;
  return html;
}
function tagPills(d) {
  const mine = tags().filter((tag) => tag.visible && (d.tags || []).includes(tag.id));
  if (!mine.length) return "";
  return `<p class="pills" style="margin:0">${mine.map((tag) =>
    `<span class="pill tag" style="background:${esc(tag.color || "#0b2a5b")}">${esc(tagLabel(tag))}</span>`).join("")}</p>`;
}
const isNew = (course) => lastVisit && new Date(course.createdAt).getTime() > lastVisit;
const mayEligible = (course) => level && (course.data.eligibilityLevels || []).includes(level);

function cardHtml(course) {
  const d = course.data;
  const status = statusOf(d);
  const inst = findInstitution(institutions(), d);
  const bg = d.imageData
    ? `background:linear-gradient(160deg,rgba(7,29,66,.85),rgba(7,29,66,.45)),url(${d.imageData}) center/cover no-repeat`
    : `background:${THEME_BG[d.theme] || THEME_BG.navy}`;
  const opensIn = calendarDaysUntil(d.applicationOpenDate);
  return `<article class="card">
    <div class="cardhead" style="${bg}">
      <div class="pills">${pillsHtml(course)}</div>
      <h3>${esc(d.title || "—")}</h3>
      <p>${esc(d.institution)}${d.intakeName ? " · " + esc(d.intakeName) : ""}</p>
      <p style="margin-top:.5rem;font-size:.75rem;font-weight:800;text-transform:uppercase;letter-spacing:.04em;color:rgba(255,255,255,.75)">
        ${esc(categoryLabel(categories(), d.category))}${d.levelStream ? " · " + esc(d.levelStream) : ""} · ${esc(d.medium)} · ${esc(d.mode)}
      </p>
    </div>
    <div class="cardbody">
      ${d.qualification ? `<p style="margin:0;font-weight:700">${esc(d.qualification)}</p>` : ""}
      ${mayEligible(course) ? `<p style="margin:0;background:#ecfdf5;color:#065f46;border-radius:.6rem;padding:.45rem .65rem;font-weight:800;font-size:.83rem">✓ ${esc(t("mayBeEligible"))}</p>` : ""}
      ${tagPills(d)}
      ${d.views > 0 ? `<p class="muted" style="margin:0;font-weight:700;font-size:.83rem">👁 ${esc(t("viewsCount", { n: d.views }))}</p>` : ""}
      <p style="margin:0" class="muted">📅 ${esc(t("closingDate"))}: <b style="color:var(--text)">${esc(fmtDate(d.closingDate))}</b>
        ${d.duration ? ` · ⏳ ${esc(d.duration)}` : ""}</p>
      ${d.location ? `<p style="margin:0" class="muted">📍 ${esc(d.location)}</p>` : ""}
      ${status === "coming_soon" && d.applicationOpenDate ? `<p style="margin:0;font-weight:800;color:#0369a1">${esc(t("opensOn", { d: fmtDate(d.applicationOpenDate) }))}${opensIn > 0 ? " · " + esc(t("opensInDays", { n: opensIn })) : ""}</p>` : ""}
      ${(d.courseFee || d.applicationFee) ? `<p style="margin:0" class="muted small">
        ${d.courseFee ? `${esc(t("courseFee"))}: <b style="color:var(--text)">${esc(d.courseFee)}</b>` : ""}
        ${d.courseFee && d.applicationFee ? " · " : ""}
        ${d.applicationFee ? `${esc(t("applicationFee"))}: <b style="color:var(--text)">${esc(d.applicationFee)}</b>` : ""}</p>` : ""}
      <div class="cardactions">
        <button type="button" class="btn primary" data-action="open" data-id="${course.id}">${esc(t("viewDetails"))}</button>
        <button type="button" class="btn ${favourites.includes(course.id) ? "on" : ""}" data-action="save" data-id="${course.id}" aria-pressed="${favourites.includes(course.id)}" aria-label="${esc(t(favourites.includes(course.id) ? "savedBtn" : "save"))}: ${esc(d.title)}">🔖</button>
        <button type="button" class="btn ${compareIds.includes(course.id) ? "on" : ""}" data-action="compare" data-id="${course.id}" aria-pressed="${compareIds.includes(course.id)}" aria-label="${esc(t("compare"))}: ${esc(d.title)}">⇄</button>
      </div>
      ${inst && inst.logoData ? "" : ""}
    </div>
  </article>`;
}

function filteredCourses() {
  const q = query.trim().toLowerCase();
  const list = courses().filter((c) => {
    const d = c.data;
    if (fCategory !== "all") {
      const cat = findCategory(categories(), d.category);
      if (!cat || cat.id !== fCategory) return false;
    }
    if (fTag !== "all" && !(d.tags || []).includes(fTag)) return false;
    if (fInstitution !== "all") {
      const inst = findInstitution(institutions(), d);
      if (!inst || inst.id !== fInstitution) return false;
    }
    if (fMedium !== "all" && d.medium !== fMedium && d.medium !== "All mediums") return false;
    if (fMode !== "all" && d.mode !== fMode) return false;
    if (fStatus !== "all" && statusOf(d) !== fStatus) return false;
    if (onlyEligible && level && !(d.eligibilityLevels || []).includes(level)) return false;
    if (newOnly && !isNew(c)) return false;
    if (q) {
      const cat = findCategory(categories(), d.category);
      const tagNames = tags().filter((tag) => (d.tags || []).includes(tag.id)).map((tag) => `${tag.nameEn} ${tag.nameTa} ${tag.nameSi}`).join(" ");
      const hay = `${d.title} ${d.institution} ${d.intakeName} ${d.subjects} ${d.category} ${cat ? cat.nameEn + " " + cat.nameTa + " " + cat.nameSi : ""} ${tagNames} ${d.location} ${d.qualification}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  const dateVal = (v) => (v ? new Date(v + "T00:00:00").getTime() : Number.MAX_SAFE_INTEGER);
  list.sort((a, b) => {
    if (!!a.data.featured !== !!b.data.featured) return a.data.featured ? -1 : 1;
    if (a.data.featured && b.data.featured && sortBy === "closing") {
      const byOrder = (a.data.featuredOrder || 0) - (b.data.featuredOrder || 0);
      if (byOrder) return byOrder;
    }
    if (sortBy === "closing") return dateVal(a.data.closingDate) - dateVal(b.data.closingDate);
    if (sortBy === "starting") return dateVal(a.data.startDate) - dateVal(b.data.startDate);
    if (sortBy === "views") return (b.data.views || 0) - (a.data.views || 0);
    return String(b.createdAt).localeCompare(String(a.createdAt));
  });
  return list;
}

function filterSelect(action, label, value, options, showLabel) {
  return `<label>${showLabel ? `<span>${esc(label)}</span>` : ""}
    <select data-filter="${action}" aria-label="${esc(label)}">
      ${options.map(([v, l]) => `<option value="${esc(v)}" ${v === value ? "selected" : ""}>${esc(l)}</option>`).join("")}
    </select></label>`;
}

function homeHtml() {
  const s = settings();
  const all = courses();
  const open = all.filter((c) => ["open", "closing_soon"].includes(statusOf(c.data))).length;
  const closing = all.filter((c) => statusOf(c.data) === "closing_soon");
  const verified = all.filter((c) => c.data.verified).length;
  const featured = all.filter((c) => c.data.featured)
    .sort((a, b) => (a.data.featuredOrder || 0) - (b.data.featuredOrder || 0) || a.id - b.id);
  const newCount = all.filter(isNew).length;
  const catCounts = new Map(), tagCounts = new Map();
  for (const c of all) {
    const cat = findCategory(categories(), c.data.category);
    if (cat) catCounts.set(cat.id, (catCounts.get(cat.id) || 0) + 1);
    for (const tag of c.data.tags || []) tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
  }
  const filterCats = categories().filter((c) => c.visible && !(site.hideEmptyCategories && !catCounts.get(c.id)));
  const list = filteredCourses();
  const nearest = all.filter((c) => ["open", "closing_soon"].includes(statusOf(c.data)) && c.data.closingDate)
    .sort((a, b) => a.data.closingDate.localeCompare(b.data.closingDate))[0];

  return `
  <section class="hero"><div class="wrap">
    <span class="kicker">● ${esc(t("heroKicker"))}</span>
    <h1>${esc(t("heroTitle"))}</h1>
    <p>${esc(t("heroSub"))}</p>
    <input class="searchbox" id="search-input" aria-label="${esc(t("searchPlaceholder"))}" placeholder="${esc(t("searchPlaceholder"))}" value="${esc(query)}">
    <div class="stats">
      <div><b>${open}</b><span>${esc(t("statOpen"))}</span></div>
      <div><b>${closing.length}</b><span>${esc(t("statClosing"))}</span></div>
      <div><b>${verified}</b><span>${esc(t("statVerified"))}</span></div>
    </div>
    ${nearest ? `<button type="button" data-action="open" data-id="${nearest.id}" class="panel" style="margin-top:1.4rem;width:100%;text-align:left;max-width:34rem">
      <span style="color:var(--crimson);font-weight:800;font-size:.78rem;text-transform:uppercase">📅 ${esc(statusOf(nearest.data) === "closing_soon" ? t("statClosing") : t("nextClosing"))}</span>
      <span style="display:block;font-weight:800;font-size:1.1rem;margin-top:.35rem">${esc(nearest.data.title)}</span>
      <span class="muted small">${esc(nearest.data.institution)}${nearest.data.intakeName ? " · " + esc(nearest.data.intakeName) : ""} · ${esc(t("closingDate"))}: ${esc(fmtDate(nearest.data.closingDate))} ${urgencyLabel(nearest.data) ? "· " + esc(urgencyLabel(nearest.data)) : ""}</span>
    </button>` : ""}
  </div></section>

  ${featured.length ? `<section class="block wrap" aria-label="${esc(t("featuredTitle"))}">
    <h2 class="title">📌 ${esc(t("featuredTitle"))}</h2>
    <div class="grid">${featured.map(cardHtml).join("")}</div>
  </section>` : ""}

  ${s.followOn && (s.whatsappChannelLink || s.facebookLink) ? `<section class="block wrap">
    <div class="panel" style="background:#ecfdf5;border-color:#a7f3d0;display:flex;flex-wrap:wrap;gap:1rem;align-items:center">
      <div style="flex:1;min-width:14rem"><b>${esc(t("followTitle"))}</b><p class="small" style="margin:.25rem 0 0">${esc(t("followSub"))}</p></div>
      ${s.whatsappChannelLink ? `<a class="btn green" href="${esc(s.whatsappChannelLink)}" target="_blank" rel="noreferrer" data-track="follow:whatsapp-channel">💬 ${esc(t("followWhatsApp"))}</a>` : ""}
      ${s.facebookLink ? `<a class="btn primary" href="${esc(s.facebookLink)}" target="_blank" rel="noreferrer" data-track="follow:facebook">${esc(t("followFacebook"))}</a>` : ""}
    </div></section>` : ""}

  ${newCount ? `<section class="block wrap" role="status">
    <div class="panel" style="background:#fef2f2;border-color:#fecaca;display:flex;flex-wrap:wrap;gap:.8rem;align-items:center;padding:1rem 1.2rem">
      <span class="pill new">${esc(t("newBadge"))}</span>
      <b style="flex:1">${esc(t("newSinceVisit", { n: newCount }))}</b>
      <button type="button" class="btn red small" data-action="view-new">${esc(t("viewNew"))}</button>
      <button type="button" class="btn small" data-action="mark-seen">${esc(t("markSeen"))}</button>
    </div></section>` : ""}

  ${closing.length ? `<section class="block wrap" aria-label="${esc(t("closingSoonStrip"))}">
    <h2 class="title" style="color:var(--crimson)">📅 ${esc(t("closingSoonStrip"))}</h2>
    <div class="strip">${closing.slice().sort((a, b) => a.data.closingDate.localeCompare(b.data.closingDate)).map((c) => `
      <button type="button" class="stripitem" data-action="open" data-id="${c.id}">
        <span class="pill urg-${urgencyOf(c.data).level || "soon7"}">⏰ ${esc(urgencyLabel(c.data))}</span>
        <b>${esc(c.data.title)}</b>
        <span class="sub">${esc(c.data.institution)} · ${esc(t("closingDate"))}: ${esc(fmtDate(c.data.closingDate))}</span>
      </button>`).join("")}</div>
  </section>` : ""}

  <section class="block wrap" aria-label="${esc(t("eligibilityChecker"))}">
    <div class="panel">
      <h2 style="margin:0;color:var(--accent);font-size:1.05rem">☑ ${esc(t("eligibilityChecker"))}</h2>
      <p class="muted small">${esc(t("eligibilityCheckerSub"))}</p>
      <div class="chips" role="group" aria-label="${esc(t("selectYourLevel"))}">
        ${LEVELS.map((lv) => `<button type="button" class="chip ${level === lv ? "on" : ""}" data-action="level" data-level="${lv}" aria-pressed="${level === lv}">${esc(t(levelKey(lv)))}</button>`).join("")}
        <label style="display:inline-flex;align-items:center;gap:.45rem;font-weight:700;font-size:.9rem">
          <input type="checkbox" id="only-eligible" ${onlyEligible ? "checked" : ""} ${level ? "" : "disabled"} style="width:1.2rem;height:1.2rem;accent-color:#059669">
          ${esc(t("onlyEligible"))}</label>
      </div>
    </div>
  </section>

  <section class="block wrap" id="list-section">
    <div class="filters">
      ${filterSelect("category", t("category"), fCategory,
        [["all", `${t("allCategories")} (${all.length})`], ...filterCats.map((c) => [c.id, `${categoryLabel(categories(), c.id)} (${catCounts.get(c.id) || 0})`])], true)}
      ${filterSelect("institution", t("institution"), fInstitution,
        [["all", t("allInstitutions")], ...institutions().map((i) => [i.id, instLabel(i)])])}
      ${filterSelect("tag", t("tagLabel"), fTag,
        [["all", `${t("allTags")} (${all.length})`], ...tags().filter((tag) => tag.visible).map((tag) => [tag.id, `${tagLabel(tag)} (${tagCounts.get(tag.id) || 0})`])], true)}
      ${filterSelect("medium", t("medium"), fMedium, [["all", t("allMediums")], ...MEDIUMS.map((m) => [m, m])])}
      ${filterSelect("mode", t("mode"), fMode, [["all", t("allModes")], ...MODES.map((m) => [m, m])])}
      ${filterSelect("status", t("allStatuses"), fStatus,
        [["all", t("allStatuses")], ...["open", "closing_soon", "coming_soon", "full", "closed"].map((st) => [st, st === "closed" ? t("closedArchive") : t("status_" + st)])])}
      ${filterSelect("sort", t("sortBy"), sortBy,
        [["closing", t("sortClosing")], ["starting", t("sortStarting")], ["newest", t("sortNewest")], ["views", t("sortViews")]])}
      ${(query || fCategory !== "all" || fTag !== "all" || fInstitution !== "all" || fMedium !== "all" || fMode !== "all" || fStatus !== "all" || onlyEligible || newOnly)
        ? `<button type="button" class="btn small" data-action="clear-filters" style="color:var(--crimson)">✕ ${esc(t("clearFilters"))}</button>` : ""}
    </div>
    <p class="muted" role="status" style="font-weight:700">${esc(t("resultsFound", { n: list.length }))}</p>
    ${list.length === 0
      ? `<div class="panel" style="text-align:center;padding:3rem 1.5rem"><p style="font-size:1.15rem;font-weight:800">${esc(t("noResults"))}</p><p class="muted">${esc(t("noResultsSub"))}</p></div>`
      : `<div class="grid">${list.map(cardHtml).join("")}</div>`}
  </section>

  ${institutions().length ? `<section class="block wrap" aria-label="${esc(t("institutionsTitle"))}">
    <h2 class="title">🏛 ${esc(t("institutionsTitle"))}</h2>
    <div class="grid">${institutions().map((inst) => {
      const mine = all.filter((c) => { const f = findInstitution(institutions(), c.data); return f && f.id === inst.id; });
      const openCount = mine.filter((c) => ["open", "closing_soon"].includes(statusOf(c.data))).length;
      return `<button type="button" class="panel" style="text-align:left;width:100%" data-action="institution" data-id="${esc(inst.id)}"
        aria-label="${esc(t("viewInstitution"))}: ${esc(instLabel(inst))}">
        ${inst.logoData ? `<img src="${inst.logoData}" alt="" style="width:3rem;height:3rem;object-fit:contain;border-radius:.7rem">` : `<span style="font-size:1.8rem">🏛</span>`}
        <b style="display:block;color:var(--accent);margin-top:.5rem">${esc(instLabel(inst))}</b>
        <span class="muted small">${esc([inst.type, inst.district].filter(Boolean).join(" · "))}</span><br>
        <span class="pill open" style="margin-top:.5rem">${esc(t("openIntakesCount", { n: openCount }))}</span>
      </button>`;
    }).join("")}</div>
  </section>` : ""}

  <section class="block wrap">
    <h2 class="title">${esc(t("howTitle"))}</h2>
    <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(13rem,1fr))">
      ${[1, 2, 3, 4].map((n) => `<div class="panel"><span class="logo" style="border-radius:50%">${n}</span>
        <h3>${esc(t("step" + n + "t"))}</h3><p class="muted small">${esc(t("step" + n + "d"))}</p></div>`).join("")}
    </div>
  </section>

  <section class="block wrap" style="max-width:56rem">
    <h2 class="title">${esc(t("faqTitle"))}</h2>
    ${[1, 2, 3, 4, 5, 6].map((n) => `<details class="faq"><summary>${esc(t("faq" + n + "q"))}</summary>
      <p class="muted">${esc(t("faq" + n + "a"))}</p></details>`).join("")}
  </section>

  <section class="block wrap">
    <div class="panel" style="background:var(--accent);color:#fff">
      <h2 style="margin-top:0">${esc(t("contactTitle"))}</h2>
      <p style="color:#dbeafe" class="small">${esc(t("contactSub"))}</p>
      <div style="display:flex;flex-wrap:wrap;gap:.6rem;margin-top:1rem">
        ${s.contactPhone ? `<a class="btn green" href="${esc(waLink(s.contactPhone))}" target="_blank" rel="noreferrer">💬 ${esc(t("whatsapp"))} ${esc(s.contactPhone)}</a>
        <a class="btn" href="tel:${esc(s.contactPhone.replace(/\s/g, ""))}">📞 ${esc(t("call"))}</a>` : ""}
        ${s.contactEmail ? `<a class="btn" href="mailto:${esc(s.contactEmail)}">✉ ${esc(s.contactEmail)}</a>` : ""}
        ${s.facebookLink ? `<a class="btn" href="${esc(s.facebookLink)}" target="_blank" rel="noreferrer">${esc(t("facebook"))}</a>` : ""}
      </div>
    </div>
  </section>`;
}

function countdownHtml(course) {
  const d = course.data;
  const status = statusOf(d);
  if (status === "closed" || status === "full") {
    return `<div class="panel" style="background:#f1f5f9;font-weight:700;color:#475569">${esc(t("closedLabel"))}${d.closingDate ? " · " + esc(fmtDate(d.closingDate)) : ""}</div>`;
  }
  const target = status === "coming_soon" && d.applicationOpenDate
    ? new Date(d.applicationOpenDate + "T00:00:00")
    : d.closingDate ? new Date(d.closingDate + "T23:59:59") : null;
  if (!target || isNaN(target)) return "";
  return `<div class="countdown" data-countdown="${target.toISOString()}" data-status="${status}">
    <span style="font-size:.78rem;font-weight:800;color:#bfdbfe">${esc(status === "coming_soon" ? t("opensInLabel") : t("countdownLabel"))}</span>
    <div class="cells"></div>
    ${status === "coming_soon" && d.closingDate ? `<p style="border-top:1px solid rgba(255,255,255,.25);padding-top:.5rem;margin:.6rem 0 0;font-size:.82rem;font-weight:700;color:#dbeafe">
      ${esc(t("closingDate"))}: ${esc(fmtDate(d.closingDate))}${urgencyLabel(d) ? " · " + esc(urgencyLabel(d)) : ""}</p>` : ""}
  </div>`;
}
function tickCountdown() {
  const el = $("[data-countdown]");
  if (!el) return;
  const target = new Date(el.dataset.countdown);
  const diff = Math.max(0, target - new Date());
  const days = Math.floor(diff / 864e5), hours = Math.floor(diff % 864e5 / 36e5),
    mins = Math.floor(diff % 36e5 / 6e4), secs = Math.floor(diff % 6e4 / 1e3);
  const pad = (n) => String(n).padStart(2, "0");
  const labels = LANG === "ta" ? ["நாள்", "மணி", "நிமி", "வினா"] : LANG === "si" ? ["දින", "පැය", "මිනි", "තත්"] : ["days", "hrs", "min", "sec"];
  $(".cells", el).innerHTML = [[days, labels[0]], [pad(hours), labels[1]], [pad(mins), labels[2]], [pad(secs), labels[3]]]
    .map(([v, l]) => `<span class="cell"><b>${v}</b><span>${l}</span></span>`).join("");
}

function sectionHtml(title, body) {
  if (!String(body || "").trim()) return "";
  return `<section style="margin-top:2rem"><h2 style="color:var(--accent);font-size:1.15rem">${esc(title)}</h2>
    ${String(body).split("\n").filter(Boolean).map((p) => `<p style="line-height:1.65">${esc(p)}</p>`).join("")}</section>`;
}
function factRow(label, value) {
  if (!String(value || "").trim()) return "";
  return `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`;
}

function detailHtml(course) {
  const d = course.data;
  const inst = findInstitution(institutions(), d);
  const docs = lines(d.documents);
  const steps = lines(d.properSteps);
  const ticks = docTicks[String(course.id)] || [];
  const latest = (d.corrections || [])[d.corrections.length - 1];
  const facts = [
    [t("institution"), d.institution], [t("intake"), d.intakeName],
    [t("category"), categoryLabel(categories(), d.category)],
    [t("qualification"), d.qualification], [t("levelStream"), d.levelStream],
    [t("medium"), d.medium], [t("mode"), d.mode], [t("location"), d.location],
    [t("duration"), d.duration],
    [t("applicationOpens"), d.applicationOpenDate ? fmtDate(d.applicationOpenDate) : ""],
    [t("closingDate"), d.closingDate ? fmtDate(d.closingDate) : ""],
    [t("courseStarts"), d.startDate ? fmtDate(d.startDate) : ""],
    [t("seatsAnnounced"), d.seatsAnnounced], [t("selectionMethod"), d.selectionMethod],
    [t("aptitudeTest"), d.aptitudeDate],
  ];
  return `<div class="wrap" style="padding-top:1rem">
    <button type="button" class="btn small" data-action="home">← ${esc(t("back"))}</button>
    <div class="detailgrid" style="margin-top:1.2rem">
      <div>
        ${d.imageData ? `<img src="${d.imageData}" alt="${esc(d.title)}" style="width:100%;max-height:20rem;object-fit:cover;border-radius:1.4rem;margin-bottom:1.2rem">` : ""}
        <div class="pills">${pillsHtml(course)} ${tagPills(d)}</div>
        <h1 style="color:var(--accent);font-size:1.9rem;line-height:1.25;margin:.8rem 0 .4rem">${esc(d.title)}</h1>
        <p class="muted" style="font-weight:700">${inst && inst.logoData ? `<img src="${inst.logoData}" alt="" style="width:2.2rem;height:2.2rem;object-fit:contain;vertical-align:middle;border-radius:.5rem"> ` : ""}
          ${esc(inst ? instLabel(inst) : d.institution)}${d.intakeName ? " · " + esc(d.intakeName) : ""}
          ${d.views > 0 ? ` · 👁 ${esc(t("viewsCount", { n: d.views }))}` : ""}</p>
        <p class="muted small">${esc(t("lastUpdated"))}: ${esc(fmtDate(String(course.updatedAt || "").slice(0, 10)))}</p>
        ${latest ? `<div class="panel" style="background:#f0f9ff;border-color:#7dd3fc;margin:1rem 0">
          <b>${esc(t("latestCorrection"))} · ${esc(fmtDate(String(latest.at).slice(0, 10)))}</b>
          <p style="margin:.4rem 0 0">${esc(latest.note)}</p></div>` : ""}
        ${countdownHtml(course)}
        <div style="display:flex;flex-wrap:wrap;gap:.55rem;margin-top:1.2rem">
          ${d.officialLink ? `<a class="btn red" style="flex:1;min-width:13rem" href="${esc(d.officialLink)}" target="_blank" rel="noreferrer" data-track="official_apply:${course.id}">${esc(t("officialApply"))} ↗</a>` : ""}
          ${d.noticeLink ? `<a class="btn" href="${esc(d.noticeLink)}" target="_blank" rel="noreferrer" data-track="official_notice:${course.id}">📄 ${esc(t("officialNotice"))}</a>` : ""}
          ${d.noticePdfData ? `<button type="button" class="btn" data-action="view-pdf" data-id="${course.id}">📄 ${esc(t("viewNoticePdf"))}</button>
            <a class="btn" href="${d.noticePdfData}" download="${esc(d.noticePdfName || "official-notice.pdf")}" data-track="notice_pdf_download:${course.id}">⬇ ${esc(t("downloadNoticePdf"))}</a>` : ""}
          <button type="button" class="btn ${favourites.includes(course.id) ? "on" : ""}" data-action="save" data-id="${course.id}" aria-pressed="${favourites.includes(course.id)}">🔖 ${esc(t(favourites.includes(course.id) ? "savedBtn" : "save"))}</button>
          <button type="button" class="btn ${compareIds.includes(course.id) ? "on" : ""}" data-action="compare" data-id="${course.id}" aria-pressed="${compareIds.includes(course.id)}">⇄ ${esc(t(compareIds.includes(course.id) ? "compareAdded" : "compareAdd"))}</button>
        </div>
        <div class="noticebox" style="margin-top:1.2rem">ℹ ${esc(t("disclaimer"))}</div>
        ${sectionHtml(t("eligibility"), d.eligibility)}
        ${sectionHtml(t("subjects"), d.subjects)}
        ${sectionHtml(t("syllabus"), d.syllabus)}
        ${sectionHtml(t("careerPaths"), d.careerPaths)}
        ${sectionHtml(t("scholarship"), d.scholarship)}
        ${docs.length ? `<section style="margin-top:2rem"><h2 style="color:var(--accent);font-size:1.15rem">${esc(t("documentsNeeded"))}</h2>
          <p class="muted small">${esc(t("documentsSub"))}</p>
          ${docs.map((doc) => `<label class="doc ${ticks.includes(doc) ? "done" : ""}">
            <input type="checkbox" data-doc="${esc(doc)}" data-course="${course.id}" ${ticks.includes(doc) ? "checked" : ""}>
            <span>${esc(doc)}</span></label>`).join("")}</section>` : ""}
        <section class="panel" style="margin-top:2rem;border-width:2px">
          <h2 style="color:var(--accent);margin-top:0">${esc(t("properWay"))}</h2>
          ${steps.length ? `<ol class="steps">${steps.map((step, i) => `<li><span class="n">${i + 1}</span><span>${esc(step)}</span></li>`).join("")}</ol>`
            : `<p class="muted">${esc(t("notAnnounced"))}</p>`}
          <dl class="facts" style="border-top:1px solid var(--border);padding-top:1rem;margin-top:1rem">
            ${factRow(t("formWhere"), d.formWhere)}${factRow(t("submitHow"), d.submitHow)}${factRow(t("paymentMethod"), d.paymentMethod)}
          </dl>
          <div style="display:flex;flex-wrap:wrap;gap:.55rem;margin-top:1.1rem">
            ${d.officialLink ? `<a class="btn red" href="${esc(d.officialLink)}" target="_blank" rel="noreferrer" data-track="official_apply:${course.id}">${esc(t("officialApply"))} ↗</a>` : ""}
            ${d.institutionWebsite ? `<a class="btn" href="${esc(d.institutionWebsite)}" target="_blank" rel="noreferrer" data-track="official_notice:${course.id}:institution-website">${esc(t("institutionWebsite"))} ↗</a>` : ""}
          </div>
        </section>
        ${sectionHtml(t("importantNotices"), d.notices)}
      </div>
      <aside style="display:grid;gap:1.2rem;align-content:start">
        <div class="panel"><dl class="facts" style="margin:0">
          ${facts.map(([k, v]) => factRow(k, v)).join("")}</dl></div>
        <div class="panel"><h2 style="color:var(--accent);margin-top:0;font-size:1.05rem">${esc(t("fees"))}</h2>
          <dl class="facts" style="margin:0">
            ${factRow(t("applicationFee"), d.applicationFee)}${factRow(t("courseFee"), d.courseFee)}${factRow(t("installments"), d.installments)}
          </dl><p class="muted small" style="font-weight:700">${esc(t("feeAsAnnounced"))}</p></div>
        ${(d.officialPhone || d.officialEmail || d.officialAddress) ? `<div class="panel">
          <h2 style="color:var(--accent);margin-top:0;font-size:1.05rem">${esc(t("officialContact"))}</h2>
          ${d.officialPhone ? `<p><a href="tel:${esc(d.officialPhone.replace(/[^\d+]/g, ""))}" style="font-weight:800">📞 ${esc(d.officialPhone)}</a></p>` : ""}
          ${d.officialEmail ? `<p><a href="mailto:${esc(d.officialEmail)}" style="font-weight:800">✉ ${esc(d.officialEmail)}</a></p>` : ""}
          ${d.officialAddress ? `<p class="muted">📍 ${esc(d.officialAddress)}</p>` : ""}</div>` : ""}
        <div class="panel"><h2 style="color:var(--accent);margin-top:0;font-size:1.05rem">${esc(t("share"))}</h2>
          <div style="display:grid;gap:.55rem">
            <button type="button" class="btn" data-action="copy-caption" data-id="${course.id}">⧉ ${esc(t("copyCaption"))}</button>
            <button type="button" class="btn" data-action="share" data-id="${course.id}">↗ ${esc(t("share"))}</button>
            <button type="button" class="btn" data-action="reminder" data-id="${course.id}">🔔 ${esc(t("addReminder"))}</button>
            <button type="button" class="btn" data-action="download-pdf" data-id="${course.id}">⬇ ${esc(t("downloadPdf"))}</button>
            <button type="button" class="btn" data-action="poster" data-id="${course.id}">🖨 ${esc(t("poster"))}</button>
          </div>
          ${(d.sourceName || d.sourceLink || d.dateShared) ? `<p class="muted small" style="border-top:1px solid var(--border);padding-top:.8rem">
            ${esc(t("source"))}: ${d.sourceLink ? `<a href="${esc(d.sourceLink)}" target="_blank" rel="noreferrer"><b>${esc(d.sourceName || d.sourceLink)}</b></a>` : `<b>${esc(d.sourceName)}</b>`}
            ${d.dateShared ? ` · ${esc(t("sharedOn"))} ${esc(fmtDate(d.dateShared))}` : ""}</p>` : ""}
        </div>
      </aside>
    </div>
  </div>`;
}

function announcementsHtml() {
  return `<div class="wrap" style="max-width:56rem;padding-top:1.5rem">
    <h1 style="color:var(--accent)">🔔 ${esc(t("announcements"))}
      ${unreadAnn ? `<span class="badge">${esc(t("unreadCount", { n: unreadAnn }))}</span>` : ""}</h1>
    ${announcements.length === 0 ? `<div class="panel" style="text-align:center;padding:3rem 1.5rem">
      <p style="font-size:2rem;margin:0">🔔</p><p class="muted" style="font-weight:700">${esc(t("noAnnouncements"))}</p></div>` : ""}
    ${announcements.map((ann) => {
      const open = openAnn === ann.id;
      const cat = ann.categoryId ? categories().find((c) => c.id === ann.categoryId) : null;
      return `<article class="annitem ${ann.read ? "" : "unread"}">
        <button type="button" class="annhead" data-action="ann-open" data-id="${esc(ann.id)}" aria-expanded="${open}">
          ${ann.read ? "" : `<span class="dot" aria-hidden="true"></span>`}
          <span style="flex:1;min-width:0">
            <span class="pills">
              ${ann.pinned ? `<span class="pill" style="background:#fef3c7;color:#92400e">📌 ${esc(t("pinnedLabel"))}</span>` : ""}
              ${cat ? `<span class="pill" style="background:var(--sky);color:var(--accent)">${esc(categoryLabel(categories(), cat.id))}</span>` : ""}
              <span class="muted small" style="font-weight:700">${esc(fmtDate(ann.publishDate || String(ann.createdAt || "").slice(0, 10)))}</span>
            </span>
            <b style="display:block;margin-top:.35rem;${ann.read ? "" : "color:var(--accent)"}">${esc(ann.title)}</b>
            ${open ? "" : `<span class="muted small" style="display:block;margin-top:.2rem">${esc(String(ann.message).slice(0, 140))}</span>`}
          </span><span aria-hidden="true">${open ? "▴" : "▾"}</span>
        </button>
        ${open ? `<div style="padding:0 1.2rem 1.2rem;line-height:1.65">${String(ann.message).split("\n").filter(Boolean).map((p) => `<p>${esc(p)}</p>`).join("")}</div>` : ""}
      </article>`;
    }).join("")}
  </div>`;
}

function savedHtml() {
  const saved = courses().filter((c) => favourites.includes(c.id));
  return `<div class="wrap" style="padding-top:1.5rem">
    <h1 style="color:var(--accent)">${esc(t("savedTitle"))}</h1>
    ${saved.length === 0 ? `<div class="panel" style="text-align:center;padding:3rem 1.5rem">
      <p style="font-size:2rem;margin:0">🔖</p><p class="muted" style="font-weight:700">${esc(t("savedEmpty"))}</p>
      <button type="button" class="btn primary" data-action="home">${esc(t("home"))}</button></div>`
      : `<div class="grid">${saved.map(cardHtml).join("")}</div>`}
  </div>`;
}

function institutionHtml() {
  const inst = institutions().find((i) => i.id === institutionId);
  if (!inst) return homeHtml();
  const rank = (c) => ["open", "closing_soon"].includes(statusOf(c.data)) ? 0 : statusOf(c.data) === "coming_soon" ? 1 : 2;
  const mine = courses().filter((c) => { const f = findInstitution(institutions(), c.data); return f && f.id === inst.id; })
    .sort((a, b) => rank(a) - rank(b) || String(a.data.closingDate).localeCompare(String(b.data.closingDate)));
  return `<div class="wrap" style="padding-top:1rem">
    <button type="button" class="btn small" data-action="home">← ${esc(t("back"))}</button>
    <div class="panel" style="margin-top:1rem;display:flex;flex-wrap:wrap;gap:1rem;align-items:center">
      ${inst.logoData ? `<img src="${inst.logoData}" alt="" style="width:5rem;height:5rem;object-fit:contain;border-radius:1rem">` : `<span style="font-size:3rem">🏛</span>`}
      <div style="flex:1;min-width:14rem">
        <h1 style="color:var(--accent);margin:0">${esc(instLabel(inst))}</h1>
        <p class="muted" style="font-weight:700">${esc([inst.type, inst.district].filter(Boolean).join(" · "))}</p>
        <div style="display:flex;flex-wrap:wrap;gap:.55rem">
          ${inst.website ? `<a class="btn primary small" href="${esc(inst.website)}" target="_blank" rel="noreferrer">${esc(t("institutionWebsite"))} ↗</a>` : ""}
          ${inst.phone ? `<a class="btn small" href="tel:${esc(inst.phone.replace(/[^\d+]/g, ""))}">📞 ${esc(inst.phone)}</a>` : ""}
          ${inst.email ? `<a class="btn small" href="mailto:${esc(inst.email)}">✉ ${esc(inst.email)}</a>` : ""}
        </div>
      </div>
    </div>
    <h2 class="title" style="margin-top:2rem">${esc(t("institutionIntakes"))}</h2>
    ${mine.length === 0 ? `<p class="muted">${esc(t("noResults"))}</p>` : `<div class="grid">${mine.map(cardHtml).join("")}</div>`}
  </div>`;
}

function compareHtml() {
  if (!showCompare) return "";
  const list = compareIds.map((id) => courses().find((c) => c.id === id)).filter(Boolean);
  const rows = [
    [t("institution"), (d) => d.institution], [t("intake"), (d) => d.intakeName],
    [t("category"), (d) => categoryLabel(categories(), d.category)],
    [t("qualification"), (d) => d.qualification], [t("medium"), (d) => d.medium],
    [t("mode"), (d) => d.mode], [t("location"), (d) => d.location],
    [t("duration"), (d) => d.duration],
    [t("closingDate"), (d) => fmtDate(d.closingDate)],
    [t("courseStarts"), (d) => fmtDate(d.startDate)],
    [t("applicationFee"), (d) => d.applicationFee], [t("courseFee"), (d) => d.courseFee],
    [t("eligibility"), (d) => d.eligibility],
  ];
  return `<div class="modal" role="dialog" aria-modal="true" aria-label="${esc(t("compareTitle"))}">
    <div class="modalbox" style="max-width:64rem">
      <div style="display:flex;align-items:center;gap:.6rem">
        <h2 style="margin:0;flex:1;color:var(--accent)">${esc(t("compareTitle"))}</h2>
        ${list.length ? `<button type="button" class="btn small" data-action="compare-clear">${esc(t("compareClear"))}</button>` : ""}
        <button type="button" class="btn small" data-action="compare-close" aria-label="${esc(t("close"))}">✕</button>
      </div>
      ${list.length === 0 ? `<p class="muted">${esc(t("compareEmpty"))}</p>` : `
      <div style="overflow-x:auto"><table>
        <thead><tr><th></th>${list.map((c) => `<th>${esc(c.data.title)}<br>
          <button type="button" class="btn small" data-action="compare" data-id="${c.id}">${esc(t("remove"))}</button>
          <button type="button" class="btn small primary" data-action="open" data-id="${c.id}">${esc(t("viewDetails"))}</button></th>`).join("")}</tr></thead>
        <tbody>${rows.map(([label, get]) => `<tr><th>${esc(label)}</th>${list.map((c) => `<td>${esc(get(c.data) || "—")}</td>`).join("")}</tr>`).join("")}</tbody>
      </table></div>`}
    </div></div>`;
}

function enterHtml() {
  const s = settings();
  const showContinue = remembered && !showEnterForm;
  return `${headerHtml()}
  <main><div class="enterwrap"><div class="entercard">
    <div class="logo" style="background:#d1fae5;color:#047857;width:3rem;height:3rem;font-size:1.4rem" aria-hidden="true">💬</div>
    <h1 style="color:var(--accent);font-size:1.3rem">${esc(t("enterTitle"))}</h1>
    <p class="muted" style="line-height:1.6">${esc(t("enterSub"))}</p>
    <p class="error" id="enter-error" role="alert" style="display:none"></p>
    ${showContinue ? `
      <button type="button" class="btn green" id="continue-btn" style="width:100%;padding:1rem;font-size:1rem">${esc(t("continueAs", { n: maskPhone(remembered) }))}</button>
      <button type="button" class="btn" data-action="use-new" style="width:100%;margin-top:.7rem;padding:.9rem">${esc(t("useNewNumber"))}</button>
      <button type="button" data-action="forget" style="width:100%;border:0;background:none;color:var(--dim);font-weight:700;padding:.7rem">${esc(t("forgetNumber"))}</button>
    ` : `
      <form id="enter-form">
        <div class="field"><label class="flabel" for="phone-input">${esc(t("whatsappNumber"))}</label>
          <input class="input" id="phone-input" type="tel" inputmode="tel" autocomplete="tel"
            placeholder="${esc(t("whatsappPlaceholder"))}" maxlength="20"></div>
        <button type="submit" class="btn green" id="enter-btn" style="width:100%;padding:1rem;font-size:1rem">${esc(t("enter"))}</button>
        ${remembered ? `<button type="button" data-action="back-continue" style="width:100%;border:0;background:none;color:var(--dim);font-weight:700;padding:.7rem">${esc(t("continueAs", { n: maskPhone(remembered) }))}</button>` : ""}
      </form>`}
    <div style="text-align:center;margin-top:1rem">
      <a href="admin.html" class="muted small" style="font-weight:800">🛡 ${esc(t("admin"))}</a>
    </div>
  </div></div></main>`;
}

function render() {
  clearInterval(countdownTimer);
  const app = $("#app");
  if (!session) { app.innerHTML = enterHtml(); return; }
  let body = "";
  if (view === "detail") {
    const course = courses().find((c) => c.id === detailId);
    body = course ? detailHtml(course) : homeHtml();
  } else if (view === "saved") body = savedHtml();
  else if (view === "announcements") body = announcementsHtml();
  else if (view === "institution") body = institutionHtml();
  else body = homeHtml();
  const s = settings();
  app.innerHTML = `${headerHtml()}<main>${body}</main>
    <footer class="site"><div class="wrap">
      <p style="font-weight:700;color:#92400e">ℹ ${esc(t("footerDisclaimer"))}</p>
      <p class="muted small">${esc(s.pageName || "")} · ${esc(t("footerNote"))}</p>
    </div></footer>
    ${bottomNav()}${compareHtml()}`;
  tickCountdown();
  countdownTimer = setInterval(tickCountdown, 1000);
  const search = $("#search-input");
  if (search && document.activeElement !== search && query) { /* keep value */ }
}

async function loadAnnouncements() {
  if (!session) return;
  try {
    const res = await api("announcements", { token: session.token });
    announcements = res.announcements; unreadAnn = res.unread;
  } catch {}
}
async function enter(rawPhone, btn) {
  const phone = normalisePhone(rawPhone);
  const err = $("#enter-error");
  if (!phone) {
    if (err) { err.textContent = t("invalidNumber"); err.style.display = "block"; }
    return;
  }
  if (btn) { btn.disabled = true; btn.innerHTML = `<span class="spinner" aria-hidden="true"></span> ${esc(t("entering"))}`; }
  try {
    const res = await api("studentLogin", { phone, lang: LANG, device: deviceLabel() });
    session = { token: res.token, phone: res.phone, masked: res.masked };
    localStorage.setItem("intake-student-session", JSON.stringify(session));
    localStorage.setItem("intake-remembered-phone", res.phone);
    remembered = res.phone;
    favourites = [...new Set([...favourites, ...(res.savedIds || [])])];
    localStorage.setItem("intake-favourites", JSON.stringify(favourites));
    if (res.eligibility && LEVELS.includes(res.eligibility)) level = res.eligibility;
    showEnterForm = false; view = "home";
    syncPrefs();
    await loadAnnouncements();
    render();
    window.scrollTo({ top: 0 });
  } catch (e) {
    if (err) { err.textContent = /valid Sri Lanka/i.test(e.message) ? t("invalidNumber") : e.message; err.style.display = "block"; }
    if (btn) { btn.disabled = false; btn.textContent = btn.id === "continue-btn" ? t("continueAs", { n: maskPhone(remembered) }) : t("enter"); }
  }
}
function exitStudent(showForm) {
  if (session) api("studentLogout", { token: session.token }).catch(() => {});
  localStorage.removeItem("intake-student-session");
  session = null; showEnterForm = showForm; view = "home"; detailId = null;
  announcements = []; unreadAnn = 0;
  render(); window.scrollTo({ top: 0 });
}
function openCourse(id) {
  detailId = id; view = "detail"; showCompare = false;
  track("course_view", id);
  const course = courses().find((c) => c.id === id);
  if (course) course.data.views = (course.data.views || 0) + 1;
  render(); window.scrollTo({ top: 0 });
}
function downloadIcs(course) {
  const d = course.data;
  const date = (d.closingDate || d.startDate || "").replace(/-/g, "");
  if (!date) return false;
  const escIcs = (v) => String(v).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//New Intake Announcements//EN", "BEGIN:VEVENT",
    `UID:intake-${course.id}@announcements`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").split(".")[0]}Z`,
    `DTSTART;VALUE=DATE:${date}`,
    `SUMMARY:${escIcs("Application closing: " + d.title + " — " + d.institution)}`,
    `DESCRIPTION:${escIcs("Apply through the official channel before the closing date. " + (d.officialLink || ""))}`,
    "BEGIN:VALARM", "TRIGGER:-P1D", "ACTION:DISPLAY", "DESCRIPTION:Application closing tomorrow", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  downloadBlob(`closing-reminder-${course.id}.ics`, new Blob([ics], { type: "text/calendar" }));
  return true;
}
function downloadPdf(course) {
  const d = course.data;
  const rows = [
    ["Institution", d.institution], ["Intake", d.intakeName], ["Qualification", d.qualification],
    ["Category", categoryLabel(categories(), d.category)], ["Medium / Mode", `${d.medium} / ${d.mode}`],
    ["Location", d.location], ["Duration", d.duration],
    ["Applications open", fmtDate(d.applicationOpenDate)], ["Application closing date", fmtDate(d.closingDate)],
    ["Course starts", fmtDate(d.startDate)], ["Eligibility", d.eligibility],
    ["Application fee", d.applicationFee], ["Course fee", d.courseFee],
    ["Documents", lines(d.documents).join("; ")],
    ["Official application link", d.officialLink], ["Official notice", d.noticeLink],
    ["Official phone", d.officialPhone],
  ].filter(([, v]) => v && v !== "—");
  const wrap = (text, width) => {
    const words = String(text).split(/\s+/); const out = []; let line = "";
    for (const w of words) {
      if ((line + " " + w).trim().length > width) { if (line) out.push(line); line = w; }
      else line = (line + " " + w).trim();
    }
    if (line) out.push(line);
    return out.length ? out : [""];
  };
  const clean = (v) => String(v).replace(/[^\x20-\x7E]/g, "-").replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  const textLines = [{ text: "NEW INTAKE ANNOUNCEMENT" + (course.isSample ? " (SAMPLE)" : ""), size: 11, bold: true }];
  wrap(d.title, 52).forEach((l) => textLines.push({ text: l, size: 17, bold: true }));
  textLines.push({ text: d.institution, size: 12 }, { text: "", size: 10 });
  for (const [k, v] of rows) wrap(`${k}: ${v}`, 92).forEach((l) => textLines.push({ text: l, size: 10 }));
  const steps = lines(d.properSteps);
  if (steps.length) {
    textLines.push({ text: "", size: 10 }, { text: "Proper way to apply (official):", size: 11, bold: true });
    steps.forEach((s, i) => wrap(`${i + 1}. ${s}`, 92).forEach((l) => textLines.push({ text: l, size: 10 })));
  }
  textLines.push({ text: "", size: 10 });
  wrap(t("disclaimer"), 92).forEach((l) => textLines.push({ text: l, size: 9, bold: true }));
  const pages = [];
  for (let i = 0; i < textLines.length; i += 46) pages.push(textLines.slice(i, i + 46));
  const objects = [], pageIds = [];
  pages.forEach((pageLines, pi) => {
    const contentId = 5 + pi * 2, pageId = 6 + pi * 2;
    pageIds.push(pageId);
    let y = 800, stream = "";
    for (const l of pageLines) {
      y -= l.size + 6;
      if (l.text) stream += `BT /${l.bold ? "F2" : "F1"} ${l.size} Tf 48 ${y} Td (${clean(l.text)}) Tj ET\n`;
    }
    objects[contentId] = `<< /Length ${stream.length} >>\nstream\n${stream}endstream`;
    objects[pageId] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`;
  });
  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => id + " 0 R").join(" ")}] /Count ${pageIds.length} >>`;
  objects[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";
  objects[4] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>";
  let pdf = "%PDF-1.4\n"; const offsets = [0];
  const maxId = Math.max(...Object.keys(objects).map(Number));
  for (let id = 1; id <= maxId; id++) { offsets[id] = pdf.length; pdf += `${id} 0 obj\n${objects[id] || "<<>>"}\nendobj\n`; }
  const xref = pdf.length;
  pdf += `xref\n0 ${maxId + 1}\n0000000000 65535 f \n`;
  for (let id = 1; id <= maxId; id++) pdf += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${maxId + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  downloadBlob(`intake-${course.id}.pdf`, new Blob([pdf], { type: "application/pdf" }));
}
function openPoster(course) {
  const d = course.data;
  const rows = [
    [t("institution"), d.institution], [t("intake"), d.intakeName],
    [t("closingDate"), fmtDate(d.closingDate)], [t("courseStarts"), fmtDate(d.startDate)],
    [t("duration"), d.duration], [t("medium"), d.medium], [t("mode"), d.mode],
    [t("applicationFee"), d.applicationFee], [t("courseFee"), d.courseFee],
    [t("officialApply"), d.officialLink], [t("phone"), d.officialPhone],
  ].filter(([, v]) => v && v !== "—")
    .map(([k, v]) => `<tr><td style="padding:6px 10px;color:#5b6b82;font-weight:600;white-space:nowrap;vertical-align:top">${esc(k)}</td><td style="padding:6px 10px;font-weight:700">${esc(v)}</td></tr>`).join("");
  const steps = lines(d.properSteps);
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(d.title)}</title></head>
  <body style="font-family:Arial,sans-serif;margin:0;background:#f7f9fc;color:#12233f">
  <div style="max-width:760px;margin:24px auto;background:#fff;border-radius:20px;overflow:hidden;border:1px solid #dde5f0">
  <div style="background:#0b2a5b;color:#fff;padding:28px">
  <p style="margin:0;font-weight:800;letter-spacing:1px">NEW INTAKE ANNOUNCEMENT${course.isSample ? " (SAMPLE)" : ""}</p>
  <h1 style="margin:10px 0 4px;font-size:30px">${esc(d.title)}</h1>
  <p style="margin:0;color:#cfe0fb;font-weight:600">${esc(d.institution)}${d.intakeName ? " · " + esc(d.intakeName) : ""}</p></div>
  <div style="padding:20px 28px"><table style="border-collapse:collapse;width:100%">${rows}</table>
  ${d.eligibility ? `<h2>${esc(t("eligibility"))}</h2><p>${esc(d.eligibility)}</p>` : ""}
  ${steps.length ? `<h2>${esc(t("properWay"))}</h2><ol>${steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>` : ""}
  <p style="background:#fffbeb;border:1px solid #fcd34d;border-radius:12px;padding:14px;font-weight:700">${esc(t("disclaimer"))}</p>
  <p><button id="print-btn" style="background:#0b2a5b;color:#fff;border:0;border-radius:10px;padding:12px 20px;font-weight:800;cursor:pointer">${esc(t("downloadPoster"))}</button></p>
  </div></div>
  <script>document.getElementById("print-btn").addEventListener("click",function(){window.print();});<\/script>
  </body></html>`;
  const blob = new Blob([html], { type: "text/html" });
  window.open(URL.createObjectURL(blob), "_blank");
}

document.addEventListener("click", async (e) => {
  const trackEl = e.target.closest("[data-track]");
  if (trackEl) {
    const [type, courseId, detail] = trackEl.dataset.track.split(":");
    track(type, courseId ? Number(courseId) : null, detail || "");
  }
  const el = e.target.closest("[data-action]");
  if (!el) return;
  const action = el.dataset.action;
  const id = Number(el.dataset.id || 0);
  const course = courses().find((c) => c.id === id);
  if (action === "lang") {
    LANG = el.dataset.lang; localStorage.setItem("intake-lang", LANG); render();
  } else if (action === "home") { view = "home"; detailId = null; institutionId = null; render(); window.scrollTo({ top: 0 }); }
  else if (action === "nav-saved") { view = "saved"; detailId = null; render(); window.scrollTo({ top: 0 }); }
  else if (action === "nav-announcements") { view = "announcements"; detailId = null; loadAnnouncements().then(render); render(); window.scrollTo({ top: 0 }); }
  else if (action === "nav-compare") { showCompare = true; render(); }
  else if (action === "nav-admin") { location.href = "admin.html"; }
  else if (action === "compare-close") { showCompare = false; render(); }
  else if (action === "compare-clear") { compareIds = []; localStorage.setItem("intake-compare", "[]"); render(); }
  else if (action === "open") openCourse(id);
  else if (action === "institution") {
    institutionId = el.dataset.id; view = "institution";
    const inst = institutions().find((i) => i.id === institutionId);
    track("institution_view", null, inst ? inst.nameEn : "");
    render(); window.scrollTo({ top: 0 });
  } else if (action === "save" && course) {
    const removing = favourites.includes(id);
    favourites = removing ? favourites.filter((x) => x !== id) : [...favourites, id];
    localStorage.setItem("intake-favourites", JSON.stringify(favourites));
    track(removing ? "unsave" : "save", id); syncPrefs(); render();
  } else if (action === "compare" && course) {
    if (compareIds.includes(id)) compareIds = compareIds.filter((x) => x !== id);
    else if (compareIds.length >= 3) { toast(t("compareMax")); return; }
    else { compareIds = [...compareIds, id]; track("compare_add", id); }
    localStorage.setItem("intake-compare", JSON.stringify(compareIds)); render();
  } else if (action === "level") {
    level = level === el.dataset.level ? "" : el.dataset.level;
    if (level) localStorage.setItem("intake-level", level); else { localStorage.removeItem("intake-level"); onlyEligible = false; }
    track("eligibility", null, level || "cleared"); syncPrefs(); render();
  } else if (action === "clear-filters") {
    query = ""; fCategory = fInstitution = fTag = fMedium = fMode = fStatus = "all";
    onlyEligible = false; newOnly = false; render();
  } else if (action === "view-new") {
    newOnly = true; render();
    const list = $("#list-section"); if (list) list.scrollIntoView({ behavior: "smooth" });
  } else if (action === "mark-seen") {
    lastVisit = Date.now(); localStorage.setItem("intake-last-visit", String(lastVisit));
    newOnly = false; render();
  } else if (action === "ann-open") {
    const ann = announcements.find((a) => a.id === el.dataset.id);
    openAnn = openAnn === el.dataset.id ? null : el.dataset.id;
    if (ann && !ann.read && session) {
      ann.read = true; unreadAnn = Math.max(0, unreadAnn - 1);
      api("markRead", { token: session.token, id: ann.id }).catch(() => {});
    }
    render();
  } else if (action === "copy-caption" && course) {
    track("caption_copy", id);
    if (await copyText(buildCaption(course, categories()))) toast(t("captionCopied"));
  } else if (action === "share" && course) {
    track("share", id);
    const text = buildCaption(course, categories());
    if (navigator.share) { try { await navigator.share({ title: course.data.title, text }); return; } catch {} }
    if (await copyText(text)) toast(t("captionCopied"));
  } else if (action === "reminder" && course) {
    track("reminder", id);
    if (downloadIcs(course)) toast(t("reminderSaved"));
  } else if (action === "download-pdf" && course) {
    track("pdf_download", id); downloadPdf(course);
  } else if (action === "poster" && course) {
    track("poster", id); openPoster(course);
  } else if (action === "view-pdf" && course) {
    track("notice_pdf_view", id);
    const blob = await (await fetch(course.data.noticePdfData)).blob();
    window.open(URL.createObjectURL(blob), "_blank");
  } else if (action === "use-new") { showEnterForm = true; render(); }
  else if (action === "back-continue") { showEnterForm = false; render(); }
  else if (action === "forget") {
    localStorage.removeItem("intake-remembered-phone"); remembered = ""; showEnterForm = true; render();
  } else if (action === "change-number") exitStudent(true);
  else if (action === "logout") exitStudent(false);
});

document.addEventListener("input", (e) => {
  if (e.target.id === "search-input") {
    query = e.target.value;
    const pos = e.target.selectionStart;
    render();
    const input = $("#search-input");
    if (input) { input.focus(); input.setSelectionRange(pos, pos); }
    clearTimeout(searchTimer);
    const q = query.trim();
    if (q.length >= 3 && q !== lastSearchTracked) {
      searchTimer = setTimeout(() => {
        lastSearchTracked = q;
        track("search", null, q + "\t" + filteredCourses().length);
      }, 1200);
    }
  }
});
document.addEventListener("change", (e) => {
  const filter = e.target.dataset && e.target.dataset.filter;
  if (filter) {
    const v = e.target.value;
    if (filter === "category") { fCategory = v; track("filter_category", null, v); }
    if (filter === "institution") { fInstitution = v; track("filter_institution", null, v); }
    if (filter === "tag") fTag = v;
    if (filter === "medium") fMedium = v;
    if (filter === "mode") fMode = v;
    if (filter === "status") fStatus = v;
    if (filter === "sort") sortBy = v;
    render();
    return;
  }
  if (e.target.id === "only-eligible") { onlyEligible = e.target.checked; render(); return; }
  if (e.target.dataset && e.target.dataset.doc !== undefined) {
    const key = e.target.dataset.course;
    const list = docTicks[key] || [];
    docTicks[key] = e.target.checked ? [...list, e.target.dataset.doc] : list.filter((d) => d !== e.target.dataset.doc);
    localStorage.setItem("intake-doc-ticks", JSON.stringify(docTicks));
    render();
  }
});
document.addEventListener("submit", (e) => {
  if (e.target.id === "enter-form") {
    e.preventDefault();
    enter($("#phone-input").value, $("#enter-btn"));
  }
});
document.addEventListener("click", (e) => {
  if (e.target.id === "continue-btn") enter(remembered, e.target);
});

(async function init() {
  await loadConfig();
  // Cached announcements for instant repeat open; refreshed in background.
  try {
    const cached = JSON.parse(localStorage.getItem("intake-site-cache-v1") || "null");
    if (cached && cached.data) site = cached.data;
  } catch {}
  render();
  try {
    const fresh = await api("getSite", {});
    site = fresh;
    try { localStorage.setItem("intake-site-cache-v1", JSON.stringify({ at: Date.now(), data: fresh })); } catch {}
  } catch (err) {
    if (!site) toast(t("loadError"));
  }
  if (session) {
    try {
      const res = await api("studentSession", { token: session.token });
      if (!res.valid) {
        localStorage.removeItem("intake-student-session");
        session = null;
      } else {
        favourites = [...new Set([...favourites, ...(res.savedIds || [])])];
        if (res.eligibility && LEVELS.includes(res.eligibility)) level = res.eligibility;
        await loadAnnouncements();
      }
    } catch {}
  }
  render();
})();
