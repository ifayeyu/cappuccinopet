/* Cappuccino Pet Journal — front end. Talks to /api (Cloudflare Pages Function + D1).
   If the API isn't reachable (e.g. a static preview), it runs in a demo mode with sample data kept in memory. */
(() => {
"use strict";
const $ = (s, el = document) => el.querySelector(s);
const app = $("#journal");
if (!app) return;
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const today = () => new Date().toISOString().slice(0, 10);
const fmtDate = d => { if (!d) return ""; const x = new Date(d + "T12:00:00"); return isNaN(x) ? esc(d) : x.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }); };
const num = v => (v === null || v === undefined || v === "" || isNaN(+v) ? null : +v);
function rel(d) {
  if (!d) return ""; const a = new Date(today() + "T12:00:00"), b = new Date(d + "T12:00:00"); if (isNaN(b)) return "";
  const n = Math.round((b - a) / 864e5), ab = Math.abs(n);
  if (n === 0) return "today"; if (n === 1) return "tomorrow"; if (n === -1) return "yesterday";
  const t = ab < 14 ? `${ab} days` : ab < 60 ? `${Math.round(ab / 7)} weeks` : ab < 730 ? `${Math.round(ab / 30.4)} months` : `${Math.round(ab / 365)} years`;
  return n > 0 ? `in ${t}` : `${t} ago`;
}
const addYears = (d, y) => { const x = new Date(d + "T12:00:00"); x.setFullYear(x.getFullYear() + y); return x.toISOString().slice(0, 10); };
const round = (v, d = 1) => (v == null ? "" : (Math.round(v * 10 ** d) / 10 ** d).toString());

/* ───────── Lab dictionary (dogs). Reference ranges always come from the owner's own lab report. ───────── */
const LAB = [
  // code, name, group, aliases (matched at the start of a line in PDFs)
  ["RBC","Red blood cells","CBC",["RBC","Red blood cells","Red blood cell count","Erythrocytes"]],
  ["HCT","Hematocrit","CBC",["HCT","Hematocrit","PCV","Packed cell volume"]],
  ["HGB","Hemoglobin","CBC",["HGB","HB","Hemoglobin","Haemoglobin"]],
  ["MCV","MCV","CBC",["MCV","Mean corpuscular volume"]],
  ["MCHC","MCHC","CBC",["MCHC"]],
  ["MCH","MCH","CBC",["MCH"]],
  ["RDW","RDW","CBC",["RDW"]],
  ["RETIC","Reticulocytes","CBC",["RETIC","%RETIC","Reticulocytes","Reticulocyte"]],
  ["WBC","White blood cells","CBC",["WBC","White blood cells","White blood cell count","Leukocytes"]],
  ["NEU","Neutrophils","CBC",["NEU","NEUT","Neutrophils","Segmented neutrophils","Segs"]],
  ["LYM","Lymphocytes","CBC",["LYM","LYMPH","Lymphocytes"]],
  ["MONO","Monocytes","CBC",["MONO","Monocytes"]],
  ["EOS","Eosinophils","CBC",["EOS","Eosinophils"]],
  ["BASO","Basophils","CBC",["BASO","Basophils"]],
  ["PLT","Platelets","CBC",["PLT","Platelets","Platelet count","Thrombocytes"]],
  ["MPV","MPV","CBC",["MPV"]],
  ["GLU","Glucose","Chemistry",["GLU","Glucose"]],
  ["BUN/CREA","BUN : Creatinine ratio","Chemistry",["BUN/CREA","BUN:CREA","BUN/Creatinine","BUN:Creatinine ratio","BUN/Creatinine ratio"]],
  ["CREA","Creatinine","Chemistry",["CREA","CREAT","Creatinine"]],
  ["BUN","BUN (urea nitrogen)","Chemistry",["BUN","Urea nitrogen","Blood urea nitrogen","UREA"]],
  ["SDMA","SDMA","Chemistry",["SDMA","IDEXX SDMA"]],
  ["PHOS","Phosphorus","Chemistry",["PHOS","Phosphorus","Phosphate"]],
  ["CA","Calcium","Chemistry",["CA","Calcium"]],
  ["ALB/GLOB","Albumin : Globulin ratio","Chemistry",["ALB/GLOB","A/G ratio","A:G ratio","Albumin/Globulin","ALB:GLOB"]],
  ["TP","Total protein","Chemistry",["TP","Total protein","TPRO"]],
  ["ALB","Albumin","Chemistry",["ALB","Albumin"]],
  ["GLOB","Globulin","Chemistry",["GLOB","Globulin"]],
  ["ALT","ALT","Chemistry",["ALT","ALT (SGPT)","SGPT","Alanine aminotransferase"]],
  ["ALKP","ALP (alkaline phosphatase)","Chemistry",["ALKP","ALP","Alkaline phosphatase","ALK PHOS"]],
  ["GGT","GGT","Chemistry",["GGT","Gamma glutamyltransferase"]],
  ["AST","AST","Chemistry",["AST","AST (SGOT)","SGOT","Aspartate aminotransferase"]],
  ["TBIL","Total bilirubin","Chemistry",["TBIL","Total bilirubin","Bilirubin total","T BILI","Bilirubin"]],
  ["CHOL","Cholesterol","Chemistry",["CHOL","Cholesterol"]],
  ["TRIG","Triglycerides","Chemistry",["TRIG","Triglycerides","Triglyceride"]],
  ["AMYL","Amylase","Chemistry",["AMYL","Amylase"]],
  ["LIPA","Lipase","Chemistry",["LIPA","Lipase","LIPASE"]],
  ["CK","Creatine kinase","Chemistry",["CK","CPK","Creatine kinase"]],
  ["NA/K","Na : K ratio","Electrolytes",["NA/K","Na/K","Na:K","Na/K ratio"]],
  ["NA","Sodium","Electrolytes",["NA","Sodium"]],
  ["K","Potassium","Electrolytes",["K","Potassium"]],
  ["CL","Chloride","Electrolytes",["CL","Chloride"]],
  ["MG","Magnesium","Electrolytes",["MG","Magnesium"]],
  ["T4","Total T4","Thyroid",["T4","TT4","Total T4","Thyroxine"]],
  ["USG","Urine specific gravity","Urine",["USG","Urine specific gravity","Specific gravity","SG"]],
  ["GIARDIA","Giardia","Fecal",["Giardia","Giardia antigen"]],
  ["ROUND","Roundworms","Fecal",["Roundworm","Roundworms","Toxocara","Ascarids"]],
  ["HOOK","Hookworms","Fecal",["Hookworm","Hookworms","Ancylostoma"]],
  ["WHIP","Whipworms","Fecal",["Whipworm","Whipworms","Trichuris"]],
  ["TAPE","Tapeworms","Fecal",["Tapeworm","Tapeworms"]],
  ["COCCIDIA","Coccidia","Fecal",["Coccidia","Isospora","Cystoisospora"]],
  ["O&P","Ova & parasites","Fecal",["Ova and parasites","Ova & parasites","O&P","Fecal flotation","Fecal float"]],
];
const LABMAP = Object.fromEntries(LAB.map(([c, n, g]) => [c, { code: c, name: n, group: g }]));
const labName = a => (LABMAP[a] ? LABMAP[a].name : a);
const labGroup = a => (LABMAP[a] ? LABMAP[a].group : "Other");
const GROUPS = ["CBC","Chemistry","Electrolytes","Thyroid","Urine","Fecal","Other"];
function labCode(s) {
  const t = String(s || "").trim().toLowerCase();
  for (const [c, n, , al] of LAB) if (c.toLowerCase() === t || n.toLowerCase() === t || al.some(a => a.toLowerCase() === t)) return c;
  return String(s || "").trim();
}

/* ───────── API (real or demo) ───────── */
/* Modes: "local" = free journal saved in this browser (no account); "sample" = example dog, nothing saved;
   "account" = members, saved to their account on our server. Membership sign-up is off until CJ_MEMBERSHIP is true. */
const MEMBERSHIP = !!window.CJ_MEMBERSHIP;
const LS_KEY = "cappuccino-journal-v1";
let MODE = "local", DEMO = false, CAN_SAVE = true;
const demo = { user: null, pets: [], data: {}, id: 100 };
const EMPTY = () => ({ care: [], weights: [], measures: [], allergies: [], labs: [], diet: [], meds: [], history: [], doses: [], routines: [], contacts: [] });
const FREE_PETS = 1; // free journal: one dog; more dogs need membership
function loadLocal() {
  try { const raw = localStorage.getItem(LS_KEY); if (raw) { const o = JSON.parse(raw); demo.pets = o.pets || []; demo.data = o.data || {}; demo.id = o.id || 100;
    demo.pets.forEach(p => (demo.data[p.id] = { ...EMPTY(), ...(demo.data[p.id] || {}) })); } }
  catch { CAN_SAVE = false; }
  demo.user = { email: "" };
}
const META_KEY = LS_KEY + "-meta";
function meta() { try { return JSON.parse(localStorage.getItem(META_KEY) || "{}"); } catch { return {}; } }
function setMeta(o) { try { localStorage.setItem(META_KEY, JSON.stringify({ ...meta(), ...o })); } catch {} }
function needsBackup() {
  if (MODE !== "local" || !S.pets.length || !CAN_SAVE) return false;
  const m = meta(), now = Date.now();
  if (!m.changed || (m.backedUp && m.changed <= m.backedUp) || (m.snooze && now < m.snooze)) return false;
  return m.backedUp ? now - m.backedUp > 30 * 864e5 : now - (m.created || now) > 7 * 864e5;
}
function saveLocal() {
  if (MODE !== "local") return;
  const m = meta(); setMeta({ created: m.created || Date.now(), changed: Date.now() });
  try { localStorage.setItem(LS_KEY, JSON.stringify({ app: "cappuccino-journal", version: 1, pets: demo.pets, data: demo.data, id: demo.id })); }
  catch { CAN_SAVE = false; toast("This browser couldn't save your changes. Download a backup to keep them.", true); }
}
async function api(method, path, body) {
  if (MODE !== "account") { const r = demoApi(method, path, body); if (method !== "GET") saveLocal(); return r; }
  const r = await fetch("/api/" + path, { method, credentials: "same-origin",
    headers: { "content-type": "application/json", "x-requested-with": "cappuccino" }, body: body ? JSON.stringify(body) : undefined });
  let data = null; try { data = await r.json(); } catch {}
  if (!r.ok) { const e = new Error((data && data.error) || "Something went wrong. Please try again."); e.status = r.status; throw e; }
  return data;
}
function demoApi(method, path, body) {
  const p = path.split("/"); const D = demo;
  if (p[0] === "auth" && p[1] === "forgot") return { ok: true };
  if (p[0] === "auth") { if (p[1] === "logout") { D.user = null; return {}; } D.user = { email: body.email || "demo@cappuccino.pet" }; return D.user; }
  if (!D.user) { const e = new Error("Please sign in."); e.status = 401; throw e; }
  if (p[0] === "me" && p[1] === "password") return D.user;
  if (p[0] === "me") { if (method === "DELETE") { D.user = null; D.pets = []; D.data = {}; } return D.user; }
  if (p[0] === "pets" && p.length === 1) { if (method === "GET") return D.pets; const pet = { id: ++D.id, ...body }; D.pets.push(pet); D.data[pet.id] = EMPTY(); return pet; }
  const pid = +p[1]; const pet = D.pets.find(x => x.id === pid);
  if (p.length === 2) {
    if (method === "GET") return { pet, ...JSON.parse(JSON.stringify(D.data[pid])) };
    if (method === "PUT") { Object.assign(pet, body); return pet; }
    if (method === "DELETE") { D.pets = D.pets.filter(x => x.id !== pid); delete D.data[pid]; return {}; }
  }
  const list = D.data[pid][p[2]];
  if (p.length === 3) { const it = { id: ++D.id, pet_id: pid, ...body }; list.push(it); return it; }
  const iid = +p[3]; const i = list.findIndex(x => x.id === iid);
  if (method === "PUT") { Object.assign(list[i], body); return list[i]; }
  list.splice(i, 1); return {};
}
function seedDemo() {
  demo.user = { email: "demo@cappuccino.pet" }; demo.id = 1000;
  const pid = 1; demo.pets = [{ id: pid, name: "Biscuit", breed: "Labrador Retriever", sex: "Male", neutered: "Yes", dob: "2019-04-12", microchip: "", color: "Yellow", notes: "Gets nervous at nail trims.", likes: "Cheese, swimming, belly rubs", dislikes: "Baths and the hair dryer", fears: "Thunderstorms and fireworks: hides in the bathroom; leave the radio on", habits: "Sleeps at the foot of the bed. Potty break right after meals. No table scraps.", goal_low: 65, goal_high: 72, goal_unit: "lb" }];
  const y = new Date().getFullYear();
  const lab = (yr, vals) => ({ date: `${yr}-03-14`, kind: "blood", clinic: "Harbor Animal Hospital", notes: "Annual wellness panel", vals });
  const v = (a, val, u, lo, hi) => ({ a, v: val, t: "", u, lo, hi });
  demo.data[pid] = {
    care: [
      { id: 2, title: "Rabies booster", kind: "Vaccine", due_date: `${y}-04-10`, done_date: `${y}-04-08`, clinic: "Harbor Animal Hospital", notes: "3-year vaccine" },
      { id: 3, title: "Annual wellness exam", kind: "Check-up", due_date: `${y + 1}-03-14`, done_date: "", clinic: "Harbor Animal Hospital", notes: "" },
      { id: 4, title: "Heartworm test", kind: "Test", due_date: `${y + 1}-03-14`, done_date: "", clinic: "", notes: "" },
      { id: 5, title: "Dental cleaning", kind: "Dental", due_date: `${y}-11-01`, done_date: "", clinic: "", notes: "Ask about anesthesia bloodwork" },
    ],
    weights: [[y - 3, 68], [y - 2, 70.4], [y - 1, 71.2], [y, 69.8]].flatMap(([yr, w], i) => [{ id: 10 + i * 2, date: `${yr}-03-14`, value: w, unit: "lb" }, { id: 11 + i * 2, date: `${yr}-09-20`, value: w + 0.8, unit: "lb" }]),
    measures: [{ id: 30, date: `${y}-03-14`, neck: 18, chest: 32, length: 26, height: 23, unit: "in", notes: "Harness size L" }],
    diet: [{ id: 60, types: "Dry food (kibble), Treats and toppers", product: "Salmon & rice adult formula", amount: "3 cups", meals: "2", start_date: `${y - 2}-06-15`, end_date: "", notes: "Switched from chicken formula after itchy paws. Plain pumpkin as a topper." },
           { id: 61, types: "Dry food (kibble)", product: "Chicken & rice adult formula", amount: "3 cups", meals: "2", start_date: `${y - 5}-01-01`, end_date: `${y - 2}-06-14`, notes: "" }],
    meds: [{ id: 72, name: "Joint supplement", dose: "1 chew", schedule: "Every day", times: "Morning", reason: "Joint support", start_date: `${y - 1}-02-01`, end_date: "", prescriber: "", notes: "With breakfast" },
           { id: 73, name: "Ear drops", dose: "3 drops each ear", schedule: "Every day", times: "Morning, Evening", reason: "Ear infection", start_date: plusDays(today(), -4), end_date: plusDays(today(), 6), prescriber: "Harbor Animal Hospital", notes: "10-day course" },
           { id: 70, name: "Heartworm preventive", dose: "1 chewable", schedule: "Monthly or as needed", frequency: "Monthly", reason: "Heartworm prevention", start_date: `${y - 5}-05-01`, end_date: "", prescriber: "Harbor Animal Hospital", notes: "Given on the 1st" },
           { id: 71, name: "Flea and tick preventive", dose: "1 chewable", schedule: "Monthly or as needed", frequency: "Every 3 months", reason: "Flea and tick prevention", start_date: `${y - 3}-04-01`, end_date: "", prescriber: "", notes: "" }],
    history: [{ id: 80, kind: "Surgery or procedure", title: "Neuter", date: `${y - 6}-09-10`, status: "Resolved", clinic: "Harbor Animal Hospital", notes: "" },
              { id: 81, kind: "Health condition", title: "Seasonal skin allergies", date: `${y - 3}-05-01`, status: "Managed", clinic: "", notes: "Flares in spring" },
              { id: 82, kind: "Injury", title: "Torn dewclaw", date: `${y - 1}-08-02`, status: "Resolved", clinic: "", notes: "" }],
    doses: [1, 2, 3, 4].flatMap(n => [{ id: 900 + n, med_id: 72, date: plusDays(today(), -n), slot: "Morning", text: "" }, { id: 910 + n, med_id: 73, date: plusDays(today(), -n), slot: "Morning", text: "" }, ...(n < 4 ? [{ id: 920 + n, med_id: 73, date: plusDays(today(), -n), slot: "Evening", text: "" }] : [])])
      .concat([{ id: 930, med_id: 70, date: plusDays(today(), -24), slot: "dose", text: "" }, { id: 931, med_id: 71, date: plusDays(today(), -50), slot: "dose", text: "" }]),
    routines: [{ id: 600, title: "Morning walk", kind: "Walk", time: "06:45", amount: "30 min", days: "", notes: "" }, { id: 601, title: "Breakfast", kind: "Meal", time: "07:15", amount: "1½ cups + joint chew", days: "", notes: "" },
               { id: 602, title: "Dinner", kind: "Meal", time: "18:00", amount: "1½ cups", days: "", notes: "" }, { id: 603, title: "Evening walk", kind: "Walk", time: "19:00", amount: "40 min", days: "", notes: "" },
               { id: 604, title: "Brushing", kind: "Grooming", time: "", amount: "10 min", days: "Sun, Wed", notes: "" }],
    contacts: [{ id: 700, name: "Harbor Animal Hospital", role: "Vet", phone: "(555) 010-0142", email: "", address: "", hours: "Mon–Fri 8–6, Sat 9–1", notes: "Dr. Patel sees Biscuit" },
               { id: 701, name: "Bayside Emergency Vet", role: "Emergency vet", phone: "(555) 010-0190", email: "", address: "", hours: "Open 24 hours", notes: "" },
               { id: 702, name: "Sam (owner)", role: "Owner", phone: "(555) 010-0111", email: "", address: "", hours: "", notes: "Text first" }],
    allergies: [{ id: 40, allergen: "Chicken", kind: "Food", reaction: "Itchy paws and ears", severity: "Mild", noted_on: `${y - 2}-06-01`, notes: "" }],
    labs: [
      { id: 50, ...lab(y - 2, [v("ALT", 48, "U/L", 10, 125), v("ALKP", 62, "U/L", 23, 212), v("CREA", 1.1, "mg/dL", 0.5, 1.8), v("BUN", 15, "mg/dL", 7, 27), v("GLU", 96, "mg/dL", 70, 143), v("SDMA", 10, "µg/dL", 0, 14), v("HCT", 48, "%", 37.3, 61.7), v("PLT", 260, "K/µL", 148, 484)]) },
      { id: 51, ...lab(y - 1, [v("ALT", 72, "U/L", 10, 125), v("ALKP", 88, "U/L", 23, 212), v("CREA", 1.3, "mg/dL", 0.5, 1.8), v("BUN", 18, "mg/dL", 7, 27), v("GLU", 101, "mg/dL", 70, 143), v("SDMA", 12, "µg/dL", 0, 14), v("HCT", 46, "%", 37.3, 61.7), v("PLT", 245, "K/µL", 148, 484)]) },
      { id: 52, ...lab(y, [v("ALT", 131, "U/L", 10, 125), v("ALKP", 140, "U/L", 23, 212), v("CREA", 1.4, "mg/dL", 0.5, 1.8), v("BUN", 21, "mg/dL", 7, 27), v("GLU", 99, "mg/dL", 70, 143), v("SDMA", 13, "µg/dL", 0, 14), v("HCT", 45, "%", 37.3, 61.7), v("PLT", 238, "K/µL", 148, 484)]) },
      { id: 53, date: `${y}-03-14`, kind: "fecal", clinic: "Harbor Animal Hospital", notes: "", vals: [{ a: "O&P", v: null, t: "Negative", u: "", lo: null, hi: null }, { a: "GIARDIA", v: null, t: "Negative", u: "", lo: null, hi: null }] },
    ],
  };
}

/* ───────── State ───────── */
const S = { user: null, pets: [], petId: null, d: null, tab: "overview", edit: null, labDraft: null, wunit: "lb" };
const TABS = [["overview","Today"],["routines","Routines"],["weights","Weight"],["diet","Diet"],["meds","Meds"],["allergies","Allergies"],["care","Vet visits"],["contacts","Contacts"],["measures","Measures"],["history","History"],["labs","Labs"],["report","Report"]];
const MEMBER_TABS = new Set(["care","contacts","measures","history","labs","report"]);
const locked = tab => MEMBER_TABS.has(tab) && MODE === "local";
const CARE_KINDS = ["Vaccine","Check-up","Test","Dental","Preventive","Surgery","Grooming","Other"];
const CARE_PRESETS = [["Rabies vaccine","Vaccine"],["DHPP vaccine","Vaccine"],["Leptospirosis vaccine","Vaccine"],["Bordetella vaccine","Vaccine"],["Lyme vaccine","Vaccine"],["Canine influenza vaccine","Vaccine"],["Annual wellness exam","Check-up"],["Heartworm test","Test"],["Fecal test","Test"],["Bloodwork","Test"],["Dental cleaning","Dental"]];

function toast(msg, bad) {
  let t = $(".j-toast"); if (!t) { t = document.createElement("div"); t.className = "j-toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
  t.textContent = msg; t.classList.toggle("bad", !!bad); t.classList.add("show"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 2600);
}
async function run(fn) { try { await fn(); } catch (e) { if (e.status === 401 && MODE === "account") { S.user = null; render(); } toast(e.message, true); } }

/* ───────── Boot ───────── */
async function boot() {
  const m = location.hash.match(/reset=([A-Za-z0-9_-]{20,})/); if (m) S.resetToken = m[1];
  if (MEMBERSHIP) {
    try { const r = await fetch("/api/me", { credentials: "same-origin" }); if (r.ok && (r.headers.get("content-type") || "").includes("json")) { S.user = await r.json(); MODE = "account"; } } catch {}
  }
  if (MODE !== "account") { MODE = "local"; loadLocal(); S.user = demo.user; }
  await loadPets();
  render();
}
async function loadPets(selectId) {
  S.pets = await api("GET", "pets");
  S.petId = selectId || (S.pets.find(p => p.id === S.petId) ? S.petId : S.pets[0]?.id) || null;
  S.d = S.petId ? await api("GET", "pets/" + S.petId) : null;
}
async function reloadPet() { S.d = await api("GET", "pets/" + S.petId); }

/* ───────── Render ───────── */
function render() {
  const demoBar = MODE === "sample" ? `<div class="j-demo"><span><strong>Sample dog.</strong> Look around and try things; nothing here is saved.</span> <button class="j-link" data-act="leavesample">Start my own journal</button></div>`
    : MODE === "local" && !CAN_SAVE ? `<div class="j-demo"><strong>This browser isn't saving.</strong> It may be in private mode or blocking storage. Use Download backup before you leave.</div>` : "";
  if (MODE !== "account") return renderLocal(demoBar);
  if (!S.user && S.resetToken) { app.innerHTML = demoBar + resetView(); bindReset(); return; }
  if (!S.user && S.authView === "forgot") { app.innerHTML = demoBar + forgotView(); bindForgot(); return; }
  if (!S.user) { app.innerHTML = demoBar + authView(); bindAuth(); return; }
  const top = `<div class="j-top"><span>Signed in as <b>${esc(S.user.email)}</b></span><span class="j-top-actions"><button class="j-link" data-act="account">Account</button><button class="j-link" data-act="logout">Sign out</button></span></div>`;
  if (S.edit === "account") { app.innerHTML = demoBar + top + accountView(); bind(); return; }
  if (!S.pets.length || S.edit === "newpet") { app.innerHTML = demoBar + top + petSwitcher() + petForm(); bind(); return; }
  const P = S.d.pet;
  if (S.view === "summary") { app.innerHTML = demoBar + top + summaryView(S.d); bind(); return; }
  app.innerHTML = demoBar + top + petSwitcher() + (S.edit === "pet" ? petForm(P) : petHeader(P)) +
    `<nav class="j-tabs" role="tablist">${TABS.map(([k, l]) => `<button role="tab" aria-selected="${S.tab === k}" data-tab="${k}">${l}</button>`).join("")}</nav>
     <section class="j-panel">${panel()}</section>`;
  bind();
}

function renderLocal(demoBar) {
  const top = MODE === "local" ? `<div class="j-top"><span>Saved in this browser on this device. No account needed.</span><span class="j-top-actions">
     <button class="j-link" data-act="backup">Download backup</button><label class="j-link j-file">Restore backup<input type="file" accept="application/json,.json" id="restorefile" hidden></label>
     ${S.pets.length ? `<button class="j-link danger" data-act="erase">Erase this browser's journal</button>` : ""}</span></div>` : "";
  if (S.edit === "morepets") { app.innerHTML = demoBar + top + petSwitcher() + morePetsView(); bind(); return; }
  if (!S.pets.length || S.edit === "newpet") {
    app.innerHTML = demoBar + (S.pets.length ? top + petSwitcher() + petForm() : introView() + `<div class="j-start">${petForm()}</div>` + top); bind(); return;
  }
  const P = S.d.pet;
  if (S.view === "summary") { app.innerHTML = demoBar + summaryView(S.d); bind(); return; }
  const nudge = needsBackup() ? `<div class="j-nudge" role="status"><span><b>Keep a copy of ${esc(P.name)}'s journal.</b> It's saved only in this browser, so clearing browser data or switching phones would lose it.</span>
    <span class="j-actions"><button class="btn dark j-sm" data-act="backup">Download backup</button><button class="j-link" data-act="snooze">Remind me next week</button></span></div>` : "";
  app.innerHTML = demoBar + nudge + top + petSwitcher() + (S.edit === "pet" ? petForm(P) : petHeader(P)) +
    `<nav class="j-tabs" role="tablist">${TABS.map(([k, l]) => `<button role="tab" aria-selected="${S.tab === k}" data-tab="${k}">${l}${MEMBER_TABS.has(k) && MODE === "local" ? ' <svg class="j-lock" viewBox="0 0 16 16" width="11" height="11" role="img" aria-label="Members"><path d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2M3.5 7h9v7h-9z" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>' : ""}</button>`).join("")}</nav>
     <section class="j-panel">${locked(S.tab) ? memberTeaser(S.tab) : (MODE === "sample" && MEMBER_TABS.has(S.tab) ? `<div class="j-note j-memnote"><b>Members feature.</b> Shown with the sample dog. Membership is coming soon.</div>` : "") + panel()}</section>`;
  bind();
}
function introView() {
  return `<div class="j-intro"><p class="kicker">Pet Journal</p><h1>Your dog's health, in one place</h1>
   <p>Keep a daily checklist, routines, weight, daily diet, a weekly medication checklist and allergies together, plus a sitter sheet you can show anyone caring for your dog. Free for one dog, with no account needed: everything stays in this browser.</p>
   <p class="j-actions"><button class="btn j-ghost" data-act="sample">Explore with a sample dog</button></p></div>`;
}
const TEASE = {
  care: ["Vet visits and vaccines", "Keep check-ups and vaccines with what's done and what's due, overdue flags, one-tap \"schedule next\", and links to vet guidance on vaccines. Due visits show up on your Today list."],
  contacts: ["Vets and sitters", "Keep your vet, emergency vet, sitters, walkers and groomers in one place, with call, text, email and map buttons. They fill in \"Who to call\" on the sitter sheet."],
  measures: ["Body measurements", "Track neck, chest, back length and height over time, for harness sizing and noticing changes in body shape."],
  history: ["Medical history", "Keep health conditions, past surgeries and procedures, illnesses and injuries in one record you can share with any vet."],
  labs: ["Lab results", "Save blood, fecal and urine results. Type them in or import your lab's PDF, and see values outside the lab's range at a glance."],
  report: ["Year-over-year report", "Compare lab numbers year over year with trend lines, alongside weight, diet, medications and history, ready to print for your vet."],
};
function morePetsView() {
  return `<div class="j-card j-tease"><span class="j-mem">Members</span><h2>Keep all your dogs in one place</h2>
   <p>The free journal covers one dog. Membership keeps every dog under a single account, with each dog's vet schedule, medications and records side by side, saved so they follow you to any device.</p>
   <form id="waitf" class="j-form j-wait" novalidate><label>Get an email when membership opens<input name="email" type="email" autocomplete="email" placeholder="Your email" required></label>
    <div class="j-actions"><button class="btn dark" type="submit">Notify me</button><button type="button" class="j-link" data-act="cancel">Back to ${esc(S.d?.pet?.name || "my dog")}</button></div>
    <p class="j-ok" role="status"></p><p class="j-err" role="alert"></p></form>
   <p class="fine"><a href="membership.html">What membership includes</a></p></div>`;
}
function memberTeaser(tab) {
  const [t, d] = TEASE[tab];
  return `<div class="j-card j-tease"><span class="j-mem">Members</span><h2>${t}</h2><p>${d}</p>
   <p class="fine">Membership adds all your dogs in one account, vet visits and vaccines, a vets and sitters contact book, measurements, medical history, lab results with PDF import, PDF export, year-over-year comparisons and reminders, plus your journal saved to your account so it follows you to any device. When you join, what you've already entered here comes with you.</p>
   <form id="waitf" class="j-form j-wait" novalidate><label>Get an email when membership opens<input name="email" type="email" autocomplete="email" placeholder="Your email" required></label>
    <div class="j-actions"><button class="btn dark" type="submit">Notify me</button><button type="button" class="j-link" data-act="sample">See it with a sample dog</button></div>
    <p class="j-ok" role="status"></p><p class="j-err" role="alert"></p></form>
   <p class="fine"><a href="membership.html">What membership includes</a> · We'll only email you about membership. <a href="privacy-policy.html">Privacy Policy</a>.</p></div>`;
}

function authView() {
  return `<div class="j-auth">
  <div class="j-auth-intro"><p class="kicker">Pet Journal</p><h1>Your dog's health, in one place</h1>
   <p>Keep vet visits, vaccines, weight, body measurements, lab results and allergies together. See what's done and what's coming up, and compare lab numbers year over year.</p>
   <ul class="checks"><li>Vet schedule with done and pending visits</li><li>Weight and measurement history with charts</li><li>Blood and fecal results, typed in or read from your lab's PDF</li><li>A yearly report you can print or bring to your vet</li></ul>
   <p class="fine">Private to your account. Cappuccino is a record-keeping tool, not medical advice. Your vet interprets results.</p></div>
  <div class="j-card j-auth-card">
   <div class="j-seg" role="tablist"><button role="tab" aria-selected="true" data-mode="signup">Create account</button><button role="tab" aria-selected="false" data-mode="login">Sign in</button></div>
   <form id="authf" class="j-form" novalidate>
    <label>Email<input name="email" type="email" autocomplete="email" required></label>
    <label>Password<input name="password" type="password" autocomplete="new-password" minlength="8" required><small class="j-hint">At least 8 characters</small></label>
    <p class="j-err" role="alert"></p>
    <button class="btn dark j-wide" type="submit">Create account</button>
    <p class="j-forgot" hidden><button type="button" class="j-link" data-act="forgot">Forgot password?</button></p>
    <p class="fine">By creating an account you agree to our <a href="privacy-policy.html">Privacy Policy</a>.</p>
   </form></div></div>`;
}
function bindAuth() {
  let mode = "signup"; const f = $("#authf");
  app.querySelectorAll("[data-mode]").forEach(b => b.onclick = () => {
    mode = b.dataset.mode; app.querySelectorAll("[data-mode]").forEach(x => x.setAttribute("aria-selected", x === b));
    f.querySelector("button[type=submit]").textContent = mode === "signup" ? "Create account" : "Sign in";
    f.password.autocomplete = mode === "signup" ? "new-password" : "current-password";
    $(".j-hint", f).style.display = mode === "signup" ? "" : "none"; $(".j-err", f).textContent = "";
    $(".j-forgot", f).hidden = mode !== "login";
  });
  $("[data-act=forgot]", f).onclick = () => { S.authView = "forgot"; S.prefill = f.email.value; render(); };
  f.onsubmit = async e => {
    e.preventDefault(); const btn = f.querySelector("button[type=submit]"); btn.disabled = true; $(".j-err", f).textContent = "";
    try { S.user = await api("POST", "auth/" + mode, { email: f.email.value, password: f.password.value }); await loadPets(); S.edit = null; render(); }
    catch (er) { $(".j-err", f).textContent = er.message; btn.disabled = false; }
  };
}

function forgotView() {
  return `<div class="j-card j-form j-narrow"><h2>Reset your password</h2>
   <p>Enter the email you signed up with. We'll send a link to set a new password. It works once and expires in an hour.</p>
   <form id="forgotf" novalidate><label>Email<input name="email" type="email" autocomplete="email" required value="${esc(S.prefill || "")}"></label>
   <p class="j-err" role="alert"></p><p class="j-ok" role="status"></p>
   <div class="j-actions"><button class="btn dark" type="submit">Send reset link</button><button type="button" class="j-link" data-back>Back to sign in</button></div></form></div>`;
}
function bindForgot() {
  const f = $("#forgotf");
  $("[data-back]").onclick = () => { S.authView = null; render(); };
  f.onsubmit = async e => {
    e.preventDefault(); const btn = f.querySelector("button[type=submit]"); btn.disabled = true; $(".j-err", f).textContent = ""; $(".j-ok", f).textContent = "";
    try { const r = await api("POST", "auth/forgot", { email: f.email.value });
      $(".j-ok", f).textContent = "If there's an account for that email, a reset link is on its way. Check your inbox and spam folder.";
      if (r && r.link) { const a = document.createElement("a"); a.href = r.link; a.textContent = "Test reset link"; a.className = "j-link"; $(".j-ok", f).append(" ", a); }
    } catch (er) { $(".j-err", f).textContent = er.message; }
    btn.disabled = false;
  };
}
function resetView() {
  return `<div class="j-card j-form j-narrow"><h2>Choose a new password</h2>
   <form id="resetf" novalidate><label>New password<input name="password" type="password" autocomplete="new-password" minlength="8" required><small class="j-hint">At least 8 characters</small></label>
   <label>Type it again<input name="again" type="password" autocomplete="new-password" required></label>
   <p class="j-err" role="alert"></p><div class="j-actions"><button class="btn dark" type="submit">Save new password</button></div></form></div>`;
}
function bindReset() {
  const f = $("#resetf");
  f.onsubmit = async e => {
    e.preventDefault(); $(".j-err", f).textContent = "";
    if (f.password.value !== f.again.value) { $(".j-err", f).textContent = "The two passwords don't match."; return; }
    try { S.user = await api("POST", "auth/reset", { token: S.resetToken, password: f.password.value });
      S.resetToken = null; history.replaceState(null, "", location.pathname); await loadPets(); render(); toast("Password updated. You're signed in."); }
    catch (er) { $(".j-err", f).textContent = er.message; }
  };
}

function age(dob) {
  if (!dob) return ""; const b = new Date(dob + "T12:00:00"), n = new Date(); if (isNaN(b)) return "";
  let m = (n.getFullYear() - b.getFullYear()) * 12 + n.getMonth() - b.getMonth(); if (n.getDate() < b.getDate()) m--;
  return m < 24 ? `${m} months` : `${Math.floor(m / 12)} years`;
}
function petSwitcher() {
  return `<div class="j-pets">${S.pets.map(p => `<button class="j-chip" aria-pressed="${p.id === S.petId && S.edit !== "newpet"}" data-pet="${p.id}">${esc(p.name)}</button>`).join("")}
  <button class="j-chip add" data-act="newpet">+ Add a dog${MODE === "local" && S.pets.length >= FREE_PETS ? ' <svg class="j-lock" viewBox="0 0 16 16" width="11" height="11" role="img" aria-label="Members"><path d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2M3.5 7h9v7h-9z" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>' : ""}</button></div>`;
}
function petHeader(P) {
  const bits = [P.breed, P.sex && (P.sex + (P.neutered === "Yes" ? (P.sex === "Female" ? ", spayed" : ", neutered") : "")), P.dob && `${age(P.dob)} (born ${fmtDate(P.dob)})`, P.color].filter(Boolean);
  return `<div class="j-pethead"><div class="j-avatar" aria-hidden="true">${esc((P.name || "?")[0].toUpperCase())}</div>
  <div><h1>${esc(P.name)}</h1><p>${bits.map(esc).join(" · ") || "Add breed, birthday and more"}</p>${P.microchip ? `<p class="fine">Microchip ${esc(P.microchip)}</p>` : ""}</div>
  <span class="j-headact"><button class="btn j-ghost" data-act="summary">Sitter sheet</button><button class="btn j-ghost" data-act="editpet">Edit profile</button></span></div>`;
}
function petForm(P) {
  const v = k => esc(P?.[k] ?? "");
  const opt = (k, list) => list.map(o => `<option ${P?.[k] === o ? "selected" : ""}>${o}</option>`).join("");
  return `<form class="j-card j-form" id="petf"><h2>${P ? "Edit " + esc(P.name) : S.pets.length ? "Add a dog" : "Start with your dog"}</h2>
  <div class="j-grid">
   <label>Name<input name="name" required value="${v("name")}"></label>
   <label>Breed or mix<input name="breed" list="j-breeds" value="${v("breed")}"></label>
   <label>Birthday (or best guess)<input name="dob" type="date" value="${v("dob")}"></label>
   <label>Sex<select name="sex"><option value="">Choose</option>${opt("sex", ["Female","Male"])}</select></label>
   <label>Spayed or neutered<select name="neutered"><option value="">Choose</option>${opt("neutered", ["Yes","No"])}</select></label>
   <label>Color or markings<input name="color" value="${v("color")}"></label>
   <label>Microchip number<input name="microchip" value="${v("microchip")}"></label>
   <label class="j-span">Notes<textarea name="notes" rows="2">${v("notes")}</textarea></label>
   <p class="j-span j-formsec">For the sitter sheet <span class="j-opt">optional</span></p>
   <label>Loves<input name="likes" placeholder="Belly rubs, tennis balls" value="${v("likes")}"></label>
   <label>Dislikes<input name="dislikes" placeholder="Baths, the hair dryer" value="${v("dislikes")}"></label>
   <label>Scared of<input name="fears" placeholder="Thunder and fireworks: hides in the bathroom" value="${v("fears")}"></label>
   <label>Habits and house rules<input name="habits" placeholder="Sleeps at the foot of the bed; no table scraps" value="${v("habits")}"></label>
   <fieldset class="j-span j-range"><legend>Ideal weight range <span class="j-opt">optional, from your vet</span></legend>
    <input name="goal_low" type="number" step="0.1" inputmode="decimal" aria-label="Lowest ideal weight" placeholder="From" value="${v("goal_low")}"><span>to</span>
    <input name="goal_high" type="number" step="0.1" inputmode="decimal" aria-label="Highest ideal weight" placeholder="To" value="${v("goal_high")}">
    <select name="goal_unit" aria-label="Unit">${["lb","kg"].map(u => `<option ${(P?.goal_unit || S.wunit) === u ? "selected" : ""}>${u}</option>`).join("")}</select></fieldset>
  </div>
  <datalist id="j-breeds">${(window.CJ_BREEDS || []).map(b => `<option value="${esc(b)}">`).join("")}</datalist>
  <div class="j-actions"><button class="btn dark" type="submit">Save</button>${S.pets.length ? `<button class="btn j-ghost" type="button" data-act="cancel">Cancel</button>` : ""}
  ${P ? `<button class="j-link danger" type="button" data-act="delpet">Delete ${esc(P.name)}'s journal</button>` : ""}</div></form>`;
}
function accountView() {
  return `<div class="j-card j-form"><h2>Account</h2><p>Signed in as <b>${esc(S.user.email)}</b>.</p>
  <form id="pwf" class="j-pw" novalidate><h3>Change password</h3><div class="j-grid">
   <label>Current password<input name="current" type="password" autocomplete="current-password" required></label>
   <label>New password<input name="password" type="password" autocomplete="new-password" minlength="8" required></label></div>
   <div class="j-actions"><button class="btn dark" type="submit">Update password</button></div></form>
  <p class="fine">You stay signed in on this device for up to 6 months, or until you sign out.</p>
  <h3>Delete account</h3>
  <p class="fine">Deleting your account permanently removes your login and every dog, visit, weight, measurement, lab result and allergy you've saved. This can't be undone.</p>
  <div class="j-actions"><button class="btn j-ghost" data-act="cancel">Back</button><button class="j-link danger" data-act="delaccount">Delete my account and data</button></div></div>`;
}

/* ───────── Panels ───────── */
function panel() {
  const d = S.d;
  switch (S.tab) {
    case "overview": return overview(d);
    case "care": return careView(d);
    case "weights": return weightView(d);
    case "measures": return measureView(d);
    case "labs": return labsView(d);
    case "allergies": return allergyView(d);
    case "diet": return dietView(d);
    case "meds": return medsView(d);
    case "history": return historyView(d);
    case "routines": return routinesView(d);
    case "contacts": return contactsView(d);
    case "report": return reportView(d);
  }
}
const isDone = c => !!c.done_date;
const VAX_LINKS = [["What pet owners should know (AAHA)", "https://www.aaha.org/resources/facts-about-aaha-canine-vaccination-guidelines/"], ["Vaccination FAQ (AVMA)", "https://www.avma.org/resources-tools/pet-owners/petcare/vaccinations"]];
const vaxLinks = () => `<div class="j-vax fine">Learn more: ${VAX_LINKS.map(([t, u]) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`).join(" · ")}</div>`;
const hasNext = c => S.d.care.some(x => x.id !== c.id && !isDone(x) && (x.title || "").trim().toLowerCase() === (c.title || "").trim().toLowerCase());
const overdue = c => !isDone(c) && c.due_date && c.due_date < today();
function overview(d) {
  const pend = d.care.filter(c => !isDone(c)).sort((a, b) => (a.due_date || "9").localeCompare(b.due_date || "9"));
  const w = d.weights.slice().sort((a, b) => a.date.localeCompare(b.date)); const lw = w[w.length - 1], pw = w[w.length - 2];
  const lastLab = d.labs.slice().sort((a, b) => b.date.localeCompare(a.date))[0];
  const flagged = lastLab ? lastLab.vals.filter(flag).length : 0;
  return todayPanel(d) + `<div class="j-quick" role="group" aria-label="Quick add"><span class="j-quick-l">Quick add</span>${[["routines","Routine"],["weights","Weight"],["care","Vet visit or vaccine"],["meds","Medication"],["contacts","Contact"]].filter(([k]) => !locked(k)).map(([k, l]) => `<button class="j-chip" data-quick="${k}">+ ${l}</button>`).join("")}</div>
  <div class="j-ov">
   ${locked("care") ? `<div class="j-card j-lockcard"><h3>Vet visits <svg class="j-lock" viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2M3.5 7h9v7h-9z" fill="none" stroke="currentColor" stroke-width="1.6"/></svg></h3><p class="j-empty">Check-ups and vaccines, with what's due, come with <a href="membership.html">membership</a>.</p><button class="j-link" data-tab="care">Learn more →</button></div>` : `<div class="j-card"><h3>Coming up</h3>${pend.length ? `<ul class="j-mini">${pend.slice(0, 4).map(c => `<li><span>${esc(c.title)}</span><span class="${overdue(c) ? "j-over" : ""}" title="${c.due_date ? fmtDate(c.due_date) : ""}">${c.due_date ? (overdue(c) ? "Overdue · " : "") + rel(c.due_date) : "No date"}</span></li>`).join("")}</ul>` : `<p class="j-empty">Nothing pending.</p>`}
    <button class="j-link" data-tab="care">Open vet schedule →</button></div>`}
   <div class="j-card"><h3>Weight</h3>${lw ? `<p class="j-big">${round(toUnit(lw.value, lw.unit, S.wunit))} <small>${S.wunit}</small></p><p class="fine">${fmtDate(lw.date)}${pw ? ` · ${deltaText(toUnit(lw.value, lw.unit, S.wunit) - toUnit(pw.value, pw.unit, S.wunit), S.wunit)} since ${fmtDate(pw.date)}` : ""}</p>${spark(w.map(x => toUnit(x.value, x.unit, S.wunit)))}` : `<p class="j-empty">No weights yet.</p>`}
    <button class="j-link" data-tab="weights">Log weight →</button></div>
   ${MODE === "local" ? "" : `<div class="j-card"><h3>Latest lab results</h3>${lastLab ? `<p><b>${fmtDate(lastLab.date)}</b> · ${esc(cap(lastLab.kind))}${lastLab.clinic ? " · " + esc(lastLab.clinic) : ""}</p><p class="fine">${lastLab.vals.length} values${flagged ? ` · <span class="j-over">${flagged} outside the lab's range</span>` : ""}</p>` : `<p class="j-empty">No lab results yet.</p>`}
    <button class="j-link" data-tab="labs">Open lab results →</button></div>`}
   <div class="j-card"><h3>Diet</h3>${d.diet.filter(current).length ? d.diet.filter(current).map(x => `<p>${esc(x.product || x.types || "")}</p><p class="fine">${esc([x.types && x.product ? x.types : "", x.amount && x.amount + " a day"].filter(Boolean).join(" · "))}</p>`).join("") : `<p class="j-empty">No diet recorded.</p>`}
    <button class="j-link" data-tab="diet">Open diet →</button></div>
   <div class="j-card"><h3>Medications</h3>${(() => { const td = todayDoses(d); return td.due ? `<p class="j-big">${td.given}<small> of ${td.due} doses today</small></p>` : ""; })()}${d.meds.filter(current).length ? `<ul class="j-mini">${d.meds.filter(current).slice(0, 4).map(m => `<li><span>${esc(m.name)}</span><span>${esc(m.dose || "")}</span></li>`).join("")}</ul>` : `<p class="j-empty">None recorded.</p>`}
    <button class="j-link" data-tab="meds">Open medications →</button></div>
   ${MODE === "local" ? `<div class="j-card j-tease-mini"><span class="j-mem">Members</span><h3>Labs, history and reports</h3><p class="fine">Lab results with PDF import, medical history, body measurements and a year-over-year report are coming with membership.</p><button class="j-link" data-tab="labs">Learn more →</button></div>` : `<div class="j-card"><h3>Medical history</h3>${d.history.length ? `<div class="j-tags">${d.history.filter(h => h.kind === "Health condition" && h.status !== "Resolved").map(h => `<span class="j-tag">${esc(h.title)}</span>`).join("")}</div><p class="fine">${plural(d.history.filter(h => h.kind === "Health condition").length, "condition", "conditions")} · ${plural(d.history.filter(h => h.kind === "Surgery or procedure").length, "surgery or procedure", "surgeries or procedures")}</p>` : `<p class="j-empty">Nothing recorded.</p>`}
    <button class="j-link" data-tab="history">Open medical history →</button></div>`}
   <div class="j-card"><h3>Allergies</h3>${d.allergies.length ? `<div class="j-tags">${d.allergies.map(a => `<span class="j-tag">${esc(a.allergen)}</span>`).join("")}</div>` : `<p class="j-empty">None recorded.</p>`}
    <button class="j-link" data-tab="allergies">Manage allergies →</button></div>
  </div>`;
}
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const cap = s => (s ? s[0].toUpperCase() + s.slice(1) : "");

// Generic small form builder
function field(f, item) {
  const val = item?.[f.k] ?? f.def ?? "";
  const lab = `<span class="j-lt">${f.l}${f.req ? "" : ' <span class="j-opt">optional</span>'}</span>`;
  if (f.t === "select") return `<label>${lab}<select name="${f.k}">${f.o.map(o => `<option ${String(val) === o ? "selected" : ""}>${o}</option>`).join("")}</select></label>`;
  if (f.t === "checks") { const sel = String(val || "").split(",").map(x => x.trim()).filter(Boolean);
    return `<fieldset class="j-span j-checks"><legend>${lab}</legend>${f.o.map(o => `<label class="j-check"><input type="checkbox" name="${f.k}" value="${esc(o)}" ${sel.includes(o) ? "checked" : ""}> ${esc(o)}</label>`).join("")}</fieldset>`; }
  if (f.t === "textarea") return `<label class="j-span">${lab}<textarea name="${f.k}" rows="2">${esc(val)}</textarea></label>`;
  return `<label>${lab}<input name="${f.k}" type="${f.t || "text"}" ${f.step ? `step="${f.step}" inputmode="decimal"` : ""} ${f.list ? `list="${f.list}"` : ""} ${f.req ? "required" : ""} value="${esc(val)}"></label>`;
}
function itemForm(coll, fields, title, item) {
  return `<form class="j-card j-form" data-coll="${coll}" ${item ? `data-id="${item.id}"` : ""}><h3>${item ? "Edit" : title}</h3>
   <div class="j-grid">${fields.map(f => field(f, item)).join("")}</div>
   <div class="j-actions"><button class="btn dark" type="submit">${item ? "Save changes" : "Save"}</button>${item ? `<button class="btn j-ghost" type="button" data-act="cancel">Cancel</button>` : ""}</div></form>`;
}
const editing = coll => (S.edit && S.edit.coll === coll ? S.d[coll].find(x => x.id === S.edit.id) : null);
const rowActions = (coll, it, extra = "") => `<span class="j-rowact">${extra}<button class="j-link" data-edit="${coll}:${it.id}">Edit</button><button class="j-link danger" data-del="${coll}:${it.id}">Delete</button></span>`;

const CARE_F = [{ k: "title", l: "What", req: 1, list: "j-care-presets" }, { k: "kind", l: "Type", t: "select", o: CARE_KINDS }, { k: "due_date", l: "Due date", t: "date" }, { k: "done_date", l: "Date done", t: "date" }, { k: "clinic", l: "Clinic or vet" }, { k: "notes", l: "Notes", t: "textarea" }];
function careView(d) {
  const it = editing("care");
  const pend = d.care.filter(c => !isDone(c)).sort((a, b) => (a.due_date || "9").localeCompare(b.due_date || "9"));
  const done = d.care.filter(isDone).sort((a, b) => b.done_date.localeCompare(a.done_date));
  const row = c => `<li class="j-row"><div><b>${esc(c.title)}</b> <span class="j-kind">${esc(c.kind || "")}</span>
     <div class="fine">${isDone(c) ? `Done ${fmtDate(c.done_date)}` : c.due_date ? `<span class="${overdue(c) ? "j-over" : ""}">${overdue(c) ? "Overdue, was due" : "Due"} ${fmtDate(c.due_date)} (${rel(c.due_date)})</span>` : "No due date"}${c.clinic ? " · " + esc(c.clinic) : ""}${c.notes ? " · " + esc(c.notes) : ""}</div>
     ${c.kind === "Vaccine" ? vaxLinks() : ""}
     ${isDone(c) && c.kind === "Vaccine" && !hasNext(c) ? `<div class="j-next"><span class="fine">Schedule the next one:</span> <button class="j-chip sm" data-next="${c.id}:1">1 year after</button><button class="j-chip sm" data-next="${c.id}:3">3 years after</button></div>` : ""}</div>
     ${rowActions("care", c, isDone(c) ? "" : `<button class="btn dark j-sm" data-done="${c.id}">Mark done</button>`)}</li>`;
  return `<div class="j-two"><div>
   <h2>Pending <span class="j-count">${pend.length}</span></h2>${pend.length ? `<ul class="j-list">${pend.map(row).join("")}</ul>` : `<p class="j-empty">Nothing pending. Add the next visit, vaccine or test.</p>`}
   <h2>Done <span class="j-count">${done.length}</span></h2>${done.length ? `<ul class="j-list">${done.map(row).join("")}</ul>` : `<p class="j-empty">Nothing logged yet.</p>`}
  </div><div>${itemForm("care", CARE_F, "Add a visit, vaccine or test", it)}
   <datalist id="j-care-presets">${CARE_PRESETS.map(([t]) => `<option value="${t}">`).join("")}</datalist>
   <p class="fine">Leave "Date done" empty to keep it in Pending. Your vet decides which vaccines and tests your dog needs and how often; use the interval they gave you.</p>
   <div class="j-note"><b>About dog vaccines</b><br>From veterinary organizations: ${VAX_LINKS.map(([t, u]) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`).join(" · ")}</div></div></div>`;
}

const toUnit = (v, from, to) => (v == null ? null : from === to ? +v : to === "kg" ? v / 2.20462 : v * 2.20462);
const deltaText = (d, u) => `${d > 0 ? "+" : d < 0 ? "−" : "±"}${round(Math.abs(d))} ${u}`;
function weightView(d) {
  const it = editing("weights");
  const w = d.weights.slice().sort((a, b) => a.date.localeCompare(b.date));
  const F = [{ k: "date", l: "Date", t: "date", req: 1, def: today() }, { k: "value", l: "Weight", t: "number", step: "0.1", req: 1 }, { k: "unit", l: "Unit", t: "select", o: ["lb","kg"], def: S.wunit }, { k: "notes", l: "Notes", t: "textarea" }];
  return `<div class="j-two"><div>
   <div class="j-h"><h2>Weight history</h2><div class="j-seg sm">${["lb","kg"].map(u => `<button aria-pressed="${S.wunit === u}" data-wunit="${u}">${u}</button>`).join("")}</div></div>
   ${w.length ? chart(w.map(x => ({ x: x.date, y: toUnit(x.value, x.unit, S.wunit) })), S.wunit, weightExtras(d)) : ""}
   ${w.length && !(num(d.pet.goal_low) || num(d.pet.goal_high)) ? `<p class="fine">Tip: add the ideal weight range your vet gave you in <button class="j-link" data-act="editpet">Edit profile</button> to see it on the chart.</p>` : ""}
   ${w.length ? `<table class="j-table"><thead><tr><th>Date</th><th>Weight</th><th>Change</th><th></th></tr></thead><tbody>${w.slice().reverse().map((x, i, arr) => { const prev = arr[i + 1]; const v = toUnit(x.value, x.unit, S.wunit);
      return `<tr><td>${fmtDate(x.date)}</td><td>${round(v)} ${S.wunit}${x.notes ? `<div class="fine">${esc(x.notes)}</div>` : ""}</td><td class="fine">${prev ? deltaText(v - toUnit(prev.value, prev.unit, S.wunit), S.wunit) : ""}</td><td>${rowActions("weights", x)}</td></tr>`; }).join("")}</tbody></table>` : `<p class="j-empty">Log a weight to start the chart. Weighing on the same scale each time keeps the trend honest.</p>`}
  </div><div>${itemForm("weights", F, "Log a weight", it)}</div></div>`;
}

function measureView(d) {
  const it = editing("measures");
  const m = d.measures.slice().sort((a, b) => b.date.localeCompare(a.date));
  const F = [{ k: "date", l: "Date", t: "date", req: 1, def: today() }, { k: "unit", l: "Unit", t: "select", o: ["in","cm"] }, { k: "neck", l: "Neck", t: "number", step: "0.1" }, { k: "chest", l: "Chest (widest part)", t: "number", step: "0.1" }, { k: "length", l: "Back length (neck to tail)", t: "number", step: "0.1" }, { k: "height", l: "Height at shoulder", t: "number", step: "0.1" }, { k: "notes", l: "Notes", t: "textarea" }];
  return `<div class="j-two"><div><h2>Body measurements</h2>
   ${m.length ? `<table class="j-table"><thead><tr><th>Date</th><th>Neck</th><th>Chest</th><th>Back</th><th>Height</th><th></th></tr></thead><tbody>${m.map(x => `<tr><td>${fmtDate(x.date)}${x.notes ? `<div class="fine">${esc(x.notes)}</div>` : ""}</td>${["neck","chest","length","height"].map(k => `<td>${x[k] != null ? round(x[k]) + " " + esc(x.unit || "") : "–"}</td>`).join("")}<td>${rowActions("measures", x)}</td></tr>`).join("")}</tbody></table>` : `<p class="j-empty">No measurements yet. Handy for harness and coat sizing, and for noticing changes in body shape.</p>`}
   <div class="j-note"><b>How to measure:</b> use a soft tape. Neck where the collar sits; chest at the widest point behind the front legs; back from the base of the neck to the base of the tail; height from the floor to the top of the shoulder blades.</div>
  </div><div>${itemForm("measures", F, "Add measurements", it)}</div></div>`;
}

const ALG_F = [{ k: "allergen", l: "Allergen or trigger", req: 1 }, { k: "kind", l: "Type", t: "select", o: ["Food","Environmental","Medication","Insect","Contact","Other"] }, { k: "reaction", l: "What happens" }, { k: "severity", l: "Severity", t: "select", o: ["Mild","Moderate","Severe","Unknown"] }, { k: "noted_on", l: "First noticed", t: "date" }, { k: "notes", l: "Notes", t: "textarea" }];
function allergyView(d) {
  const it = editing("allergies");
  return `<div class="j-two"><div><h2>Allergies and sensitivities</h2>
   ${d.allergies.length ? `<ul class="j-list">${d.allergies.map(a => `<li class="j-row"><div><b>${esc(a.allergen)}</b> <span class="j-kind">${esc(a.kind || "")}</span>${a.severity ? ` <span class="j-sev s-${esc((a.severity || "").toLowerCase())}">${esc(a.severity)}</span>` : ""}
     <div class="fine">${[a.reaction, a.noted_on && "Noticed " + fmtDate(a.noted_on), a.notes].filter(Boolean).map(esc).join(" · ")}</div></div>${rowActions("allergies", a)}</li>`).join("")}</ul>` : `<p class="j-empty">None recorded. Add food, medication or environmental triggers so they're easy to share with a vet, sitter or boarding facility.</p>`}
  </div><div>${itemForm("allergies", ALG_F, "Add an allergy", it)}</div></div>`;
}


/* ───────── Diet, medications, medical history ───────── */
const current = x => !x.end_date || x.end_date >= today();
const period = x => x.start_date || x.end_date ? `${x.start_date ? "Since " + fmtDate(x.start_date) : ""}${x.end_date ? (x.start_date ? " – " : "Until ") + fmtDate(x.end_date) : ""}` : "";
const DIET_TYPES = ["Dry food (kibble)","Canned or wet food","Raw","Human-grade or fresh-cooked","Home-cooked","Treats and toppers"];
const DIET_F = [{ k: "types", l: "Food types", t: "checks", o: DIET_TYPES }, { k: "product", l: "Brand and product" }, { k: "amount", l: "Amount per day" }, { k: "meals", l: "Meals per day", t: "select", o: ["","1","2","3","4+","Free-fed"] },
  { k: "start_date", l: "Started", t: "date" }, { k: "end_date", l: "Stopped", t: "date" }, { k: "notes", l: "Other or detailed information", t: "textarea" }];
function dietView(d) {
  const it = editing("diet"); const now = d.diet.filter(current), past = d.diet.filter(x => !current(x));
  const row = x => `<li class="j-row"><div><div class="j-tags">${String(x.types || "").split(",").map(t => t.trim()).filter(Boolean).map(t => `<span class="j-tag">${esc(t)}</span>`).join("") || '<span class="j-kind">No type selected</span>'}</div>
    ${x.product ? `<b>${esc(x.product)}</b>` : ""}<div class="fine">${[x.amount && x.amount + " a day", x.meals && (x.meals === "Free-fed" ? "Free-fed" : x.meals + (x.meals === "1" ? " meal" : " meals") + " a day"), period(x)].filter(Boolean).map(esc).join(" · ")}</div>${x.notes ? `<div class="fine">${esc(x.notes)}</div>` : ""}</div>${rowActions("diet", x)}</li>`;
  return `<div class="j-two"><div><h2>Current diet</h2>${now.length ? `<ul class="j-list">${now.map(row).join("")}</ul>` : `<p class="j-empty">Add what your dog eats each day: food types, brand, amount and meals.</p>`}
    ${past.length ? `<h2>Past diets <span class="j-count">${past.length}</span></h2><ul class="j-list">${past.map(row).join("")}</ul>` : ""}
    <p class="fine">When you switch foods, add a "Stopped" date to the old one and add the new one. A dated food history makes it easier to connect changes in skin, stool or weight to a diet change.</p>
  </div><div>${itemForm("diet", DIET_F, "Add a diet", it)}</div></div>`;
}
const WEEKDAYS = [["Mon",1],["Tue",2],["Wed",3],["Thu",4],["Fri",5],["Sat",6],["Sun",0]];
const SLOTS = ["Morning","Afternoon","Evening","Bedtime"];
const SCHEDULES = ["Every day","Certain days of the week","Monthly or as needed"];
const MED_F = [{ k: "name", l: "Medication or supplement", req: 1 }, { k: "dose", l: "Dose (e.g. 1 tablet, 50 mg)" },
  { k: "schedule", l: "How often", t: "select", o: SCHEDULES }, { k: "times", l: "Time of day", t: "checks", o: SLOTS },
  { k: "days", l: "Which days (for certain days only)", t: "checks", o: WEEKDAYS.map(w => w[0]) },
  { k: "reason", l: "What it's for" }, { k: "start_date", l: "Started", t: "date" }, { k: "end_date", l: "Stopped", t: "date" }, { k: "prescriber", l: "Prescribed by" }, { k: "notes", l: "Notes", t: "textarea" }];
const list = v => String(v || "").split(",").map(x => x.trim()).filter(Boolean);
const iso = dt => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
function weekStart(d) { const x = new Date((d || today()) + "T12:00:00"); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return iso(x); }
const plusDays = (d, n) => { const x = new Date(d + "T12:00:00"); x.setDate(x.getDate() + n); return iso(x); };
const isPeriodic = m => m.schedule === "Monthly or as needed" || (!m.schedule && /month|week|as needed|every \d/i.test(m.frequency || ""));
const activeOn = (m, day) => (!m.start_date || m.start_date <= day) && (!m.end_date || m.end_date >= day);
function dueOn(m, day) {
  if (!activeOn(m, day) || isPeriodic(m)) return false;
  if (m.schedule === "Certain days of the week") { const dow = new Date(day + "T12:00:00").getDay(); const sel = list(m.days); return WEEKDAYS.some(([n, k]) => k === dow && sel.includes(n)); }
  return true;
}
const medSlots = m => { const t = list(m.times).filter(x => SLOTS.includes(x)); return t.length ? t : ["Any time"]; };
const doseFor = (d, med, day, slot) => d.doses.find(x => String(x.med_id) === String(med.id) && x.date === day && x.slot === slot);
function schedText(m) {
  if (!m.schedule) return m.frequency || "";
  const t = list(m.times).join(", ");
  return [m.schedule === "Certain days of the week" ? list(m.days).join(", ") || "Certain days" : m.schedule, t].filter(Boolean).join(" · ");
}
function todayDoses(d) {
  let due = 0, given = 0; const day = today();
  d.meds.forEach(m => { if (dueOn(m, day)) medSlots(m).forEach(sl => { due++; if (doseFor(d, m, day, sl)) given++; }); });
  return { due, given };
}
function medTracker(d) {
  const ws = S.medWeek || weekStart(), days = [0,1,2,3,4,5,6].map(n => plusDays(ws, n)), t = today();
  const daily = d.meds.filter(m => !isPeriodic(m) && days.some(day => activeOn(m, day)));
  const groups = [...SLOTS, "Any time"].map(sl => [sl, daily.filter(m => medSlots(m).includes(sl))]).filter(([, ms]) => ms.length);
  let due = 0, given = 0;
  const cell = (m, day, sl) => { if (!dueOn(m, day)) return `<td class="j-off" aria-label="Not scheduled">·</td>`;
    const done = !!doseFor(d, m, day, sl), fut = day > t; if (!fut) { due++; if (done) given++; }
    return `<td><button class="j-dose${done ? " on" : ""}" ${fut ? "disabled" : ""} data-dose="${m.id}|${day}|${sl}" aria-pressed="${done}" aria-label="${esc(m.name)}, ${sl}, ${fmtDate(day)}${done ? ", given" : ""}">${done ? "✓" : ""}</button></td>`; };
  const body = groups.map(([sl, ms]) => `<tbody class="j-slot s-${sl.toLowerCase().replace(" ", "")}"><tr><th class="j-slotname" rowspan="${ms.length + 1}"><span>${sl}</span></th></tr>${ms.map(m =>
    `<tr><td class="j-medname"><b>${esc(m.name)}</b></td><td class="fine">${esc(m.dose || "")}</td>${days.map(day => cell(m, day, sl)).join("")}</tr>`).join("")}</tbody>`).join("");
  const note = d.doses.find(x => x.slot === "note" && x.date === ws);
  const periodic = d.meds.filter(m => isPeriodic(m) && current(m));
  const lastGiven = m => d.doses.filter(x => String(x.med_id) === String(m.id) && x.slot === "dose").map(x => x.date).sort().reverse();
  return `<div class="j-tracker">
   <div class="j-h"><h2>This week's doses</h2><div class="j-weeknav"><button class="j-chip sm" data-week="-7" aria-label="Previous week">‹</button><span>Week of ${fmtDate(ws)}</span><button class="j-chip sm" data-week="7" aria-label="Next week">›</button>${ws !== weekStart() ? `<button class="j-link" data-week="0">This week</button>` : ""}</div></div>
   ${groups.length ? `<div class="j-scroll"><table class="j-week"><thead><tr><th></th><th>Medication</th><th>Dose</th>${days.map(day => `<th class="${day === t ? "j-today" : ""}">${new Date(day + "T12:00:00").toLocaleDateString(undefined, { weekday: "short" })}<small>${new Date(day + "T12:00:00").getDate()}</small></th>`).join("")}</tr></thead>${body}</table></div>
    <p class="fine">${due ? `${given} of ${due} doses checked off so far this week.` : "No doses due yet this week."} Tap a box when a dose is given; tap again to undo.</p>`
    : `<p class="j-empty">Add a daily medication or supplement with its time of day, and it shows up here as a weekly checklist.</p>`}
   ${periodic.length ? `<h3>Monthly and as-needed</h3><ul class="j-list">${periodic.map(m => { const lg = lastGiven(m);
      return `<li class="j-row"><div><b>${esc(m.name)}</b>${m.dose ? ` <span class="j-kind">${esc(m.dose)}</span>` : ""}<div class="fine">${lg.length ? `Last given ${fmtDate(lg[0])} (${rel(lg[0])})${lg.length > 1 ? ` · before that ${lg.slice(1, 3).map(fmtDate).join(", ")}` : ""}` : "Not logged yet"}</div></div>
       <span class="j-rowact"><button class="btn dark j-sm" data-given="${m.id}">Given today</button></span></li>`; }).join("")}</ul>` : ""}
   <label class="j-weeknote"><span>Notes for this week <span class="j-opt">optional</span></span><textarea id="weeknote" rows="2" placeholder="e.g. Ask the vet whether to keep giving the joint supplement; seemed sleepy after the evening dose.">${esc(note?.text || "")}</textarea></label>
  </div>`;
}
function medsView(d) {
  const it = editing("meds"); const now = d.meds.filter(current), past = d.meds.filter(x => !current(x));
  const row = x => `<li class="j-row"><div><b>${esc(x.name)}</b>${x.dose ? ` <span class="j-kind">${esc(x.dose)}</span>` : ""}
    <div class="fine">${[schedText(x), x.reason && "For " + x.reason, period(x), x.prescriber && "Prescribed by " + x.prescriber].filter(Boolean).map(esc).join(" · ")}</div>${x.notes ? `<div class="fine">${esc(x.notes)}</div>` : ""}</div>${rowActions("meds", x)}</li>`;
  return medTracker(d) + `<div class="j-two"><div><h2>Current medications <span class="j-count">${now.length}</span></h2>${now.length ? `<ul class="j-list">${now.map(row).join("")}</ul>` : `<p class="j-empty">None recorded. Include preventives (heartworm, flea and tick), prescriptions and supplements.</p>`}
    ${past.length ? `<h2>Past medications <span class="j-count">${past.length}</span></h2><ul class="j-list">${past.map(row).join("")}</ul>` : ""}
    <p class="fine">Copy the dose and schedule from the label or your vet's instructions. Leave "Stopped" empty while your dog is still taking it.</p>
    ${MODE === "local" ? `<p class="fine"><span class="j-mem">Members</span> Dose and vet-visit reminders are coming with <a href="membership.html">membership</a>.</p>` : ""}
  </div><div>${itemForm("meds", MED_F, "Add a medication", it)}</div></div>`;
}
const HIST_KINDS = ["Health condition","Surgery or procedure","Illness","Injury","Hospital stay","Other"];
const HIST_F = [{ k: "kind", l: "Type", t: "select", o: HIST_KINDS }, { k: "title", l: "What", req: 1 }, { k: "date", l: "Date or when diagnosed", t: "date" },
  { k: "status", l: "Status", t: "select", o: ["","Ongoing","Managed","Resolved"] }, { k: "clinic", l: "Clinic or vet" }, { k: "notes", l: "Notes", t: "textarea" }];
function historyView(d) {
  const it = editing("history");
  const cond = d.history.filter(h => h.kind === "Health condition"), surg = d.history.filter(h => h.kind === "Surgery or procedure"), other = d.history.filter(h => h.kind !== "Health condition" && h.kind !== "Surgery or procedure");
  const row = x => `<li class="j-row"><div><b>${esc(x.title)}</b>${x.status ? ` <span class="j-sev s-${esc(x.status.toLowerCase())}">${esc(x.status)}</span>` : ""}
    <div class="fine">${[x.date && fmtDate(x.date), x.clinic, x.kind !== "Health condition" && x.kind !== "Surgery or procedure" ? x.kind : ""].filter(Boolean).map(esc).join(" · ")}</div>${x.notes ? `<div class="fine">${esc(x.notes)}</div>` : ""}</div>${rowActions("history", x)}</li>`;
  const sec = (t, list, empty) => `<h2>${t} <span class="j-count">${list.length}</span></h2>${list.length ? `<ul class="j-list">${list.map(row).join("")}</ul>` : `<p class="j-empty">${empty}</p>`}`;
  return `<div class="j-two"><div>${sec("Health conditions", cond, "None recorded.")}${sec("Surgeries and procedures", surg, "None recorded. Include spay or neuter, dental extractions and any operations.")}${other.length ? sec("Illnesses, injuries and other", other, "") : ""}
  </div><div>${itemForm("history", HIST_F, "Add to medical history", it)}</div></div>`;
}


/* ───────── Today, routines, contacts (free) ───────── */
const SLOT_TIME = { Morning: "08:00", Afternoon: "13:00", Evening: "18:00", Bedtime: "21:00", "Any time": "" };
const fmtTime = t => { if (!t) return ""; const [h, m] = t.split(":").map(Number); if (isNaN(h)) return esc(t); const d = new Date(2000, 0, 1, h, m || 0); return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }); };
const ROUTINE_KINDS = ["Meal", "Walk", "Play", "Grooming", "Training", "Other"];
const ROUTINE_PRESETS = ["Breakfast", "Dinner", "Morning walk", "Evening walk", "Play time", "Fresh water", "Brushing", "Teeth brushing", "Potty break"];
const ROUTINE_F = [{ k: "title", l: "What", req: 1, list: "j-routine-presets" }, { k: "kind", l: "Type", t: "select", o: ROUTINE_KINDS }, { k: "time", l: "Time", t: "time" },
  { k: "amount", l: "Amount or length (e.g. 2 cups, 30 min)" }, { k: "days", l: "Which days (leave empty for every day)", t: "checks", o: WEEKDAYS.map(w => w[0]) }, { k: "notes", l: "Notes", t: "textarea" }];
function routineOn(r, day) { const sel = list(r.days); if (!sel.length) return true; const dow = new Date(day + "T12:00:00").getDay(); return WEEKDAYS.some(([n, k]) => k === dow && sel.includes(n)); }
const routineDone = (d, r, day) => d.doses.find(x => x.med_id === "r" + r.id && x.date === day && x.slot === "routine");
function todayItems(d, day = today()) {
  const items = [];
  d.routines.filter(r => routineOn(r, day)).forEach(r => items.push({ key: "r" + r.id, kind: r.kind || "Routine", title: r.title, sub: r.amount || "", time: r.time || "", done: !!routineDone(d, r, day), act: `data-rdone="${r.id}"` }));
  d.meds.filter(m => dueOn(m, day)).forEach(m => medSlots(m).forEach(sl => items.push({ key: "m" + m.id + sl, kind: "Medicine", title: m.name, sub: [m.dose, sl !== "Any time" ? sl.toLowerCase() : ""].filter(Boolean).join(" · "), time: SLOT_TIME[sl] || "", done: !!doseFor(d, m, day, sl), act: `data-dose="${m.id}|${day}|${sl}"` })));
  if (!locked("care")) d.care.filter(c => !isDone(c) && c.due_date && c.due_date <= day).forEach(c => items.push({ key: "c" + c.id, kind: c.due_date < day ? "Overdue" : "Vet", title: c.title, sub: c.due_date < day ? `was due ${fmtDate(c.due_date)}` : (c.clinic || ""), time: "", done: false, act: `data-done="${c.id}"` }));
  return items.sort((a, b) => (a.time || "99").localeCompare(b.time || "99"));
}
function todayPanel(d) {
  const items = todayItems(d), done = items.filter(i => i.done).length, left = items.length - done, pct = items.length ? Math.round(done / items.length * 100) : 0;
  const next = items.find(i => !i.done);
  const dt = new Date(today() + "T12:00:00").toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  return `<section class="j-today" aria-label="Today">
   <div class="j-today-head"><div><p class="kicker">${esc(dt)}</p>
    <p class="j-today-big">${items.length ? (left ? `<b>${left}</b> ${left === 1 ? "thing" : "things"} left today` : `<b>All done</b> for today`) : `<b>Nothing</b> on today's list yet`}</p>
    ${next ? `<p class="j-today-next">Next: <b>${esc(next.title)}</b>${next.time ? ` at ${fmtTime(next.time)}` : ""}</p>` : ""}</div>
    ${items.length ? `<div class="j-meter" role="img" aria-label="${done} of ${items.length} done"><span style="width:${pct}%"></span></div><p class="j-meter-l">${done} of ${items.length} done</p>` : ""}</div>
   ${items.length ? `<ul class="j-todo">${items.map(i => `<li class="${i.done ? "done" : ""} k-${i.kind.toLowerCase()}"><button class="j-tick" ${i.act} aria-pressed="${i.done}" aria-label="${esc(i.title)}${i.done ? ", done" : ""}">${i.done ? "✓" : ""}</button>
      <span class="j-todo-t">${i.time ? fmtTime(i.time) : i.kind === "Overdue" || i.kind === "Vet" ? "Today" : "Any time"}</span><span class="j-todo-w"><b>${esc(i.title)}</b>${i.sub ? `<small>${esc(i.sub)}</small>` : ""}</span><span class="j-todo-k">${esc(i.kind)}</span></li>`).join("")}</ul>`
     : `<p class="j-empty">Add routines like meals and walks, and daily medications, and they'll show up here each day to check off.</p>`}
   <p class="j-actions"><button class="j-link" data-tab="routines">Manage routines →</button></p></section>`;
}
function routinesView(d) {
  const it = editing("routines");
  const rs = d.routines.slice().sort((a, b) => (a.time || "99").localeCompare(b.time || "99"));
  const row = r => `<li class="j-row"><div><span class="j-todo-t">${r.time ? fmtTime(r.time) : "Any time"}</span> <b>${esc(r.title)}</b> <span class="j-kind">${esc(r.kind || "")}</span>
    <div class="fine">${[r.amount, list(r.days).length ? list(r.days).join(", ") : "Every day", r.notes].filter(Boolean).map(esc).join(" · ")}</div></div>${rowActions("routines", r)}</li>`;
  return `<div class="j-two"><div><h2>Daily routines <span class="j-count">${rs.length}</span></h2>
   ${rs.length ? `<ul class="j-list">${rs.map(row).join("")}</ul>` : `<p class="j-empty">Add the things that happen every day: meals, walks, play, brushing. They appear on Today to check off, and on the sitter sheet.</p>`}
   <p class="fine">Daily medications come from the Medications tab, so you don't need to add them here.</p>
  </div><div>${itemForm("routines", ROUTINE_F, "Add a routine", it)}<datalist id="j-routine-presets">${ROUTINE_PRESETS.map(t => `<option value="${t}">`).join("")}</datalist></div></div>`;
}
const CONTACT_ROLES = ["Vet", "Emergency vet", "Owner", "Family or friend", "Sitter", "Dog walker", "Groomer", "Trainer", "Boarding or daycare", "Pet insurance", "Other"];
const CONTACT_F = [{ k: "name", l: "Name or business", req: 1 }, { k: "role", l: "Role", t: "select", o: CONTACT_ROLES }, { k: "phone", l: "Phone", t: "tel" }, { k: "email", l: "Email", t: "email" },
  { k: "address", l: "Address" }, { k: "hours", l: "Hours" }, { k: "notes", l: "Notes", t: "textarea" }];
const ROLE_ORDER = r => { const i = CONTACT_ROLES.indexOf(r); return i < 0 ? 99 : i; };
const telHref = p => "tel:" + String(p || "").replace(/[^\d+]/g, "");
function contactCard(c, compact) {
  const acts = [c.phone && `<a class="j-chip sm" href="${telHref(c.phone)}">Call</a>`, c.phone && `<a class="j-chip sm" href="sms:${String(c.phone).replace(/[^\d+]/g, "")}">Text</a>`,
    c.email && `<a class="j-chip sm" href="mailto:${esc(c.email)}">Email</a>`, c.address && `<a class="j-chip sm" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.address)}" target="_blank" rel="noopener">Map</a>`].filter(Boolean).join("");
  return `<div class="j-card j-contact r-${(c.role || "other").toLowerCase().replace(/[^a-z]+/g, "-")}"><p class="j-kind">${esc(c.role || "")}</p><h3>${esc(c.name)}</h3>
   <dl>${c.phone ? `<dt>Phone</dt><dd>${esc(c.phone)}</dd>` : ""}${c.email ? `<dt>Email</dt><dd>${esc(c.email)}</dd>` : ""}${c.hours ? `<dt>Hours</dt><dd>${esc(c.hours)}</dd>` : ""}${c.address ? `<dt>Address</dt><dd>${esc(c.address)}</dd>` : ""}${c.notes ? `<dt>Notes</dt><dd>${esc(c.notes)}</dd>` : ""}</dl>
   ${compact ? "" : `<div class="j-actions">${acts}</div><div class="j-rowact">${rowActions("contacts", c)}</div>`}</div>`;
}
function contactsView(d) {
  const it = editing("contacts");
  const cs = d.contacts.slice().sort((a, b) => ROLE_ORDER(a.role) - ROLE_ORDER(b.role));
  return `<div class="j-two"><div><h2>Vets and sitters <span class="j-count">${cs.length}</span></h2>
   ${cs.length ? `<div class="j-contacts">${cs.map(c => contactCard(c)).join("")}</div>` : `<p class="j-empty">Add your vet, the nearest emergency vet, and anyone who helps care for your dog. They appear on the sitter sheet under "Who to call".</p>`}
   <p class="fine">Tip: add yourself with the role "Owner" so a sitter can reach you from the sheet.</p>
  </div><div>${itemForm("contacts", CONTACT_F, "Add a contact", it)}</div></div>`;
}

/* ───────── Labs ───────── */
const flag = x => x.v != null && ((x.lo != null && x.v < x.lo) || (x.hi != null && x.v > x.hi));
const flagDir = x => (x.v == null ? "" : x.lo != null && x.v < x.lo ? "low" : x.hi != null && x.v > x.hi ? "high" : "");
function labsView(d) {
  if (S.labDraft) return labEditor();
  const labs = d.labs.slice().sort((a, b) => b.date.localeCompare(a.date));
  return `<div class="j-h"><h2>Lab results</h2><div class="j-actions"><button class="btn dark" data-act="newlab">Add results</button>
    <label class="btn j-ghost j-file">Import from PDF<input type="file" accept="application/pdf" id="labpdf" hidden></label></div></div>
   <p class="fine">Blood panels, fecal tests and urinalysis. Importing reads the numbers from your lab's PDF so you can check them before saving; the PDF itself isn't uploaded or kept.</p>
   ${labs.length ? `<div class="j-labs">${labs.map(l => { const fl = l.vals.filter(flag).length; return `<button class="j-card j-labcard" data-lab="${l.id}"><span class="j-kind">${esc(cap(l.kind))}</span><b>${fmtDate(l.date)}</b><span class="fine">${esc(l.clinic || "")}</span><span class="fine">${l.vals.length} values${fl ? ` · <span class="j-over">${fl} outside range</span>` : ""}</span></button>`; }).join("")}</div>` : `<p class="j-empty">No lab results yet.</p>`}`;
}
function newDraft(kind = "blood") {
  return { id: null, date: today(), kind, clinic: "", notes: "", vals: kind === "fecal" ? [{ a: "O&P", v: null, t: "", u: "", lo: null, hi: null }] : [{ a: "", v: null, t: "", u: "", lo: null, hi: null }] };
}
function labEditor() {
  const L = S.labDraft;
  const rows = L.vals.map((x, i) => `<tr data-i="${i}">
    <td><input aria-label="Test" list="j-labs" value="${esc(x.a ? labName(x.a) : "")}" data-f="a"></td>
    <td><input aria-label="Value" inputmode="decimal" value="${esc(x.v ?? "")}" data-f="v" placeholder="number"></td>
    <td><input aria-label="Result text" value="${esc(x.t)}" data-f="t" placeholder="e.g. Negative"></td>
    <td><input aria-label="Unit" value="${esc(x.u)}" data-f="u"></td>
    <td><input aria-label="Range low" inputmode="decimal" value="${esc(x.lo ?? "")}" data-f="lo"></td>
    <td><input aria-label="Range high" inputmode="decimal" value="${esc(x.hi ?? "")}" data-f="hi"></td>
    <td class="j-flagcell">${flagDir(x) ? `<span class="j-flag ${flagDir(x)}">${flagDir(x) === "high" ? "High" : "Low"}</span>` : ""}</td>
    <td><button type="button" class="j-x" data-rmrow="${i}" aria-label="Remove row">×</button></td></tr>`).join("");
  return `<form class="j-card j-form" id="labf"><div class="j-h"><h3>${L.id ? "Edit lab results" : L.imported ? "Check imported results" : "Add lab results"}</h3><button type="button" class="j-link" data-act="cancellab">Cancel</button></div>
   ${L.imported ? `<div class="j-note">We found <b>${L.vals.length}</b> values in <b>${esc(L.imported)}</b>. Check each against your report, fix anything that's off, then save. The PDF isn't stored.</div>` : ""}
   <div class="j-grid"><label>Date of test<input name="date" type="date" value="${esc(L.date)}" required></label>
    <label>Type<select name="kind">${["blood","fecal","urine","other"].map(k => `<option value="${k}" ${L.kind === k ? "selected" : ""}>${cap(k)}</option>`).join("")}</select></label>
    <label><span class="j-lt">Clinic or lab <span class="j-opt">optional</span></span><input name="clinic" value="${esc(L.clinic)}"></label>
    <label class="j-span"><span class="j-lt">Notes <span class="j-opt">optional</span></span><textarea name="notes" rows="2">${esc(L.notes)}</textarea></label></div>
   <div class="j-scroll"><table class="j-table j-labtable"><thead><tr><th>Test</th><th>Value</th><th>Or result</th><th>Unit</th><th>Range low</th><th>Range high</th><th></th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
   <datalist id="j-labs">${LAB.map(([, n, g]) => `<option value="${esc(n)}">${g}</option>`).join("")}</datalist>
   <p class="fine">Copy the reference range printed on your report; ranges differ between labs and machines. Use "Or result" for text results like Negative or Not detected.</p>
   <div class="j-actions"><button type="button" class="btn j-ghost" data-act="addrow">+ Add a row</button><button class="btn dark" type="submit">Save results</button>
   ${L.id ? `<button type="button" class="j-link danger" data-act="dellab">Delete these results</button>` : ""}</div></form>`;
}
function readLabForm() {
  const f = $("#labf"); if (!f) return;
  const L = S.labDraft; L.date = f.date.value; L.kind = f.kind.value; L.clinic = f.clinic.value; L.notes = f.notes.value;
  f.querySelectorAll("tbody tr").forEach(tr => { const x = L.vals[+tr.dataset.i]; tr.querySelectorAll("[data-f]").forEach(inp => {
    const k = inp.dataset.f; let v = inp.value.trim();
    if (k === "a") x.a = labCode(v); else if (k === "t" || k === "u") x[k] = v; else x[k] = v === "" || isNaN(+v.replace(",", ".")) ? null : +v.replace(",", ".");
  }); });
}

/* PDF import: read text with pdf.js in the browser, then match known dog lab tests line by line. */
async function loadPdfJs() {
  if (window.pdfjsLib) return window.pdfjsLib;
  await new Promise((ok, no) => { const s = document.createElement("script"); s.src = "vendor/pdf.min.js"; s.onload = ok; s.onerror = () => no(new Error("Couldn't load the PDF reader. Refresh the page and try again.")); document.head.appendChild(s); });
  window.pdfjsLib.GlobalWorkerOptions.workerSrc = "vendor/pdf.worker.min.js";
  return window.pdfjsLib;
}
async function pdfLines(file) {
  const lib = await loadPdfJs(); const doc = await lib.getDocument({ data: await file.arrayBuffer() }).promise; const lines = [];
  for (let p = 1; p <= Math.min(doc.numPages, 20); p++) {
    const tc = await (await doc.getPage(p)).getTextContent(); const rows = [];
    for (const it of tc.items) { if (!it.str.trim()) continue; const y = it.transform[5], x = it.transform[4];
      let r = rows.find(r => Math.abs(r.y - y) < 3); if (!r) rows.push(r = { y, items: [] }); r.items.push({ x, s: it.str }); }
    rows.sort((a, b) => b.y - a.y).forEach(r => lines.push(r.items.sort((a, b) => a.x - b.x).map(i => i.s).join("  ").replace(/\s{3,}/g, "  ").trim()));
  }
  return lines;
}
const ALIASES = LAB.flatMap(([c, , g, al]) => al.map(a => ({ c, g, a }))).sort((x, y) => y.a.length - x.a.length);
const UNIT_RE = /(%|mg\/dL|g\/dL|g\/L|mmol\/L|µmol\/L|umol\/L|U\/L|IU\/L|µg\/dL|ug\/dL|mcg\/dL|nmol\/L|K\/µL|K\/uL|x?10\^?[39]\/L|M\/µL|M\/uL|fL|pg|mEq\/L|cells\/µL|\/µL|\/uL|ratio)/i;
function parseLabLines(lines) {
  const out = [], seen = new Set(); let dateFound = null, fecal = false;
  for (const raw of lines) {
    const line = raw.replace(/\u00a0/g, " ");
    if (!dateFound) { const m = line.match(/\b(20\d\d)[-\/.](\d{1,2})[-\/.](\d{1,2})\b/) || line.match(/\b(\d{1,2})[-\/.](\d{1,2})[-\/.](20\d\d)\b/);
      if (m) dateFound = m[1].length === 4 ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` : `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`; }
    const hit = ALIASES.find(({ a }) => new RegExp("^\\s*" + a.replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&") + "(?![A-Za-z])", "i").test(line));
    if (!hit || seen.has(hit.c)) continue;
    let rest = line.replace(new RegExp("^\\s*" + hit.a.replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&"), "i"), " ");
    if (hit.g === "Fecal") {
      const t = rest.match(/\b(not detected|negative|positive|detected|none seen|no parasites seen|present|absent)\b/i);
      if (t) { out.push({ a: hit.c, v: null, t: cap(t[1].toLowerCase()), u: "", lo: null, hi: null }); seen.add(hit.c); fecal = true; }
      continue;
    }
    let lo = null, hi = null;
    const rg = rest.match(/(\d+(?:[.,]\d+)?)\s*(?:-|–|—|to)\s*(\d+(?:[.,]\d+)?)/);
    if (rg) { lo = +rg[1].replace(",", "."); hi = +rg[2].replace(",", "."); rest = rest.replace(rg[0], " "); }
    const unit = (rest.match(UNIT_RE) || [""])[0];
    const vm = rest.replace(UNIT_RE, " ").match(/(?:^|\s|[<>])(\d+(?:[.,]\d+)?)(?=\s|$|[HL*]\b)/);
    if (!vm) continue;
    out.push({ a: hit.c, v: +vm[1].replace(",", "."), t: "", u: unit.replace("uL", "µL").replace("umol", "µmol").replace("ug/dL", "µg/dL"), lo, hi }); seen.add(hit.c);
  }
  return { vals: out, date: dateFound, kind: fecal && out.every(v => labGroup(v.a) === "Fecal") ? "fecal" : out.some(v => v.a === "USG") && out.length < 4 ? "urine" : "blood" };
}
async function importPdf(file) {
  toast("Reading " + file.name + "…");
  const lines = await pdfLines(file);
  if (!lines.join("").trim()) throw new Error("This PDF looks like a scan with no text in it, so the numbers can't be read automatically. Use Add results to type them in.");
  const r = parseLabLines(lines);
  if (!r.vals.length) throw new Error("We couldn't find lab values we recognize in this PDF. Use Add results to type them in.");
  S.labDraft = { ...newDraft(r.kind), date: r.date || today(), vals: r.vals, imported: file.name };
  render();
}

/* ───────── Report ───────── */
function reportView(d) {
  const P = d.pet;
  const byCode = {};
  for (const l of d.labs) for (const x of l.vals) { if (!x.a) continue; const yr = (l.date || "").slice(0, 4); (byCode[x.a] ||= {}); const cur = byCode[x.a][yr]; if (!cur || l.date > cur.date) byCode[x.a][yr] = { ...x, date: l.date }; }
  const years = [...new Set(d.labs.map(l => (l.date || "").slice(0, 4)).filter(Boolean))].sort().slice(-5);
  const groups = GROUPS.map(g => [g, Object.keys(byCode).filter(c => labGroup(c) === g).sort((a, b) => labName(a).localeCompare(labName(b)))]).filter(([, cs]) => cs.length);
  const cell = x => !x ? `<td class="j-na">–</td>` : x.v == null ? `<td>${esc(x.t || "–")}</td>` : `<td class="${flagDir(x) ? "j-oor " + flagDir(x) : ""}">${round(x.v, 2)}${flagDir(x) ? `<span class="j-arrow">${flagDir(x) === "high" ? "▲" : "▼"}</span>` : ""}</td>`;
  const latestRange = c => { const ys = years.filter(y => byCode[c][y]).reverse(); for (const y of ys) { const x = byCode[c][y]; if (x.lo != null || x.hi != null) return `${x.lo ?? ""}–${x.hi ?? ""} ${esc(x.u || "")}`; } const any = byCode[c][ys[0]]; return esc(any?.u || ""); };
  const change = c => { const ys = years.filter(y => byCode[c][y] && byCode[c][y].v != null); if (ys.length < 2) return ""; const a = byCode[c][ys[ys.length - 2]].v, b = byCode[c][ys[ys.length - 1]].v; if (!a) return ""; const p = ((b - a) / Math.abs(a)) * 100; return `${p > 0 ? "+" : ""}${Math.round(p)}%`; };
  const w = d.weights.slice().sort((a, b) => a.date.localeCompare(b.date));
  const wYears = [...new Set(w.map(x => x.date.slice(0, 4)))].sort().slice(-5);
  const yNow = String(new Date().getFullYear());
  const doneThisYear = d.care.filter(c => c.done_date && c.done_date.startsWith(yNow));
  const pend = d.care.filter(c => !isDone(c)).sort((a, b) => (a.due_date || "9").localeCompare(b.due_date || "9"));
  return `<div class="j-report">
   <div class="j-h j-noprint"><h2>Health report</h2><button class="btn dark" data-act="print">Print or save as PDF</button></div>
   <header class="j-rhead"><div><p class="kicker">Cappuccino Pet Journal</p><h2>${esc(P.name)}</h2><p>${[P.breed, P.sex, P.dob && age(P.dob), P.microchip && "Microchip " + P.microchip].filter(Boolean).map(esc).join(" · ")}</p></div><p class="fine">Prepared ${fmtDate(today())}</p></header>
   <h3>Lab results, year over year</h3>
   ${years.length ? `<p class="fine">Latest result in each year. ▲▼ marks a value outside the reference range printed on that report.</p>
    <div class="j-scroll"><table class="j-table j-rtable"><thead><tr><th>Test</th>${years.map(y => `<th>${y}</th>`).join("")}<th>Change</th><th>Lab range</th><th>Trend</th></tr></thead>
    <tbody>${groups.map(([g, cs]) => `<tr class="j-grp"><td colspan="${years.length + 4}">${g}</td></tr>` + cs.map(c => `<tr><td>${esc(labName(c))}</td>${years.map(y => cell(byCode[c][y])).join("")}<td class="fine">${change(c)}</td><td class="fine">${latestRange(c)}</td><td>${spark(years.map(y => byCode[c][y]?.v ?? null), 70, 22)}</td></tr>`).join("")).join("")}</tbody></table></div>` : `<p class="j-empty">Add lab results to see year-over-year comparisons.</p>`}
   <div class="j-two r">
    <div><h3>Weight by year</h3>${wYears.length ? `<table class="j-table"><thead><tr><th>Year</th><th>First</th><th>Latest</th><th>Range</th></tr></thead><tbody>${wYears.map(y => { const ws = w.filter(x => x.date.startsWith(y)).map(x => toUnit(x.value, x.unit, S.wunit)); return `<tr><td>${y}</td><td>${round(ws[0])}</td><td>${round(ws[ws.length - 1])}</td><td class="fine">${round(Math.min(...ws))}–${round(Math.max(...ws))} ${S.wunit}</td></tr>`; }).join("")}</tbody></table>` : `<p class="j-empty">No weights yet.</p>`}</div>
    <div><h3>Allergies</h3>${d.allergies.length ? `<ul class="j-plain">${d.allergies.map(a => `<li><b>${esc(a.allergen)}</b>${a.reaction ? " – " + esc(a.reaction) : ""}${a.severity ? ` (${esc(a.severity.toLowerCase())})` : ""}</li>`).join("")}</ul>` : `<p class="j-empty">None recorded.</p>`}</div>
   </div>
   <div class="j-two r">
    <div><h3>Current diet</h3>${d.diet.filter(current).length ? `<ul class="j-plain">${d.diet.filter(current).map(x => `<li>${esc([x.types, x.product].filter(Boolean).join(" · "))}${x.amount ? ", " + esc(x.amount) + " a day" : ""}${x.meals ? ", " + esc(x.meals) + (x.meals === "Free-fed" ? "" : " meals") : ""}${x.notes ? `<div class="fine">${esc(x.notes)}</div>` : ""}</li>`).join("")}</ul>` : `<p class="j-empty">Not recorded.</p>`}</div>
    <div><h3>Current medications</h3>${d.meds.filter(current).length ? `<ul class="j-plain">${d.meds.filter(current).map(m => `<li><b>${esc(m.name)}</b>${[m.dose, m.frequency].filter(Boolean).length ? " – " + esc([m.dose, m.frequency].filter(Boolean).join(", ")) : ""}${m.reason ? ` <span class="fine">(${esc(m.reason)})</span>` : ""}</li>`).join("")}</ul>` : `<p class="j-empty">None recorded.</p>`}</div>
   </div>
   <div class="j-two r">
    <div><h3>Health conditions</h3>${d.history.filter(h => h.kind === "Health condition").length ? `<ul class="j-plain">${d.history.filter(h => h.kind === "Health condition").map(h => `<li><b>${esc(h.title)}</b>${h.status ? " – " + esc(h.status.toLowerCase()) : ""}${h.date ? ` <span class="fine">(${fmtDate(h.date)})</span>` : ""}</li>`).join("")}</ul>` : `<p class="j-empty">None recorded.</p>`}</div>
    <div><h3>Surgeries and procedures</h3>${d.history.filter(h => h.kind !== "Health condition").length ? `<ul class="j-plain">${d.history.filter(h => h.kind !== "Health condition").map(h => `<li>${h.date ? fmtDate(h.date) + " · " : ""}<b>${esc(h.title)}</b>${h.kind !== "Surgery or procedure" ? ` <span class="fine">(${esc(h.kind.toLowerCase())})</span>` : ""}</li>`).join("")}</ul>` : `<p class="j-empty">None recorded.</p>`}</div>
   </div>
   <div class="j-two r">
    <div><h3>Done in ${yNow}</h3>${doneThisYear.length ? `<ul class="j-plain">${doneThisYear.map(c => `<li>${fmtDate(c.done_date)} · ${esc(c.title)}</li>`).join("")}</ul>` : `<p class="j-empty">Nothing logged this year.</p>`}</div>
    <div><h3>Coming up</h3>${pend.length ? `<ul class="j-plain">${pend.map(c => `<li>${c.due_date ? fmtDate(c.due_date) : "No date"} · ${esc(c.title)}${overdue(c) ? ' <span class="j-over">overdue</span>' : ""}</li>`).join("")}</ul>` : `<p class="j-empty">Nothing pending.</p>`}</div>
   </div>
   <p class="fine j-rfoot">Recorded by the owner in the Cappuccino Pet Journal. Reference ranges are copied from each lab report. This summary is a record, not a diagnosis; your veterinarian interprets results.</p></div>`;
}

/* ───────── Summary card (free): one page for a vet, sitter or boarding facility ───────── */
function summaryView(d) {
  const P = d.pet;
  const w = d.weights.slice().sort((a, b) => a.date.localeCompare(b.date)); const lw = w[w.length - 1];
  const pend = d.care.filter(c => !isDone(c)).sort((a, b) => (a.due_date || "9").localeCompare(b.due_date || "9"));
  const vax = d.care.filter(c => isDone(c) && c.kind === "Vaccine").sort((a, b) => b.done_date.localeCompare(a.done_date));
  const lastVax = []; const seen = new Set(); vax.forEach(c => { const k = (c.title || "").toLowerCase(); if (!seen.has(k)) { seen.add(k); lastVax.push(c); } });
  // The day: routines plus daily medicines, in time order
  const dayRows = [...d.routines.map(r => ({ t: r.time || "", what: r.title, amt: r.amount || "", when: list(r.days).length ? list(r.days).join(", ") : "" })),
    ...d.meds.filter(m => current(m) && !isPeriodic(m)).flatMap(m => medSlots(m).map(sl => ({ t: SLOT_TIME[sl] || "", what: m.name + (sl !== "Any time" ? ` (${sl.toLowerCase()})` : ""), amt: m.dose || "", when: m.schedule === "Certain days of the week" ? list(m.days).join(", ") : "" })))]
    .sort((a, b) => (a.t || "99").localeCompare(b.t || "99"));
  const meds = d.meds.filter(current);
  const cs = locked("contacts") ? [] : d.contacts.slice().sort((a, b) => ROLE_ORDER(a.role) - ROLE_ORDER(b.role));
  const showCare = !locked("care");
  const diet = d.diet.filter(current);
  const alerts = [d.allergies.length && `<p class="j-alert"><b>Allergies:</b> ${d.allergies.map(a => esc(a.allergen) + (a.reaction ? ` (${esc(a.reaction)})` : "")).join("; ")}</p>`,
    P.fears && `<p class="j-alert"><b>Scared of:</b> ${esc(P.fears)}</p>`].filter(Boolean).join("");
  const pill = (t, v) => v ? `<div><h4>${t}</h4><p>${esc(v)}</p></div>` : "";
  return `<div class="j-summary j-sheet">
   <div class="j-h j-noprint"><button class="j-link" data-act="closesummary">← Back to ${esc(P.name)}'s journal</button>${MODE !== "account" ? `<span class="j-lockedbtn"><button class="btn j-ghost" data-act="pdflocked">Export PDF <svg class="j-lock" viewBox="0 0 16 16" width="11" height="11" aria-hidden="true"><path d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2M3.5 7h9v7h-9z" fill="none" stroke="currentColor" stroke-width="1.6"/></svg></button></span>` : `<button class="btn dark" data-act="print">Print or save as PDF</button>`}</div>
   ${S.pdfNote ? `<div class="j-note j-noprint"><span class="j-mem">Members</span> Exporting to PDF comes with <a href="membership.html">membership</a>. You can still show this sheet on your screen, or share your screen with the sitter.</div>` : ""}
   <header class="j-rhead"><div><p class="kicker">Cappuccino Pet Journal · Sitter sheet</p><h2>${esc(P.name)}</h2>
    <p>${[P.breed, P.sex && (P.sex + (P.neutered === "Yes" ? (P.sex === "Female" ? ", spayed" : ", neutered") : "")), P.dob && age(P.dob), P.color, P.microchip && "Microchip " + P.microchip].filter(Boolean).map(esc).join(" · ")}</p></div>
    <p class="fine">Updated ${fmtDate(today())}${lw ? `<br>Weight ${round(toUnit(lw.value, lw.unit, S.wunit))} ${S.wunit}` : ""}</p></header>
   ${alerts}
   <h3>The day</h3>
   ${dayRows.length ? `<table class="j-table j-daytable"><thead><tr><th>Time</th><th>What</th><th>Amount</th><th class="j-c">Done</th></tr></thead><tbody>${dayRows.map(r => `<tr><td>${r.t ? fmtTime(r.t) : "Any time"}</td><td>${esc(r.what)}${r.when ? ` <span class="fine">(${esc(r.when)})</span>` : ""}</td><td>${esc(r.amt)}</td><td class="j-c"><span class="j-box"></span></td></tr>`).join("")}</tbody></table>` : `<p class="j-empty">Add routines and daily medications to fill in the day.</p>`}
   ${diet.length ? `<p class="fine">Food: ${diet.map(x => esc([x.product, x.amount && x.amount + " a day"].filter(Boolean).join(", "))).join("; ")}</p>` : ""}
   <h3>Medicine</h3>
   ${meds.length ? `<table class="j-table"><thead><tr><th>Medicine</th><th>Dose</th><th>How often</th><th>For</th></tr></thead><tbody>${meds.map(m => `<tr><td><b>${esc(m.name)}</b></td><td>${esc(m.dose || "")}</td><td>${esc(schedText(m))}</td><td>${esc(m.reason || "")}</td></tr>`).join("")}</tbody></table>` : `<p class="j-empty">None.</p>`}
   ${P.likes || P.dislikes || P.habits ? `<div class="j-traits">${pill("Loves", P.likes)}${pill("Dislikes", P.dislikes)}${pill("Habits and house rules", P.habits)}</div>` : ""}
   <h3>Who to call</h3>
   ${cs.length ? `<div class="j-contacts sheet">${cs.map(c => contactCard(c, true)).join("")}</div>` : `<div class="j-fill"><p>Owner: ______________________ Phone: ________________</p><p>Vet clinic: ____________________ Phone: ________________</p><p>Emergency vet: ________________ Phone: ________________</p><p class="fine j-noprint">${locked("contacts") ? `Write these in, or keep a contact book with <a href="membership.html">membership</a>.` : "Add contacts in the Contacts tab to fill this in."}</p></div>`}
   ${showCare ? `<div class="j-two r">
    <div><h3>Vaccines (most recent)</h3>${lastVax.length ? `<ul class="j-plain">${lastVax.map(c => `<li>${esc(c.title)} <span class="fine">· ${fmtDate(c.done_date)}</span></li>`).join("")}</ul>` : `<p class="j-empty">None logged.</p>`}</div>
    <div><h3>Coming up</h3>${pend.length ? `<ul class="j-plain">${pend.map(c => `<li>${esc(c.title)} <span class="fine">· ${c.due_date ? fmtDate(c.due_date) : "no date"}</span></li>`).join("")}</ul>` : `<p class="j-empty">Nothing scheduled.</p>`}</div>
   </div>` : ""}
   ${P.notes ? `<h3>Notes</h3><p>${esc(P.notes)}</p>` : ""}
   <p class="fine j-rfoot">From the Cappuccino Pet Journal (cappuccino.pet). A record kept by the owner, not veterinary advice. In an emergency, call the vet or emergency vet above.</p></div>`;
}

/* ───────── Charts (inline SVG) ───────── */
function spark(vals, w = 120, h = 30) {
  const pts = vals.map((v, i) => [i, v]).filter(([, v]) => v != null); if (pts.length < 2) return "";
  const ys = pts.map(p => p[1]), mn = Math.min(...ys), mx = Math.max(...ys), n = vals.length - 1 || 1;
  const P = pts.map(([i, v]) => `${(i / n) * (w - 4) + 2},${h - 3 - (mx === mn ? 0.5 : (v - mn) / (mx - mn)) * (h - 6)}`).join(" ");
  return `<svg class="j-spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline points="${P}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}
function weightExtras(d) {
  const P = d.pet, gu = P.goal_unit || "lb";
  const band = num(P.goal_low) != null || num(P.goal_high) != null ? [toUnit(num(P.goal_low) ?? num(P.goal_high), gu, S.wunit), toUnit(num(P.goal_high) ?? num(P.goal_low), gu, S.wunit)] : null;
  const starts = d.diet.map(x => x.start_date).filter(Boolean).sort();
  return { band, marks: starts.slice(1).map(x => ({ x, label: "Diet change" })) };
}
function chart(points, unit, ex = {}) {
  const W = 640, H = 220, L = 44, R = 14, T = 14, B = 30;
  const xs = points.map(p => new Date(p.x + "T12:00:00").getTime()), ys = points.map(p => p.y);
  let x0 = Math.min(...xs), x1 = Math.max(...xs); if (x0 === x1) { x0 -= 864e5 * 15; x1 += 864e5 * 15; }
  let y0 = Math.min(...ys, ...(ex.band || [])), y1 = Math.max(...ys, ...(ex.band || [])); const pad = Math.max((y1 - y0) * 0.2, 1); y0 -= pad; y1 += pad;
  const X = t => L + ((t - x0) / (x1 - x0)) * (W - L - R), Y = v => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
  const ticks = [0, 0.5, 1].map(f => y0 + f * (y1 - y0));
  const xt = [x0, (x0 + x1) / 2, x1];
  return `<figure class="j-chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Weight over time in ${unit}">
   ${ticks.map(v => `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" class="g"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${round(v)}</text>`).join("")}
   ${xt.map((t, i) => `<text x="${X(t)}" y="${H - 8}" text-anchor="${["start", "middle", "end"][i]}">${new Date(t).toLocaleDateString(undefined, { month: "short", year: "numeric" })}</text>`).join("")}
   ${ex.band ? `<rect x="${L}" width="${W - L - R}" y="${Y(Math.max(...ex.band))}" height="${Math.max(2, Y(Math.min(...ex.band)) - Y(Math.max(...ex.band)))}" class="band"/><text x="${W - R - 4}" y="${Y(Math.max(...ex.band)) - 5}" text-anchor="end" class="bt">Ideal range</text>` : ""}
   ${(ex.marks || []).map(m => { const t = new Date(m.x + "T12:00:00").getTime(); if (t < x0 || t > x1) return ""; return `<line x1="${X(t)}" x2="${X(t)}" y1="${T}" y2="${H - B}" class="mk"/><text x="${X(t) + 4}" y="${T + 10}" class="mt">${esc(m.label)}</text>`; }).join("")}
   <polyline points="${points.map((p, i) => `${X(xs[i])},${Y(p.y)}`).join(" ")}" class="l"/>
   ${points.map((p, i) => `<circle cx="${X(xs[i])}" cy="${Y(p.y)}" r="3.5" class="d"><title>${fmtDate(p.x)}: ${round(p.y)} ${unit}</title></circle>`).join("")}
  </svg></figure>`;
}

/* ───────── Events ───────── */
function focusForm() {
  const f = $(".j-panel form[data-coll]"); if (!f) return;
  f.scrollIntoView({ behavior: "smooth", block: "start" }); setTimeout(() => f.querySelector("input:not([type=checkbox]),select,textarea")?.focus({ preventScroll: true }), 350);
}
function formData(f) { const o = {}; new FormData(f).forEach((v, k) => { v = typeof v === "string" ? v.trim() : v; o[k] = k in o ? o[k] + ", " + v : v; });
  f.querySelectorAll("fieldset.j-checks").forEach(fs => { const k = fs.querySelector("input")?.name; if (k && !(k in o)) o[k] = ""; }); return o; }
function bind() {
  app.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => { S.tab = b.dataset.tab; S.edit = null; S.labDraft = null; render(); window.scrollTo({ top: Math.min(window.scrollY, $(".j-tabs")?.offsetTop - 90 || 0) }); });
  app.querySelectorAll("[data-pet]").forEach(b => b.onclick = () => run(async () => { S.petId = +b.dataset.pet; S.edit = null; S.view = null; S.labDraft = null; await reloadPet(); render(); }));
  app.querySelectorAll("[data-quick]").forEach(b => b.onclick = () => { S.tab = b.dataset.quick; S.edit = null; render(); focusForm(); });
  app.querySelectorAll("[data-next]").forEach(b => b.onclick = () => run(async () => { const [id, yrs] = b.dataset.next.split(":"); const c = S.d.care.find(x => x.id === +id);
    await api("POST", `pets/${S.petId}/care`, { title: c.title, kind: c.kind, due_date: addYears(c.done_date, +yrs), done_date: "", clinic: c.clinic || "", notes: "" }); await reloadPet(); render(); toast(`${c.title} added to Pending`); }));
  // Phones: a compact "Add" button at the top of lists that jumps to the form
  const two = $(".j-panel .j-two:not(.r)"), tf = two && two.querySelector("form[data-coll]:not([data-id])");
  if (two && tf && !two.querySelector(".j-addbtn")) { const ab = document.createElement("button"); ab.type = "button"; ab.className = "btn dark j-addbtn"; ab.textContent = "+ " + tf.querySelector("h3").textContent; ab.onclick = focusForm; two.firstElementChild.prepend(ab); }
  app.querySelectorAll("[data-rdone]").forEach(b => b.onclick = () => run(async () => { const r = S.d.routines.find(x => String(x.id) === b.dataset.rdone); const ex = routineDone(S.d, r, today());
    if (ex) await api("DELETE", `pets/${S.petId}/doses/${ex.id}`); else await api("POST", `pets/${S.petId}/doses`, { med_id: "r" + r.id, date: today(), slot: "routine", text: "" });
    const y = window.scrollY; await reloadPet(); render(); window.scrollTo(0, y); }));
  app.querySelectorAll("[data-dose]").forEach(b => b.onclick = () => run(async () => { const [mid, day, slot] = b.dataset.dose.split("|"); const m = S.d.meds.find(x => String(x.id) === mid);
    const ex = doseFor(S.d, m, day, slot); if (ex) await api("DELETE", `pets/${S.petId}/doses/${ex.id}`); else await api("POST", `pets/${S.petId}/doses`, { med_id: mid, date: day, slot, text: "" });
    const y = window.scrollY; await reloadPet(); render(); window.scrollTo(0, y); }));
  app.querySelectorAll("[data-week]").forEach(b => b.onclick = () => { const n = +b.dataset.week; S.medWeek = n ? plusDays(S.medWeek || weekStart(), n) : weekStart(); const y = window.scrollY; render(); window.scrollTo(0, y); });
  app.querySelectorAll("[data-given]").forEach(b => b.onclick = () => run(async () => { const mid = b.dataset.given; if (S.d.doses.some(x => String(x.med_id) === mid && x.slot === "dose" && x.date === today())) { toast("Already logged for today"); return; }
    await api("POST", `pets/${S.petId}/doses`, { med_id: mid, date: today(), slot: "dose", text: "" }); const y = window.scrollY; await reloadPet(); render(); window.scrollTo(0, y); toast("Logged"); }));
  const wn = $("#weeknote"); if (wn) wn.onchange = () => run(async () => { const ws = S.medWeek || weekStart(); const ex = S.d.doses.find(x => x.slot === "note" && x.date === ws);
    if (ex) await api("PUT", `pets/${S.petId}/doses/${ex.id}`, { text: wn.value }); else if (wn.value.trim()) await api("POST", `pets/${S.petId}/doses`, { med_id: "", date: ws, slot: "note", text: wn.value });
    await reloadPet(); toast("Note saved"); });
  app.querySelectorAll("[data-wunit]").forEach(b => b.onclick = () => { S.wunit = b.dataset.wunit; render(); });
  app.querySelectorAll("[data-edit]").forEach(b => b.onclick = () => { const [coll, id] = b.dataset.edit.split(":"); S.edit = { coll, id: +id }; render(); $("form[data-id]")?.scrollIntoView({ behavior: "smooth", block: "center" }); });
  app.querySelectorAll("[data-del]").forEach(b => b.onclick = () => run(async () => { const [coll, id] = b.dataset.del.split(":"); if (!confirm(coll === "meds" ? "Delete this medication and its check-off history?" : "Delete this entry?")) return; await api("DELETE", `pets/${S.petId}/${coll}/${id}`);
    if (coll === "meds") for (const x of S.d.doses.filter(x => String(x.med_id) === id)) await api("DELETE", `pets/${S.petId}/doses/${x.id}`);
    if (coll === "routines") for (const x of S.d.doses.filter(x => x.med_id === "r" + id)) await api("DELETE", `pets/${S.petId}/doses/${x.id}`); S.edit = null; await reloadPet(); render(); toast("Deleted"); }));
  app.querySelectorAll("[data-done]").forEach(b => b.onclick = () => run(async () => { await api("PUT", `pets/${S.petId}/care/${b.dataset.done}`, { done_date: today() }); await reloadPet(); render(); toast("Marked done"); }));
  app.querySelectorAll("[data-lab]").forEach(b => b.onclick = () => { const l = S.d.labs.find(x => x.id === +b.dataset.lab); S.labDraft = JSON.parse(JSON.stringify(l)); render(); });
  app.querySelectorAll("form[data-coll]").forEach(f => f.onsubmit = e => { e.preventDefault(); run(async () => {
    const coll = f.dataset.coll, id = f.dataset.id, body = formData(f);
    if (coll === "weights" && num(body.value) == null) throw new Error("Please enter a weight.");
    if (coll === "weights" || coll === "measures") { if (!body.date) throw new Error("Please add a date."); }
    await api(id ? "PUT" : "POST", `pets/${S.petId}/${coll}${id ? "/" + id : ""}`, body);
    S.edit = null; await reloadPet(); render(); toast("Saved"); }); });
  const pf = $("#petf"); if (pf) pf.onsubmit = e => { e.preventDefault(); run(async () => {
    const body = formData(pf); if (!body.name) throw new Error("Please add your dog's name.");
    if (S.edit === "pet") { await api("PUT", "pets/" + S.petId, body); S.edit = null; await loadPets(S.petId); }
    else { const p = await api("POST", "pets", body); S.edit = null; S.tab = "overview"; await loadPets(p.id); }
    render(); toast("Saved"); }); };
  const lf = $("#labf"); if (lf) {
    lf.addEventListener("change", () => { readLabForm(); const cell = [...lf.querySelectorAll("tbody tr")]; cell.forEach(tr => { const x = S.labDraft.vals[+tr.dataset.i]; const d = flagDir(x); tr.querySelector(".j-flagcell").innerHTML = d ? `<span class="j-flag ${d}">${d === "high" ? "High" : "Low"}</span>` : ""; }); });
    lf.onsubmit = e => { e.preventDefault(); run(async () => {
      readLabForm(); const L = S.labDraft; L.vals = L.vals.filter(x => x.a && (x.v != null || x.t));
      if (!L.date) throw new Error("Please add the test date.");
      if (!L.vals.length) throw new Error("Add at least one result with a test name and a value.");
      const body = { date: L.date, kind: L.kind, clinic: L.clinic, notes: L.notes, vals: L.vals };
      await api(L.id ? "PUT" : "POST", `pets/${S.petId}/labs${L.id ? "/" + L.id : ""}`, body);
      S.labDraft = null; await reloadPet(); render(); toast("Lab results saved"); }); };
  }
  const pwf = $("#pwf"); if (pwf) pwf.onsubmit = e => { e.preventDefault(); run(async () => {
    if (pwf.password.value.length < 8) throw new Error("Use at least 8 characters for your new password.");
    await api("POST", "me/password", { current: pwf.current.value, password: pwf.password.value }); pwf.reset(); toast("Password updated"); }); };
  const rf = $("#restorefile"); if (rf) rf.onchange = () => { const f = rf.files[0]; rf.value = ""; if (f) run(async () => {
    let o; try { o = JSON.parse(await f.text()); } catch { throw new Error("That file isn't a Cappuccino journal backup."); }
    if (!o || o.app !== "cappuccino-journal" || !Array.isArray(o.pets)) throw new Error("That file isn't a Cappuccino journal backup.");
    if (demo.pets.length && !confirm("Replace the journal in this browser with the backup? Anything not in the backup will be lost.")) return;
    demo.pets = o.pets; demo.data = o.data || {}; demo.id = o.id || 100; demo.pets.forEach(p => (demo.data[p.id] = { ...EMPTY(), ...(demo.data[p.id] || {}) }));
    saveLocal(); S.petId = null; S.edit = null; await loadPets(); render(); toast("Backup restored"); }); };
  const wf = $("#waitf"); if (wf) wf.onsubmit = async e => { e.preventDefault(); $(".j-err", wf).textContent = ""; $(".j-ok", wf).textContent = "";
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(wf.email.value.trim())) { $(".j-err", wf).textContent = "Please enter a valid email."; return; }
    const btn = wf.querySelector("button[type=submit]"); btn.disabled = true;
    try { const fd = new FormData(); fd.append("email", wf.email.value.trim()); fd.append("list", "membership-waitlist");
      const r = await fetch(window.CJ_FORM || "", { method: "POST", body: fd, headers: { accept: "application/json" } }); if (!r.ok) throw 0;
      $(".j-ok", wf).textContent = "Thanks! We'll email you when membership opens."; wf.email.value = ""; }
    catch { $(".j-err", wf).textContent = "That didn't go through. Please try again, or email hello@cappuccino.pet."; }
    btn.disabled = false; };
  const fileIn = $("#labpdf"); if (fileIn) fileIn.onchange = () => { const f = fileIn.files[0]; fileIn.value = ""; if (f) run(() => importPdf(f)); };
  app.querySelectorAll("[data-act]").forEach(b => b.onclick = () => run(async () => {
    const a = b.dataset.act;
    if (a === "sample") { MODE = "sample"; DEMO = true; S._local = { pets: demo.pets, data: demo.data, id: demo.id }; seedDemo(); S.user = demo.user; S.edit = null; S.tab = "overview"; await loadPets(); render(); window.scrollTo({ top: 0 }); }
    if (a === "leavesample") { MODE = "local"; DEMO = false; demo.pets = S._local?.pets || []; demo.data = S._local?.data || {}; demo.id = S._local?.id || 100; S.petId = null; S.edit = null; S.tab = "overview"; await loadPets(); render(); window.scrollTo({ top: 0 }); }
    if (a === "backup") { const blob = new Blob([JSON.stringify({ app: "cappuccino-journal", version: 1, saved: new Date().toISOString(), pets: demo.pets, data: demo.data, id: demo.id }, null, 2)], { type: "application/json" });
      const u = URL.createObjectURL(blob); const l = document.createElement("a"); l.href = u; l.download = `cappuccino-journal-backup-${today()}.json`; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 1000);
      if (MODE === "local") setMeta({ backedUp: Date.now() }); toast("Backup downloaded"); render(); }
    if (a === "erase") { if (!confirm("Erase every dog and record saved in this browser? Download a backup first if you might want them later. This can't be undone.")) return;
      demo.pets = []; demo.data = {}; demo.id = 100; try { localStorage.removeItem(LS_KEY); } catch {} S.petId = null; S.d = null; S.edit = null; await loadPets(); render(); toast("Erased"); }
    if (a === "logout") { await api("POST", "auth/logout"); S.user = null; S.pets = []; S.d = null; render(); }
    if (a === "account") { S.edit = "account"; render(); }
    if (a === "newpet") { S.edit = MODE === "local" && S.pets.length >= FREE_PETS ? "morepets" : "newpet"; render(); }
    if (a === "editpet") { S.edit = "pet"; render(); }
    if (a === "cancel") { S.edit = null; render(); }
    if (a === "delpet") { if (!confirm(`Delete ${S.d.pet.name}'s journal and everything in it? This can't be undone.`)) return; await api("DELETE", "pets/" + S.petId); S.edit = null; S.petId = null; await loadPets(); render(); toast("Deleted"); }
    if (a === "delaccount") { if (!confirm("Permanently delete your account and all saved data? This can't be undone.")) return; await api("DELETE", "me"); S.user = null; S.pets = []; S.d = null; S.edit = null; render(); toast("Account deleted"); }
    if (a === "newlab") { S.labDraft = newDraft(); render(); }
    if (a === "cancellab") { S.labDraft = null; render(); }
    if (a === "addrow") { readLabForm(); S.labDraft.vals.push({ a: "", v: null, t: "", u: "", lo: null, hi: null }); render(); $("#labf tbody tr:last-child input")?.focus(); }
    if (a === "dellab") { if (!confirm("Delete these lab results?")) return; await api("DELETE", `pets/${S.petId}/labs/${S.labDraft.id}`); S.labDraft = null; await reloadPet(); render(); toast("Deleted"); }
    if (a === "print") { window.print(); }
    if (a === "summary") { S.view = "summary"; render(); window.scrollTo({ top: 0 }); }
    if (a === "closesummary") { S.view = null; S.pdfNote = false; render(); }
    if (a === "pdflocked") { S.pdfNote = true; render(); }
    if (a === "snooze") { setMeta({ snooze: Date.now() + 7 * 864e5 }); render(); }
  }));
  app.querySelectorAll("[data-rmrow]").forEach(b => b.onclick = () => { readLabForm(); S.labDraft.vals.splice(+b.dataset.rmrow, 1); render(); });
}

window.CJ_TEST = { parseLabLines, labCode };
boot();
})();
