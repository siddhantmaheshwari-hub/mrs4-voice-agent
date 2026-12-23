// Creates the Bolna agent from the files in this folder, or updates it if agent_id.txt exists.
//   node deploy.cjs          asks for the keys (hidden) and never saves them
//   node deploy.cjs --dry    checks the request without keys and without sending it
// It does not start any chat or call.
const fs = require('fs'), path = require('path'), at = f => path.join(__dirname, f), rd = f => fs.readFileSync(at(f), 'utf8').trim();
const DRY = process.argv.includes('--dry'), FLUX = process.argv.includes('--flux'), API = 'https://api.bolna.ai', PRACTICE = '2d95f752-d695-4425-88fd-1547562365dc';
const clone = x => JSON.parse(JSON.stringify(x));
function ask(q, hidden) {
  return new Promise(ok => {
    const i = process.stdin; let s = ''; process.stdout.write(q); i.setRawMode(true); i.resume(); i.setEncoding('utf8');
    const on = d => { for (const c of d) {
      if (c === '\u0003') process.exit(1);
      if (c === '\r' || c === '\n') { i.off('data', on); i.setRawMode(false); i.pause(); process.stdout.write('\n'); return ok(s.trim()) }
      if (c === '\u007f' || c === '\b') { if (s) { s = s.slice(0, -1); process.stdout.write('\b \b') } } else if (c >= ' ') { s += c; process.stdout.write(hidden ? '*' : c) }
    } }; i.on('data', on);
  });
}
function build({ mesa, number, voice, fallbacks }) {
  const tools = [], tools_params = {};
  for (const f of fs.readdirSync(at('tools')).sort()) {
    const { value, ...t } = JSON.parse(rd('tools/' + f));
    if (t.key === 'transfer_call' && !number) continue;
    const v = clone(value);
    if (v.api_token) v.api_token = v.api_token.replace('PASTE_CLASS_KEY_HERE', mesa);
    if (v.param.call_transfer_number) v.param.call_transfer_number = number;
    tools.push(t); tools_params[t.name] = v;
  }
  const llm_config = { provider: 'openai', model: 'gpt-5.4-mini', temperature: 1, reasoning_effort: 'none', verbosity: 'low', max_tokens: 300 };
  const transcriber = { provider: 'deepgram', model: 'nova-3', language: 'en', stream: true, encoding: 'linear16', sampling_rate: 16000, endpointing: 300, keywords: 'boAt,Airdopes,Rockerz,Stone,Wave Call,neckband,pincode' };
  // --flux: Deepgram's model with turn detection inside. It should decide sooner that the caller has finished.
  if (FLUX) { transcriber.model = 'flux-general-en'; delete transcriber.endpointing; transcriber.eot_threshold = 0.7; transcriber.eot_timeout_ms = 1000 }
  if (fallbacks) { llm_config.fallbacks = [{ provider: 'azure', model: 'azure/gpt-5.4-mini' }]; transcriber.fallbacks = [{ provider: 'sarvam', model: 'saaras:v3' }] }
  return {
    agent_config: {
      agent_name: 'boAt Warranty Replacement', agent_welcome_message: rd('welcome_message.txt'), agent_type: 'other',
      tasks: [{
        task_type: 'conversation', toolchain: { execution: 'sequential', pipelines: [['transcriber', 'llm', 'synthesizer']] },
        tools_config: {
          llm_agent: { agent_type: 'simple_llm_agent', agent_flow_type: 'streaming', llm_config }, transcriber, synthesizer: voice,
          input: { provider: 'plivo', format: 'wav' }, output: { provider: 'plivo', format: 'wav' }, api_tools: { tools, tools_params }
        },
        task_config: { call_terminate: 420, incremental_delay: 500, hangup_after_silence: 20, number_of_words_for_interruption: 2, hangup_after_LLMCall: true, call_cancellation_prompt: rd('hangup_prompt.md') }
      }]
    },
    agent_prompts: { task_1: { system_prompt: rd('prompt.md') } }
  };
}
const DEFAULT = { provider: 'elevenlabs', provider_config: { voice: 'Angelica', voice_id: 'IkSv4tkouLJ6kYsQA7XD', model: 'eleven_v4_turbo', temperature: 0.5 }, stream: true, buffer_size: 250, audio_format: 'wav' };
(async () => {
  if (DRY) {
    const b = build({ mesa: 'DUMMY', number: '+910000000000', voice: DEFAULT, fallbacks: true }), a = b.agent_config.tasks[0].tools_config.api_tools;
    for (const t of a.tools) { const used = JSON.stringify(a.tools_params[t.name].param).match(/%\((\w+)\)s/g).map(x => x.slice(2, -2)); if (used.sort().join() !== Object.keys(t.parameters.properties).sort().join()) throw Error('Parameter mismatch in ' + t.name) }
    return console.log(`Dry run OK. ${a.tools.length} tools: ${a.tools.map(t => t.name).join(', ')}. Prompt ${b.agent_prompts.task_1.system_prompt.length} characters.`);
  }
  if (!process.stdin.isTTY) throw Error('Run this in a normal terminal, so it can ask for the keys.');
  const bolna = await ask('Bolna API key: ', true), mesa = await ask('Mesa class key (starts with mesa-): ', true);
  const number = (await ask('Transfer phone number, for example +919812345678 (Enter to skip): ')).replace(/[\s-]/g, '');
  if (!mesa.startsWith('mesa-')) throw Error('That is not the class key.');
  if (number && !/^\+[1-9]\d{7,14}$/.test(number)) throw Error('Write the number with + and the country code.');
  const req = async (m, p, body) => { const r = await fetch(API + p, { method: m, headers: { Authorization: 'Bearer ' + bolna, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(30000) }); return { status: r.status, body: await r.json().catch(() => ({})) } };
  // Keep the voice picked in the dashboard for this agent. For a new agent, reuse the one from my practice agent.
  const saved = fs.existsSync(at('agent_id.txt')) ? rd('agent_id.txt') : '';
  const old = await req('GET', '/v2/agent/' + (saved || PRACTICE));
  if (old.status === 401) throw Error('Bolna refused the API key.');
  if (saved && old.status !== 200) throw Error('Could not read the current agent (' + old.status + '). Nothing was changed.');
  // temperature 0.5 is the "natural" preset of Eleven v4 Turbo: 0 is creative, 1 is robust.
  const mine = ((old.body.agent_config || old.body).tasks || [])[0]?.tools_config?.synthesizer, voices = [];
  if (mine?.provider === 'elevenlabs') { const n = clone(mine); n.provider_config.model = 'eleven_v4_turbo'; n.provider_config.temperature = 0.5; voices.push(n, mine) } else if (mine) voices.push(mine);
  voices.push(DEFAULT);
  let id = saved, done;
  for (const voice of voices) { for (const fallbacks of [true, false]) {
    const r = await req(id ? 'PUT' : 'POST', '/v2/agent' + (id ? '/' + id : ''), build({ mesa, number, voice, fallbacks }));
    if (r.status < 300) { done = { voice, fallbacks }; id = id || r.body.agent_id; break }
    console.log(`Refused (${r.status}): ${JSON.stringify(r.body).replaceAll(mesa, '[key]').slice(0, 300)}`);
    if (r.status !== 400 && r.status !== 422) throw Error('Stopped. Check the Bolna dashboard before you run this again.');
  } if (done) break }
  if (!done) throw Error('Bolna refused every version. Nothing was created.');
  fs.writeFileSync(at('agent_id.txt'), id + '\n');
  const g = await req('GET', '/v2/agent/' + id), t = (g.body.agent_config || g.body).tasks?.[0] || {}, c = t.tools_config || {};
  console.log(`\nSaved. Agent ID: ${id}`);
  console.log(`Voice: ${done.voice.provider_config?.voice} (${done.voice.provider_config?.model}, stability ${c.synthesizer?.provider_config?.temperature}). Backup providers: ${done.fallbacks ? 'yes' : 'NO, Bolna refused them'}`);
  console.log(`Tools saved: ${(c.api_tools?.tools || []).map(x => x.name).join(', ')}`);
  console.log(`Model ${c.llm_agent?.llm_config?.model}, listening ${c.transcriber?.model}, endpointing ${c.transcriber?.endpointing}, silence ${t.task_config?.hangup_after_silence}, words to interrupt ${t.task_config?.number_of_words_for_interruption}, hangup prompt ${t.task_config?.call_cancellation_prompt ? 'saved' : 'NOT saved: paste hangup_prompt.md in the Agent tab'}`);
})().catch(e => { console.error('ERROR: ' + e.message); process.exitCode = 1 });
