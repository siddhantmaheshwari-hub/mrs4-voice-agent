// Reads the finished calls of this agent from Bolna: transcript, tools used and the delay of each reply.
// It only reads and starts no calls. It writes the report to call_report.txt beside this repo, never inside it. Run: node call_report.cjs
const fs = require('fs'), path = require('path');
const API = process.env.BOLNA_API || 'https://api.bolna.ai', ID = fs.readFileSync(path.join(__dirname, 'agent_id.txt'), 'utf8').trim();
const ask = q => new Promise(ok => {
  const i = process.stdin; let s = ''; process.stdout.write(q); i.setRawMode(true); i.resume(); i.setEncoding('utf8');
  const on = d => { for (const c of d) {
    if (c === '\u0003') process.exit(1);
    if (c === '\r' || c === '\n') { i.off('data', on); i.setRawMode(false); i.pause(); process.stdout.write('\n'); return ok(s.trim()) }
    if (c === '\u007f' || c === '\b') { if (s) { s = s.slice(0, -1); process.stdout.write('\b \b') } } else if (c >= ' ') { s += c; process.stdout.write('*') }
  } }; i.on('data', on);
});
const mid = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 };
// One reply = caller stops -> transcript final -> LLM starts -> voice starts -> agent is heard.
const PARTS = ['asr_end_to_user_end_ms', 'llm_start_to_asr_end_ms', 'tts_start_to_llm_start_ms', 'agent_speech_to_tts_start_ms'];
const out = [], say = x => { out.push(x); console.log(x) };
(async () => {
  const key = process.env.BOLNA_KEY || await ask('Bolna API key: ');
  const get = async p => { const r = await fetch(API + p, { headers: { Authorization: 'Bearer ' + key }, signal: AbortSignal.timeout(20000) }); if (!r.ok) throw Error(r.status === 401 ? 'Bolna refused the API key.' : `Bolna answered ${r.status} for ${p.split('?')[0]}`); return r.json() };
  const list = await get(`/v2/agent/${ID}/executions?page_number=1&page_size=20`), calls = (list.data || list).filter(c => c.id);
  const full = await Promise.all(calls.map(c => get(`/executions/${c.id}/debug?include=execution,progression,logs`).catch(e => ({ error: e.message }))));
  let last = [];
  const all = [], order = calls.map((c, i) => i).sort((a, b) => String(calls[a].created_at).localeCompare(String(calls[b].created_at)));
  for (const i of order) {
    const c = calls[i], p = full[i].progression;
    say(`\n=== ${c.created_at} | ${c.status} | ${c.conversation_duration ?? '?'} s | ${c.id}`);
    if (!p) { say('No turn data: ' + (full[i].error || JSON.stringify(full[i].unavailable))); continue }
    for (const t of p.transcript || []) say(t.kind === 'message' ? `${t.role}: ${t.text}` : t.kind === 'function_call' ? `   [tool ${t.tool_name} ${t.status ?? ''} ${t.response_status_code ?? ''} ${t.tool_latency_ms ?? '?'} ms]` : `   [${t.label}]`);
    const why = [...new Set(JSON.stringify((full[i].logs || []).filter(l => /raise_ticket/.test(l.tool_name || ''))).match(/damaged_on_arrival|wrong_item|refund_request|angry_customer|reason\W+other/g) || [])];
    if (why.length) say('Ticket reasons found in the tool log: ' + why.join(', '));
    const got = (p.turns || []).filter(t => PARTS.every(k => typeof t[k] === 'number')), ms = got.map(t => Math.round(PARTS.reduce((s, k) => s + t[k], 0)));
    all.push(...ms); last = ms;
    say(`Delay of each reply (ms): ${ms.join(', ') || 'none complete'}   [${got.length} of ${(p.turns || []).length} turns complete]`);
    if (got.length) say('Middle of each part (ms): ' + PARTS.map(k => `${k.replace('_ms', '')} ${Math.round(mid(got.map(t => t[k])))}`).join(', '));
  }
  say(all.length ? `\nALL CALLS: ${all.length} replies, median ${Math.round(mid(all))} ms, worst ${Math.max(...all)} ms` + (last.length ? `\nLAST CALL: ${last.length} replies, median ${Math.round(mid(last))} ms, worst ${Math.max(...last)} ms` : '') : '\nNo delay numbers found.');
  fs.writeFileSync(path.join(__dirname, '..', 'call_report.txt'), out.join('\n') + '\n');
})().catch(e => { console.error('Stopped: ' + e.message); process.exitCode = 1 });
