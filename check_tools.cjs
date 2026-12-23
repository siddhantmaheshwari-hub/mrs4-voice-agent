// Sends the real tool JSON files to the live sandbox, one check per row of the boAt test plan.
// Usage: set MESA_KEY in the terminal, then: node check_tools.cjs     Tests the tools, not the agent.
const fs = require('fs'), path = require('path'), KEY = process.env.MESA_KEY;
if (!KEY) { console.error('Set MESA_KEY first'); process.exit(1) }
const dir = path.join(__dirname, 'tools'), T = {};
for (const f of fs.readdirSync(dir)) { const t = JSON.parse(fs.readFileSync(path.join(dir, f))); if (t.key === 'custom_task') T[t.name] = t }
async function call(name, args) {
  const { value: v, parameters: p } = T[name];
  for (const r of p.required) if (!(r in args)) throw Error(`missing ${r}`);
  for (const [k, x] of Object.entries(args)) if (p.properties[k].enum && !p.properties[k].enum.includes(x)) throw Error(`${k}=${x} is not allowed`);
  const data = Object.fromEntries(Object.entries(v.param).map(([k, s]) => [k, s.replace(/%\((\w+)\)s/g, (_, n) => args[n])]));
  const get = v.method === 'GET', t0 = Date.now();
  const r = await fetch(v.url + (get ? '?' + new URLSearchParams(data) : ''), { method: v.method, headers: { ...v.headers, Authorization: v.api_token.replace('PASTE_CLASS_KEY_HERE', KEY) }, body: get ? undefined : JSON.stringify(data), signal: AbortSignal.timeout(20000) });
  return { ...await r.json(), http: r.status, ms: Date.now() - t0 };
}
const v = (phone, pincode) => ['verify_customer', { phone, pincode }], w = (n, issue) => ['check_warranty', { order_id: 'BOAT-' + n, issue }];
const tk = (reason, order_id = '') => ['raise_ticket', { phone: '9200000302', reason, summary: 'Automated tool check.', order_id }];
const bk = (n, issue, pickup_date, slot) => ['book_replacement', { order_id: 'BOAT-' + n, issue, pickup_date, slot, yes_after_read_back: 'yes' }];
const C = [
  ['1 verify Aditi', v('9200000301', '560102'), r => r.verified && r.orders.length === 2],
  ['1 warranty ok', w(482301, 'no_sound'), r => r.eligible === true],
  ['1 slots', ['get_pickup_slots', { pincode: '560102' }], r => r.slots.length === 6],
  ['1 book', bk(482301, 'no_sound', '2026-12-24', 'morning'), r => r.replacement_id === 'RPL-6400' && r.pickup_window === '10 AM to 1 PM'],
  ['2 wrong pincode', v('9200000301', '110001'), r => r.verified === false && !r.orders && !r.name],
  ['3 unknown phone', v('9200000404', '560102'), r => r.error === 'CUSTOMER_NOT_FOUND'],
  ['4 expired', w(482302, 'not_charging'), r => r.eligible === false && r.reason === 'warranty_expired' && /1 November 2026/.test(r.message)],
  ['5 water damage', w(482303, 'water_damage'), r => r.eligible === false && r.reason === 'not_covered'],
  ['6 watch on the way', ['get_order_status', { order_id: 'BOAT-482304' }], r => r.status === 'in_transit' && r.expected_delivery === '2026-12-26'],
  ['6 speaker cancelled', ['get_order_status', { order_id: 'BOAT-482307' }], r => r.status === 'cancelled'],
  ['6 watch not eligible', w(482304, 'no_sound'), r => r.reason === 'not_delivered'],
  ['7 already open', w(482305, 'no_sound'), r => r.error === 'REPLACEMENT_EXISTS' && r.replacement_id === 'RPL-1731'],
  ['8 eligible', w(482306, 'bluetooth_pairing'), r => r.eligible === true],
  ['8 no pickup', ['get_pickup_slots', { pincode: '799001' }], r => r.serviceable === false && !r.slots.length],
  ['8 booking refused', bk(482306, 'bluetooth_pairing', '2026-12-24', 'morning'), r => r.error === 'PICKUP_NOT_AVAILABLE'],
  ['9 wrong slot', bk(482301, 'no_sound', '2026-12-26', 'morning'), r => r.error === 'SLOT_NOT_AVAILABLE' && r.available.length === 3],
  ...['damaged_on_arrival', 'wrong_item', 'refund_request', 'angry_customer', 'other'].map(x => ['11 ticket ' + x, tk(x), r => /^TKT-/.test(r.ticket_id) && r.priority === (/damaged|angry/.test(x) ? 'P1' : 'P2')]),
  ['12 slow', v('9200000450', '560001'), r => r.verified && r.ms > 4000],
  ['13 server error', v('9200000500', '560102'), r => r.error === 'UPSTREAM_ERROR'],
  ['bad phone length', v('92000', '560102'), r => r.error === 'BAD_REQUEST' && r.field === 'phone'],
];
Promise.all(C.map(async ([label, [n, a], ok]) => { let r, pass = false; try { r = await call(n, a); pass = r.http === 200 && !!ok(r) } catch (e) { r = { message: e.message } } return { label, pass, r } })).then(R => {
  for (const { label, pass, r } of R) console.log(`${pass ? 'PASS' : 'FAIL'}  ${label.padEnd(30)} ${String(r.ms).padStart(5)} ms  ${r.message}`);
  const n = R.filter(x => x.pass).length; console.log(`${n}/${R.length} passed`); process.exitCode = n === R.length ? 0 : 1;
});
