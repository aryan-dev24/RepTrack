/**
 * Plateline – Node.js server
 * Run: npm start
 * Env vars (create a .env file or export them):
 *   PORT            = 3000  (default)
 *   WA_TOKEN        = <Meta WhatsApp Cloud API token>
 *   WA_PHONE_ID     = <WhatsApp phone number ID>
 *   WA_TEMPLATE     = plateline_report  (approved template name)
 *   APP_KEY         = (optional) secret key – send as x-app-key header to protect the API
 *
 * Without WA_TOKEN all messages go to data/outbox.json (dry run).
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

// Load .env if present
try {
  const env = fs.readFileSync(path.join(__dirname, '.env'), 'utf8');
  env.split('\n').forEach(line => {
    const [k, ...v] = line.split('=');
    if (k && k.trim() && !k.trim().startsWith('#')) process.env[k.trim()] = v.join('=').trim();
  });
} catch (_) {}

const GL = require('./public/lib.js');
const PORT = Number(process.env.PORT) || 3000;
const DATA_FILE = path.join(__dirname, 'data', 'db.json');
const OUTBOX    = path.join(__dirname, 'data', 'outbox.json');

// ── persistence ─────────────────────────────────────────────────────────
function readDB() {
  try { return GL.normalize(JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'))); }
  catch (_) { return GL.normalize(null); }
}
function writeDB(state) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(state, null, 2));
}

// ── WhatsApp ─────────────────────────────────────────────────────────────
function appendOutbox(entry) {
  let box = [];
  try { box = JSON.parse(fs.readFileSync(OUTBOX, 'utf8')); } catch (_) {}
  box.push(entry);
  fs.writeFileSync(OUTBOX, JSON.stringify(box, null, 2));
}

async function sendWA(to, text, state) {
  const token = process.env.WA_TOKEN;
  const phoneId = process.env.WA_PHONE_ID;
  const num = GL.waNumber(to, state.settings.cc);

  if (!token || !phoneId) {
    console.log('[wa dry-run]', num, text.slice(0, 60));
    appendOutbox({ ts: new Date().toISOString(), to: num, text });
    return;
  }

  // Meta WhatsApp Cloud API – text message
  const body = JSON.stringify({
    messaging_product: 'whatsapp', to: num, type: 'text',
    text: { body: text },
  });
  const url = `https://graph.facebook.com/v19.0/${phoneId}/messages`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
    body,
  });
  if (!res.ok) {
    const err = await res.text();
    console.error('[wa error]', err);
    appendOutbox({ ts: new Date().toISOString(), to: num, text, error: err });
  }
}

// ── scheduled jobs ───────────────────────────────────────────────────────
let lastReport  = '';   // YYYY-MM-DD
let lastRemind  = '';
let lastBirthday = '';

async function runScheduler() {
  const state = readDB();
  const tz = state.settings.tz || 'Asia/Kolkata';
  const today = GL.todayIn(tz);
  const hm = GL.hmIn(tz);
  const warn = Number(state.settings.reminderDays) || 3;

  // 11 PM daily report
  const reportTime = state.settings.reportTime || '23:00';
  if (hm >= reportTime && lastReport !== today && state.settings.ownerPhone) {
    lastReport = today;
    const { text } = GL.buildReport(state, today);
    console.log('[scheduler] sending daily report');
    await sendWA(state.settings.ownerPhone, text, state);
  }

  // 9 AM member reminders
  const reminderTime = state.settings.reminderTime || '09:00';
  if (hm >= reminderTime && lastRemind !== today) {
    lastRemind = today;
    const rows = GL.rowsOf(state, today);
    for (const r of rows) {
      if ((r.st === 'expiring' || r.st === 'expired') && r.m.phone) {
        console.log('[scheduler] reminder ->', r.m.name);
        await sendWA(r.m.phone, GL.reminderText(r.m, state.settings, r.left), state);
      }
    }
  }

  // 8 AM birthday wishes
  const bdTime = state.settings.birthdayTime || '08:00';
  if (hm >= bdTime && lastBirthday !== today) {
    lastBirthday = today;
    for (const m of state.members) {
      if (GL.isBirthday(m.dob, today) && m.phone) {
        console.log('[scheduler] birthday ->', m.name);
        await sendWA(m.phone, GL.birthdayText(m, state.settings), state);
      }
    }
  }
}

// Run every 60 seconds
setInterval(runScheduler, 60000);
runScheduler();

// ── HTTP server ──────────────────────────────────────────────────────────
function json(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
  res.end(body);
}

function checkAuth(req) {
  const key = process.env.APP_KEY;
  if (!key) return true;
  return req.headers['x-app-key'] === key;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', c => data += c);
    req.on('end', () => { try { resolve(JSON.parse(data || '{}')); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}

function servStatic(res, filePath) {
  try {
    const ext = path.extname(filePath);
    const mime = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json' }[ext] || 'application/octet-stream';
    const data = fs.readFileSync(filePath);
    res.writeHead(200, { 'Content-Type': mime });
    res.end(data);
  } catch (_) {
    res.writeHead(404); res.end('Not found');
  }
}

async function handleExport(res) {
  try {
    const ExcelJS = require('exceljs');
    const state = readDB();
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Plateline';

    // Members sheet
    const ws = wb.addWorksheet('Members');
    ws.columns = [
      { header: 'ID', key: 'id' }, { header: 'Name', key: 'name' }, { header: 'Phone', key: 'phone' },
      { header: 'DOB', key: 'dob' }, { header: 'Plan', key: 'plan' }, { header: 'Joined', key: 'joinDate' },
      { header: 'Expiry', key: 'expiry' }, { header: 'Fee', key: 'fee' }, { header: 'Status', key: 'status' },
      { header: 'Trainer', key: 'trainer' },
    ];
    const today = GL.todayIn(state.settings.tz || 'Asia/Kolkata');
    state.members.forEach(m => ws.addRow({
      ...m, status: GL.statusOf(m, today, state.settings.reminderDays || 3),
      plan: GL.PLANS.find(p => p.id === m.plan)?.label || m.plan,
    }));

    // Payments sheet
    const wp = wb.addWorksheet('Payments');
    wp.columns = [
      { header: 'No', key: 'no' }, { header: 'Member', key: 'member' }, { header: 'Date', key: 'date' },
      { header: 'Amount', key: 'amount' }, { header: 'Mode', key: 'mode' }, { header: 'Note', key: 'note' },
    ];
    state.payments.forEach(p => {
      const m = state.members.find(x => x.id === p.memberId);
      wp.addRow({ ...p, member: m ? m.name : '' });
    });

    // Attendance sheet
    const wa = wb.addWorksheet('Attendance');
    wa.columns = [
      { header: 'Member', key: 'member' }, { header: 'Date', key: 'date' },
      { header: 'In', key: 'in' }, { header: 'Out', key: 'out' },
    ];
    state.attendance.forEach(a => {
      const m = state.members.find(x => x.id === a.memberId);
      wa.addRow({ ...a, member: m ? m.name : '' });
    });

    res.writeHead(200, {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="plateline-${today}.xlsx"`,
    });
    await wb.xlsx.write(res);
    res.end();
  } catch (err) {
    res.writeHead(500); res.end(err.message);
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = url.pathname;

  // CORS preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE', 'Access-Control-Allow-Headers': 'Content-Type,x-app-key' });
    return res.end();
  }

  // Static files
  if (req.method === 'GET' && !pathname.startsWith('/api/')) {
    const fp = pathname === '/' ? 'index.html' : pathname.slice(1);
    return servStatic(res, path.join(__dirname, 'public', fp));
  }

  // Export
  if (req.method === 'GET' && pathname === '/api/export.xlsx') {
    return handleExport(res);
  }

  // State API
  if (pathname === '/api/state') {
    if (!checkAuth(req)) return json(res, 401, { error: 'Unauthorized' });
    if (req.method === 'GET') return json(res, 200, readDB());
    if (req.method === 'POST') {
      try {
        const body = await readBody(req);
        writeDB(GL.normalize(body));
        return json(res, 200, { ok: true });
      } catch (e) { return json(res, 400, { error: e.message }); }
    }
  }

  // Trigger report manually
  if (req.method === 'POST' && pathname === '/api/report') {
    if (!checkAuth(req)) return json(res, 401, { error: 'Unauthorized' });
    const state = readDB();
    const { text } = GL.buildReport(state, GL.todayIn(state.settings.tz || 'Asia/Kolkata'));
    if (state.settings.ownerPhone) await sendWA(state.settings.ownerPhone, text, state);
    return json(res, 200, { ok: true, text });
  }

  res.writeHead(404); res.end('Not found');
});

server.listen(PORT, () => console.log(`Plateline running at http://localhost:${PORT}`));
