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

// ================= Admin page =================
const MEDIUMS = ["Tamil", "Sinhala", "English", "Tamil / Sinhala", "Tamil / English", "Sinhala / English", "All mediums"];
const MODES = ["Physical", "Online", "Hybrid"];
const THEMES = ["navy", "crimson", "teal", "violet", "amber", "green"];
const LEVELS = ["grade-9-10", "ol", "al", "nvq", "diploma", "degree", "other"];
const levelKey = (lv) => "level_" + (lv === "grade-9-10" ? "grade910" : lv);
const COLORS = ["#0b2a5b", "#1450a8", "#d9232e", "#0d9488", "#7c3aed", "#d97706", "#16a34a", "#0891b2", "#db2777", "#64748b"];
const EVENT_LABEL = {
  login: "Entry", course_view: "Viewed course", official_apply: "Official apply link",
  official_notice: "Official notice link", notice_pdf_view: "Viewed notice PDF",
  notice_pdf_download: "Downloaded notice PDF", caption_copy: "Copied caption", share: "Shared",
  save: "Saved course", unsave: "Removed save", compare_add: "Added to compare",
  poster: "Poster / print", pdf_download: "Downloaded details PDF", follow: "Follow button",
  search: "Search", filter_category: "Category filter", filter_institution: "Institution filter",
  eligibility: "Eligibility selected", reminder: "Closing-date reminder", institution_view: "Viewed institution",
};
const FIELDS = [
  ["secBasic", [
    ["title", "f_title", "text"], ["institution", "f_institution", "institution"],
    ["intakeName", "f_intakeName", "text"], ["category", "f_category", "category"],
    ["qualification", "f_qualification", "text"], ["levelStream", "f_levelStream", "text"],
    ["medium", "f_medium", "select", MEDIUMS], ["mode", "f_mode", "select", MODES],
    ["location", "f_location", "text"], ["duration", "f_duration", "text"],
    ["subjects", "f_subjects", "textarea"],
  ]],
  ["secDatesFees", [
    ["applicationOpenDate", "f_applicationOpenDate", "date"], ["closingDate", "f_closingDate", "date"],
    ["startDate", "f_startDate", "date"], ["applicationFee", "f_applicationFee", "text"],
    ["courseFee", "f_courseFee", "text"], ["installments", "f_installments", "textarea"],
    ["seatsAnnounced", "f_seatsAnnounced", "text"], ["selectionMethod", "f_selectionMethod", "textarea"],
    ["aptitudeDate", "f_aptitudeDate", "text"], ["scholarship", "f_scholarship", "textarea"],
  ]],
  ["secEligibility", [
    ["eligibility", "f_eligibility", "textarea"], ["documents", "f_documents", "textarea"],
    ["syllabus", "f_syllabus", "textarea"], ["careerPaths", "f_careerPaths", "textarea"],
    ["notices", "f_notices", "textarea"],
  ]],
  ["secProperWay", [
    ["properSteps", "f_properSteps", "textarea"], ["officialLink", "f_officialLink", "url"],
    ["noticeLink", "f_noticeLink", "url"], ["institutionWebsite", "f_institutionWebsite", "url"],
    ["formWhere", "f_formWhere", "textarea"], ["submitHow", "f_submitHow", "textarea"],
    ["paymentMethod", "f_paymentMethod", "textarea"], ["officialPhone", "f_officialPhone", "tel"],
    ["officialEmail", "f_officialEmail", "email"], ["officialAddress", "f_officialAddress", "textarea"],
  ]],
  ["secSource", [
    ["sourceName", "f_sourceName", "text"], ["sourceLink", "f_sourceLink", "url"],
    ["dateShared", "f_dateShared", "date"],
  ]],
];
function emptyCourse() {
  return {
    title: "", institution: "", intakeName: "", category: "diploma", qualification: "",
    levelStream: "", subjects: "", eligibility: "", medium: "English", mode: "Physical",
    location: "", duration: "", startDate: "", applicationOpenDate: "", closingDate: "",
    applicationFee: "", courseFee: "", installments: "", seatsAnnounced: "",
    selectionMethod: "", aptitudeDate: "", documents: "", syllabus: "", careerPaths: "",
    scholarship: "", properSteps: "", officialLink: "", noticeLink: "", institutionWebsite: "",
    officialPhone: "", officialEmail: "", officialAddress: "", formWhere: "", submitHow: "",
    paymentMethod: "", sourceName: "", sourceLink: "", dateShared: colomboToday(), notices: "",
    theme: "navy", statusOverride: "auto", featured: false, featuredOrder: 0, tags: [],
    verified: false, eligibilityLevels: [], institutionId: "", imageKey: "", imageData: "",
    noticePdfKey: "", noticePdfName: "", noticePdfData: "", archived: false, corrections: [], views: 0,
  };
}

let token = sessionStorage.getItem("intake-admin-token") || "";
let pinSet = false;
let data = null;
let tab = "posts";
let postSearch = "";
let selectedIds = [];
let editingId = null;
let form = emptyCourse();
let formPublished = true;
let correctionNote = "";
let pasteResult = null;
let confirmBox = null;
let saveWarning = null;
let nextBatchFor = null, batchMonths = 6, batchClosing = "", batchName = "";
let editingCatId = null, catForm = null;
let editingTagId = null, tagForm = null;
let editingInstId = null, instForm = null;
let editingAnnId = null, annForm = null;
let studentSearch = "", studentFilter = "all", studentCourse = "", studentSort = "lastLogin", studentLimit = 20;
let studentDetailId = null;
let chartDays = 14, inactiveDays = 30, closingDays = 7, courseSort = "clickRate";
let viewersFor = null, reminderFor = null;
let interestKind = "course", interestTarget = "";
let interestTemplate = "Hello! You viewed {course} ({institution}). Applications close on {closingDate}. Apply through the official channel here: {officialLink}";
let reminderTemplate = "Reminder: {course} ({institution}) applications close on {closingDate}. Apply through the official channel before the closing date: {officialLink}";
let inactiveTemplate = "Hello! New course intakes have been shared. Open the announcements page to see the latest called intakes and apply through each institution's official channel.";

const courses = () => (data ? data.courses : []);
const categories = () => (data ? data.categories : []);
const tags = () => (data ? data.tags || [] : []);
const institutions = () => (data ? data.institutions : []);
const announcements = () => (data ? data.announcements || [] : []);
const students = () => (data ? data.students || [] : []);
const events = () => (data ? data.events || [] : []);
const marks = () => (data ? data.marks || {} : {});

async function saveState() {
  await api("adminSave", {
    token,
    state: {
      settings: data.settings, categories: data.categories,
      hideEmptyCategories: data.hideEmptyCategories, tags: data.tags,
      institutions: data.institutions, announcements: data.announcements,
      courses: data.courses,
    },
  });
}
async function reload() {
  data = await api("adminData", { token });
}
async function run(fn) {
  try { await fn(); await reload(); render(); }
  catch (e) { toast(e.message); }
}
function slugify(name, existing) {
  const base = String(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "item";
  let id = base, n = 2;
  while (existing.some((x) => x.id === id)) id = `${base}-${n++}`;
  return id;
}
function langButtons() {
  return `<div class="langs" role="group" aria-label="${esc(t("language"))}">
    ${[["en", "English"], ["ta", "தமிழ்"], ["si", "සිංහල"]].map(([code, label]) =>
      `<button type="button" data-action="lang" data-lang="${code}" class="${LANG === code ? "on" : ""}">${label}</button>`).join("")}
  </div>`;
}

function authHtml() {
  return `<header class="top"><div class="wrap topbar">
      <span class="logo" aria-hidden="true">🎓</span>
      <span class="brand"><b>${esc(t("adminTitle"))}</b></span>${langButtons()}
    </div></header>
  <main><div class="enterwrap">
    <a class="btn small" href="index.html">← ${esc(t("backToSite"))}</a>
    <div class="entercard" style="margin-top:1.2rem">
      <div class="logo" style="background:var(--sky);color:var(--accent);width:3rem;height:3rem;font-size:1.3rem" aria-hidden="true">🔒</div>
      <h1 style="font-size:1.25rem">${esc(pinSet ? `${t("adminTitle")} — ${t("enter")}` : t("setPinTitle"))}</h1>
      ${pinSet ? "" : `<p class="muted" style="line-height:1.6">${esc(t("setPinSub"))}</p>`}
      ${DEMO ? `<p class="noticebox">Demo mode: data/config.json has no Google Sheets /exec URL yet, so everything is stored only in this browser on this device. Add the /exec URL for central data across phones (see SETUP-GUIDE.txt).</p>` : ""}
      <p class="error" id="auth-error" role="alert" style="display:none"></p>
      <form id="auth-form">
        <div class="field"><label class="flabel" for="pin-input">${esc(t("enterPin"))}</label>
          <input class="input" id="pin-input" type="password" inputmode="numeric" autocomplete="off" maxlength="6"
            style="text-align:center;font-size:1.5rem;letter-spacing:.5em"></div>
        ${pinSet ? "" : `<div class="field"><label class="flabel" for="pin-input2">${esc(t("confirmPin"))}</label>
          <input class="input" id="pin-input2" type="password" inputmode="numeric" autocomplete="off" maxlength="6"
            style="text-align:center;font-size:1.5rem;letter-spacing:.5em"></div>`}
        <button type="submit" class="btn primary" id="auth-btn" style="width:100%;padding:.9rem">
          ${esc(pinSet ? t("enter") : t("setPinBtn"))}</button>
      </form>
    </div>
  </div></main>`;
}

function statsHtml() {
  const all = courses();
  const stats = [
    ["totalPosts", all.length],
    ["openPosts", all.filter((c) => c.published && ["open", "closing_soon"].includes(statusOf(c.data))).length],
    ["closingSoon7", all.filter((c) => c.published && statusOf(c.data) === "closing_soon").length],
    ["drafts", all.filter((c) => !c.published).length],
    ["verifiedPosts", all.filter((c) => c.data.verified).length],
  ];
  return `<div class="statgrid">${stats.map(([k, v]) =>
    `<div class="stat"><b>${v}</b><span>${esc(t(k))}</span></div>`).join("")}</div>`;
}

function postsHtml() {
  const q = postSearch.trim().toLowerCase();
  const list = courses().filter((c) => {
    if (!q) return true;
    const cat = findCategory(categories(), c.data.category);
    return `${c.data.title} ${c.data.institution} ${c.data.category} ${cat ? cat.nameEn : ""}`.toLowerCase().includes(q);
  });
  return `<p class="muted small">${esc(t("archiveHint"))}</p>
  <input class="input" id="post-search" aria-label="${esc(t("searchPosts"))}" placeholder="${esc(t("searchPosts"))}" value="${esc(postSearch)}">
  <div class="panel" style="margin-top:1rem;padding:.8rem 1rem;display:flex;flex-wrap:wrap;gap:.5rem;align-items:center">
    <label style="display:flex;align-items:center;gap:.5rem;font-weight:800;font-size:.9rem">
      <input type="checkbox" id="select-all" style="width:1.2rem;height:1.2rem;accent-color:var(--accent)"
        ${list.length && list.every((c) => selectedIds.includes(c.id)) ? "checked" : ""}>
      ${esc(t("bulkSelectAll"))}</label>
    <span class="pill" style="background:var(--sky);color:var(--accent)" role="status">${esc(t("bulkSelected", { n: selectedIds.length }))}</span>
    ${selectedIds.length ? `
      ${[["close", "bulkClose"], ["archive", "bulkArchive"], ["unarchive", "bulkUnarchive"], ["delete", "bulkDelete"]]
        .map(([a, l]) => `<button type="button" class="btn small" data-action="bulk" data-bulk="${a}" ${a === "delete" ? 'style="color:var(--crimson)"' : ""}>${esc(t(l))}</button>`).join("")}
      <button type="button" class="btn small" data-action="bulk-export-json">⬇ ${esc(t("bulkExportJson"))}</button>
      <button type="button" class="btn small" data-action="bulk-export-csv">⬇ ${esc(t("bulkExportCsv"))}</button>
      <button type="button" class="btn small" data-action="bulk-clear">${esc(t("clearSelection"))}</button>` : ""}
  </div>
  <div style="margin-top:1rem">
  ${list.map((course) => {
    const d = course.data;
    const status = statusOf(d);
    const score = qualityScore(d);
    return `<div class="rowitem">
      <div style="display:flex;flex-wrap:wrap;gap:.6rem;align-items:flex-start">
        <input type="checkbox" data-select="${course.id}" aria-label="${esc(t("selectPost"))}: ${esc(d.title)}"
          ${selectedIds.includes(course.id) ? "checked" : ""} style="width:1.25rem;height:1.25rem;margin-top:.2rem;accent-color:var(--accent)">
        <div style="flex:1;min-width:12rem">
          <b>${esc(d.title)}</b>
          <p class="muted small" style="margin:.25rem 0 0">${esc(d.institution)}${d.intakeName ? " · " + esc(d.intakeName) : ""}
            · ${esc(t("closingDate"))}: ${esc(fmtDate(d.closingDate))} · 👁 ${esc(t("viewsCount", { n: d.views || 0 }))}
            · ${esc(t("lastUpdated"))}: ${esc(fmtDate(String(course.updatedAt || "").slice(0, 10)))}</p>
        </div>
        <div class="pills">
          <span class="pill ${status}">${esc(t("status_" + status))}</span>
          ${course.isSample ? `<span class="pill sample">${esc(t("sample"))}</span>` : ""}
          ${course.published ? "" : `<span class="pill" style="background:#334155;color:#fff">${esc(t("draft"))}</span>`}
          ${d.verified ? `<span class="pill" style="background:#d1fae5;color:#065f46">✓ ${esc(t("verified"))}</span>` : ""}
          ${d.featured ? `<span class="pill" style="background:#fef3c7;color:#92400e">📌 ${esc(t("featured"))} #${d.featuredOrder || 0}</span>` : ""}
          <span class="pill" style="background:${score >= 100 ? "#d1fae5;color:#065f46" : score >= 60 ? "#fef3c7;color:#92400e" : "#fee2e2;color:#991b1b"}"
            title="${esc(qualityIssues(d).map((x) => t("q_" + x)).join(", "))}">${esc(t("qualityScore", { n: score }))}</span>
        </div>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:.45rem;margin-top:.8rem">
        <button type="button" class="btn small" data-action="edit" data-id="${course.id}">✎ ${esc(t("edit"))}</button>
        <button type="button" class="btn small" data-action="duplicate" data-id="${course.id}">⧉ ${esc(t("duplicate"))} / ${esc(t("nextBatch"))}</button>
        <button type="button" class="btn small" data-action="toggle-publish" data-id="${course.id}">${esc(t(course.published ? "unpublish" : "publish"))}</button>
        ${status !== "closed"
          ? `<button type="button" class="btn small" data-action="mark-closed" data-id="${course.id}">${esc(t("markClosed"))}</button>`
          : `<button type="button" class="btn small" data-action="reopen" data-id="${course.id}">${esc(t("reopen"))}</button>`}
        <button type="button" class="btn small" data-action="toggle-verified" data-id="${course.id}">✓ ${esc(t("f_verified"))}</button>
        <button type="button" class="btn small" data-action="toggle-featured" data-id="${course.id}" aria-pressed="${!!d.featured}">📌 ${esc(t(d.featured ? "unpinFeatured" : "pinFeatured"))}</button>
        ${d.featured ? `
          <button type="button" class="btn small" data-action="featured-up" data-id="${course.id}" aria-label="${esc(t("moveUp"))}: ${esc(d.title)}">↑ ${esc(t("moveUp"))}</button>
          <button type="button" class="btn small" data-action="featured-down" data-id="${course.id}" aria-label="${esc(t("moveDown"))}: ${esc(d.title)}">↓ ${esc(t("moveDown"))}</button>` : ""}
        <button type="button" class="btn small" data-action="toggle-archive" data-id="${course.id}">${esc(t(d.archived ? "unarchive" : "archive"))}</button>
        <button type="button" class="btn small" data-action="delete-post" data-id="${course.id}" style="color:var(--crimson)">🗑 ${esc(t("delete"))}</button>
      </div>
    </div>`;
  }).join("")}
  ${list.length === 0 ? `<p class="muted" style="text-align:center;padding:2rem">${esc(t("noResults"))}</p>` : ""}
  </div>`;
}

function fieldHtml([key, label, type, options]) {
  const value = form[key] ?? "";
  if (type === "institution") {
    return `<div class="wide"><label class="flabel" for="f-institution">${esc(t(label))}</label>
      <select class="input" id="f-institution" data-field="institutionId">
        <option value="">${esc(form.institution || t("allInstitutions"))}</option>
        ${institutions().map((inst) => `<option value="${esc(inst.id)}" ${form.institutionId === inst.id ? "selected" : ""}>${esc(instLabel(inst))}${inst.nameEn !== instLabel(inst) ? " (" + esc(inst.nameEn) + ")" : ""}</option>`).join("")}
      </select>
      <div style="display:flex;flex-wrap:wrap;gap:.5rem;align-items:flex-end;margin-top:.6rem">
        <div style="flex:1;min-width:13rem"><label class="flabel" for="quick-inst">${esc(t("quickAddInstitution"))}</label>
          <input class="input" id="quick-inst" placeholder="${esc(t("newInstitutionPlaceholder"))}" maxlength="200"></div>
        <button type="button" class="btn" data-action="quick-inst">+ ${esc(t("addAndSelect"))}</button>
      </div></div>`;
  }
  if (type === "category") {
    return `<div class="wide"><label class="flabel" for="f-category">${esc(t(label))}</label>
      <select class="input" id="f-category" data-field="category">
        ${categories().some((c) => c.id === form.category) ? "" : `<option value="${esc(form.category)}" selected>${esc(form.category)}</option>`}
        ${categories().map((cat) => `<option value="${esc(cat.id)}" ${form.category === cat.id ? "selected" : ""}>${esc(categoryLabel(categories(), cat.id))}${cat.visible ? "" : " — " + esc(t("hiddenLabel"))}</option>`).join("")}
      </select>
      <div style="display:flex;flex-wrap:wrap;gap:.5rem;align-items:flex-end;margin-top:.6rem">
        <div style="flex:1;min-width:13rem"><label class="flabel" for="quick-cat">${esc(t("quickAddCategory"))}</label>
          <input class="input" id="quick-cat" placeholder="${esc(t("newCategoryPlaceholder"))}" maxlength="100"></div>
        <button type="button" class="btn" data-action="quick-cat">+ ${esc(t("addAndSelect"))}</button>
      </div></div>`;
  }
  if (type === "textarea") {
    return `<div class="wide"><label class="flabel" for="f-${key}">${esc(t(label))}</label>
      <textarea class="input" id="f-${key}" data-field="${key}" rows="3">${esc(value)}</textarea></div>`;
  }
  if (type === "select") {
    return `<div><label class="flabel" for="f-${key}">${esc(t(label))}</label>
      <select class="input" id="f-${key}" data-field="${key}">
        ${options.map((opt) => `<option value="${esc(opt)}" ${value === opt ? "selected" : ""}>${esc(opt)}</option>`).join("")}
      </select></div>`;
  }
  return `<div><label class="flabel" for="f-${key}">${esc(t(label))}</label>
    <input class="input" id="f-${key}" data-field="${key}" type="${type}" value="${esc(value)}"></div>`;
}

function previewCardHtml() {
  const d = form;
  return `<div class="card"><div class="cardhead" style="background:${d.imageData ? `linear-gradient(160deg,rgba(7,29,66,.85),rgba(7,29,66,.45)),url(${d.imageData}) center/cover` : "linear-gradient(135deg,#0b2a5b,#1450a8)"}">
    <div class="pills"><span class="pill ${statusOf(d)}">${esc(t("status_" + statusOf(d)))}</span>
    ${d.featured ? `<span class="pill featured">★ ${esc(t("featured"))}</span>` : ""}</div>
    <h3>${esc(d.title || "—")}</h3><p>${esc(d.institution)}${d.intakeName ? " · " + esc(d.intakeName) : ""}</p></div>
    <div class="cardbody">
      ${d.qualification ? `<p style="margin:0;font-weight:700">${esc(d.qualification)}</p>` : ""}
      <p class="pills" style="margin:0">${tags().filter((tag) => tag.visible && (d.tags || []).includes(tag.id))
        .map((tag) => `<span class="pill tag" style="background:${esc(tag.color)}">${esc(tagLabel(tag))}</span>`).join("")}</p>
      <p class="muted" style="margin:0">📅 ${esc(t("closingDate"))}: <b style="color:var(--text)">${esc(fmtDate(d.closingDate))}</b></p>
    </div></div>`;
}

function formHtml() {
  const issues = qualityIssues(form);
  const dup = findDuplicate(courses(), form, editingId);
  return `<form id="post-form">
    <h2 style="margin-top:0">${esc(t(editingId ? "editPostTitle" : "postFormTitle"))}</h2>
    <details class="panel" style="background:#f0f9ff;border-color:#bae6fd;margin-bottom:1.2rem" ${pasteResult ? "open" : ""}>
      <summary style="font-weight:800;color:var(--accent);cursor:pointer">📋 ${esc(t("pasteNotice"))}</summary>
      <p class="muted small">${esc(t("pasteNoticeSub"))}</p>
      <label class="flabel" for="paste-notice">${esc(t("pasteNotice"))}</label>
      <textarea class="input" id="paste-notice" rows="7" placeholder="${esc(t("pasteNoticePlaceholder"))}"></textarea>
      <p class="error" id="paste-error" role="alert" style="display:none"></p>
      <button type="button" class="btn primary" data-action="parse-notice" style="margin-top:.7rem">📋 ${esc(t("parseNotice"))}</button>
      ${pasteResult ? `<div class="small" style="margin-top:1rem">
        <p style="font-weight:800;color:#065f46">${esc(t("reviewDraftNote"))}</p>
        <p><b>${esc(t("extractedFields"))}:</b> ${pasteResult.found.map((k) => `<span class="pill" style="background:#d1fae5;color:#065f46">${esc(t("f_" + k))}</span>`).join(" ")}</p>
        <p><b>${esc(t("notFoundFields"))}:</b> ${pasteResult.notFound.map((k) => `<span class="pill" style="background:#fef3c7;color:#92400e">${esc(t("f_" + k))}</span>`).join(" ")}</p>
      </div>` : ""}
    </details>
    <div style="display:grid;gap:1.5rem" class="formlayout">
    <div>
    ${FIELDS.map(([title, fields]) => `<fieldset><legend>${esc(t(title))}</legend>
      <div class="formgrid">${fields.map(fieldHtml).join("")}</div></fieldset>`).join("")}

    <fieldset><legend>${esc(t("eligibilityTags"))}</legend>
      <p class="muted small">${esc(t("eligibilityTagsHint"))}</p>
      <div class="chips">${LEVELS.map((lv) => `
        <label class="chip ${form.eligibilityLevels.includes(lv) ? "on" : ""}" style="display:inline-flex;gap:.45rem;align-items:center">
          <input type="checkbox" data-level="${lv}" ${form.eligibilityLevels.includes(lv) ? "checked" : ""} style="accent-color:#059669">
          ${esc(t(levelKey(lv)))}</label>`).join("")}</div>
    </fieldset>

    <fieldset><legend>${esc(t("postTags"))}</legend>
      <div class="chips">${tags().map((tag) => {
        const checked = (form.tags || []).includes(tag.id);
        return `<label class="chip" style="display:inline-flex;gap:.45rem;align-items:center;${checked ? `background:${esc(tag.color)};color:#fff;border-color:${esc(tag.color)}` : ""}">
          <input type="checkbox" data-tag="${esc(tag.id)}" ${checked ? "checked" : ""} style="accent-color:var(--accent)">
          ${esc(tagLabel(tag))}${tag.visible ? "" : ` (${esc(t("hiddenLabel"))})`}</label>`;
      }).join("") || `<p class="muted small">${esc(t("noTags"))}</p>`}</div>
      <div style="display:flex;flex-wrap:wrap;gap:.5rem;align-items:flex-end;margin-top:.8rem">
        <div style="flex:1;min-width:13rem"><label class="flabel" for="quick-tag">${esc(t("quickAddTag"))}</label>
          <input class="input" id="quick-tag" placeholder="${esc(t("newTagPlaceholder"))}" maxlength="100"></div>
        <button type="button" class="btn" data-action="quick-tag">+ ${esc(t("addAndSelect"))}</button>
      </div>
    </fieldset>

    <fieldset><legend>${esc(t("postImage"))} · ${esc(t("noticePdf"))}</legend>
      <div class="formgrid">
        <div><span class="flabel">${esc(t("postImage"))}</span>
          ${form.imageData ? `<img src="${form.imageData}" alt="" style="width:100%;max-height:11rem;object-fit:cover;border-radius:.8rem;margin-bottom:.5rem">` : ""}
          <div style="display:flex;flex-wrap:wrap;gap:.5rem">
            <button type="button" class="btn small" data-action="pick-image">🖼 ${esc(t(form.imageData ? "replaceImage" : "uploadImage"))}</button>
            ${form.imageData ? `<button type="button" class="btn small" data-action="remove-image" style="color:var(--crimson)">🗑 ${esc(t("removeImage"))}</button>` : ""}
          </div>
          <input type="file" id="image-file" accept="image/jpeg,image/png,image/webp" aria-label="${esc(t("uploadImage"))}" style="display:none">
          <p class="muted small">${esc(t("imageHint"))} Stored inside the post (max about 1.5 MB after compression).</p>
        </div>
        <div><span class="flabel">${esc(t("noticePdf"))}</span>
          ${form.noticePdfData ? `<p class="small" style="font-weight:700;background:#f1f5f9;border-radius:.6rem;padding:.5rem .7rem">📄 ${esc(form.noticePdfName || "official-notice.pdf")}</p>` : ""}
          <div style="display:flex;flex-wrap:wrap;gap:.5rem">
            <button type="button" class="btn small" data-action="pick-pdf">📄 ${esc(t(form.noticePdfData ? "replacePdf" : "uploadPdf"))}</button>
            ${form.noticePdfData ? `<button type="button" class="btn small" data-action="remove-pdf" style="color:var(--crimson)">🗑 ${esc(t("removePdf"))}</button>` : ""}
          </div>
          <input type="file" id="pdf-file" accept="application/pdf,.pdf" aria-label="${esc(t("uploadPdf"))}" style="display:none">
          <p class="muted small">PDF only, maximum 2 MB in this hostable package (stored inside the post).</p>
        </div>
      </div>
      <p class="error" id="upload-error" role="alert" style="display:none"></p>
      <div style="margin-top:1rem">
        <label class="flabel" for="correction-note">${esc(t("correctionNote"))}</label>
        <textarea class="input" id="correction-note" rows="2" maxlength="1000">${esc(correctionNote)}</textarea>
        <p class="muted small">${esc(t("correctionNoteHint"))}</p>
        ${(form.corrections || []).length ? `<ul class="muted small">${[...form.corrections].reverse()
          .map((c) => `<li><b>${esc(fmtDate(String(c.at).slice(0, 10)))}:</b> ${esc(c.note)}</li>`).join("")}</ul>` : ""}
      </div>
    </fieldset>

    <div class="panel" role="status" style="margin-bottom:1.2rem;${issues.length ? "background:#fffbeb;border-color:#fcd34d" : "background:#ecfdf5;border-color:#6ee7b7"}">
      <b>${esc(t("qualityTitle"))} · ${esc(t("qualityScore", { n: qualityScore(form) }))}</b>
      <p class="small" style="font-weight:700;margin:.4rem 0 0">${issues.length
        ? esc(t("qualityMissing", { list: issues.map((x) => t("q_" + x)).join(", ") }))
        : esc(t("qualityAllGood"))}</p>
      ${dup ? `<p class="small" style="font-weight:800;color:#991b1b;margin:.5rem 0 0">
        ${esc(t("duplicateWarnTitle"))}: ${esc(t("duplicateWarnBody", { title: dup.data.title, institution: dup.data.institution, date: fmtDate(dup.data.closingDate) }))}</p>` : ""}
    </div>

    <fieldset><legend>${esc(t("secDisplay"))}</legend>
      <div class="formgrid">
        <div><label class="flabel" for="f-theme">${esc(t("f_theme"))}</label>
          <select class="input" id="f-theme" data-field="theme">
            ${THEMES.map((th) => `<option value="${th}" ${form.theme === th ? "selected" : ""}>${th}</option>`).join("")}
          </select></div>
        <div><label class="flabel" for="f-status">${esc(t("f_statusOverride"))}</label>
          <select class="input" id="f-status" data-field="statusOverride">
            ${["auto", "open", "closing_soon", "coming_soon", "full", "closed"].map((st) =>
              `<option value="${st}" ${form.statusOverride === st ? "selected" : ""}>${esc(t("status_" + st))}</option>`).join("")}
          </select></div>
        <label style="display:flex;gap:.6rem;align-items:center;font-weight:700;font-size:.9rem">
          <input type="checkbox" id="f-featured" ${form.featured ? "checked" : ""} style="width:1.25rem;height:1.25rem;accent-color:var(--accent)">
          ${esc(t("f_featured"))}</label>
        <label style="display:flex;gap:.6rem;align-items:center;font-weight:700;font-size:.9rem">
          <input type="checkbox" id="f-verified" ${form.verified ? "checked" : ""} style="width:1.25rem;height:1.25rem;accent-color:var(--accent)">
          ${esc(t("f_verified"))}</label>
        <label class="wide" style="display:flex;gap:.6rem;align-items:center;font-weight:700;font-size:.9rem">
          <input type="checkbox" id="f-published" ${formPublished ? "checked" : ""} style="width:1.25rem;height:1.25rem;accent-color:var(--accent)">
          ${esc(t("publishedLabel"))}</label>
      </div>
    </fieldset>
    <p class="error" id="form-error" role="alert" style="display:none"></p>
    <div style="display:flex;flex-wrap:wrap;gap:.6rem">
      <button type="submit" class="btn primary" style="padding:.8rem 1.6rem">${esc(t("savePost"))}</button>
      <button type="button" class="btn" data-action="tab" data-tab="posts">${esc(t("cancel"))}</button>
    </div>
    </div>
    <aside>
      <h3 class="muted" style="text-transform:uppercase;font-size:.8rem">${esc(t("livePreview"))}</h3>
      ${previewCardHtml()}
      <h3 class="muted" style="text-transform:uppercase;font-size:.8rem;margin-top:1.4rem">${esc(t("captionPreview"))}</h3>
      <pre class="caption">${esc(buildCaption({ data: form, isSample: false }, categories()))}</pre>
      <button type="button" class="btn small" data-action="copy-caption-form">⧉ ${esc(t("copyCaption"))}</button>
    </aside>
    </div>
  </form>`;
}

function colorPicker(current, attr) {
  return `<div style="display:flex;flex-wrap:wrap;gap:.45rem" role="group" aria-label="${esc(t("categoryColor"))}">
    ${COLORS.map((color) => `<button type="button" data-action="${attr}" data-color="${color}"
      aria-label="${esc(t("categoryColor"))} ${color}" aria-pressed="${current === color}"
      style="width:2.2rem;height:2.2rem;border-radius:50%;background:${color};border:${current === color ? "3px solid var(--accent)" : "1px solid var(--border)"}"></button>`).join("")}
  </div>`;
}
function nameFields(prefix, obj) {
  return [["nameEn", "categoryNameEn"], ["nameTa", "categoryNameTa"], ["nameSi", "categoryNameSi"]]
    .map(([key, label]) => `<div><label class="flabel" for="${prefix}-${key}">${esc(t(label))}</label>
      <input class="input" id="${prefix}-${key}" data-obj="${prefix}" data-key="${key}" value="${esc(obj[key] || "")}" maxlength="200"></div>`).join("");
}

function categoriesHtml() {
  const counts = new Map();
  for (const c of courses()) {
    const cat = findCategory(categories(), c.data.category);
    if (cat) counts.set(cat.id, (counts.get(cat.id) || 0) + 1);
  }
  if (!catForm) catForm = { nameEn: "", nameTa: "", nameSi: "", symbol: "", color: "#0b2a5b", description: "", visible: true };
  return `<h2>🏷 ${esc(t("categoriesTitle"))}</h2>
  <p class="muted small" style="max-width:48rem">${esc(t("categoriesSub"))} ${esc(t("hideEmptyNote"))}</p>
  <label style="display:flex;gap:.6rem;align-items:center;font-weight:700;font-size:.9rem;margin:.8rem 0">
    <input type="checkbox" id="hide-empty" ${data.hideEmptyCategories ? "checked" : ""} style="width:1.25rem;height:1.25rem;accent-color:var(--accent)">
    ${esc(t("hideEmptyCategories"))}</label>
  <form id="cat-form" class="panel" style="margin-bottom:1.2rem">
    <h3 style="margin-top:0">${esc(t(editingCatId ? "editCategory" : "addCategory"))}</h3>
    <div class="formgrid">
      ${nameFields("cat", catForm)}
      <div><label class="flabel" for="cat-symbol">${esc(t("categorySymbol"))}</label>
        <input class="input" id="cat-symbol" data-obj="cat" data-key="symbol" value="${esc(catForm.symbol)}" maxlength="8">
        <p class="muted small">${esc(t("categorySymbolHint"))}</p></div>
      <div><span class="flabel">${esc(t("categoryColor"))}</span>${colorPicker(catForm.color, "cat-color")}</div>
      <div><label class="flabel" for="cat-description">${esc(t("categoryDescription"))}</label>
        <input class="input" id="cat-description" data-obj="cat" data-key="description" value="${esc(catForm.description)}" maxlength="500"></div>
      <label style="display:flex;gap:.6rem;align-items:center;font-weight:700;font-size:.9rem">
        <input type="checkbox" id="cat-visible" ${catForm.visible ? "checked" : ""} style="width:1.25rem;height:1.25rem;accent-color:var(--accent)">
        ${esc(t("categoryVisibleLabel"))}</label>
    </div>
    <p class="error" id="cat-error" role="alert" style="display:none"></p>
    <div style="display:flex;gap:.6rem;margin-top:1rem;flex-wrap:wrap">
      <button type="submit" class="btn primary">+ ${esc(t(editingCatId ? "saveCategory" : "addCategory"))}</button>
      ${editingCatId ? `<button type="button" class="btn" data-action="cat-cancel">${esc(t("cancel"))}</button>` : ""}
    </div>
  </form>
  ${categories().length === 0 ? `<p class="muted" style="text-align:center">${esc(t("noCategories"))}</p>` : ""}
  ${categories().map((cat, index) => `<div class="rowitem">
    <div style="display:flex;flex-wrap:wrap;gap:.8rem;align-items:center">
      <span style="display:inline-flex;min-width:2.5rem;height:2.5rem;align-items:center;justify-content:center;border-radius:.8rem;color:#fff;font-weight:800;background:${esc(cat.color || "#0b2a5b")}">${esc(cat.symbol || "•")}</span>
      <div style="flex:1;min-width:12rem"><b>${esc(categoryLabel(categories(), cat.id))}</b>
        <p class="muted small" style="margin:.2rem 0 0">${esc([cat.nameTa, cat.nameSi].filter(Boolean).join(" · "))}${cat.description ? " — " + esc(cat.description) : ""}
        · ${esc(t("postsInCategory", { n: counts.get(cat.id) || 0 }))}</p></div>
      <span class="pill" style="${cat.visible ? "background:#d1fae5;color:#065f46" : "background:#e2e8f0;color:#64748b"}">${esc(t(cat.visible ? "visibleLabel" : "hiddenLabel"))}</span>
    </div>
    <div style="display:flex;flex-wrap:wrap;gap:.45rem;margin-top:.8rem">
      <button type="button" class="btn small" data-action="cat-up" data-id="${esc(cat.id)}" ${index === 0 ? "disabled" : ""} aria-label="${esc(t("moveUp"))}: ${esc(cat.nameEn)}">↑ ${esc(t("moveUp"))}</button>
      <button type="button" class="btn small" data-action="cat-down" data-id="${esc(cat.id)}" ${index === categories().length - 1 ? "disabled" : ""} aria-label="${esc(t("moveDown"))}: ${esc(cat.nameEn)}">↓ ${esc(t("moveDown"))}</button>
      <button type="button" class="btn small" data-action="cat-edit" data-id="${esc(cat.id)}">✎ ${esc(t("edit"))}</button>
      <button type="button" class="btn small" data-action="cat-visible-toggle" data-id="${esc(cat.id)}">${esc(t(cat.visible ? "hideCategory" : "showCategory"))}</button>
      <button type="button" class="btn small" data-action="cat-delete" data-id="${esc(cat.id)}" style="color:var(--crimson)">🗑 ${esc(t("delete"))}</button>
    </div></div>`).join("")}`;
}

function tagsHtml() {
  const counts = new Map();
  for (const c of courses()) for (const tag of c.data.tags || []) counts.set(tag, (counts.get(tag) || 0) + 1);
  if (!tagForm) tagForm = { nameEn: "", nameTa: "", nameSi: "", color: "#0b2a5b", visible: true };
  return `<h2>🏷 ${esc(t("tagsTitle"))}</h2>
  <p class="muted small" style="max-width:48rem">${esc(t("tagsSub"))}</p>
  <form id="tag-form" class="panel" style="margin-bottom:1.2rem">
    <h3 style="margin-top:0">${esc(t(editingTagId ? "editTag" : "addTag"))}</h3>
    <div class="formgrid">
      ${nameFields("tag", tagForm)}
      <div><span class="flabel">${esc(t("categoryColor"))}</span>${colorPicker(tagForm.color, "tag-color")}</div>
      <label style="display:flex;gap:.6rem;align-items:center;font-weight:700;font-size:.9rem">
        <input type="checkbox" id="tag-visible" ${tagForm.visible ? "checked" : ""} style="width:1.25rem;height:1.25rem;accent-color:var(--accent)">
        ${esc(t("categoryVisibleLabel"))}</label>
    </div>
    <p class="error" id="tag-error" role="alert" style="display:none"></p>
    <div style="display:flex;gap:.6rem;margin-top:1rem;flex-wrap:wrap">
      <button type="submit" class="btn primary">+ ${esc(t(editingTagId ? "saveTag" : "addTag"))}</button>
      ${editingTagId ? `<button type="button" class="btn" data-action="tag-cancel">${esc(t("cancel"))}</button>` : ""}
    </div>
  </form>
  ${tags().length === 0 ? `<p class="muted" style="text-align:center">${esc(t("noTags"))}</p>` : ""}
  ${tags().map((tag, index) => `<div class="rowitem">
    <div style="display:flex;flex-wrap:wrap;gap:.8rem;align-items:center">
      <span class="pill tag" style="background:${esc(tag.color || "#0b2a5b")};font-size:.85rem;padding:.45rem .9rem">${esc(tagLabel(tag))}</span>
      <span class="muted small" style="flex:1">${esc([tag.nameEn, tag.nameTa, tag.nameSi].filter(Boolean).join(" · "))}
        · ${esc(t("postsInCategory", { n: counts.get(tag.id) || 0 }))}</span>
      <span class="pill" style="${tag.visible ? "background:#d1fae5;color:#065f46" : "background:#e2e8f0;color:#64748b"}">${esc(t(tag.visible ? "visibleLabel" : "hiddenLabel"))}</span>
    </div>
    <div style="display:flex;flex-wrap:wrap;gap:.45rem;margin-top:.8rem">
      <button type="button" class="btn small" data-action="tag-up" data-id="${esc(tag.id)}" ${index === 0 ? "disabled" : ""} aria-label="${esc(t("moveUp"))}: ${esc(tag.nameEn)}">↑ ${esc(t("moveUp"))}</button>
      <button type="button" class="btn small" data-action="tag-down" data-id="${esc(tag.id)}" ${index === tags().length - 1 ? "disabled" : ""} aria-label="${esc(t("moveDown"))}: ${esc(tag.nameEn)}">↓ ${esc(t("moveDown"))}</button>
      <button type="button" class="btn small" data-action="tag-edit" data-id="${esc(tag.id)}">✎ ${esc(t("edit"))}</button>
      <button type="button" class="btn small" data-action="tag-visible-toggle" data-id="${esc(tag.id)}">${esc(t(tag.visible ? "hideCategory" : "showCategory"))}</button>
      <button type="button" class="btn small" data-action="tag-delete" data-id="${esc(tag.id)}" style="color:var(--crimson)">🗑 ${esc(t("delete"))}</button>
    </div></div>`).join("")}`;
}

function institutionsHtml() {
  const counts = new Map();
  for (const c of courses()) {
    const inst = findInstitution(institutions(), c.data);
    if (inst) counts.set(inst.id, (counts.get(inst.id) || 0) + 1);
  }
  if (!instForm) instForm = { nameEn: "", nameTa: "", nameSi: "", type: "", district: "", website: "", phone: "", email: "", logoData: "" };
  const fields = [
    ["nameEn", "institutionNameEn", "text"], ["nameTa", "institutionNameTa", "text"],
    ["nameSi", "institutionNameSi", "text"], ["type", "institutionType", "text"],
    ["district", "districtCity", "text"], ["website", "institutionWebsite", "url"],
    ["phone", "f_officialPhone", "tel"], ["email", "f_officialEmail", "email"],
  ];
  return `<h2>🏛 ${esc(t("institutionsTitle"))}</h2>
  <p class="muted small" style="max-width:48rem">${esc(t("institutionsSub"))}</p>
  <form id="inst-form" class="panel" style="margin-bottom:1.2rem">
    <h3 style="margin-top:0">${esc(t(editingInstId ? "editInstitution" : "addInstitution"))}</h3>
    <div class="formgrid">
      ${fields.map(([key, label, type]) => `<div><label class="flabel" for="inst-${key}">${esc(t(label))}</label>
        <input class="input" id="inst-${key}" data-obj="inst" data-key="${key}" type="${type}" value="${esc(instForm[key] || "")}"></div>`).join("")}
      <div><span class="flabel">${esc(t("logoLabel"))}</span>
        ${instForm.logoData ? `<img src="${instForm.logoData}" alt="" style="width:4rem;height:4rem;object-fit:contain;border-radius:.8rem;display:block;margin-bottom:.5rem">` : ""}
        <div style="display:flex;gap:.5rem;flex-wrap:wrap">
          <button type="button" class="btn small" data-action="pick-logo">🖼 ${esc(t("uploadLogo"))}</button>
          ${instForm.logoData ? `<button type="button" class="btn small" data-action="remove-logo" style="color:var(--crimson)">🗑 ${esc(t("removeLogo"))}</button>` : ""}
        </div>
        <input type="file" id="logo-file" accept="image/jpeg,image/png,image/webp" aria-label="${esc(t("uploadLogo"))}" style="display:none">
      </div>
    </div>
    <p class="error" id="inst-error" role="alert" style="display:none"></p>
    <div style="display:flex;gap:.6rem;margin-top:1rem;flex-wrap:wrap">
      <button type="submit" class="btn primary">+ ${esc(t(editingInstId ? "saveInstitution" : "addInstitution"))}</button>
      ${editingInstId ? `<button type="button" class="btn" data-action="inst-cancel">${esc(t("cancel"))}</button>` : ""}
    </div>
  </form>
  ${institutions().length === 0 ? `<p class="muted" style="text-align:center">${esc(t("noInstitutions"))}</p>` : ""}
  ${institutions().map((inst) => `<div class="rowitem">
    <div style="display:flex;flex-wrap:wrap;gap:.8rem;align-items:center">
      ${inst.logoData ? `<img src="${inst.logoData}" alt="" style="width:3rem;height:3rem;object-fit:contain;border-radius:.7rem">` : `<span style="font-size:1.8rem">🏛</span>`}
      <div style="flex:1;min-width:12rem"><b>${esc(instLabel(inst))}</b>
        <p class="muted small" style="margin:.2rem 0 0">${esc([inst.type, inst.district, inst.phone, inst.email].filter(Boolean).join(" · "))}
        · ${esc(t("postsInCategory", { n: counts.get(inst.id) || 0 }))}</p></div>
    </div>
    <div style="display:flex;flex-wrap:wrap;gap:.45rem;margin-top:.8rem">
      <button type="button" class="btn small" data-action="inst-edit" data-id="${esc(inst.id)}">✎ ${esc(t("edit"))}</button>
      <button type="button" class="btn small" data-action="inst-delete" data-id="${esc(inst.id)}" style="color:var(--crimson)">🗑 ${esc(t("delete"))}</button>
    </div></div>`).join("")}`;
}

function announcementsAdminHtml() {
  if (!annForm) annForm = { title: "", message: "", publishDate: "", expiryDate: "", pinned: false, published: true, categoryId: "" };
  return `<h2>🔔 ${esc(t("announcements"))}</h2>
  <form id="ann-form" class="panel" style="margin-bottom:1.2rem">
    <h3 style="margin-top:0">${esc(t(editingAnnId ? "editAnnouncement" : "addAnnouncement"))}</h3>
    <div class="formgrid">
      <div class="wide"><label class="flabel" for="ann-title">${esc(t("annTitle"))}</label>
        <input class="input" id="ann-title" data-obj="ann" data-key="title" value="${esc(annForm.title)}" maxlength="300"></div>
      <div class="wide"><label class="flabel" for="ann-message">${esc(t("annMessage"))}</label>
        <textarea class="input" id="ann-message" data-obj="ann" data-key="message" rows="4" maxlength="4000">${esc(annForm.message)}</textarea></div>
      <div><label class="flabel" for="ann-publish">${esc(t("annPublishDate"))}</label>
        <input class="input" id="ann-publish" data-obj="ann" data-key="publishDate" type="date" value="${esc(annForm.publishDate)}"></div>
      <div><label class="flabel" for="ann-expiry">${esc(t("annExpiryDate"))}</label>
        <input class="input" id="ann-expiry" data-obj="ann" data-key="expiryDate" type="date" value="${esc(annForm.expiryDate)}"></div>
      <div><label class="flabel" for="ann-category">${esc(t("annCategory"))}</label>
        <select class="input" id="ann-category" data-obj="ann" data-key="categoryId">
          <option value="" ${annForm.categoryId === "" ? "selected" : ""}>${esc(t("annAllCategories"))}</option>
          ${categories().map((cat) => `<option value="${esc(cat.id)}" ${annForm.categoryId === cat.id ? "selected" : ""}>${esc(categoryLabel(categories(), cat.id))}</option>`).join("")}
        </select></div>
      <div style="display:flex;gap:1.4rem;align-items:center;flex-wrap:wrap">
        <label style="display:flex;gap:.5rem;align-items:center;font-weight:700;font-size:.9rem">
          <input type="checkbox" id="ann-pinned" ${annForm.pinned ? "checked" : ""} style="width:1.25rem;height:1.25rem;accent-color:var(--accent)">
          ${esc(t("annPinned"))}</label>
        <label style="display:flex;gap:.5rem;align-items:center;font-weight:700;font-size:.9rem">
          <input type="checkbox" id="ann-published" ${annForm.published ? "checked" : ""} style="width:1.25rem;height:1.25rem;accent-color:var(--accent)">
          ${esc(t("publishedLabel"))}</label>
      </div>
    </div>
    <p class="error" id="ann-error" role="alert" style="display:none"></p>
    <div style="display:flex;gap:.6rem;margin-top:1rem;flex-wrap:wrap">
      <button type="submit" class="btn primary">+ ${esc(t(editingAnnId ? "editAnnouncement" : "addAnnouncement"))}</button>
      ${editingAnnId ? `<button type="button" class="btn" data-action="ann-cancel">${esc(t("cancel"))}</button>` : ""}
    </div>
  </form>
  ${announcements().length === 0 ? `<p class="muted" style="text-align:center">${esc(t("noAnnouncements"))}</p>` : ""}
  ${announcements().map((ann) => `<div class="rowitem">
    <div style="display:flex;flex-wrap:wrap;gap:.5rem;align-items:center">
      <b style="flex:1;min-width:12rem">${esc(ann.title)}</b>
      ${ann.pinned ? `<span class="pill" style="background:#fef3c7;color:#92400e">📌 ${esc(t("pinnedLabel"))}</span>` : ""}
      ${ann.published ? "" : `<span class="pill" style="background:#334155;color:#fff">${esc(t("draft"))}</span>`}
    </div>
    <p class="muted small" style="white-space:pre-wrap">${esc(ann.message)}</p>
    <p class="muted small" style="font-weight:700">
      ${ann.publishDate ? `${esc(t("annPublishDate"))}: ${esc(fmtDate(ann.publishDate))}` : ""}
      ${ann.expiryDate ? ` · ${esc(t("annExpiryDate"))}: ${esc(fmtDate(ann.expiryDate))}` : ""}
      ${ann.categoryId ? ` · ${esc(categoryLabel(categories(), ann.categoryId))}` : ""}</p>
    <div style="display:flex;gap:.45rem;flex-wrap:wrap;margin-top:.6rem">
      <button type="button" class="btn small" data-action="ann-edit" data-id="${esc(ann.id)}">✎ ${esc(t("edit"))}</button>
      <button type="button" class="btn small" data-action="ann-delete" data-id="${esc(ann.id)}" style="color:var(--crimson)">🗑 ${esc(t("delete"))}</button>
    </div></div>`).join("")}`;
}

function studentSummary(st) {
  const views = events().filter((e) => e.studentId === st.id && e.type === "course_view");
  return {
    ...st,
    uniqueCourses: new Set(views.map((v) => v.courseId)).size,
    lastCourseTitle: views.length ? views[views.length - 1].courseTitle : "",
  };
}
function studentsHtml() {
  if (studentDetailId !== null) {
    const st = students().find((s) => s.id === studentDetailId);
    if (!st) { studentDetailId = null; return studentsHtml(); }
    const sum = studentSummary(st);
    const mine = events().filter((e) => e.studentId === st.id).slice().reverse();
    const views = mine.filter((e) => e.type === "course_view");
    const grouped = new Map();
    for (const v of views) {
      const key = String(v.courseId ?? v.courseTitle);
      if (grouped.has(key)) grouped.get(key).views++;
      else grouped.set(key, { title: v.courseTitle, institution: v.institution, category: v.category, views: 1, last: v.at });
    }
    const savedTitles = (st.savedIds || []).map((id) => {
      const c = courses().find((x) => x.id === id);
      return c ? c.data.title : "#" + id;
    });
    return `<button type="button" class="btn small" data-action="student-back">← ${esc(t("backToStudents"))}</button>
    <div class="panel" style="margin-top:1rem">
      <div style="display:flex;flex-wrap:wrap;gap:.6rem;align-items:center">
        <h2 style="margin:0;flex:1;color:var(--accent)">${esc(st.phone)}</h2>
        <a class="btn green small" href="${esc(waLink(st.phone))}" target="_blank" rel="noreferrer">💬 ${esc(t("whatsappMsg"))}</a>
        <button type="button" class="btn small" data-action="student-delete" data-id="${st.id}" style="color:var(--crimson)">🗑 ${esc(t("deleteRecord"))}</button>
      </div>
      <dl class="facts" style="margin-top:1rem">
        <div><dt>${esc(t("colEntries"))}</dt><dd>${st.loginCount}</dd></div>
        <div><dt>${esc(t("colCoursesViewed"))}</dt><dd>${esc(t("uniqueTotal", { u: sum.uniqueCourses, t: st.totalViews }))}</dd></div>
        <div><dt>${esc(t("colFirstEntry"))}</dt><dd>${esc(fmtTime(st.firstLoginAt))}</dd></div>
        <div><dt>${esc(t("colLastEntry"))}</dt><dd>${esc(fmtTime(st.lastLoginAt))}</dd></div>
        <div><dt>${esc(t("lastActive"))}</dt><dd>${esc(fmtTime(st.lastActiveAt))}</dd></div>
        <div><dt>${esc(t("languageLabel"))}</dt><dd>${esc(st.language)}</dd></div>
        <div><dt>${esc(t("deviceLabel"))}</dt><dd>${esc(st.device || "—")}</dd></div>
        <div><dt>${esc(t("eligibilityLabel"))}</dt><dd>${esc(st.eligibility || "—")}</dd></div>
      </dl>
      <p class="muted small" style="font-weight:700">${esc(t("entryCountNote"))}</p>
      ${savedTitles.length ? `<p class="small"><b>${esc(t("savedCoursesLabel"))}:</b> ${esc(savedTitles.join(" · "))}</p>` : ""}
    </div>
    <div style="display:grid;gap:1.2rem;margin-top:1.2rem" class="formlayout">
      <section class="panel"><h3 style="color:var(--accent);margin-top:0">${esc(t("courseViewHistory"))}</h3>
        ${grouped.size === 0 ? `<p class="muted">—</p>` : [...grouped.values()].map((v) => `
          <div style="border-bottom:1px solid var(--border);padding:.6rem 0" class="small">
            <b>${esc(v.title || "—")}</b><br><span class="muted">${esc(v.institution)}${v.category ? " · " + esc(v.category) : ""}
            · ${esc(t("timesViewed", { n: v.views }))}<br>${esc(fmtTime(v.last))}</span></div>`).join("")}
        <h3 style="color:var(--accent)">${esc(t("entryHistory"))}</h3>
        <ul class="muted small">${mine.filter((e) => e.type === "login").slice(0, 50).map((e) => `<li>${esc(fmtTime(e.at))}</li>`).join("")}</ul>
      </section>
      <section class="panel"><h3 style="color:var(--accent);margin-top:0">${esc(t("activityTimeline"))}</h3>
        ${mine.slice(0, 100).map((e) => `<div style="border-bottom:1px solid var(--border);padding:.55rem 0" class="small">
          <b>${esc(EVENT_LABEL[e.type] || e.type)}</b>${e.courseTitle ? " — " + esc(e.courseTitle) : ""}
          ${e.detail ? `<span class="muted"> · ${esc(String(e.detail).split("\t")[0])}</span>` : ""}
          <span class="muted" style="display:block">${esc(fmtTime(e.at))}</span></div>`).join("")}
      </section>
    </div>`;
  }

  const all = students();
  const todayStart = new Date(colomboToday() + "T00:00:00+05:30").getTime();
  const weekStart = todayStart - 6 * 864e5;
  const loginsToday = events().filter((e) => e.type === "login" && new Date(e.at).getTime() >= todayStart).length;
  const viewCounts = new Map();
  for (const e of events()) {
    if (e.type !== "course_view") continue;
    const key = String(e.courseId ?? e.courseTitle);
    if (!viewCounts.has(key)) viewCounts.set(key, { title: e.courseTitle, views: 0 });
    viewCounts.get(key).views++;
  }
  const stats = [
    [t("totalStudents"), all.length],
    [t("totalEntries"), all.reduce((n, s) => n + s.loginCount, 0)],
    [t("entriesToday"), loginsToday],
    [t("newStudentsToday"), all.filter((s) => new Date(s.firstLoginAt).getTime() >= todayStart).length],
    [t("totalCourseViews"), all.reduce((n, s) => n + s.totalViews, 0)],
  ];
  const q = studentSearch.replace(/[^\d]/g, "");
  let list = all.map(studentSummary).filter((st) => {
    if (q && !st.phone.replace(/[^\d]/g, "").includes(q) && !("0" + st.phone.slice(3)).includes(q)) return false;
    if (studentFilter === "today" && new Date(st.lastLoginAt).getTime() < todayStart) return false;
    if (studentFilter === "week" && new Date(st.lastLoginAt).getTime() < weekStart) return false;
    if (studentFilter === "repeat" && st.loginCount < 2) return false;
    if (studentFilter === "course") {
      if (!studentCourse) return false;
      return events().some((e) => e.studentId === st.id && e.type === "course_view" && e.courseId === Number(studentCourse));
    }
    return true;
  });
  list.sort((a, b) => studentSort === "mostLogins" ? b.loginCount - a.loginCount
    : studentSort === "mostViews" ? b.totalViews - a.totalViews
    : String(b.lastLoginAt).localeCompare(String(a.lastLoginAt)));
  const totalMatching = list.length;
  list = list.slice(0, studentLimit);

  return `<p class="muted small" style="font-weight:700">${esc(t("entryCountNote"))}</p>
  <div class="statgrid">${stats.map(([label, v]) => `<div class="stat"><b>${v}</b><span>${esc(label)}</span></div>`).join("")}</div>
  <div style="display:grid;gap:1rem;margin-top:1rem" class="formlayout">
    <section class="panel"><h3 style="color:var(--accent);margin-top:0">👁 ${esc(t("mostViewedCourses"))}</h3>
      <ol class="small" style="padding-left:1.2rem">${[...viewCounts.values()].sort((a, b) => b.views - a.views).slice(0, 5)
        .map((c) => `<li style="margin-bottom:.4rem"><b>${esc(c.title || "—")}</b> — ${c.views}</li>`).join("") || "<li>—</li>"}</ol></section>
    <section class="panel"><h3 style="color:var(--accent);margin-top:0">👥 ${esc(t("mostActiveStudents"))}</h3>
      <ol class="small" style="padding-left:1.2rem">${[...all].sort((a, b) => (b.loginCount + b.totalViews) - (a.loginCount + a.totalViews)).slice(0, 5)
        .map((s) => `<li style="margin-bottom:.4rem"><b>${esc(s.phone)}</b> — ${esc(t("colEntries"))}: ${s.loginCount} · ${esc(t("timesViewed", { n: s.totalViews }))}</li>`).join("") || "<li>—</li>"}</ol></section>
  </div>
  <div style="display:flex;flex-wrap:wrap;gap:.5rem;margin-top:1.2rem;align-items:center">
    <input class="input" id="student-search" style="flex:1;min-width:13rem" inputmode="tel"
      aria-label="${esc(t("searchNumber"))}" placeholder="${esc(t("searchNumber"))}" value="${esc(studentSearch)}" maxlength="30">
    <select class="input" id="student-filter" style="width:auto" aria-label="${esc(t("filterAll"))}">
      ${[["all", "filterAll"], ["today", "filterToday"], ["week", "filterWeek"], ["repeat", "filterRepeat"], ["course", "filterByCourse"]]
        .map(([v, l]) => `<option value="${v}" ${studentFilter === v ? "selected" : ""}>${esc(t(l))}</option>`).join("")}
    </select>
    ${studentFilter === "course" ? `<select class="input" id="student-course" style="width:auto;max-width:100%" aria-label="${esc(t("chooseCourse"))}">
      <option value="">${esc(t("chooseCourse"))}</option>
      ${courses().map((c) => `<option value="${c.id}" ${String(studentCourse) === String(c.id) ? "selected" : ""}>${esc(c.data.title)}</option>`).join("")}
    </select>` : ""}
    <select class="input" id="student-sort" style="width:auto" aria-label="${esc(t("sortBy"))}">
      ${[["lastLogin", "sortLastEntry"], ["mostLogins", "sortMostEntries"], ["mostViews", "sortMostViews"]]
        .map(([v, l]) => `<option value="${v}" ${studentSort === v ? "selected" : ""}>${esc(t(l))}</option>`).join("")}
    </select>
  </div>
  <div style="display:flex;flex-wrap:wrap;gap:.5rem;margin-top:.8rem">
    <button type="button" class="btn small" data-action="export-students">⬇ ${esc(t("exportStudentsCsv"))}</button>
    <button type="button" class="btn small" data-action="export-views">⬇ ${esc(t("exportViewsCsv"))}</button>
    <button type="button" class="btn small" data-action="copy-numbers">⧉ ${esc(t("copyNumbers"))}</button>
  </div>
  <div style="margin-top:1rem">
  ${list.length === 0 ? `<div class="panel" style="text-align:center;padding:3rem 1.5rem"><p class="muted" style="font-weight:700">${esc(t("noStudents"))}</p></div>` : ""}
  ${list.map((st) => `<article class="rowitem">
    <div style="display:flex;flex-wrap:wrap;gap:.5rem;align-items:center">
      <b style="flex:1;color:var(--accent);font-size:1.02rem">${esc(st.phone)}</b>
      <span class="pill" style="background:var(--sky);color:var(--accent)">${esc(t("colEntries"))}: ${st.loginCount}</span>
      <span class="pill" style="background:#d1fae5;color:#065f46">${esc(t("colCoursesViewed"))}: ${esc(t("uniqueTotal", { u: st.uniqueCourses, t: st.totalViews }))}</span>
    </div>
    <dl class="facts" style="margin-top:.8rem">
      <div><dt>${esc(t("colFirstEntry"))}</dt><dd>${esc(fmtTime(st.firstLoginAt))}</dd></div>
      <div><dt>${esc(t("colLastEntry"))}</dt><dd>${esc(fmtTime(st.lastLoginAt))}</dd></div>
      <div><dt>${esc(t("colLastCourse"))}</dt><dd>${esc(st.lastCourseTitle || "—")}</dd></div>
    </dl>
    <div style="display:flex;flex-wrap:wrap;gap:.45rem;margin-top:.8rem">
      <a class="btn green small" href="${esc(waLink(st.phone))}" target="_blank" rel="noreferrer" aria-label="${esc(t("whatsappMsg"))}: ${esc(st.phone)}">💬 ${esc(t("whatsappMsg"))}</a>
      <button type="button" class="btn primary small" data-action="student-detail" data-id="${st.id}" aria-label="${esc(t("viewDetails"))}: ${esc(st.phone)}">👁 ${esc(t("viewDetails"))}</button>
      <button type="button" class="btn small" data-action="student-delete" data-id="${st.id}" style="color:var(--crimson)" aria-label="${esc(t("deleteRecord"))}: ${esc(st.phone)}">🗑 ${esc(t("deleteRecord"))}</button>
    </div></article>`).join("")}
  </div>
  ${totalMatching > list.length ? `<button type="button" class="btn" data-action="student-more" style="width:100%">
    ${esc(t("seeMore"))} (${list.length} / ${totalMatching})</button>` : ""}`;
}

function fillTemplate(template, ctx) {
  return template
    .replaceAll("{course}", ctx.course || "").replaceAll("{institution}", ctx.institution || "")
    .replaceAll("{closingDate}", ctx.closingDate || "").replaceAll("{officialLink}", ctx.officialLink || "")
    .replaceAll("{category}", ctx.category || "").replaceAll("{tag}", ctx.tag || "")
    .replace(/\n{3,}/g, "\n\n").trim();
}
function personListHtml(people, context, template, fillFor, markLabel, markedLabel) {
  if (!people.length) return `<p class="muted small" style="margin-top:.8rem">${esc(t("noViewersYet"))}</p>`;
  return `<div style="display:flex;flex-wrap:wrap;gap:.5rem;margin-top:.8rem">
      <button type="button" class="btn small" data-action="copy-people-numbers" data-context="${esc(context)}">⧉ ${esc(t("copyNumbers"))}</button>
      <button type="button" class="btn small" data-action="copy-people-message" data-context="${esc(context)}">⧉ ${esc(t("copyMessage"))}</button>
    </div>
    <div style="margin-top:.8rem">${people.map((person) => {
      const marked = !!marks()[context + ":" + person.studentId];
      const message = fillTemplate(template, fillFor(person));
      return `<div class="rowitem" style="background:#f8fafc">
        <div style="display:flex;flex-wrap:wrap;gap:.5rem;align-items:center">
          <b style="flex:1;color:var(--accent)">${esc(person.phone)}</b>
          ${person.views !== undefined ? `<span class="pill" style="background:var(--sky);color:var(--accent)">${esc(t("timesViewed", { n: person.views }))}</span>` : ""}
          ${marked ? `<span class="pill" style="background:#d1fae5;color:#065f46">✓ ${esc(markedLabel)}</span>` : ""}
        </div>
        ${person.lastViewedAt ? `<p class="muted small" style="margin:.4rem 0 0">${esc(t("lastViewedCol"))}: ${esc(fmtTime(person.lastViewedAt))}
          ${person.loginCount !== undefined ? ` · ${esc(t("colEntries"))}: ${person.loginCount}` : ""}</p>` : ""}
        <div style="display:flex;flex-wrap:wrap;gap:.45rem;margin-top:.7rem">
          <a class="btn green small" href="${esc(waLink(person.phone, message))}" target="_blank" rel="noreferrer"
            aria-label="${esc(t("whatsappMsg"))}: ${esc(person.phone)}">💬 ${esc(t("whatsappMsg"))}</a>
          <button type="button" class="btn small" data-action="mark-person" data-context="${esc(context)}"
            data-id="${person.studentId}" data-marked="${marked ? "1" : ""}">${esc(marked ? t("undoMark") : markLabel)}</button>
        </div></div>`;
    }).join("")}</div>`;
}
let peopleLists = {};
function viewersOf(courseId) {
  const grouped = new Map();
  const byId = new Map(students().map((s) => [s.id, s]));
  for (const e of events().filter((x) => x.courseId === courseId && x.type === "course_view").slice().reverse()) {
    const st = byId.get(e.studentId);
    if (!st) continue;
    if (grouped.has(st.id)) grouped.get(st.id).views++;
    else grouped.set(st.id, { studentId: st.id, phone: st.phone, views: 1, lastViewedAt: e.at, loginCount: st.loginCount });
  }
  return [...grouped.values()].sort((a, b) => String(b.lastViewedAt).localeCompare(String(a.lastViewedAt)));
}
function interestPeople() {
  if (!interestTarget) return { label: "", course: null, people: [] };
  let label = interestTarget, contextCourse = null;
  const matching = new Map();
  for (const c of courses()) {
    let hit = false;
    if (interestKind === "course" && c.id === Number(interestTarget)) {
      hit = true; label = c.data.title;
      contextCourse = { title: c.data.title, institution: c.data.institution, closingDate: c.data.closingDate, officialLink: c.data.officialLink };
    } else if (interestKind === "category") {
      const cat = findCategory(categories(), c.data.category);
      hit = cat && cat.id === interestTarget;
      const found = categories().find((x) => x.id === interestTarget);
      label = found ? found.nameEn : interestTarget;
    } else if (interestKind === "tag") {
      hit = (c.data.tags || []).includes(interestTarget);
      const found = tags().find((x) => x.id === interestTarget);
      label = found ? found.nameEn : interestTarget;
    }
    if (hit) matching.set(c.id, c.data);
  }
  const byId = new Map(students().map((s) => [s.id, s]));
  const grouped = new Map();
  for (const e of events().filter((x) => x.type === "course_view").slice().reverse()) {
    if (!matching.has(e.courseId)) continue;
    const st = byId.get(e.studentId);
    if (!st) continue;
    if (grouped.has(st.id)) grouped.get(st.id).views++;
    else {
      const d = matching.get(e.courseId);
      grouped.set(st.id, {
        studentId: st.id, phone: st.phone, views: 1, lastViewedAt: e.at, loginCount: st.loginCount,
        lastCourseTitle: d.title, lastInstitution: d.institution,
        lastClosingDate: d.closingDate, lastOfficialLink: d.officialLink,
      });
    }
  }
  return { label, course: contextCourse, people: [...grouped.values()].sort((a, b) => String(b.lastViewedAt).localeCompare(String(a.lastViewedAt))) };
}

function reportsHtml() {
  peopleLists = {};
  const colomboDate = (d) => new Date(new Date(d).getTime() + 5.5 * 3600e3).toISOString().slice(0, 10);
  const dailyMap = new Map();
  for (let i = 29; i >= 0; i--) {
    const date = colomboDate(Date.now() - i * 864e5);
    dailyMap.set(date, { date, entries: 0, views: 0 });
  }
  for (const e of events()) {
    const bucket = dailyMap.get(colomboDate(e.at));
    if (!bucket) continue;
    if (e.type === "login") bucket.entries++;
    if (e.type === "course_view") bucket.views++;
  }
  const daily = [...dailyMap.values()].slice(-chartDays);
  const maxDaily = Math.max(1, ...daily.map((d) => Math.max(d.entries, d.views)));
  const totalEntries = daily.reduce((n, d) => n + d.entries, 0);
  const totalViews = daily.reduce((n, d) => n + d.views, 0);

  const perCourse = courses().map((c) => {
    const mine = events().filter((e) => e.courseId === c.id);
    const views = mine.filter((e) => e.type === "course_view");
    const applies = mine.filter((e) => e.type === "official_apply");
    const notices = mine.filter((e) => e.type === "official_notice");
    const uniqueViewers = new Set(views.map((e) => e.studentId)).size;
    const uniqueApply = new Set(applies.map((e) => e.studentId)).size;
    return {
      courseId: c.id, title: c.data.title, institution: c.data.institution, published: c.published,
      totalViews: Math.max(c.data.views || 0, views.length), uniqueViewers,
      applyClicks: applies.length, uniqueApply, noticeClicks: notices.length,
      clickRate: uniqueViewers ? Math.round((uniqueApply / uniqueViewers) * 1000) / 10 : 0,
    };
  }).sort((a, b) => courseSort === "clickRate" ? b.clickRate - a.clickRate || b.totalViews - a.totalViews
    : courseSort === "unique" ? b.uniqueViewers - a.uniqueViewers : b.totalViews - a.totalViews);

  const today = colomboToday();
  const limit = new Date(new Date(today + "T00:00:00Z").getTime() + closingDays * 864e5).toISOString().slice(0, 10);
  const closingSoon = courses().filter((c) => c.published && c.data.closingDate >= today && c.data.closingDate <= limit
    && !c.data.archived && c.data.statusOverride !== "closed")
    .sort((a, b) => a.data.closingDate.localeCompare(b.data.closingDate));

  const cutoff = Date.now() - inactiveDays * 864e5;
  const inactive = students().filter((st) => new Date(st.lastLoginAt).getTime() < cutoff)
    .sort((a, b) => String(a.lastLoginAt).localeCompare(String(b.lastLoginAt)))
    .map((st) => ({ ...studentSummary(st), daysInactive: Math.floor((Date.now() - new Date(st.lastLoginAt)) / 864e5) }));

  const interest = interestPeople();
  const interestContext = `interest:${interestKind}:${interestTarget}`;
  peopleLists[interestContext] = {
    people: interest.people,
    message: interest.people.length ? fillTemplate(interestTemplate, {
      course: interest.course ? interest.course.title : interest.people[0].lastCourseTitle,
      institution: interest.course ? interest.course.institution : interest.people[0].lastInstitution,
      closingDate: fmtDate(interest.course ? interest.course.closingDate : interest.people[0].lastClosingDate),
      officialLink: interest.course ? interest.course.officialLink : interest.people[0].lastOfficialLink,
      category: interestKind === "category" ? interest.label : "",
      tag: interestKind === "tag" ? interest.label : "",
    }) : interestTemplate,
  };
  for (const c of closingSoon) {
    const people = viewersOf(c.id);
    peopleLists[`reminder:${c.id}`] = {
      people,
      message: fillTemplate(reminderTemplate, {
        course: c.data.title, institution: c.data.institution,
        closingDate: fmtDate(c.data.closingDate), officialLink: c.data.officialLink,
      }),
    };
  }
  peopleLists["inactive"] = {
    people: inactive.map((st) => ({ studentId: st.id, phone: st.phone })),
    message: inactiveTemplate,
  };

  const searches = data.searchReport || [];
  const topSearches = [...searches].sort((a, b) => b.count - a.count).slice(0, 30);
  const noResult = searches.filter((x) => x.noResultCount > 0).sort((a, b) => b.noResultCount - a.noResultCount).slice(0, 30);
  const searchList = (rows) => rows.length === 0 ? `<p class="muted small">—</p>` : rows.map((row) => `
    <div style="border-bottom:1px solid var(--border);padding:.5rem 0" class="small">
      <b>${esc(row.term)}</b> <span style="float:right;font-weight:800;color:var(--accent)">${row.count} ${esc(t("timesCol").toLowerCase())}</span><br>
      <span class="muted">${esc(t("resultsCol"))}: ${row.lastResults < 0 ? "—" : row.lastResults} · ${esc(t("lastSearchedCol"))}: ${esc(fmtTime(row.lastAt))}</span>
    </div>`).join("");

  return `<div style="display:grid;gap:1.4rem;margin-top:1.2rem">
  <section class="panel">
    <div style="display:flex;flex-wrap:wrap;gap:.5rem;align-items:center">
      <h2 style="margin:0;flex:1;color:var(--accent);font-size:1.1rem">📊 ${esc(t("dailyChartTitle"))}</h2>
      ${[14, 30].map((n) => `<button type="button" class="chip ${chartDays === n ? "on" : ""}" data-action="chart-days" data-days="${n}"
        aria-pressed="${chartDays === n}" style="${chartDays === n ? "background:var(--accent);border-color:var(--accent)" : ""}">${esc(t(n === 14 ? "last14Days" : "last30Days"))}</button>`).join("")}
    </div>
    <p class="small" style="font-weight:700">
      <span style="display:inline-block;width:.8rem;height:.8rem;background:var(--accent);border-radius:.2rem"></span>
      ${esc(t("entriesLabel"))}: ${totalEntries} &nbsp;
      <span style="display:inline-block;width:.8rem;height:.8rem;background:#10b981;border-radius:.2rem"></span>
      ${esc(t("viewsLabel"))}: ${totalViews}</p>
    <div class="chart" role="img" aria-label="${esc(t("dailyChartTitle"))}">
      ${daily.map((d) => `<div class="col" title="${esc(fmtDate(d.date))} · ${esc(t("entriesLabel"))} ${d.entries} · ${esc(t("viewsLabel"))} ${d.views}">
        <div class="bar" style="height:${Math.max(2, d.entries / maxDaily * 100)}%;background:var(--accent)"></div>
        <div class="bar" style="height:${Math.max(2, d.views / maxDaily * 100)}%;background:#10b981"></div>
      </div>`).join("")}
    </div>
    <div style="display:flex;justify-content:space-between" class="muted small">
      <span>${daily[0] ? esc(fmtDate(daily[0].date)) : ""}</span>
      <span>${daily.length ? esc(fmtDate(daily[daily.length - 1].date)) : ""}</span></div>
  </section>

  <section class="panel">
    <h2 style="margin:0;color:var(--accent);font-size:1.1rem">👥 ${esc(t("interestTitle"))}</h2>
    <p class="muted small">${esc(t("interestSub"))}</p>
    <div class="formgrid">
      <div><label class="flabel" for="interest-kind">${esc(t("interestTitle"))}</label>
        <select class="input" id="interest-kind">
          ${[["course", "byCourse"], ["category", "byCategory"], ["tag", "byTag"]]
            .map(([v, l]) => `<option value="${v}" ${interestKind === v ? "selected" : ""}>${esc(t(l))}</option>`).join("")}
        </select></div>
      <div><label class="flabel" for="interest-target">${esc(t(interestKind === "course" ? "chooseCourse" : interestKind === "category" ? "category" : "tagLabel"))}</label>
        <select class="input" id="interest-target"><option value="">—</option>
          ${interestKind === "course" ? courses().map((c) => `<option value="${c.id}" ${String(interestTarget) === String(c.id) ? "selected" : ""}>${esc(c.data.title)} · ${esc(c.data.institution)}</option>`).join("") : ""}
          ${interestKind === "category" ? categories().map((c) => `<option value="${esc(c.id)}" ${interestTarget === c.id ? "selected" : ""}>${esc(categoryLabel(categories(), c.id))}</option>`).join("") : ""}
          ${interestKind === "tag" ? tags().map((tag) => `<option value="${esc(tag.id)}" ${interestTarget === tag.id ? "selected" : ""}>${esc(tagLabel(tag))}</option>`).join("") : ""}
        </select></div>
    </div>
    <div style="margin-top:1rem"><label class="flabel" for="interest-template">${esc(t("messageTemplate"))}</label>
      <textarea class="input" id="interest-template" rows="3">${esc(interestTemplate)}</textarea>
      <p class="muted small">${esc(t("templateHint"))}</p></div>
    ${interestTarget ? `<p style="font-weight:800;margin-top:1rem">${esc(interest.label)} · ${esc(t("studentsFound", { n: interest.people.length }))}</p>
      ${personListHtml(interest.people, interestContext, interestTemplate, (person) => ({
        course: interest.course ? interest.course.title : person.lastCourseTitle,
        institution: interest.course ? interest.course.institution : person.lastInstitution,
        closingDate: fmtDate(interest.course ? interest.course.closingDate : person.lastClosingDate),
        officialLink: interest.course ? interest.course.officialLink : person.lastOfficialLink,
        category: interestKind === "category" ? interest.label : "",
        tag: interestKind === "tag" ? interest.label : "",
      }), t("markMessaged"), t("messagedLabel"))}` : ""}
  </section>

  <section class="panel">
    <div style="display:flex;flex-wrap:wrap;gap:.5rem;align-items:center">
      <h2 style="margin:0;flex:1;color:var(--accent);font-size:1.1rem">🔔 ${esc(t("reminderTitle"))}</h2>
      <select class="input" id="closing-days" style="width:auto" aria-label="${esc(t("reminderTitle"))}">
        ${[3, 7, 14, 30].map((n) => `<option value="${n}" ${closingDays === n ? "selected" : ""}>${esc(t("withinDays", { n }))}</option>`).join("")}
      </select>
    </div>
    <p class="muted small">${esc(t("reminderSub"))}</p>
    <div><label class="flabel" for="reminder-template">${esc(t("messageTemplate"))}</label>
      <textarea class="input" id="reminder-template" rows="3">${esc(reminderTemplate)}</textarea>
      <p class="muted small">${esc(t("templateHint"))}</p></div>
    ${closingSoon.length === 0 ? `<p class="muted" style="font-weight:700">${esc(t("noClosingPosts"))}</p>` : ""}
    ${closingSoon.map((c) => {
      const people = viewersOf(c.id);
      return `<div class="rowitem" style="background:#fef2f2;border-color:#fecaca;margin-top:.8rem">
        <div style="display:flex;flex-wrap:wrap;gap:.6rem;align-items:center">
          <div style="flex:1;min-width:12rem"><b>${esc(c.data.title)}</b>
            <p class="muted small" style="margin:.25rem 0 0">${esc(c.data.institution)} · ${esc(t("closingDate"))}: ${esc(fmtDate(c.data.closingDate))}
            · ${esc(t("uniqueViewersCol"))}: ${people.length}</p></div>
          <button type="button" class="btn small" data-action="reminder-viewers" data-id="${c.id}" aria-expanded="${reminderFor === c.id}">
            👁 ${esc(t("viewersBtn"))} (${people.length})</button>
        </div>
        ${reminderFor === c.id ? personListHtml(people, `reminder:${c.id}`, reminderTemplate, () => ({
          course: c.data.title, institution: c.data.institution,
          closingDate: fmtDate(c.data.closingDate), officialLink: c.data.officialLink,
        }), t("markReminded"), t("remindedLabel")) : ""}
      </div>`;
    }).join("")}
  </section>

  <section class="panel">
    <div style="display:flex;flex-wrap:wrap;gap:.5rem;align-items:center">
      <h2 style="margin:0;flex:1;color:var(--accent);font-size:1.1rem">👁 ${esc(t("perCourseTitle"))}</h2>
      <select class="input" id="course-sort" style="width:auto" aria-label="${esc(t("sortBy"))}">
        ${[["clickRate", "sortClickRate"], ["views", "sortViews"], ["unique", "sortUniqueViewers"]]
          .map(([v, l]) => `<option value="${v}" ${courseSort === v ? "selected" : ""}>${esc(t(l))}</option>`).join("")}
      </select>
    </div>
    ${perCourse.map((post) => `<div class="rowitem" style="margin-top:.8rem">
      <b>${esc(post.title)}</b>${post.published ? "" : ` <span class="pill" style="background:#334155;color:#fff">${esc(t("draft"))}</span>`}
      <p class="muted small" style="margin:.25rem 0 0">${esc(post.institution)}</p>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(6.5rem,1fr));gap:.5rem;margin-top:.8rem;text-align:center">
        ${[[t("viewsLabel"), post.totalViews], [t("uniqueViewersCol"), post.uniqueViewers],
           [t("applyClicksCol"), `${post.applyClicks} (${post.uniqueApply})`],
           [t("noticeClicksCol"), post.noticeClicks], [t("clickRateCol"), post.clickRate + "%"]]
          .map(([label, v]) => `<div style="background:#f8fafc;border-radius:.8rem;padding:.6rem .3rem">
            <b style="color:var(--accent);font-size:1.1rem;display:block">${esc(v)}</b>
            <span class="muted" style="font-size:.68rem;font-weight:700">${esc(label)}</span></div>`).join("")}
      </div>
      <button type="button" class="btn small" data-action="course-viewers" data-id="${post.courseId}"
        aria-expanded="${viewersFor === post.courseId}" style="margin-top:.8rem">
        👥 ${esc(t("viewersBtn"))} (${post.uniqueViewers})</button>
      ${viewersFor === post.courseId ? (() => {
        const people = viewersOf(post.courseId);
        return people.length === 0 ? `<p class="muted small">${esc(t("noViewersYet"))}</p>`
          : `<div style="margin-top:.7rem">${people.map((v) => `
            <div class="rowitem" style="background:#f8fafc;display:flex;flex-wrap:wrap;gap:.5rem;align-items:center">
              <b style="color:var(--accent)">${esc(v.phone)}</b>
              <span class="muted small">${esc(t("timesViewed", { n: v.views }))} · ${esc(t("lastViewedCol"))}: ${esc(fmtTime(v.lastViewedAt))}</span>
              <a class="btn green small" style="margin-left:auto" href="${esc(waLink(v.phone))}" target="_blank" rel="noreferrer"
                aria-label="${esc(t("whatsappMsg"))}: ${esc(v.phone)}">💬 WhatsApp</a>
            </div>`).join("")}</div>`;
      })() : ""}
    </div>`).join("")}
  </section>

  <section class="panel">
    <div style="display:flex;flex-wrap:wrap;gap:.5rem;align-items:center">
      <h2 style="margin:0;flex:1;color:var(--accent);font-size:1.1rem">🔎 ${esc(t("topSearchesTitle"))}</h2>
      <button type="button" class="btn small" data-action="clear-search" style="color:var(--crimson)">🗑 ${esc(t("clearSearchReport"))}</button>
    </div>
    ${topSearches.length === 0 ? `<p class="muted" style="font-weight:700">${esc(t("noSearchesYet"))}</p>` : `
    <div style="display:grid;gap:1.4rem;margin-top:1rem" class="formlayout">
      <div><h3 style="margin-top:0">${esc(t("topSearchesTitle"))}</h3>${searchList(topSearches)}</div>
      <div><h3 style="margin-top:0">${esc(t("noResultSearchesTitle"))}</h3>${searchList(noResult)}</div>
    </div>`}
  </section>

  <section class="panel">
    <div style="display:flex;flex-wrap:wrap;gap:.5rem;align-items:center">
      <h2 style="margin:0;flex:1;color:var(--accent);font-size:1.1rem">👤 ${esc(t("inactiveTitle"))}</h2>
      <label style="font-weight:800;font-size:.9rem">${esc(t("notEnteredFor"))}
        <select class="input" id="inactive-days" style="width:auto;display:inline-block;margin-left:.4rem" aria-label="${esc(t("notEnteredFor"))}">
          ${[7, 14, 30, 60].map((n) => `<option value="${n}" ${inactiveDays === n ? "selected" : ""}>${n}</option>`).join("")}
        </select></label>
    </div>
    <p class="muted small">${esc(t("inactiveSub"))}</p>
    <div><label class="flabel" for="inactive-template">${esc(t("messageTemplate"))}</label>
      <textarea class="input" id="inactive-template" rows="3">${esc(inactiveTemplate)}</textarea></div>
    <p style="font-weight:800;margin-top:1rem">${esc(t("studentsFound", { n: inactive.length }))}</p>
    ${inactive.length === 0 ? `<p class="muted" style="font-weight:700">${esc(t("noInactive"))}</p>` : `
      ${personListHtml(inactive.map((st) => ({ studentId: st.id, phone: st.phone, views: st.totalViews, loginCount: st.loginCount })),
        "inactive", inactiveTemplate, () => ({}), t("markMessaged"), t("messagedLabel"))}
      <ul class="muted small">${inactive.map((st) => `<li>${esc(st.phone)} · ${esc(t("daysInactiveLabel", { n: st.daysInactive }))}
        · ${esc(t("colLastEntry"))}: ${esc(fmtTime(st.lastLoginAt))}${st.lastCourseTitle ? " · " + esc(st.lastCourseTitle) : ""}</li>`).join("")}</ul>`}
  </section>
  </div>`;
}

function settingsHtml() {
  const s = data.settings;
  const fields = [
    ["pageName", "pageName", "text"], ["tagline", "tagline", "text"],
    ["contactPhone", "contactPhoneLabel", "tel"], ["contactEmail", "contactEmailLabel", "email"],
    ["facebookLink", "facebookLabel", "url"], ["whatsappChannelLink", "whatsappChannelLabel", "url"],
    ["bannerText", "bannerText", "text"],
  ];
  return `<div style="display:grid;gap:1.4rem;margin-top:1.2rem" class="formlayout">
    <form id="settings-form" class="panel">
      <h2 style="margin-top:0;color:var(--accent);font-size:1.1rem">⚙ ${esc(t("settingsTitle"))}</h2>
      ${fields.map(([key, label, type]) => `<div class="field">
        <label class="flabel" for="s-${key}">${esc(t(label))}</label>
        <input class="input" id="s-${key}" data-setting="${key}" type="${type}" value="${esc(s[key] || "")}"></div>`).join("")}
      <label style="display:flex;gap:.6rem;align-items:center;font-weight:700;font-size:.9rem;margin-bottom:.8rem">
        <input type="checkbox" id="s-followOn" ${s.followOn ? "checked" : ""} style="width:1.25rem;height:1.25rem;accent-color:var(--accent)">
        ${esc(t("followOnLabel"))}</label>
      <label style="display:flex;gap:.6rem;align-items:center;font-weight:700;font-size:.9rem;margin-bottom:1rem">
        <input type="checkbox" id="s-bannerOn" ${s.bannerOn ? "checked" : ""} style="width:1.25rem;height:1.25rem;accent-color:var(--accent)">
        ${esc(t("bannerOn"))}</label>
      <button type="submit" class="btn primary">${esc(t("saveSettings"))}</button>
    </form>
    <form id="pin-form" class="panel" style="align-self:start">
      <h2 style="margin-top:0;color:var(--accent);font-size:1.1rem">🔑 ${esc(t("changePin"))}</h2>
      <div class="field"><label class="flabel" for="pin-current">${esc(t("currentPin"))}</label>
        <input class="input" id="pin-current" type="password" inputmode="numeric" maxlength="6"></div>
      <div class="field"><label class="flabel" for="pin-next">${esc(t("newPin"))}</label>
        <input class="input" id="pin-next" type="password" inputmode="numeric" maxlength="6"></div>
      <button type="submit" class="btn primary">${esc(t("changePin"))}</button>
    </form>
  </div>`;
}

function backupHtml() {
  return `<section class="panel" style="margin-top:1.2rem">
    <h2 style="margin-top:0">${esc(t("backupTab"))}</h2>
    <p class="muted small">${esc(t("backupNote"))}</p>
    ${DEMO ? `<p class="noticebox">Demo mode: data/config.json has no Google Sheets /exec URL yet, so data is stored only in this browser. Export a backup before clearing browser data.</p>` : ""}
    <div style="display:flex;flex-wrap:wrap;gap:.6rem;margin-top:1rem">
      <button type="button" class="btn primary" data-action="export-backup">⬇ ${esc(t("exportBackup"))}</button>
      <button type="button" class="btn" data-action="import-backup">⬆ ${esc(t("importBackup"))}</button>
      <input type="file" id="import-file" accept="application/json,.json" aria-label="${esc(t("importBackup"))}" style="display:none">
    </div>
  </section>`;
}

function modalsHtml() {
  let html = "";
  if (confirmBox) {
    html += `<div class="modal" role="dialog" aria-modal="true"><div class="modalbox" style="max-width:26rem">
      <p style="font-weight:700;line-height:1.6">${esc(confirmBox.text)}</p>
      ${confirmBox.extra || ""}
      <div style="display:flex;gap:.6rem;margin-top:1.2rem">
        <button type="button" class="btn red" data-action="confirm-yes" style="flex:1">${esc(confirmBox.yesLabel || "OK")}</button>
        <button type="button" class="btn" data-action="confirm-no" style="flex:1">${esc(t("cancel"))}</button>
      </div></div></div>`;
  }
  if (nextBatchFor) {
    html += `<div class="modal" role="dialog" aria-modal="true" aria-label="${esc(t("nextBatch"))}">
      <div class="modalbox" style="max-width:30rem">
        <h2 style="margin-top:0">${esc(t("duplicate"))} — ${esc(nextBatchFor.data.title)}</h2>
        <p class="muted small">${esc(t("nextBatchNote"))}</p>
        <div class="field"><label class="flabel" for="batch-name">${esc(t("newIntakeName"))}</label>
          <input class="input" id="batch-name" value="${esc(batchName)}" maxlength="200"></div>
        <div class="field"><span class="flabel">${esc(t("shiftMonths"))}</span>
          <div class="chips">${[1, 3, 6, 12].map((n) => `
            <button type="button" class="chip ${batchMonths === n && !batchClosing ? "on" : ""}"
              data-action="batch-months" data-months="${n}" aria-pressed="${batchMonths === n && !batchClosing}"
              style="${batchMonths === n && !batchClosing ? "background:var(--accent);border-color:var(--accent)" : ""}">
              ${esc(t("monthsPlus", { n }))}</button>`).join("")}</div></div>
        <div class="field"><label class="flabel" for="batch-closing">${esc(t("orNewClosing"))}</label>
          <input class="input" id="batch-closing" type="date" value="${esc(batchClosing)}"></div>
        <div style="display:grid;gap:.55rem;margin-top:1rem">
          <button type="button" class="btn primary" data-action="batch-create">${esc(t("nextBatch"))} — ${esc(t("createDraftBtn"))}</button>
          <button type="button" class="btn" data-action="batch-plain">${esc(t("plainDuplicate"))}</button>
          <button type="button" class="btn" data-action="batch-cancel">${esc(t("cancel"))}</button>
        </div>
      </div></div>`;
  }
  if (saveWarning) {
    const dup = saveWarning.duplicate;
    html += `<div class="modal" role="dialog" aria-modal="true"
      aria-label="${esc(t(saveWarning.kind === "duplicate" ? "duplicateWarnTitle" : "qualityWarnTitle"))}">
      <div class="modalbox" style="max-width:30rem">
        <h2 style="margin-top:0">${esc(t(saveWarning.kind === "duplicate" ? "duplicateWarnTitle" : "qualityWarnTitle"))}</h2>
        <p style="line-height:1.6">${saveWarning.kind === "duplicate" && dup
          ? esc(t("duplicateWarnBody", { title: dup.data.title, institution: dup.data.institution, date: fmtDate(dup.data.closingDate) }))
          : esc(t("qualityMissing", { list: qualityIssues(form).map((x) => t("q_" + x)).join(", ") })) + " · " + esc(t("qualityScore", { n: qualityScore(form) }))}</p>
        <div style="display:grid;gap:.55rem;margin-top:1.1rem">
          ${saveWarning.kind === "duplicate" && dup
            ? `<button type="button" class="btn" data-action="warn-edit-existing">${esc(t("editExisting"))}</button>` : ""}
          <button type="button" class="btn primary" data-action="warn-save">
            ${esc(t(saveWarning.kind === "quality" ? "publishAnyway" : "saveAnyway"))}</button>
          <button type="button" class="btn" data-action="warn-draft">${esc(t("saveAsDraft"))}</button>
          <button type="button" class="btn" data-action="warn-cancel">${esc(t("cancel"))}</button>
        </div>
      </div></div>`;
  }
  return html;
}

function render() {
  const app = $("#app");
  if (!token || !data) { app.innerHTML = authHtml(); return; }
  const tabs = [
    ["posts", "managePosts"], ["form", editingId ? "editPostTitle" : "newPost"],
    ["categories", "categoriesTab"], ["tags", "tagsTab"], ["institutions", "institutionsTab"],
    ["announcements", "announcementsTab"], ["students", "trackingTab"],
    ["reports", "reportsTab"], ["settings", "settingsTab"], ["backup", "backupTab"],
  ];
  let body = "";
  if (tab === "posts") body = postsHtml();
  else if (tab === "form") body = formHtml();
  else if (tab === "categories") body = categoriesHtml();
  else if (tab === "tags") body = tagsHtml();
  else if (tab === "institutions") body = institutionsHtml();
  else if (tab === "announcements") body = announcementsAdminHtml();
  else if (tab === "students") body = studentsHtml();
  else if (tab === "reports") body = reportsHtml();
  else if (tab === "settings") body = settingsHtml();
  else if (tab === "backup") body = backupHtml();
  app.innerHTML = `
    <header class="top"><div class="wrap topbar">
      <span class="logo" aria-hidden="true">🎓</span>
      <span class="brand"><b>${esc(data.settings.pageName || t("adminTitle"))}</b>
      <span>${esc(t("dashboard"))}${DEMO ? " · Demo (device only)" : ""}</span></span>
      ${langButtons()}
    </div></header>
    <main><div class="wrap" style="padding-top:1rem">
      <div style="display:flex;flex-wrap:wrap;gap:.55rem;align-items:center">
        <a class="btn small" href="index.html">← ${esc(t("backToSite"))}</a>
        <h1 style="margin:0;flex:1;font-size:1.25rem">▦ ${esc(t("dashboard"))}</h1>
        <button type="button" class="btn primary small" data-action="new-post">+ ${esc(t("newPost"))}</button>
        <button type="button" class="btn small" data-action="admin-logout">↪ ${esc(t("logout"))}</button>
      </div>
      ${statsHtml()}
      <div class="tabs" role="tablist" aria-label="${esc(t("adminTitle"))}">
        ${tabs.map(([key, label]) => `<button type="button" role="tab" aria-selected="${tab === key}"
          class="${tab === key ? "on" : ""}" data-action="tab" data-tab="${key}">${esc(t(label))}</button>`).join("")}
      </div>
      <div style="margin-top:1.1rem">${body}</div>
    </div></main>
    ${modalsHtml()}`;
}

function startNew() {
  editingId = null;
  correctionNote = "";
  pasteResult = null;
  form = {
    ...emptyCourse(),
    category: (findCategory(categories(), "diploma") || categories()[0] || {}).id || "other",
    institutionId: institutions()[0] ? institutions()[0].id : "",
    institution: institutions()[0] ? institutions()[0].nameEn : "",
  };
  formPublished = true;
  tab = "form";
  render();
  window.scrollTo({ top: 0 });
}
function startEdit(course) {
  editingId = course.id;
  correctionNote = "";
  pasteResult = null;
  const inst = findInstitution(institutions(), course.data);
  form = {
    ...emptyCourse(), ...JSON.parse(JSON.stringify(course.data)),
    category: (findCategory(categories(), course.data.category) || {}).id || course.data.category,
    institutionId: inst ? inst.id : course.data.institutionId || "",
    institution: inst ? inst.nameEn : course.data.institution,
    tags: course.data.tags || [], eligibilityLevels: course.data.eligibilityLevels || [],
    corrections: course.data.corrections || [],
  };
  formPublished = course.published;
  tab = "form";
  render();
  window.scrollTo({ top: 0 });
}
async function doSavePost(published) {
  const cat = findCategory(categories(), form.category);
  if (!cat) { toast(t("categoryNameRequired")); return; }
  form.category = cat.id;
  const inst = findInstitution(institutions(), form);
  if (inst) { form.institutionId = inst.id; form.institution = inst.nameEn; }
  form.tags = [...new Set(form.tags || [])].filter((id) => tags().some((tag) => tag.id === id));
  if (form.featured && !form.featuredOrder) {
    const orders = courses().filter((c) => c.id !== editingId && c.data.featured).map((c) => c.data.featuredOrder || 0);
    form.featuredOrder = (orders.length ? Math.max(...orders) : 0) + 1;
  }
  if (!form.featured) form.featuredOrder = 0;
  if (correctionNote.trim()) {
    form.corrections = [...(form.corrections || []), { note: correctionNote.trim(), at: new Date().toISOString() }].slice(-50);
  }
  const now = new Date().toISOString();
  if (editingId === null) {
    data.courses.unshift({
      id: Date.now(), data: { ...form, views: 0 }, published, isSample: false,
      createdAt: now, updatedAt: now,
    });
  } else {
    const existing = courses().find((c) => c.id === editingId);
    if (existing) {
      form.views = existing.data.views || 0;
      existing.data = { ...form };
      existing.published = published;
      existing.isSample = false;
      existing.updatedAt = now;
    }
  }
  correctionNote = "";
  saveWarning = null;
  await saveState();
  await reload();
  toast(t("savedMsg"));
  tab = "posts";
  render();
}
function shiftMonths(value, months) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return value;
  const [y, m, d] = value.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  return `${target.getUTCFullYear()}-${String(target.getUTCMonth() + 1).padStart(2, "0")}-${String(Math.min(d, lastDay)).padStart(2, "0")}`;
}
function shiftDays(value, days) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return value;
  const d = new Date(value + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
function duplicatePost(course, nextBatch) {
  const copy = JSON.parse(JSON.stringify(course.data));
  copy.views = 0; copy.corrections = []; copy.archived = false;
  copy.featured = false; copy.featuredOrder = 0; copy.statusOverride = "auto";
  copy.dateShared = colomboToday();
  if (nextBatch) {
    if (batchName.trim()) copy.intakeName = batchName.trim();
    const fields = ["applicationOpenDate", "closingDate", "startDate"];
    if (batchClosing && copy.closingDate) {
      const delta = Math.round((new Date(batchClosing) - new Date(copy.closingDate)) / 864e5);
      for (const f of fields) if (copy[f]) copy[f] = shiftDays(copy[f], delta);
      copy.closingDate = batchClosing;
    } else if (batchMonths > 0) {
      for (const f of fields) if (copy[f]) copy[f] = shiftMonths(copy[f], batchMonths);
    }
  } else {
    copy.title = (copy.title + " (Copy)").slice(0, 300);
  }
  const now = new Date().toISOString();
  data.courses.unshift({
    id: Date.now(), data: copy, published: false,
    isSample: nextBatch ? false : course.isSample, createdAt: now, updatedAt: now,
  });
}
function parseNotice(text) {
  const rawLines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const out = {};
  const found = new Set();
  const set = (key, value) => { if (value) { out[key] = value; found.add(key); } };
  const urls = [...text.matchAll(/https?:\/\/[^\s)<>"']+/gi)].map((m) => m[0].replace(/[.,;]+$/, ""));
  if (urls[0]) set("officialLink", urls[0]);
  if (urls[1]) set("noticeLink", urls[1]);
  const email = (text.match(/[\w.+-]+@[\w-]+\.[\w.]+/) || [])[0];
  if (email) set("officialEmail", email);
  const phone = (text.match(/(?:\+94|0)\s?\d{2}[\s-]?\d{3}[\s-]?\d{4}/) || [])[0];
  if (phone) set("officialPhone", phone.replace(/\s+/g, " ").trim());
  const titleLine = rawLines.find((l) => l.length >= 8 && l.length <= 160 && !/^https?:/i.test(l) && !/@/.test(l));
  if (titleLine) set("title", titleLine.replace(/^(course|title)\s*[:\-]\s*/i, ""));
  const instLine = rawLines.find((l) => /university|institute|college|academy|பல்கலை|நிறுவன|கல்லூரி|විශ්වවිද්‍යාල|ආයතන|විද්‍යාල/i.test(l));
  if (instLine && instLine !== titleLine && instLine.length <= 160) {
    set("institution", instLine.replace(/^(institution|offered by)\s*[:\-]\s*/i, ""));
  }
  const months = { january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12, jan: 1, feb: 2, mar: 3, apr: 4, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
  const iso = (y, m, d) => (y >= 2020 && y <= 2040 && m >= 1 && m <= 12 && d >= 1 && d <= 31)
    ? `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}` : null;
  const datesIn = (line) => {
    const foundDates = [];
    for (const m of line.matchAll(/(\d{4})-(\d{1,2})-(\d{1,2})/g)) { const v = iso(+m[1], +m[2], +m[3]); if (v) foundDates.push(v); }
    for (const m of line.matchAll(/(\d{1,2})[/.](\d{1,2})[/.](\d{4})/g)) { const v = iso(+m[3], +m[2], +m[1]); if (v) foundDates.push(v); }
    const names = Object.keys(months).sort((a, b) => b.length - a.length).join("|");
    for (const m of line.matchAll(new RegExp(`(\\d{1,2})(?:st|nd|rd|th)?\\s+(${names})\\s*,?\\s*(\\d{4})`, "gi"))) {
      const v = iso(+m[3], months[m[2].toLowerCase()] || 0, +m[1]); if (v) foundDates.push(v);
    }
    for (const m of line.matchAll(new RegExp(`(${names})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\s*,?\\s*(\\d{4})`, "gi"))) {
      const v = iso(+m[3], months[m[1].toLowerCase()] || 0, +m[2]); if (v) foundDates.push(v);
    }
    return foundDates;
  };
  for (const line of rawLines) {
    const dates = datesIn(line);
    if (!dates.length) continue;
    const lower = line.toLowerCase();
    if (/closing|deadline|last date|before|இறுதி|முடிவு|අවසන්/.test(lower) && !out.closingDate) set("closingDate", dates[0]);
    else if (/start|commence|begin|தொடக்க|ஆரம்ப|ආරම්භ/.test(lower) && !out.startDate) set("startDate", dates[0]);
    else if (/open|applications? (from|open)|திறப்பு|විවෘත/.test(lower) && !out.applicationOpenDate) set("applicationOpenDate", dates[0]);
  }
  if (!out.closingDate) {
    const all = rawLines.flatMap(datesIn);
    if (all.length === 1) set("closingDate", all[0]);
  }
  for (const line of rawLines) {
    const fee = (line.match(/(?:LKR|Rs\.?|ரூ\.?|රු\.?)\s?[\d,]+(?:\.\d{2})?/i) || [])[0];
    if (!fee) continue;
    if (/application|apply|விண்ணப்ப|අයදුම්පත්/i.test(line) && !out.applicationFee) {
      set("applicationFee", fee + " (as announced — verify officially)");
    } else if (!out.courseFee) set("courseFee", fee + " (as announced — verify officially)");
  }
  const lowerText = text.toLowerCase();
  const mediums = [];
  if (/tamil medium|தமிழ் மொழி|දෙමළ මාධ්‍ය/.test(lowerText)) mediums.push("Tamil");
  if (/sinhala medium|சிங்கள|සිංහල මාධ්‍ය/.test(lowerText)) mediums.push("Sinhala");
  if (/english medium|ஆங்கில|ඉංග්‍රීසි මාධ්‍ය/.test(lowerText)) mediums.push("English");
  if (mediums.length === 3) set("medium", "All mediums");
  else if (mediums.length === 2) {
    const combo = mediums.sort().join(" / ");
    set("medium", combo === "Sinhala / Tamil" ? "Tamil / Sinhala" : combo === "English / Tamil" ? "Tamil / English" : "Sinhala / English");
  } else if (mediums[0]) set("medium", mediums[0]);
  if (/hybrid|கலப்பு|මිශ්‍ර/.test(lowerText)) set("mode", "Hybrid");
  else if (/online|இணைய|අන්තර්ජාල|මාර්ගගත/.test(lowerText)) set("mode", "Online");
  else if (/physical|on[- ]campus|நேரடி|භෞතික/.test(lowerText)) set("mode", "Physical");
  const duration = (text.match(/\d+\s?(?:months?|years?|weeks?|மாதங்கள்|மாதம்|வருடங்கள்|வருடம்|මාස|වසර|සති)/i) || [])[0];
  if (duration) set("duration", duration);
  const eligLines = rawLines.filter((l) => /eligib|passed|g\.?c\.?e|o\/l|a\/l|nvq|தகுதி|சித்தி|සුදුසුකම්|සමත්/i.test(l));
  if (eligLines.length) {
    set("eligibility", eligLines.slice(0, 6).join("\n").slice(0, 2000));
    const levels = new Set();
    const eligText = eligLines.join(" ").toLowerCase();
    if (/grade\s?(9|10)/.test(eligText)) levels.add("grade-9-10");
    if (/o\/l|ordinary level/.test(eligText)) levels.add("ol");
    if (/a\/l|advanced level/.test(eligText)) levels.add("al");
    if (/nvq/.test(eligText)) levels.add("nvq");
    if (/diploma/.test(eligText)) levels.add("diploma");
    if (/degree/.test(eligText)) levels.add("degree");
    if (levels.size) { out.eligibilityLevels = [...levels]; found.add("eligibilityLevels"); }
  }
  const intakeLine = rawLines.find((l) => /intake|batch|சேர்க்கை|බඳවාගැනීම/i.test(l) && l.length <= 120);
  if (intakeLine && intakeLine !== titleLine) set("intakeName", intakeLine);
  const CHECKED = ["title", "institution", "intakeName", "closingDate", "startDate", "applicationOpenDate",
    "applicationFee", "courseFee", "medium", "mode", "duration", "location", "eligibility",
    "officialLink", "noticeLink", "officialPhone", "officialEmail"];
  return { data: out, found: CHECKED.filter((k) => found.has(k)), notFound: CHECKED.filter((k) => !found.has(k)) };
}
async function compressImage(file, maxDimension) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx2d = canvas.getContext("2d");
  ctx2d.fillStyle = "#ffffff";
  ctx2d.fillRect(0, 0, canvas.width, canvas.height);
  ctx2d.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.82);
}
const fileToDataUrl = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result || ""));
  reader.onerror = () => reject(new Error("Could not read that file."));
  reader.readAsDataURL(file);
});
function showError(id, msg) {
  const el = document.getElementById(id);
  if (el) { el.textContent = msg; el.style.display = msg ? "block" : "none"; }
  else if (msg) toast(msg);
}

document.addEventListener("click", async (e) => {
  const el = e.target.closest("[data-action]");
  if (!el) return;
  const action = el.dataset.action;
  const id = Number(el.dataset.id || 0);
  const course = courses().find((c) => c.id === id);
  const sid = el.dataset.id || "";

  if (action === "lang") { LANG = el.dataset.lang; localStorage.setItem("intake-lang", LANG); render(); }
  else if (action === "tab") {
    if (el.dataset.tab === "form" && tab !== "form") startNew();
    else { tab = el.dataset.tab; render(); }
  } else if (action === "new-post") startNew();
  else if (action === "admin-logout") {
    api("adminLogout", { token }).catch(() => {});
    sessionStorage.removeItem("intake-admin-token");
    token = ""; data = null;
    const site = await api("getSite", {}).catch(() => null);
    pinSet = site ? site.pinSet : true;
    render();
  } else if (action === "edit" && course) startEdit(course);
  else if (action === "duplicate" && course) {
    nextBatchFor = course; batchMonths = 6; batchClosing = ""; batchName = course.data.intakeName || "";
    render();
  } else if (action === "batch-months") { batchMonths = Number(el.dataset.months); batchClosing = ""; render(); }
  else if (action === "batch-cancel") { nextBatchFor = null; render(); }
  else if (action === "batch-create" && nextBatchFor) {
    batchName = $("#batch-name").value; batchClosing = $("#batch-closing").value;
    const target = nextBatchFor; nextBatchFor = null;
    await run(async () => { duplicatePost(target, true); await saveState(); toast(t("draftCreated")); });
  } else if (action === "batch-plain" && nextBatchFor) {
    const target = nextBatchFor; nextBatchFor = null;
    await run(async () => { duplicatePost(target, false); await saveState(); toast(t("draftCreated")); });
  } else if (action === "toggle-publish" && course) {
    await run(async () => { course.published = !course.published; course.updatedAt = new Date().toISOString(); await saveState(); });
  } else if (action === "mark-closed" && course) {
    await run(async () => { course.data.statusOverride = "closed"; course.updatedAt = new Date().toISOString(); await saveState(); });
  } else if (action === "reopen" && course) {
    await run(async () => { course.data.statusOverride = "auto"; course.updatedAt = new Date().toISOString(); await saveState(); });
  } else if (action === "toggle-verified" && course) {
    await run(async () => { course.data.verified = !course.data.verified; await saveState(); });
  } else if (action === "toggle-featured" && course) {
    await run(async () => {
      course.data.featured = !course.data.featured;
      if (course.data.featured && !course.data.featuredOrder) {
        const orders = courses().filter((c) => c.id !== course.id && c.data.featured).map((c) => c.data.featuredOrder || 0);
        course.data.featuredOrder = (orders.length ? Math.max(...orders) : 0) + 1;
      }
      if (!course.data.featured) course.data.featuredOrder = 0;
      await saveState();
    });
  } else if ((action === "featured-up" || action === "featured-down") && course) {
    await run(async () => {
      const featured = courses().filter((c) => c.data.featured)
        .sort((a, b) => (a.data.featuredOrder || 0) - (b.data.featuredOrder || 0) || a.id - b.id);
      const index = featured.findIndex((c) => c.id === course.id);
      const swap = action === "featured-up" ? index - 1 : index + 1;
      if (index >= 0 && swap >= 0 && swap < featured.length) {
        [featured[index], featured[swap]] = [featured[swap], featured[index]];
        featured.forEach((c, i) => { c.data.featuredOrder = i + 1; });
        await saveState();
      }
    });
  } else if (action === "toggle-archive" && course) {
    await run(async () => { course.data.archived = !course.data.archived; await saveState(); });
  } else if (action === "delete-post" && course) {
    confirmBox = {
      text: `${t("deleteConfirm")} ${course.data.title}`, yesLabel: t("delete"),
      action: async () => {
        data.courses = courses().filter((c) => c.id !== course.id);
        selectedIds = selectedIds.filter((x) => x !== course.id);
        await saveState();
      },
    };
    render();
  } else if (action === "bulk") {
    const bulkAction = el.dataset.bulk;
    const label = t({ close: "bulkClose", archive: "bulkArchive", unarchive: "bulkUnarchive", delete: "bulkDelete" }[bulkAction]);
    confirmBox = {
      text: t("bulkConfirm", { action: label, n: selectedIds.length }), yesLabel: label,
      action: async () => {
        if (bulkAction === "delete") {
          data.courses = courses().filter((c) => !selectedIds.includes(c.id));
        } else {
          for (const c of courses()) {
            if (!selectedIds.includes(c.id)) continue;
            if (bulkAction === "close") c.data.statusOverride = "closed";
            if (bulkAction === "archive") c.data.archived = true;
            if (bulkAction === "unarchive") c.data.archived = false;
            c.updatedAt = new Date().toISOString();
          }
        }
        selectedIds = [];
        await saveState();
        toast(t("savedMsg"));
      },
    };
    render();
  } else if (action === "bulk-clear") { selectedIds = []; render(); }
  else if (action === "bulk-export-json" || action === "bulk-export-csv") {
    const selected = courses().filter((c) => selectedIds.includes(c.id));
    if (action === "bulk-export-json") {
      downloadBlob("selected-posts.json", new Blob([JSON.stringify({
        exportedAt: new Date().toISOString(),
        courses: selected.map((c) => ({ data: c.data, published: c.published, isSample: c.isSample })),
      }, null, 2)], { type: "application/json" }));
    } else {
      const escCsv = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
      const rows = [["Title", "Institution", "Intake", "Category", "Tags", "Closing date", "Official link", "Published", "Views"],
        ...selected.map((c) => [c.data.title, c.data.institution, c.data.intakeName, c.data.category,
          (c.data.tags || []).join(" "), c.data.closingDate, c.data.officialLink,
          c.published ? "yes" : "no", c.data.views || 0])];
      downloadBlob("selected-posts.csv", new Blob(["\uFEFF" + rows.map((r) => r.map(escCsv).join(",")).join("\n")],
        { type: "text/csv;charset=utf-8" }));
    }
  } else if (action === "confirm-yes" && confirmBox) {
    const fn = confirmBox.action;
    confirmBox = null;
    await run(fn);
  } else if (action === "confirm-no") { confirmBox = null; render(); }
  else if (action === "warn-cancel") { saveWarning = null; render(); }
  else if (action === "warn-edit-existing" && saveWarning && saveWarning.duplicate) {
    const dup = saveWarning.duplicate; saveWarning = null; startEdit(dup);
  } else if (action === "warn-save") {
    if (saveWarning.kind === "duplicate" && formPublished && qualityIssues(form).length) {
      saveWarning = { kind: "quality" }; render(); return;
    }
    await run(() => doSavePost(formPublished));
  } else if (action === "warn-draft") {
    await run(() => doSavePost(false));
  } else if (action === "quick-cat") {
    const name = $("#quick-cat").value.trim();
    if (!name) { toast(t("categoryNameRequired")); return; }
    if (categories().some((c) => c.nameEn.toLowerCase() === name.toLowerCase())) {
      toast(`A category named “${name}” already exists.`); return;
    }
    await run(async () => {
      const idNew = slugify(name, categories());
      data.categories.push({ id: idNew, nameEn: name, nameTa: "", nameSi: "", symbol: "", color: "#0b2a5b", description: "", visible: true });
      form.category = idNew;
      await saveState();
      toast(t("categoryAdded"));
    });
  } else if (action === "quick-inst") {
    const name = $("#quick-inst").value.trim();
    if (!name) { toast(t("institutionNameRequired")); return; }
    if (institutions().some((i) => i.nameEn.toLowerCase() === name.toLowerCase())) {
      toast(`An institution named “${name}” already exists.`); return;
    }
    await run(async () => {
      const idNew = slugify(name, institutions());
      data.institutions.push({ id: idNew, nameEn: name, nameTa: "", nameSi: "", type: "", district: "", website: "", phone: "", email: "", logoData: "" });
      form.institutionId = idNew; form.institution = name;
      await saveState();
      toast(t("savedMsg"));
    });
  } else if (action === "quick-tag") {
    const name = $("#quick-tag").value.trim();
    if (!name) { toast(t("tagNameRequired")); return; }
    if (tags().some((tag) => tag.nameEn.toLowerCase() === name.toLowerCase())) {
      toast(`A tag named “${name}” already exists.`); return;
    }
    await run(async () => {
      const idNew = slugify(name, tags());
      data.tags.push({ id: idNew, nameEn: name, nameTa: "", nameSi: "", color: "#0b2a5b", visible: true });
      form.tags = [...new Set([...(form.tags || []), idNew])];
      await saveState();
      toast(t("savedMsg"));
    });
  } else if (action === "parse-notice") {
    const text = $("#paste-notice").value;
    if (!text.trim()) { showError("paste-error", t("pasteNoticeRequired")); return; }
    const parsed = parseNotice(text);
    const inst = parsed.data.institution
      ? institutions().find((i) => i.nameEn.toLowerCase() === parsed.data.institution.toLowerCase()) : null;
    editingId = null; correctionNote = ""; formPublished = false;
    form = {
      ...emptyCourse(),
      category: (findCategory(categories(), "diploma") || categories()[0] || {}).id || "other",
      ...parsed.data,
      institutionId: inst ? inst.id : "",
      institution: inst ? inst.nameEn : (parsed.data.institution || (institutions()[0] || {}).nameEn || ""),
    };
    if (!form.institutionId && !parsed.data.institution && institutions()[0]) {
      form.institutionId = institutions()[0].id;
    }
    pasteResult = { found: parsed.found, notFound: parsed.notFound };
    toast(t("reviewDraftNote"));
    render();
  } else if (action === "copy-caption-form") {
    if (await copyText(buildCaption({ data: form, isSample: false }, categories()))) toast(t("captionCopied"));
  } else if (action === "pick-image") $("#image-file").click();
  else if (action === "remove-image") { form.imageData = ""; form.imageKey = ""; render(); }
  else if (action === "pick-pdf") $("#pdf-file").click();
  else if (action === "remove-pdf") { form.noticePdfData = ""; form.noticePdfName = ""; form.noticePdfKey = ""; render(); }
  else if (action === "pick-logo") $("#logo-file").click();
  else if (action === "remove-logo") { instForm.logoData = ""; render(); }
  else if (action === "cat-color") { catForm.color = el.dataset.color; render(); }
  else if (action === "cat-cancel") { editingCatId = null; catForm = null; render(); }
  else if (action === "cat-edit") {
    const cat = categories().find((c) => c.id === sid);
    if (cat) { editingCatId = cat.id; catForm = { ...cat }; render(); window.scrollTo({ top: 0 }); }
  } else if (action === "cat-up" || action === "cat-down") {
    await run(async () => {
      const index = categories().findIndex((c) => c.id === sid);
      const swap = action === "cat-up" ? index - 1 : index + 1;
      if (index >= 0 && swap >= 0 && swap < categories().length) {
        [data.categories[index], data.categories[swap]] = [data.categories[swap], data.categories[index]];
        await saveState();
      }
    });
  } else if (action === "cat-visible-toggle") {
    await run(async () => {
      const cat = categories().find((c) => c.id === sid);
      if (cat) { cat.visible = !cat.visible; await saveState(); }
    });
  } else if (action === "cat-delete") {
    const cat = categories().find((c) => c.id === sid);
    if (!cat) return;
    const using = courses().filter((c) => !!findCategory([cat], c.data.category));
    const others = categories().filter((c) => c.id !== cat.id);
    confirmBox = {
      text: using.length
        ? t("deleteCategoryWarn", { n: using.length, name: categoryLabel(categories(), cat.id) })
        : t("deleteCategoryConfirm", { name: categoryLabel(categories(), cat.id) }),
      yesLabel: using.length ? t("moveAndDelete") : t("delete"),
      extra: using.length ? `<label class="flabel" for="move-to" style="margin-top:1rem">${esc(t("movePostsTo"))}</label>
        <select class="input" id="move-to">${others.map((c) => `<option value="${esc(c.id)}">${esc(categoryLabel(categories(), c.id))}</option>`).join("")}</select>` : "",
      action: async () => {
        if (using.length) {
          const moveTo = document.getElementById("move-to");
          const destId = moveTo ? moveTo.value : (others[0] || {}).id;
          if (!destId) throw new Error(t("noCategories"));
          for (const c of using) c.data.category = destId;
        }
        data.categories = categories().filter((c) => c.id !== cat.id);
        await saveState();
        toast(t("savedMsg"));
      },
    };
    render();
  }
  else if (action === "tag-color") { tagForm.color = el.dataset.color; render(); }
  else if (action === "tag-cancel") { editingTagId = null; tagForm = null; render(); }
  else if (action === "tag-edit") {
    const tag = tags().find((x) => x.id === sid);
    if (tag) { editingTagId = tag.id; tagForm = { ...tag }; render(); window.scrollTo({ top: 0 }); }
  } else if (action === "tag-up" || action === "tag-down") {
    await run(async () => {
      const index = tags().findIndex((x) => x.id === sid);
      const swap = action === "tag-up" ? index - 1 : index + 1;
      if (index >= 0 && swap >= 0 && swap < tags().length) {
        [data.tags[index], data.tags[swap]] = [data.tags[swap], data.tags[index]];
        await saveState();
      }
    });
  } else if (action === "tag-visible-toggle") {
    await run(async () => {
      const tag = tags().find((x) => x.id === sid);
      if (tag) { tag.visible = !tag.visible; await saveState(); }
    });
  } else if (action === "tag-delete") {
    const tag = tags().find((x) => x.id === sid);
    if (!tag) return;
    const count = courses().filter((c) => (c.data.tags || []).includes(tag.id)).length;
    confirmBox = {
      text: t("deleteTagConfirm", { name: tagLabel(tag), n: count }),
      yesLabel: t("delete"),
      action: async () => {
        for (const c of courses()) c.data.tags = (c.data.tags || []).filter((x) => x !== tag.id);
        data.tags = tags().filter((x) => x.id !== tag.id);
        await saveState();
        toast(t("savedMsg"));
      },
    };
    render();
  }
  else if (action === "inst-cancel") { editingInstId = null; instForm = null; render(); }
  else if (action === "inst-edit") {
    const inst = institutions().find((i) => i.id === sid);
    if (inst) { editingInstId = inst.id; instForm = { ...inst }; render(); window.scrollTo({ top: 0 }); }
  } else if (action === "inst-delete") {
    const inst = institutions().find((i) => i.id === sid);
    if (!inst) return;
    const using = courses().filter((c) => {
      const f = findInstitution(institutions(), c.data);
      return f && f.id === inst.id;
    });
    const others = institutions().filter((i) => i.id !== inst.id);
    confirmBox = {
      text: using.length
        ? t("deleteInstitutionWarn", { n: using.length, name: instLabel(inst) })
        : t("deleteInstitutionConfirm", { name: instLabel(inst) }),
      yesLabel: using.length ? t("moveAndDelete") : t("delete"),
      extra: using.length ? `<label class="flabel" for="move-to" style="margin-top:1rem">${esc(t("movePostsToInstitution"))}</label>
        <select class="input" id="move-to">${others.map((i) => `<option value="${esc(i.id)}">${esc(instLabel(i))}</option>`).join("")}</select>` : "",
      action: async () => {
        if (using.length) {
          const moveTo = document.getElementById("move-to");
          const dest = institutions().find((i) => i.id === (moveTo ? moveTo.value : ""));
          if (!dest) throw new Error(t("noInstitutions"));
          for (const c of using) { c.data.institutionId = dest.id; c.data.institution = dest.nameEn; }
        }
        data.institutions = institutions().filter((i) => i.id !== inst.id);
        await saveState();
        toast(t("savedMsg"));
      },
    };
    render();
  }
  else if (action === "ann-cancel") { editingAnnId = null; annForm = null; render(); }
  else if (action === "ann-edit") {
    const ann = announcements().find((a) => a.id === sid);
    if (ann) { editingAnnId = ann.id; annForm = { ...ann }; render(); window.scrollTo({ top: 0 }); }
  } else if (action === "ann-delete") {
    const ann = announcements().find((a) => a.id === sid);
    if (!ann) return;
    confirmBox = {
      text: t("deleteAnnouncementConfirm", { name: ann.title }),
      yesLabel: t("delete"),
      action: async () => {
        data.announcements = announcements().filter((a) => a.id !== ann.id);
        await saveState();
      },
    };
    render();
  }
  else if (action === "student-detail") { studentDetailId = id; render(); window.scrollTo({ top: 0 }); }
  else if (action === "student-back") { studentDetailId = null; render(); }
  else if (action === "student-more") { studentLimit += 20; render(); }
  else if (action === "student-delete") {
    const st = students().find((s) => s.id === id);
    if (!st) return;
    confirmBox = {
      text: t("deleteRecordConfirm", { n: st.phone }),
      yesLabel: t("deleteRecord"),
      action: async () => {
        await api("adminDeleteStudent", { token, studentId: st.id });
        if (studentDetailId === st.id) studentDetailId = null;
        toast(t("savedMsg"));
      },
    };
    render();
  } else if (action === "export-students" || action === "export-views") {
    const escCsv = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    if (action === "export-students") {
      const rows = [["WhatsApp number", "Entry count", "First entry", "Last entry", "Last active", "Total course views", "Unique courses viewed", "Language", "Device", "Eligibility", "Saved course IDs"],
        ...students().map((st) => {
          const sum = studentSummary(st);
          return [st.phone, st.loginCount, st.firstLoginAt, st.lastLoginAt, st.lastActiveAt,
            st.totalViews, sum.uniqueCourses, st.language, st.device, st.eligibility, (st.savedIds || []).join(" ")];
        })];
      downloadBlob("students.csv", new Blob(["\uFEFF" + rows.map((r) => r.map(escCsv).join(",")).join("\n")], { type: "text/csv;charset=utf-8" }));
    } else {
      const phoneById = new Map(students().map((s) => [s.id, s.phone]));
      const rows = [["WhatsApp number", "Activity", "Course", "Institution", "Category", "Detail", "Time"],
        ...events().slice().reverse().map((e) => [phoneById.get(e.studentId) || "", e.type, e.courseTitle,
          e.institution, e.category, String(e.detail || "").split("\t")[0], e.at])];
      downloadBlob("course-views-activity.csv", new Blob(["\uFEFF" + rows.map((r) => r.map(escCsv).join(",")).join("\n")], { type: "text/csv;charset=utf-8" }));
    }
  } else if (action === "copy-numbers") {
    const numbers = students().map((s) => s.phone).join("\n");
    if (numbers && await copyText(numbers)) toast(t("numbersCopied"));
  }
  else if (action === "chart-days") { chartDays = Number(el.dataset.days); render(); }
  else if (action === "course-viewers") { viewersFor = viewersFor === id ? null : id; render(); }
  else if (action === "reminder-viewers") { reminderFor = reminderFor === id ? null : id; render(); }
  else if (action === "mark-person") {
    const context = el.dataset.context;
    const messaged = !el.dataset.marked;
    await run(async () => {
      const res = await api("adminMark", { token, context, studentIds: [id], messaged });
      data.marks = res.marks;
      toast(t("savedMsg"));
    });
  } else if (action === "copy-people-numbers") {
    const list = peopleLists[el.dataset.context];
    if (list && await copyText(list.people.map((p) => p.phone).join("\n"))) toast(t("numbersCopied"));
  } else if (action === "copy-people-message") {
    const list = peopleLists[el.dataset.context];
    if (list && await copyText(list.message)) toast(t("messageCopied"));
  } else if (action === "clear-search") {
    confirmBox = {
      text: t("clearSearchConfirm"), yesLabel: t("clearSearchReport"),
      action: async () => { await api("adminClearSearch", { token }); toast(t("savedMsg")); },
    };
    render();
  }
  else if (action === "export-backup") {
    downloadBlob("intake-announcements-backup.json", new Blob([JSON.stringify({
      exportedAt: new Date().toISOString(),
      settings: data.settings, categories: data.categories,
      hideEmptyCategories: data.hideEmptyCategories, tags: data.tags,
      institutions: data.institutions, announcements: data.announcements,
      courses: courses().map((c) => ({ data: c.data, published: c.published, isSample: c.isSample })),
    }, null, 2)], { type: "application/json" }));
  } else if (action === "import-backup") $("#import-file").click();
});

document.addEventListener("input", (e) => {
  const el = e.target;
  if (el.id === "post-search") {
    postSearch = el.value;
    const pos = el.selectionStart;
    render();
    const input = $("#post-search");
    if (input) { input.focus(); input.setSelectionRange(pos, pos); }
    return;
  }
  if (el.id === "student-search") {
    studentSearch = el.value; studentLimit = 20;
    const pos = el.selectionStart;
    render();
    const input = $("#student-search");
    if (input) { input.focus(); input.setSelectionRange(pos, pos); }
    return;
  }
  if (el.dataset && el.dataset.field) {
    form[el.dataset.field] = el.value;
    if (el.dataset.field === "institutionId") {
      const inst = institutions().find((i) => i.id === el.value);
      if (inst) form.institution = inst.nameEn;
    }
    return;
  }
  if (el.dataset && el.dataset.obj) {
    const obj = { cat: catForm, tag: tagForm, inst: instForm, ann: annForm }[el.dataset.obj];
    if (obj) obj[el.dataset.key] = el.value;
    return;
  }
  if (el.id === "correction-note") correctionNote = el.value;
  if (el.id === "interest-template") interestTemplate = el.value;
  if (el.id === "reminder-template") reminderTemplate = el.value;
  if (el.id === "inactive-template") inactiveTemplate = el.value;
  if (el.id === "batch-name") batchName = el.value;
  if (el.id === "batch-closing") batchClosing = el.value;
});
document.addEventListener("change", async (e) => {
  const el = e.target;
  if (el.id === "select-all") {
    const q = postSearch.trim().toLowerCase();
    const list = courses().filter((c) => !q || `${c.data.title} ${c.data.institution}`.toLowerCase().includes(q));
    selectedIds = el.checked ? list.map((c) => c.id) : [];
    render();
    return;
  }
  if (el.dataset && el.dataset.select) {
    const cid = Number(el.dataset.select);
    selectedIds = el.checked ? [...selectedIds, cid] : selectedIds.filter((x) => x !== cid);
    render();
    return;
  }
  if (el.dataset && el.dataset.level) {
    form.eligibilityLevels = el.checked
      ? [...form.eligibilityLevels, el.dataset.level]
      : form.eligibilityLevels.filter((x) => x !== el.dataset.level);
    render();
    return;
  }
  if (el.dataset && el.dataset.tag) {
    form.tags = el.checked ? [...(form.tags || []), el.dataset.tag] : (form.tags || []).filter((x) => x !== el.dataset.tag);
    render();
    return;
  }
  if (el.id === "f-featured") { form.featured = el.checked; render(); return; }
  if (el.id === "f-verified") { form.verified = el.checked; return; }
  if (el.id === "f-published") { formPublished = el.checked; return; }
  if (el.id === "hide-empty") {
    await run(async () => { data.hideEmptyCategories = el.checked; await saveState(); });
    return;
  }
  if (el.id === "student-filter") { studentFilter = el.value; studentLimit = 20; render(); return; }
  if (el.id === "student-course") { studentCourse = el.value; studentLimit = 20; render(); return; }
  if (el.id === "student-sort") { studentSort = el.value; render(); return; }
  if (el.id === "interest-kind") { interestKind = el.value; interestTarget = ""; render(); return; }
  if (el.id === "interest-target") { interestTarget = el.value; render(); return; }
  if (el.id === "closing-days") { closingDays = Number(el.value); render(); return; }
  if (el.id === "inactive-days") { inactiveDays = Number(el.value); render(); return; }
  if (el.id === "course-sort") { courseSort = el.value; render(); return; }
  if (el.id === "image-file" && el.files[0]) {
    const file = el.files[0]; el.value = "";
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) { showError("upload-error", t("imageTypeError")); return; }
    if (file.size > 8 * 1024 * 1024) { showError("upload-error", t("imageSizeError")); return; }
    try {
      form.imageData = await compressImage(file, 1200);
      if (form.imageData.length > 2000000) { form.imageData = ""; showError("upload-error", t("imageSizeError")); return; }
      render();
    } catch (err) { showError("upload-error", err.message); }
    return;
  }
  if (el.id === "logo-file" && el.files[0]) {
    const file = el.files[0]; el.value = "";
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) { toast(t("imageTypeError")); return; }
    if (file.size > 8 * 1024 * 1024) { toast(t("imageSizeError")); return; }
    try { instForm.logoData = await compressImage(file, 600); render(); }
    catch (err) { toast(err.message); }
    return;
  }
  if (el.id === "pdf-file" && el.files[0]) {
    const file = el.files[0]; el.value = "";
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) { showError("upload-error", t("pdfTypeError")); return; }
    if (file.size > 2 * 1024 * 1024) { showError("upload-error", "PDF is too large. The maximum size in this hostable package is 2 MB."); return; }
    try {
      form.noticePdfData = await fileToDataUrl(file);
      form.noticePdfName = file.name;
      toast(t("savedMsg"));
      render();
    } catch (err) { showError("upload-error", err.message); }
    return;
  }
  if (el.id === "import-file" && el.files[0]) {
    const file = el.files[0]; el.value = "";
    const text = await file.text();
    confirmBox = {
      text: t("importWarn"), yesLabel: t("importBackup"),
      action: async () => {
        let parsed;
        try { parsed = JSON.parse(text); } catch { throw new Error("That file is not valid JSON."); }
        if (!parsed || !Array.isArray(parsed.courses)) throw new Error("That backup file does not match the expected format.");
        if (parsed.settings) data.settings = parsed.settings;
        if (Array.isArray(parsed.categories)) data.categories = parsed.categories;
        if (typeof parsed.hideEmptyCategories === "boolean") data.hideEmptyCategories = parsed.hideEmptyCategories;
        if (Array.isArray(parsed.tags)) data.tags = parsed.tags;
        if (Array.isArray(parsed.institutions)) data.institutions = parsed.institutions;
        if (Array.isArray(parsed.announcements)) data.announcements = parsed.announcements;
        const now = new Date().toISOString();
        data.courses = parsed.courses.map((c, i) => ({
          id: Date.now() + i,
          data: { ...emptyCourse(), ...c.data },
          published: c.published !== false,
          isSample: !!c.isSample,
          createdAt: now, updatedAt: now,
        }));
        await saveState();
        toast(`${t("savedMsg")} (${data.courses.length})`);
      },
    };
    render();
  }
});

document.addEventListener("submit", async (e) => {
  e.preventDefault();
  const formEl = e.target;
  if (formEl.id === "auth-form") {
    const pin = $("#pin-input").value;
    const btn = $("#auth-btn");
    if (!/^\d{4,6}$/.test(pin)) { showError("auth-error", t("pinLength")); return; }
    if (!pinSet && pin !== $("#pin-input2").value) { showError("auth-error", t("pinMismatch")); return; }
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner" aria-hidden="true"></span> ${esc(t("entering"))}`;
    try {
      const res = pinSet ? await api("adminLogin", { pin }) : await api("adminSetup", { pin });
      token = res.token;
      sessionStorage.setItem("intake-admin-token", token);
      await reload();
      render();
    } catch (err) {
      showError("auth-error", err.message);
      btn.disabled = false;
      btn.textContent = pinSet ? t("enter") : t("setPinBtn");
    }
    return;
  }
  if (formEl.id === "post-form") {
    if (!form.title.trim() || !form.institution.trim()) { showError("form-error", t("requiredField")); return; }
    const dup = findDuplicate(courses(), form, editingId);
    if (dup) { saveWarning = { kind: "duplicate", duplicate: dup }; render(); return; }
    if (formPublished && qualityIssues(form).length) { saveWarning = { kind: "quality" }; render(); return; }
    await run(() => doSavePost(formPublished));
    return;
  }
  if (formEl.id === "cat-form") {
    catForm.visible = $("#cat-visible").checked;
    if (!catForm.nameEn.trim()) { showError("cat-error", t("categoryNameRequired")); return; }
    const dup = categories().find((c) => c.id !== editingCatId &&
      [c.nameEn, c.nameTa, c.nameSi].filter(Boolean).map((x) => x.toLowerCase())
        .includes(catForm.nameEn.trim().toLowerCase()));
    if (dup) { showError("cat-error", `A category named “${dup.nameEn}” already exists. Please use a different name.`); return; }
    await run(async () => {
      if (editingCatId) {
        const index = categories().findIndex((c) => c.id === editingCatId);
        const old = categories()[index];
        data.categories[index] = { id: old.id, ...catForm, nameEn: catForm.nameEn.trim() };
        for (const c of courses()) {
          if (c.data.category.toLowerCase() === old.nameEn.toLowerCase()) c.data.category = old.id;
        }
      } else {
        data.categories.push({ id: slugify(catForm.nameEn, categories()), ...catForm, nameEn: catForm.nameEn.trim() });
      }
      editingCatId = null; catForm = null;
      await saveState();
      toast(t("savedMsg"));
    });
    return;
  }
  if (formEl.id === "tag-form") {
    tagForm.visible = $("#tag-visible").checked;
    if (!tagForm.nameEn.trim()) { showError("tag-error", t("tagNameRequired")); return; }
    const dup = tags().find((x) => x.id !== editingTagId && x.nameEn.toLowerCase() === tagForm.nameEn.trim().toLowerCase());
    if (dup) { showError("tag-error", `A tag named “${dup.nameEn}” already exists.`); return; }
    await run(async () => {
      if (editingTagId) {
        const index = tags().findIndex((x) => x.id === editingTagId);
        data.tags[index] = { id: editingTagId, ...tagForm, nameEn: tagForm.nameEn.trim() };
      } else {
        data.tags.push({ id: slugify(tagForm.nameEn, tags()), ...tagForm, nameEn: tagForm.nameEn.trim() });
      }
      editingTagId = null; tagForm = null;
      await saveState();
      toast(t("savedMsg"));
    });
    return;
  }
  if (formEl.id === "inst-form") {
    if (!instForm.nameEn.trim()) { showError("inst-error", t("institutionNameRequired")); return; }
    const dup = institutions().find((i) => i.id !== editingInstId && i.nameEn.toLowerCase() === instForm.nameEn.trim().toLowerCase());
    if (dup) { showError("inst-error", `An institution named “${dup.nameEn}” already exists. Please use a different name.`); return; }
    await run(async () => {
      if (editingInstId) {
        const index = institutions().findIndex((i) => i.id === editingInstId);
        const old = institutions()[index];
        data.institutions[index] = { id: old.id, ...instForm, nameEn: instForm.nameEn.trim() };
        for (const c of courses()) {
          if (c.data.institutionId === old.id || c.data.institution.toLowerCase() === old.nameEn.toLowerCase()) {
            c.data.institutionId = old.id;
            c.data.institution = instForm.nameEn.trim();
          }
        }
      } else {
        data.institutions.push({ id: slugify(instForm.nameEn, institutions()), ...instForm, nameEn: instForm.nameEn.trim() });
      }
      editingInstId = null; instForm = null;
      await saveState();
      toast(t("savedMsg"));
    });
    return;
  }
  if (formEl.id === "ann-form") {
    annForm.pinned = $("#ann-pinned").checked;
    annForm.published = $("#ann-published").checked;
    if (!annForm.title.trim() || !annForm.message.trim()) { showError("ann-error", t("annRequired")); return; }
    await run(async () => {
      const now = new Date().toISOString();
      if (editingAnnId) {
        const index = announcements().findIndex((a) => a.id === editingAnnId);
        data.announcements[index] = { ...announcements()[index], ...annForm, updatedAt: now };
      } else {
        data.announcements.unshift({
          id: "ann-" + Math.random().toString(36).slice(2, 10),
          ...annForm, createdAt: now, updatedAt: now,
        });
      }
      editingAnnId = null; annForm = null;
      await saveState();
      toast(t("savedMsg"));
    });
    return;
  }
  if (formEl.id === "settings-form") {
    await run(async () => {
      document.querySelectorAll("[data-setting]").forEach((input) => {
        data.settings[input.dataset.setting] = input.value;
      });
      data.settings.followOn = $("#s-followOn").checked;
      data.settings.bannerOn = $("#s-bannerOn").checked;
      await saveState();
      toast(t("savedMsg"));
    });
    return;
  }
  if (formEl.id === "pin-form") {
    const currentPin = $("#pin-current").value;
    const newPin = $("#pin-next").value;
    if (!/^\d{4,6}$/.test(newPin)) { toast(t("pinLength")); return; }
    await run(async () => {
      await api("adminChangePin", { token, currentPin, newPin });
      toast(t("savedMsg"));
    });
  }
});

(async function init() {
  await loadConfig();
  try {
    const site = await api("getSite", {});
    pinSet = !!site.pinSet;
  } catch {}
  if (token) {
    try { await reload(); }
    catch { token = ""; sessionStorage.removeItem("intake-admin-token"); data = null; }
  }
  render();
})();
