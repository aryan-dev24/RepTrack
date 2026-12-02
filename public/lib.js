/* Reptrack shared logic. ES module + legacy UMD compat. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GL = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  // Membership lengths. Prices are NOT defined here; the owner sets them in Setup.
  const PLANS = [
    { id: 'trial', label: 'Trial pass (7 days)', days: 7 },
    { id: '1m', label: '1 month', months: 1 },
    { id: '3m', label: '3 months', months: 3 },
    { id: '6m', label: '6 months', months: 6 },
    { id: '12m', label: '1 year', months: 12 },
  ];

  const pad = (n) => String(n).padStart(2, '0');
  const parse = (s) => {
    const [y, m, d] = s.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d));
  };
  const fmt = (dt) => `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
  const addDays = (s, n) => { const d = parse(s); d.setUTCDate(d.getUTCDate() + n); return fmt(d); };
  const addMonths = (s, n) => {
    const d = parse(s); const day = d.getUTCDate();
    d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n);
    const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    d.setUTCDate(Math.min(day, last));
    return fmt(d);
  };
  const diffDays = (a, b) => Math.round((parse(a) - parse(b)) / 86400000);
  const planOf = (id) => PLANS.find((p) => p.id === id) || PLANS[1];
  // Last valid day of a membership that starts on `start`.
  const planEnd = (id, start) => {
    const p = planOf(id);
    return p.days ? addDays(start, p.days - 1) : addDays(addMonths(start, p.months), -1);
  };

  const todayIn = (tz, now) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now || new Date());
  const hmIn = (tz, now) => {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(now || new Date());
    const h = parts.find((p) => p.type === 'hour').value;
    const m = parts.find((p) => p.type === 'minute').value;
    return `${h}:${m}`;
  };
  const hourIn = (iso, tz) => Number(hmIn(tz, new Date(iso)).slice(0, 2));

  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const fmtDate = (s) => { if (!s) return '-'; const [y, m, d] = s.split('-').map(Number); return `${d} ${MON[m - 1]} ${y}`; };
  const money = (n) => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');
  const first = (name) => String(name || '').trim().split(/\s+/)[0] || 'there';

  const emptyState = () => ({
    settings: {
      gymName: '', ownerPhone: '', cc: '91', tz: 'Asia/Kolkata', upiId: '', payLink: '',
      reminderDays: 3, reportTime: '23:00', reminderTime: '09:00', birthdayTime: '08:00',
      prices: { trial: '', '1m': '', '3m': '', '6m': '', '12m': '' }, trainers: '',
    },
    members: [], payments: [], attendance: [], expenses: [], gear: [], seq: 1,
  });
  const normalize = (s) => {
    const e = emptyState();
    if (!s || typeof s !== 'object') return e;
    const out = Object.assign(e, s);
    out.settings = Object.assign(emptyState().settings, s.settings || {});
    out.settings.prices = Object.assign(emptyState().settings.prices, (s.settings || {}).prices || {});
    ['members', 'payments', 'attendance', 'expenses', 'gear'].forEach((k) => { if (!Array.isArray(out[k])) out[k] = []; });
    return out;
  };

  const waNumber = (phone, cc) => {
    const d = String(phone || '').replace(/\D/g, '');
    if (d.length === 10) return String(cc || '91') + d;
    return d;
  };

  const statusOf = (m, today, warn) => {
    if (m.frozenOn) return 'frozen';
    const left = diffDays(m.expiry, today);
    if (left < 0) return 'expired';
    if (left <= (warn == null ? 3 : warn)) return 'expiring';
    return 'active';
  };
  const paidOf = (m, payments) => payments.filter((p) => p.memberId === m.id).reduce((s, p) => s + Number(p.amount || 0), 0);
  const pendingOf = (m, payments) => Math.max(0, Number(m.fee || 0) - paidOf(m, payments));
  const isBirthday = (dob, today) => !!dob && dob.slice(5) === today.slice(5);

  const rowsOf = (state, today) => {
    const warn = Number(state.settings.reminderDays);
    return state.members.map((m) => ({
      m, st: statusOf(m, today, warn), left: diffDays(m.expiry, today), pending: pendingOf(m, state.payments),
    }));
  };

  const payText = (s) => {
    const bits = [];
    if (s.upiId) bits.push('UPI: ' + s.upiId);
    if (s.payLink) bits.push('Pay link: ' + s.payLink);
    return bits.length ? ' ' + bits.join(' | ') : '';
  };
  const gymOf = (s) => s.gymName || 'the gym';

  const reminderText = (m, s, left) => {
    const g = gymOf(s);
    if (left < 0) return `Hi ${first(m.name)}, your membership at ${g} ended on ${fmtDate(m.expiry)}. Renew any time and pick up where you left off.${payText(s)}`;
    if (left === 0) return `Hi ${first(m.name)}, your membership at ${g} ends today. Renew now to keep your streak going.${payText(s)}`;
    if (left === 1) return `Hi ${first(m.name)}, your membership at ${g} ends tomorrow (${fmtDate(m.expiry)}). Renew at the desk to avoid a break.${payText(s)}`;
    return `Hi ${first(m.name)}, your membership at ${g} ends on ${fmtDate(m.expiry)} (${left} days left). Renew at the desk to keep training without a break.${payText(s)}`;
  };
  const welcomeText = (m, s) =>
    `Welcome to ${gymOf(s)}, ${first(m.name)}! Your ${planOf(m.plan).label} membership is active until ${fmtDate(m.expiry)}. See you on the floor.`;
  const birthdayText = (m, s) => `Happy birthday, ${first(m.name)}! Everyone at ${gymOf(s)} wishes you a strong and healthy year ahead.`;
  const receiptText = (p, m, s, balance) => {
    const plan = planOf(m.plan);
    const payLabel = balance > 0 ? 'Part payment' : 'Full payment';
    return `Receipt #${p.no} from ${gymOf(s)}\n${payLabel}: ${money(p.amount)} from ${m.name} on ${fmtDate(p.date)} by ${p.mode}.\n` +
      `Plan: ${plan.label} · Valid till ${fmtDate(m.expiry)}\n` +
      (balance > 0 ? `Balance due: ${money(balance)}\n` : `Fully paid ✅\n`) +
      `Thank you!`;
  };

  const buildReport = (state, today) => {
    const s = state.settings;
    const rows = rowsOf(state, today);
    const active = rows.filter((r) => r.st === 'active' || r.st === 'expiring');
    const expiring = rows.filter((r) => r.st === 'expiring').sort((a, b) => a.left - b.left);
    const expired = rows.filter((r) => r.st === 'expired');
    const frozen = rows.filter((r) => r.st === 'frozen');
    const pending = rows.filter((r) => r.pending > 0).sort((a, b) => b.pending - a.pending);
    const pendingTotal = pending.reduce((x, r) => x + r.pending, 0);
    const visits = state.attendance.filter((a) => a.date === today).length;
    const collected = state.payments.filter((p) => p.date === today).reduce((x, p) => x + Number(p.amount || 0), 0);
    const cap = (arr, fn, n) => arr.slice(0, n).map(fn).join('\n') + (arr.length > n ? `\n+${arr.length - n} more` : '');
    const lines = [];
    lines.push(`${s.gymName || 'Gym'} - daily report, ${fmtDate(today)}`);
    lines.push('');
    lines.push(`ACTIVE MEMBERS: ${active.length}`);
    if (active.length) lines.push(cap(active, (r) => `- ${r.m.name} (till ${fmtDate(r.m.expiry)})`, 60));
    lines.push('');
    lines.push(`EXPIRING WITHIN ${s.reminderDays} DAYS: ${expiring.length}`);
    if (expiring.length) lines.push(cap(expiring, (r) => `- ${r.m.name} - ${r.left === 0 ? 'today' : r.left === 1 ? 'tomorrow' : fmtDate(r.m.expiry)}${r.m.phone ? ' - ' + r.m.phone : ''}`, 40));
    lines.push('');
    lines.push(`EXPIRED: ${expired.length}`);
    if (expired.length) lines.push(cap(expired, (r) => `- ${r.m.name} (ended ${fmtDate(r.m.expiry)})`, 15));
    lines.push('');
    lines.push(`PENDING PAYMENTS: ${money(pendingTotal)} from ${pending.length} member${pending.length === 1 ? '' : 's'}`);
    if (pending.length) lines.push(cap(pending, (r) => `- ${r.m.name}: ${money(r.pending)}`, 20));
    lines.push('');
    lines.push(`TODAY: ${visits} check-in${visits === 1 ? '' : 's'}, ${money(collected)} collected`);
    if (frozen.length) lines.push(`Paused memberships: ${frozen.length}`);
    return {
      text: lines.join('\n'),
      counts: { active: active.length, expiring: expiring.length, expired: expired.length, frozen: frozen.length, pending: pending.length, pendingTotal, visits, collected },
    };
  };

  return {
    PLANS, planOf, planEnd, addDays, addMonths, diffDays, todayIn, hmIn, hourIn, fmtDate, money, first,
    emptyState, normalize, waNumber, statusOf, paidOf, pendingOf, isBirthday, rowsOf,
    reminderText, welcomeText, birthdayText, receiptText, buildReport,
  };
});

// ES module export (for Vite / main.js import)
export default window.GL;
