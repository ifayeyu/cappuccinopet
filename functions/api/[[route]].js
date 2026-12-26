// Cappuccino Pet Journal API — Cloudflare Pages Function (functions/api/[[route]].js)
// Needs a D1 database bound to this Pages project as "DB". Tables are created automatically.

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT UNIQUE NOT NULL, pass TEXT NOT NULL, salt TEXT NOT NULL, created TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS attempts (key TEXT NOT NULL, at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS resets (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS pets (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, name TEXT, breed TEXT, sex TEXT, neutered TEXT, dob TEXT, microchip TEXT, color TEXT, notes TEXT, created TEXT)`,
  `CREATE TABLE IF NOT EXISTS care (id INTEGER PRIMARY KEY AUTOINCREMENT, pet_id INTEGER NOT NULL, title TEXT, kind TEXT, due_date TEXT, done_date TEXT, clinic TEXT, notes TEXT)`,
  `CREATE TABLE IF NOT EXISTS weights (id INTEGER PRIMARY KEY AUTOINCREMENT, pet_id INTEGER NOT NULL, date TEXT, value REAL, unit TEXT, notes TEXT)`,
  `CREATE TABLE IF NOT EXISTS measures (id INTEGER PRIMARY KEY AUTOINCREMENT, pet_id INTEGER NOT NULL, date TEXT, neck REAL, chest REAL, length REAL, height REAL, unit TEXT, notes TEXT)`,
  `CREATE TABLE IF NOT EXISTS allergies (id INTEGER PRIMARY KEY AUTOINCREMENT, pet_id INTEGER NOT NULL, allergen TEXT, kind TEXT, reaction TEXT, severity TEXT, noted_on TEXT, notes TEXT)`,
  `CREATE TABLE IF NOT EXISTS labs (id INTEGER PRIMARY KEY AUTOINCREMENT, pet_id INTEGER NOT NULL, date TEXT, kind TEXT, clinic TEXT, notes TEXT, vals TEXT)`,
  `CREATE TABLE IF NOT EXISTS diet (id INTEGER PRIMARY KEY AUTOINCREMENT, pet_id INTEGER NOT NULL, types TEXT, product TEXT, amount TEXT, meals TEXT, start_date TEXT, end_date TEXT, notes TEXT)`,
  `CREATE TABLE IF NOT EXISTS meds (id INTEGER PRIMARY KEY AUTOINCREMENT, pet_id INTEGER NOT NULL, name TEXT, dose TEXT, frequency TEXT, reason TEXT, start_date TEXT, end_date TEXT, prescriber TEXT, notes TEXT)`,
  `CREATE TABLE IF NOT EXISTS history (id INTEGER PRIMARY KEY AUTOINCREMENT, pet_id INTEGER NOT NULL, kind TEXT, title TEXT, date TEXT, status TEXT, clinic TEXT, notes TEXT)`,
  `CREATE TABLE IF NOT EXISTS doses (id INTEGER PRIMARY KEY AUTOINCREMENT, pet_id INTEGER NOT NULL, med_id TEXT, date TEXT, slot TEXT, text TEXT)`,
  `CREATE TABLE IF NOT EXISTS routines (id INTEGER PRIMARY KEY AUTOINCREMENT, pet_id INTEGER NOT NULL, title TEXT, kind TEXT, time TEXT, amount TEXT, days TEXT, notes TEXT)`,
  `CREATE TABLE IF NOT EXISTS contacts (id INTEGER PRIMARY KEY AUTOINCREMENT, pet_id INTEGER NOT NULL, name TEXT, role TEXT, phone TEXT, email TEXT, address TEXT, hours TEXT, notes TEXT)`,
  `CREATE INDEX IF NOT EXISTS i_pets ON pets(user_id)`,
  `CREATE INDEX IF NOT EXISTS i_sess ON sessions(user_id)`,
];

// Which fields each collection accepts (anything else is ignored).
const COLS = {
  pets:      ["name","breed","sex","neutered","dob","microchip","color","notes","goal_low","goal_high","goal_unit","likes","dislikes","fears","habits"],
  routines:  ["title","kind","time","amount","days","notes"],
  contacts:  ["name","role","phone","email","address","hours","notes"],
  care:      ["title","kind","due_date","done_date","clinic","notes"],
  weights:   ["date","value","unit","notes"],
  measures:  ["date","neck","chest","length","height","unit","notes"],
  allergies: ["allergen","kind","reaction","severity","noted_on","notes"],
  labs:      ["date","kind","clinic","notes","vals"],
  diet:      ["types","product","amount","meals","start_date","end_date","notes"],
  meds:      ["name","dose","frequency","schedule","times","days","reason","start_date","end_date","prescriber","notes"],
  doses:     ["med_id","date","slot","text"],
  history:   ["kind","title","date","status","clinic","notes"],
};
const NUMERIC = new Set(["value","neck","chest","length","height"]);
const CHILD = ["care","weights","measures","allergies","labs","diet","meds","history","doses","routines","contacts"];
const ORDER = { care:"COALESCE(done_date,due_date) DESC", weights:"date ASC", measures:"date ASC", allergies:"id ASC", labs:"date ASC", diet:"COALESCE(start_date,'') DESC", meds:"COALESCE(start_date,'') DESC", history:"COALESCE(date,'') DESC", doses:"date ASC", routines:"COALESCE(time,'99') ASC", contacts:"id ASC" };
const SESSION_DAYS = 182; // stay signed in for about 6 months
const RESET_MINUTES = 60;
const enc = new TextEncoder();

let ready = false;
async function init(db) {
  if (ready) return;
  await db.batch(SCHEMA.map(s => db.prepare(s)));
  for (const c of ["goal_low", "goal_high", "goal_unit", "likes", "dislikes", "fears", "habits"]) { try { await db.prepare(`ALTER TABLE pets ADD COLUMN ${c} TEXT`).run(); } catch {} } // newer columns on older databases
  for (const c of ["schedule", "times", "days"]) { try { await db.prepare(`ALTER TABLE meds ADD COLUMN ${c} TEXT`).run(); } catch {} }
  ready = true;
}

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...headers } });
const err = (msg, status = 400) => json({ error: msg }, status);

const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const rand = n => b64(crypto.getRandomValues(new Uint8Array(n))).replace(/[+/=]/g, c => ({"+":"-","/":"_","=":""}[c]));
async function sha(s) { return b64(await crypto.subtle.digest("SHA-256", enc.encode(s))); }
async function hashPass(pw, salt) {
  const key = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: 100000 }, key, 256);
  return b64(bits);
}
function same(a, b) { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }

function cookie(req, name) {
  const m = (req.headers.get("cookie") || "").match(new RegExp("(?:^|;\\s*)" + name + "=([^;]+)"));
  return m ? m[1] : null;
}
function sessionCookie(token, url, maxAge) {
  const secure = url.protocol === "https:" ? "; Secure" : "";
  return `cj_s=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

async function currentUser(db, req) {
  const t = cookie(req, "cj_s");
  if (!t) return null;
  const row = await db.prepare("SELECT u.id, u.email FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires > ?")
    .bind(await sha(t), Date.now()).first();
  return row || null;
}

async function tooMany(db, key) {
  const since = Date.now() - 15 * 60 * 1000;
  await db.prepare("DELETE FROM attempts WHERE at < ?").bind(since).run();
  const r = await db.prepare("SELECT COUNT(*) n FROM attempts WHERE key = ? AND at >= ?").bind(key, since).first();
  return r.n >= 10;
}

function clean(coll, body) {
  const out = {};
  for (const k of COLS[coll]) {
    if (!(k in body)) continue;
    let v = body[k];
    if (k === "vals") {
      if (!Array.isArray(v)) v = [];
      v = JSON.stringify(v.slice(0, 200).map(x => ({
        a: String(x.a || "").slice(0, 80), v: x.v === "" || x.v == null || isNaN(+x.v) ? null : +x.v,
        t: String(x.t || "").slice(0, 120), u: String(x.u || "").slice(0, 30),
        lo: x.lo === "" || x.lo == null || isNaN(+x.lo) ? null : +x.lo, hi: x.hi === "" || x.hi == null || isNaN(+x.hi) ? null : +x.hi,
      })));
    } else if (NUMERIC.has(k)) {
      v = v === "" || v == null || isNaN(+v) ? null : +v;
    } else {
      v = v == null ? null : String(v).slice(0, 2000);
    }
    out[k] = v;
  }
  return out;
}
const parseRow = (coll, r) => (coll === "labs" ? { ...r, vals: JSON.parse(r.vals || "[]") } : r);

async function ownPet(db, uid, pid) {
  return db.prepare("SELECT * FROM pets WHERE id = ? AND user_id = ?").bind(pid, uid).first();
}

export async function onRequest({ request, env }) {
  const db = env.DB;
  if (!db) return err("The journal database isn't connected yet.", 503);
  await init(db);
  const url = new URL(request.url);
  const parts = url.pathname.replace(/^\/api\/?/, "").split("/").filter(Boolean);
  const method = request.method;

  // Basic cross-site protection: writes must come from our own page script.
  if (method !== "GET" && request.headers.get("x-requested-with") !== "cappuccino") return err("Bad request", 403);

  let body = {};
  if (method === "POST" || method === "PUT") {
    try { body = await request.json(); } catch { body = {}; }
  }

  // ── Accounts ──
  if (parts[0] === "auth") {
    const email = String(body.email || "").trim().toLowerCase();
    const pw = String(body.password || "");
    if (parts[1] === "signup" && method === "POST") {
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 200) return err("Please enter a valid email.");
      if (pw.length < 8) return err("Use at least 8 characters for your password.");
      const ip = request.headers.get("cf-connecting-ip") || "local";
      if (await tooMany(db, "signup:" + ip)) return err("Too many attempts. Try again in a few minutes.", 429);
      await db.prepare("INSERT INTO attempts (key, at) VALUES (?, ?)").bind("signup:" + ip, Date.now()).run();
      if (await db.prepare("SELECT id FROM users WHERE email = ?").bind(email).first()) return err("An account with this email already exists. Try signing in.");
      const salt = rand(16);
      const r = await db.prepare("INSERT INTO users (email, pass, salt, created) VALUES (?, ?, ?, ?)").bind(email, await hashPass(pw, salt), salt, new Date().toISOString()).run();
      return startSession(db, r.meta.last_row_id, email, url);
    }
    if (parts[1] === "login" && method === "POST") {
      if (await tooMany(db, "login:" + email)) return err("Too many attempts. Try again in 15 minutes.", 429);
      const u = await db.prepare("SELECT * FROM users WHERE email = ?").bind(email).first();
      if (!u || !same(await hashPass(pw, u.salt), u.pass)) {
        await db.prepare("INSERT INTO attempts (key, at) VALUES (?, ?)").bind("login:" + email, Date.now()).run();
        return err("That email and password don't match.", 401);
      }
      return startSession(db, u.id, u.email, url);
    }
    if (parts[1] === "forgot" && method === "POST") {
      // Always answer the same way so the form can't be used to check who has an account.
      const ip = request.headers.get("cf-connecting-ip") || "local";
      const ok = json({ ok: true });
      if (!env.RESEND_API_KEY && env.RESET_LINK_IN_RESPONSE !== "1") return err("Password reset email isn't set up yet. Please contact hello@cappuccino.pet.", 503);
      if (await tooMany(db, "forgot:" + email) || await tooMany(db, "forgotip:" + ip)) return ok;
      await db.batch([db.prepare("INSERT INTO attempts (key, at) VALUES (?, ?)").bind("forgot:" + email, Date.now()), db.prepare("INSERT INTO attempts (key, at) VALUES (?, ?)").bind("forgotip:" + ip, Date.now())]);
      const u = await db.prepare("SELECT id, email FROM users WHERE email = ?").bind(email).first();
      if (!u) return ok;
      const token = rand(32);
      await db.prepare("DELETE FROM resets WHERE user_id = ? OR expires < ?").bind(u.id, Date.now()).run();
      await db.prepare("INSERT INTO resets (token, user_id, expires) VALUES (?, ?, ?)").bind(await sha(token), u.id, Date.now() + RESET_MINUTES * 60000).run();
      const link = `${url.origin}/journal.html#reset=${token}`;
      if (env.RESET_LINK_IN_RESPONSE === "1") return json({ ok: true, link }); // local testing only; never set this in production
      const sent = await sendResetEmail(env, u.email, link);
      if (!sent) return err("We couldn't send the email just now. Please try again in a few minutes.", 502);
      return ok;
    }
    if (parts[1] === "reset" && method === "POST") {
      const token = String(body.token || "");
      if (pw.length < 8) return err("Use at least 8 characters for your password.");
      const r = token && await db.prepare("SELECT r.user_id, u.email FROM resets r JOIN users u ON u.id = r.user_id WHERE r.token = ? AND r.expires > ?").bind(await sha(token), Date.now()).first();
      if (!r) return err("This reset link has expired or was already used. Request a new one.", 400);
      const salt = rand(16);
      await db.batch([
        db.prepare("UPDATE users SET pass = ?, salt = ? WHERE id = ?").bind(await hashPass(pw, salt), salt, r.user_id),
        db.prepare("DELETE FROM resets WHERE user_id = ?").bind(r.user_id),
        db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(r.user_id), // sign out everywhere else
      ]);
      return startSession(db, r.user_id, r.email, url);
    }
    if (parts[1] === "logout" && method === "POST") {
      const t = cookie(request, "cj_s");
      if (t) await db.prepare("DELETE FROM sessions WHERE token = ?").bind(await sha(t)).run();
      return json({ ok: true }, 200, { "set-cookie": sessionCookie("", url, 0) });
    }
    return err("Not found", 404);
  }

  const user = await currentUser(db, request);
  if (!user) return err("Please sign in.", 401);

  if (parts[0] === "me") {
    if (method === "GET") return json({ email: user.email });
    if (parts[1] === "password" && method === "POST") {
      const u = await db.prepare("SELECT * FROM users WHERE id = ?").bind(user.id).first();
      if (!same(await hashPass(String(body.current || ""), u.salt), u.pass)) return err("Your current password isn't right.", 400);
      const np = String(body.password || "");
      if (np.length < 8) return err("Use at least 8 characters for your new password.");
      const salt = rand(16);
      await db.batch([db.prepare("UPDATE users SET pass = ?, salt = ? WHERE id = ?").bind(await hashPass(np, salt), salt, user.id), db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(user.id)]);
      return startSession(db, user.id, user.email, url);
    }
    if (method === "DELETE") {
      // Delete the account and everything in it.
      const pets = (await db.prepare("SELECT id FROM pets WHERE user_id = ?").bind(user.id).all()).results.map(p => p.id);
      const stmts = [];
      for (const pid of pets) for (const c of CHILD) stmts.push(db.prepare(`DELETE FROM ${c} WHERE pet_id = ?`).bind(pid));
      stmts.push(db.prepare("DELETE FROM pets WHERE user_id = ?").bind(user.id));
      stmts.push(db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(user.id));
      stmts.push(db.prepare("DELETE FROM resets WHERE user_id = ?").bind(user.id));
      stmts.push(db.prepare("DELETE FROM users WHERE id = ?").bind(user.id));
      await db.batch(stmts);
      return json({ ok: true }, 200, { "set-cookie": sessionCookie("", url, 0) });
    }
  }

  if (parts[0] === "pets") {
    // /api/pets
    if (parts.length === 1) {
      if (method === "GET") {
        const r = await db.prepare("SELECT * FROM pets WHERE user_id = ? ORDER BY id").bind(user.id).all();
        return json(r.results);
      }
      if (method === "POST") {
        const n = await db.prepare("SELECT COUNT(*) n FROM pets WHERE user_id = ?").bind(user.id).first();
        if (n.n >= 20) return err("You can add up to 20 dogs.");
        const f = clean("pets", body);
        if (!f.name) return err("Please add your dog's name.");
        const keys = Object.keys(f);
        const r = await db.prepare(`INSERT INTO pets (user_id, created, ${keys.join(",")}) VALUES (?, ?, ${keys.map(() => "?").join(",")})`)
          .bind(user.id, new Date().toISOString(), ...keys.map(k => f[k])).run();
        return json(await ownPet(db, user.id, r.meta.last_row_id), 201);
      }
    }
    const pid = +parts[1];
    const pet = await ownPet(db, user.id, pid);
    if (!pet) return err("Not found", 404);

    // /api/pets/:id
    if (parts.length === 2) {
      if (method === "GET") {
        const out = { pet };
        const res = await db.batch(CHILD.map(c => db.prepare(`SELECT * FROM ${c} WHERE pet_id = ? ORDER BY ${ORDER[c]}`).bind(pid)));
        CHILD.forEach((c, i) => (out[c] = res[i].results.map(r => parseRow(c, r))));
        return json(out);
      }
      if (method === "PUT") {
        const f = clean("pets", body); const keys = Object.keys(f);
        if (keys.length) await db.prepare(`UPDATE pets SET ${keys.map(k => k + " = ?").join(",")} WHERE id = ? AND user_id = ?`).bind(...keys.map(k => f[k]), pid, user.id).run();
        return json(await ownPet(db, user.id, pid));
      }
      if (method === "DELETE") {
        await db.batch([...CHILD.map(c => db.prepare(`DELETE FROM ${c} WHERE pet_id = ?`).bind(pid)), db.prepare("DELETE FROM pets WHERE id = ? AND user_id = ?").bind(pid, user.id)]);
        return json({ ok: true });
      }
    }

    // /api/pets/:id/:collection[/:itemId]
    const coll = parts[2];
    if (!CHILD.includes(coll)) return err("Not found", 404);
    if (parts.length === 3 && method === "POST") {
      const f = clean(coll, body); const keys = Object.keys(f);
      if (!keys.length) return err("Nothing to save.");
      const n = await db.prepare(`SELECT COUNT(*) n FROM ${coll} WHERE pet_id = ?`).bind(pid).first();
      if (n.n >= 2000) return err("This list is full.");
      const r = await db.prepare(`INSERT INTO ${coll} (pet_id, ${keys.join(",")}) VALUES (?, ${keys.map(() => "?").join(",")})`).bind(pid, ...keys.map(k => f[k])).run();
      const row = await db.prepare(`SELECT * FROM ${coll} WHERE id = ?`).bind(r.meta.last_row_id).first();
      return json(parseRow(coll, row), 201);
    }
    if (parts.length === 4) {
      const iid = +parts[3];
      if (method === "PUT") {
        const f = clean(coll, body); const keys = Object.keys(f);
        if (keys.length) await db.prepare(`UPDATE ${coll} SET ${keys.map(k => k + " = ?").join(",")} WHERE id = ? AND pet_id = ?`).bind(...keys.map(k => f[k]), iid, pid).run();
        const row = await db.prepare(`SELECT * FROM ${coll} WHERE id = ? AND pet_id = ?`).bind(iid, pid).first();
        return row ? json(parseRow(coll, row)) : err("Not found", 404);
      }
      if (method === "DELETE") {
        await db.prepare(`DELETE FROM ${coll} WHERE id = ? AND pet_id = ?`).bind(iid, pid).run();
        return json({ ok: true });
      }
    }
  }
  return err("Not found", 404);
}

async function startSession(db, uid, email, url) {
  const token = rand(32);
  await db.prepare("DELETE FROM sessions WHERE expires < ?").bind(Date.now()).run();
  await db.prepare("INSERT INTO sessions (token, user_id, expires) VALUES (?, ?, ?)").bind(await sha(token), uid, Date.now() + SESSION_DAYS * 864e5).run();
  return json({ email }, 200, { "set-cookie": sessionCookie(token, url, SESSION_DAYS * 86400) });
}

// Password reset email via Resend (https://resend.com). Needs RESEND_API_KEY set on the Pages project,
// and the sending domain (cappuccino.pet) verified in Resend. RESET_FROM can override the sender.
async function sendResetEmail(env, to, link) {
  const from = env.RESET_FROM || "Cappuccino <hello@cappuccino.pet>";
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#332d2f;max-width:520px">
    <p style="font-size:22px;letter-spacing:.12em;margin:0 0 18px">CAPPUCCINO</p>
    <p>We got a request to reset the password for your Cappuccino Pet Journal account.</p>
    <p><a href="${link}" style="display:inline-block;background:#332d2f;color:#fff1db;padding:12px 22px;border-radius:3px;text-decoration:none;letter-spacing:.12em;font-size:13px">RESET PASSWORD</a></p>
    <p style="font-size:13px;color:#7a716b">This link works once and expires in ${RESET_MINUTES} minutes. If you didn't ask for this, you can ignore this email; your password won't change.</p></div>`;
  const text = `Reset your Cappuccino Pet Journal password:\n${link}\n\nThis link works once and expires in ${RESET_MINUTES} minutes. If you didn't ask for this, ignore this email.`;
  try {
    const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { "authorization": "Bearer " + env.RESEND_API_KEY, "content-type": "application/json" },
      body: JSON.stringify({ from, to: [to], subject: "Reset your Cappuccino password", html, text }) });
    return r.ok;
  } catch { return false; }
}
