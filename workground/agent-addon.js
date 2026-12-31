// Workground 2.0 on top of the old Workground page: the Builder chat plus this business's MCP server. The old Requests tab and Settings card are no longer shown.
// Text is always added as text, never as HTML: request details come from untrusted agents.
(() => {
  const el = (tag, props = {}, ...kids) => {
    const node = document.createElement(tag);
    Object.entries(props).forEach(([k, v]) => { if (k.startsWith('on') || k in node) node[k] = v; else node.setAttribute(k, v); });
    node.append(...kids.flat().filter(Boolean));
    return node;
  };
  const token = () => localStorage.getItem('wildroseDashboardToken') || '';
  const api = async (op, body = {}) => {
    const res = await fetch(`${window.ROSE_AGENT_SERVICE || ''}/agent-api/${op}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token()}` }, body: JSON.stringify({ ...body, ...(window.ROSE_SERVER_ID ? { server: window.ROSE_SERVER_ID } : {}) }) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    return data;
  };
  const words = text => String(text).replaceAll('_', ' ');
  const message = el('p', { className: 'ra-message', role: 'status' });
  const act = (work, after) => async () => {
    message.textContent = '';
    try { await work(); await after(); } catch (error) { message.textContent = error.message; alert(error.message); }
  };
  const button = (label, onclick, primary) => el('button', { type: 'button', className: primary ? 'ra-button ra-primary' : 'ra-button', onclick }, label);

  // ---- Requests tab ----
  const panel = el('section', { className: 'ra-panel', hidden: true, 'aria-label': 'Requests' });
  const tab = el('button', { type: 'button', className: 'section-tab ra-tab' }, 'Requests');
  function requestCard(r, after) {
    const amount = el('input', { type: 'number', placeholder: 'Amount ($)', 'aria-label': 'Amount in dollars', value: r.offer?.terms.amount ?? '' });
    const reply = el('input', { placeholder: 'Note or question', 'aria-label': 'Note or question' });
    const move = (action, extra = {}) => act(() => api('act', { id: r.id, action, version: r.version, ...extra }), after);
    const answer = (label, action, primary) => button(label, () => move(action, {
      terms: { ...(amount.value ? { amount: Number(amount.value) } : {}), ...(reply.value ? { note: reply.value } : {}) }, ...(reply.value ? { message: reply.value } : {}) })(), primary);
    const { contact, contact_consent, ...facts } = r.details;
    return el('article', { className: 'ra-card' },
      el('h3', {}, `${words(r.type)} · ${words(r.state)}${r.test ? ' · test' : ''}`),
      el('p', {}, [...Object.entries(facts).map(([k, v]) => `${words(k)}: ${v}`), `${contact?.name ?? ''} ${contact?.email ?? contact?.phone ?? ''}`].join(' · ')),
      r.offer && el('p', {}, `On offer: ${Object.entries(r.offer.terms).map(([k, v]) => `${k} ${v}`).join(', ') || 'as requested'}`),
      r.state === 'waiting_on_business' && el('div', { className: 'ra-row' }, amount, reply, answer('Approve', 'approve', true), answer('Counter', 'counter'), answer('Ask for info', 'ask_info')),
      isOpen(r) && el('div', { className: 'ra-row' }, button('Reject', move('reject')),
        r.test && r.state === 'approved' && button('Customer confirms', move('confirm', { asCustomer: true, offerId: r.offer.offerId })),
        r.test && r.state === 'countered' && button('Customer accepts', move('accept_counter', { asCustomer: true, offerId: r.offer.offerId }))));
  }
  const isOpen = r => !['confirmed', 'rejected', 'withdrawn', 'expired'].includes(r.state);
  async function drawRequests() {
    const { requests, business } = await api('state');
    panel.replaceChildren(el('div', { className: 'ra-inner' },
      el('div', { className: 'ra-row' }, el('h2', {}, 'Requests from customer agents'), button('Refresh', act(async () => {}, drawRequests))),
      !business.published && el('p', {}, 'Your agent is not published yet. Turn it on under Settings.'),
      message,
      ...(requests.length ? requests.map(r => requestCard(r, drawRequests)) : [el('p', {}, 'No requests yet.')])));
  }
  // While Requests is open it is the only tab marked; closing it gives the mark back.
  let under = null;
  const show = on => {
    if (on && panel.hidden) { under = document.querySelector('.section-tab.active:not(.ra-tab)'); under?.classList.remove('active'); }
    if (!on && !panel.hidden && !document.querySelector('.section-tab.active:not(.ra-tab)')) under?.classList.add('active');
    panel.hidden = !on;
    tab.classList.toggle('active', on);
    const header = document.querySelector('header.top');
    if (header) panel.style.setProperty('--ra-top', `${header.getBoundingClientRect().bottom}px`);
  };
  tab.onclick = event => { event.stopPropagation(); show(true); drawRequests().catch(error => { panel.textContent = error.message; }); };

  // ---- Agent card in Settings ----
  async function agentCard(card) {
    const { business } = await api('state');
    const p = business.policy;
    const box = (label, checked) => { const input = el('input', { type: 'checkbox', checked }); return [input, el('label', {}, input, ` ${label}`)]; };
    const number = (label, value) => { const input = el('input', { type: 'number', value: value ?? '' }); return [input, el('label', {}, label, input)]; };
    const [quote, quoteRow] = box('Accept quote requests', p.actions.quote_request.enabled);
    const [booking, bookingRow] = box('Accept booking requests', p.actions.booking_request.enabled);
    const [callback, callbackRow] = box('Accept callback requests', p.actions.callback_request.enabled);
    const [paused, pausedRow] = box('Pause everything', p.paused);
    const [max, maxRow] = number('Agent may quote a listed price up to ($)', p.actions.quote_request.maxAmount);
    const [perDay, perDayRow] = number('Most bookings per day', p.actions.booking_request.perDay);
    const out = el('pre', { className: 'ra-out' });
    const again = () => agentCard(card);
    const rules = () => api('rules', { paused: paused.checked, quote: quote.checked, booking: booking.checked, callback: callback.checked, maxAmount: max.value, perDay: perDay.value });
    card.replaceChildren(el('h3', {}, 'Customer agents'),
      el('p', {}, 'What Claude, ChatGPT and other customer agents may ask your business for. Everything is off until you turn it on.'),
      quoteRow, bookingRow, callbackRow, maxRow, perDayRow, pausedRow,
      el('div', { className: 'ra-row' }, button('Save', act(rules, again), true),
        button(business.published ? 'Publish latest facts' : 'Publish to agents', act(async () => { await rules(); await api('publish'); }, again), true),
        button('Send a test quote', act(async () => { await rules(); await api('test'); }, async () => { tab.click(); }))),
      el('p', {}, business.published ? `Live at ${business.endpoint} with ${business.factCount} facts from your saved business knowledge.` : 'Not published. Publishing uses your saved business name, website and business knowledge.'),
      el('div', { className: 'ra-row' }, button('Make a test key for Claude Code', act(async () => {
        const made = await api('key');
        out.textContent = `claude mcp add --transport http rose-test ${business.endpoint} --header "Authorization: Bearer ${made.key}"`;
      }, async () => {}))), out, message);
  }
  function placeCard() {
    const active = document.querySelector('.section-tab.active:not(.ra-tab)')?.dataset.section;
    const messages = document.getElementById('messages');
    if (active !== 'Settings' || !token() || !messages || messages.querySelector('.ra-agent')) return;
    const card = el('section', { className: 'ra-card ra-agent' }, el('h3', {}, 'Customer agents'));
    // Under the Settings heading when there is one.
    let after = messages.querySelector('h1, h2');
    while (after && after.parentElement !== messages && !after.parentElement.querySelector('.settings-nav, [class*="settings"] nav, nav')) after = after.parentElement;
    if (after) after.after(card); else messages.prepend(card);
    agentCard(card).catch(error => card.append(el('p', {}, error.message)));
  }

  const nav = document.querySelector('nav.sections');
  if (!nav) return;
  // 2.0 is only the Builder chat and the MCP server: no Requests, Settings or Workflows tabs, and no widget controls.
  document.body.classList.add('wg2-only');
  // The old page writes its widget heading whenever the chat is empty; this page asks about the server instead.
  const heading = () => { const h = document.querySelector('#emptyState h1'); if (h && h.textContent !== 'What may agents do with your tools?') h.textContent = 'What may agents do with your tools?';
    document.querySelectorAll('#messages .role').forEach(label => { if (label.textContent === 'Builder') label.textContent = 'Rose'; }); };
  new MutationObserver(heading).observe(document.getElementById('messages') ?? document.body, { childList: true, subtree: true, characterData: true });
  heading();
  // The old page answers look-and-voice requests for its website widget before the chat sees them. 2.0 has no widget.
  for (const name of ['isDirectThemeRequest', 'glassPickerRequest', 'isVoicePickerRequest']) if (typeof window[name] === 'function') window[name] = () => false;
  // The header reads as a path: Rose Workground / MCP servers › this server.
  const crumbName = el('span', { className: 'wg2-crumb-name' });
  document.querySelector('header.top .brand')?.after(el('nav', { className: 'wg2-crumb', 'aria-label': 'You are here' },
    el('a', { href: 'v2.html' }, 'MCP servers'), el('span', { className: 'wg2-crumb-sep', 'aria-hidden': 'true' }, '›'), crumbName));

  // ---- The sheet: this business's MCP server, its apps, and which calls are allowed ----
  // The drawing is the server's own answer. The server refuses anything not allowed, whatever this page shows.
  const right = document.querySelector('aside.right'), app = document.querySelector('.app'), input = document.getElementById('commandInput');
  if (!right || !app || !input) return;
  nav.querySelector('[data-section="Workflows"]')?.setAttribute('hidden', '');
  let mode = 'work', view = null, server = null, started = false, note = '', trouble = '', loaded = false, linked = '', command = '';
  // A tool's calls are listed only while it is being edited; connecting it starts that.
  const editing = new Set(), open = new Set(), filters = new Map(), advice = new Map();
  const SVG = 'http://www.w3.org/2000/svg';
  const wires = document.createElementNS(SVG, 'svg');
  wires.setAttribute('class', 'gp-wires');
  const says = el('span', { className: 'gp-says' });
  const rose = el('div', { className: 'gp-agent', hidden: true }, el('span', { className: 'gp-mark' }, el('img', { src: 'logos/wildrose.png', alt: '' })), says);
  const hub = el('section', { className: 'ms-hub', 'aria-label': 'Your MCP server' }), apps = el('div', { className: 'ms-apps' });
  const sheet = el('div', { className: 'gp-sheet' }, wires, el('div', { className: 'ms-grid' }, hub, apps), rose);
  const board = el('div', { className: 'ws gp', 'aria-label': 'MCP server' }, sheet);
  const modeButton = (label, value) => button(label, () => setMode(value));
  const workButton = modeButton('MCP server', 'work'), widgetButton = modeButton('Widget', 'widget');
  right.prepend(board);
  const building = () => document.querySelector('.section-tab.active:not(.ra-tab)')?.dataset.section === 'Appearance';

  const wait = ms => new Promise(done => setTimeout(done, ms));
  const run = async (op, body) => {
    try { server = await api(op, body); trouble = ''; } catch (error) { trouble = error.message; }
    drawServer();
  };
  const nameOf = toolkit => window.toolMeta(toolkit).name || toolkit;
  // "GMAIL_FETCH_EMAILS" reads better as "Fetch emails" under the Gmail heading.
  const callName = (tool, toolkit) => (tool.name && tool.name !== tool.slug ? tool.name : words(tool.slug.toLowerCase().replace(`${toolkit}_`, ''))).replace(/^./, c => c.toUpperCase());

  function activityText(e) {
    const slug = e.detail.split(':')[0], app = server.apps.find(a => a.tools?.some(t => t.slug === slug));
    return app ? `${nameOf(app.toolkit)}: ${callName(app.tools.find(t => t.slug === slug), app.toolkit)}` : words(slug.toLowerCase());
  }
  function drawHub() {
    crumbName.textContent = server?.name || '';
    const calls = (server?.apps ?? []).flatMap(a => a.tools ?? []);
    const allowed = calls.filter(t => modeOf(t) === 'allow').length, asked = calls.filter(t => modeOf(t) === 'ask').length;
    const status = !server ? 'Not reachable' : server.paused ? 'Paused' : 'On';
    hub.replaceChildren(...[
      el('div', { className: 'ms-title' }, el('img', { src: 'logos/wildrose.png', alt: '' }), el('div', {}, el('h2', {}, server?.name || 'MCP server'), server?.name && el('span', {}, 'MCP server'))),
      el('p', { className: `ms-status${server && !server.paused ? ' on' : ''}` }, el('i'), status),
      server && el('p', {}, allowed || asked ? [allowed && `Agents with a key can use ${allowed} app ${allowed === 1 ? 'call' : 'calls'}.`, asked && `${asked} more ${asked === 1 ? 'needs' : 'need'} your approval each time.`].filter(Boolean).join(' ') : 'Agents cannot use any app calls yet.'),
      waitingBox(),
      trouble && el('p', { className: 'gp-bad', role: 'alert' }, trouble === 'Not found' ? 'The MCP server needs its update before it can list app calls.' : trouble),
      server && el('div', { className: 'ra-row' }, button(server.paused ? 'Resume' : 'Pause all', () => run('pause', { paused: !server.paused })),
        button('Add an agent', async () => {
          try { command = `claude mcp add --transport http ${(server.name || 'my-business').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'my-business'} ${server.endpoint} --header "Authorization: Bearer ${(await api('key', { name: 'Agent', apps: true })).key}"`; } catch (error) { trouble = error.message; }
          await run('server');
        }, true)),
      command && el('div', { className: 'ms-key' }, el('p', {}, 'Paste this into Claude Code. The key is shown once, so copy it now.'), el('code', {}, command),
        el('div', { className: 'ra-row' }, button('Copy', () => navigator.clipboard.writeText(command)), button('Done', () => { command = ''; drawServer(); }))),
      server?.keys.length ? el('div', {}, el('h3', {}, 'Agents with a key'), el('ul', { className: 'ms-list' }, server.keys.map(k => el('li', {}, el('span', {}, `${k.name}, ${k.apps ? 'can use allowed calls' : 'customer requests only'}, added ${window.timeAgo(k.createdAt)}`),
        button('Remove', () => run('revoke', { key: k.id })))))) : null,
      server?.activity.length ? el('div', {}, el('h3', {}, 'Recent calls'), el('ul', { className: 'ms-list' }, server.activity.map(e => el('li', { className: e.kind === 'agent_call' ? '' : 'gp-bad' },
        el('span', {}, activityText(e), el('small', {}, `${{ agent_call: 'Used', held: 'Waited for you', blocked: 'Refused', failed_call: 'Failed' }[e.kind]} ${window.timeAgo(e.at)}`)))))) : null,
    ].filter(Boolean));
  }

  const GROUPS = [['read', 'Only looks'], ['change', 'Adds or changes'], ['delete', 'Deletes']];
  // Each call has one of three settings. An older server only knows allowed or not.
  const MODES = [['allow', 'Allow'], ['ask', 'Ask first'], ['block', 'Block']];
  const modeOf = t => t.mode ?? (t.allowed ? 'allow' : 'block');
  const RANK = { allow: 0, ask: 1, block: 2 };
  function setCallMode(toolkit, calls, mode) {
    const risky = mode === 'allow' && calls.filter(t => t.kind === 'delete');
    if (risky?.length && !confirm(`Let agents delete things in ${nameOf(toolkit)} without asking you? This allows: ${risky.slice(0, 5).map(t => callName(t, toolkit)).join(', ')}${risky.length > 5 ? ` and ${risky.length - 5} more` : ''}. "Ask first" is safer.`)) return drawServer();
    return run('mode', { toolkit, tools: calls.map(t => t.slug), mode });
  }
  const setCalls = (toolkit, calls, allowed) => setCallMode(toolkit, calls, allowed ? 'allow' : 'block');
  const modeControl = (now, label, pick) => el('div', { className: 'ms-modes', role: 'radiogroup', 'aria-label': `What agents may do: ${label}` },
    MODES.map(([mode, text]) => el('button', { type: 'button', role: 'radio', 'aria-checked': String(now === mode), className: now === mode ? 'on' : '',
      onclick: () => { if (now !== mode) pick(mode); } }, text)));
  function callRow(t, toolkit) {
    const now = modeOf(t), label = callName(t, toolkit);
    return el('li', { className: `ms-call ${now}` }, el('span', { title: t.description }, label), modeControl(now, label, mode => setCallMode(toolkit, [t], mode)));
  }
  // ---- Rose asks a few questions about a newly connected tool; the answers become its settings ----
  const ANSWERS = [['yes', 'Yes', 'allow'], ['ask', 'Ask me first each time', 'ask'], ['no', 'No', 'block']];
  const reviews = new Map();
  async function startReview(toolkit) {
    const r = { busy: true, error: '', questions: null, step: 0, answers: [], source: '', total: 0 };
    reviews.set(toolkit, r);
    editing.add(toolkit);
    drawServer();
    try {
      const out = await api('review', { toolkit, name: nameOf(toolkit) });
      Object.assign(r, { questions: out.questions, source: out.source, total: out.total, answers: out.questions.map(q => q.suggest) });
    } catch (error) { r.error = error.message === 'Not found' ? 'The MCP server needs its update before Rose can ask about tools.' : error.message; }
    r.busy = false;
    if (reviews.get(toolkit) === r) drawServer();
  }
  async function applyReview(toolkit) {
    const r = reviews.get(toolkit), modes = {};
    r.questions.forEach((q, i) => { const mode = ANSWERS.find(a => a[0] === r.answers[i])[2]; for (const slug of q.calls) modes[slug] = mode; });
    r.busy = true; drawServer();
    try { server = await api('apply', { toolkit, modes }); trouble = ''; reviews.delete(toolkit); }
    catch (error) { r.busy = false; r.error = error.message; }
    drawServer();
  }
  const answerText = key => ANSWERS.find(a => a[0] === key)[1];
  function reviewBox(toolkit, tools) {
    const r = reviews.get(toolkit), name = nameOf(toolkit), shut = () => { reviews.delete(toolkit); drawServer(); };
    const box = el('section', { className: 'ms-review', 'aria-label': `Rose's questions about ${name}` });
    if (r.busy && !r.questions) return box.append(el('p', { role: 'status', className: 'ms-review-busy' }, `Rose is looking through ${name}'s ${tools.length} calls…`)), box;
    if (r.error && !r.questions) return box.append(el('p', { className: 'gp-bad', role: 'alert' }, r.error), el('div', { className: 'ra-row' }, button('Try again', () => startReview(toolkit)), button('Close', shut))), box;
    const qs = r.questions, label = slug => { const t = tools.find(c => c.slug === slug); return t ? callName(t, toolkit) : words(slug.toLowerCase()); };
    if (!qs.length) return box.append(el('p', {}, `Rose found nothing in ${name} that agents usually need. Everything stays blocked; use the list to turn on anything you want.`), button('OK', shut)), box;
    // One question at a time.
    if (r.step < qs.length) {
      const q = qs[r.step];
      box.append(el('p', { className: 'ms-q-count' }, `${name} · question ${r.step + 1} of ${qs.length}`),
        el('h4', { className: 'ms-q' }, q.question),
        el('p', { className: 'ms-q-calls' }, q.calls.length === 1 ? 'Covers 1 call · ' : `Covers ${q.calls.length} calls · `,
          el('button', { type: 'button', className: 'ms-q-see', 'aria-expanded': String(Boolean(r.see)), onclick: () => { r.see = !r.see; drawServer(); } }, r.see ? 'Hide' : 'See which')),
        r.see ? el('ul', { className: 'ms-q-list' }, q.calls.map(slug => el('li', {}, label(slug)))) : '',
        el('div', { className: 'ms-q-answers' }, ANSWERS.filter(([key]) => key !== 'yes' || q.yesAllowed).map(([key, text]) =>
          el('button', { type: 'button', className: `ra-button${r.answers[r.step] === key ? ' picked' : ''}`, onclick: () => { r.answers[r.step] = key; r.step += 1; r.see = false; drawServer(); } },
            text, key === q.suggest ? el('small', {}, 'Rose suggests') : ''))),
        !q.yesAllowed ? el('p', { className: 'ms-q-note' }, 'This deletes things, so agents can only do it with your approval each time.') : '',
        el('div', { className: 'ra-row ms-q-nav' }, r.step > 0 && button('Back', () => { r.step -= 1; drawServer(); }), button('Not now', shut)));
      return box;
    }
    // Then a short summary to apply.
    const covered = new Set(qs.flatMap(q => q.calls)), others = tools.filter(t => !covered.has(t.slug)), othersOn = others.filter(t => modeOf(t) !== 'block').length;
    box.append(el('h4', { className: 'ms-q' }, `Here's what agents will be able to do in ${name}`),
      el('ul', { className: 'ms-q-sum' }, qs.map((q, i) => el('li', {},
        el('span', {}, q.question.replace(/^Do you want agents to /i, '').replace(/\?$/, '').replace(/^./, c => c.toUpperCase())),
        el('button', { type: 'button', className: `ms-q-pill ${r.answers[i]}`, title: 'Change', onclick: () => { r.step = i; drawServer(); } }, answerText(r.answers[i]))))),
      !others.length ? '' : el('p', { className: 'ms-q-calls' }, othersOn ? `The other ${others.length} calls stay as they are (${othersOn} on). You can change any call later with Edit.` : `The other ${others.length} calls stay blocked. You can change any call later with Edit.`),
      r.source === 'rules' ? el('p', { className: 'ms-q-calls' }, 'Rose\'s AI is not available, so these questions come from simple rules.') : '',
      r.error ? el('p', { className: 'gp-bad', role: 'alert' }, r.error) : '');
    const apply = button(r.busy ? 'Applying…' : 'Apply', () => applyReview(toolkit), true);
    apply.disabled = r.busy;
    box.append(el('div', { className: 'ra-row' }, apply, button('Back', () => { r.step = qs.length - 1; drawServer(); }), button('Not now', shut)));
    return box;
  }
  // ---- Calls waiting for the owner ----
  const STATES = { done: 'Approved and run', denied: 'You said no', expired: 'Nobody answered in time', failed: 'Approved, but the app refused it', running: 'Running…' };
  const callTitle = a => {
    const app = server?.apps.find(x => x.toolkit === a.toolkit), t = app?.tools?.find(x => x.slug === a.slug);
    return `${nameOf(a.toolkit)}: ${t ? callName(t, a.toolkit) : words(a.slug.toLowerCase())}`;
  };
  // What the agent asked for, as text. It comes from an agent, so it is never treated as HTML.
  const argLines = args => Object.entries(args ?? {}).map(([k, v]) => {
    const text = typeof v === 'string' ? v : JSON.stringify(v);
    return el('li', {}, el('b', {}, words(k)), ' ', text);
  });
  const answering = new Set();
  async function answer(a, approve) {
    answering.add(a.id); drawServer();
    try {
      const out = await api('answer', { approval: a.id, approve });
      server = out; trouble = out.answered?.state === 'failed' ? `${callTitle(a)}: ${out.answered.error}` : '';
    } catch (error) { trouble = error.message; await refreshApprovals(); }
    answering.delete(a.id); drawServer();
  }
  function waitingBox() {
    const list = server?.approvals ?? [], waiting = list.filter(a => a.state === 'waiting'), recent = list.filter(a => a.state !== 'waiting').slice(0, 3);
    if (!waiting.length && !recent.length) return null;
    return el('section', { className: 'ms-waiting', 'aria-label': 'Waiting for you' },
      waiting.length ? el('h3', {}, `Waiting for you · ${waiting.length}`) : el('h3', {}, 'Recent approvals'),
      ...waiting.map(a => el('article', { className: 'ms-ask' },
        el('p', { className: 'ms-ask-title' }, callTitle(a)),
        el('ul', { className: 'ms-args' }, argLines(a.args)),
        el('small', {}, `Asked ${window.timeAgo(a.createdAt)} · refused automatically if not answered by ${new Date(a.expiresAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`),
        el('div', { className: 'ra-row' },
          Object.assign(button('Approve', () => answer(a, true), true), { disabled: answering.has(a.id) }),
          Object.assign(button('Deny', () => answer(a, false)), { disabled: answering.has(a.id) })))),
      waiting.length && recent.length ? el('h3', {}, 'Recent') : null,
      recent.length ? el('ul', { className: 'ms-list' }, recent.map(a => el('li', { className: ['done'].includes(a.state) ? '' : 'gp-bad' },
        el('span', {}, callTitle(a), el('small', {}, `${STATES[a.state] ?? a.state} · ${window.timeAgo(a.createdAt)}`))))) : null);
  }
  // New waiting calls show up without a reload, and the tab title counts them.
  const baseTitle = document.title;
  async function refreshApprovals() {
    if (!server) return;
    try {
      const { approvals } = await api('approvals');
      const was = JSON.stringify(server.approvals ?? []);
      server.approvals = approvals;
      if (JSON.stringify(approvals) !== was && !hub.contains(document.activeElement)) drawHub();
    } catch {}
    const n = (server.approvals ?? []).filter(a => a.state === 'waiting').length;
    document.title = n ? `(${n}) ${baseTitle}` : baseTitle;
  }
  // Rose suggests, the owner decides: nothing is allowed until Allow is pressed.
  async function suggest(toolkit) {
    const a = advice.get(toolkit);
    Object.assign(a, { busy: true, picks: null, error: '' });
    drawServer();
    try {
      a.picks = (await api('recommend', { toolkit, goal: a.goal })).picks;
      a.chosen = new Set(a.picks.map(p => p.slug));
    } catch (error) { a.error = error.message; }
    a.busy = false;
    drawServer();
  }
  function adviceBox(toolkit, tools) {
    const a = advice.get(toolkit), saved = server.suggests === 'saved', name = nameOf(toolkit);
    const shut = () => { advice.delete(toolkit); drawServer(); };
    const box = el('section', { className: 'ms-advice', 'aria-label': `Suggestions for ${name}` });
    if (!saved) {
      const goal = el('input', { type: 'text', value: a.goal, maxLength: 300, placeholder: 'e.g. answer customers and draft replies', id: `goal-${toolkit}` });
      goal.oninput = () => { a.goal = goal.value; };
      goal.onkeydown = event => { if (event.key === 'Enter' && !a.busy) suggest(toolkit); };
      const ask = button(a.picks ? 'Suggest again' : 'Get suggestions', () => suggest(toolkit), !a.picks);
      ask.disabled = a.busy;
      box.append(el('label', { htmlFor: `goal-${toolkit}` }, `What should agents do with ${name}?`), goal,
        el('small', {}, 'Optional. Leave it blank and Rose only suggests calls that look. It never suggests calls that delete.'), el('div', { className: 'ra-row' }, ask, !a.picks && button('Close', shut)));
    }
    if (a.busy) box.append(el('p', { role: 'status' }, 'Rose is reading the list…'));
    if (a.error) box.append(el('p', { className: 'gp-bad', role: 'alert' }, a.error), saved && button('Close', shut) || '');
    if (a.picks) {
      const picks = a.picks.map(p => ({ ...p, call: tools.find(t => t.slug === p.slug) })).filter(p => p.call && modeOf(p.call) === 'block');
      if (saved) box.append(el('p', {}, 'Saved example. The AI is not connected in this test copy.'));
      if (!picks.length) box.append(el('p', {}, 'Rose has nothing to suggest here.'));
      const count = () => picks.filter(p => a.chosen.has(p.slug)).length;
      const allow = button('', () => {
        const calls = picks.filter(p => a.chosen.has(p.slug)).map(p => p.call);
        advice.delete(toolkit);
        return setCalls(toolkit, calls, true);
      }, true);
      const label = () => { allow.textContent = `Allow ${count()} ${count() === 1 ? 'call' : 'calls'}`; allow.disabled = !count(); };
      label();
      box.append(el('ul', {}, picks.map(p => {
        const tick = el('input', { type: 'checkbox', checked: a.chosen.has(p.slug) });
        tick.onchange = () => { if (tick.checked) a.chosen.add(p.slug); else a.chosen.delete(p.slug); label(); };
        return el('li', {}, el('label', {}, tick, el('span', {}, el('b', {}, callName(p.call, toolkit)), p.call.kind !== 'read' && el('em', {}, 'Adds or changes'), el('small', {}, p.reason))));
      })), el('div', { className: 'ra-row' }, picks.length ? allow : null, button('No thanks', shut)));
    }
    return box;
  }
  function appCard({ toolkit, tools, error }) {
    const card = el('section', { className: 'ms-app', 'aria-label': nameOf(toolkit) }), logo = el('span', { className: 'gp-icon' });
    logo.innerHTML = window.workflowLogoHtml(toolkit, nameOf(toolkit)); // the old page's own helper, which escapes
    const on = (tools ?? []).filter(t => modeOf(t) !== 'block'), all = open.has(toolkit);
    const nAllow = (tools ?? []).filter(t => modeOf(t) === 'allow').length, nAsk = on.length - nAllow;
    card.dataset.app = toolkit;
    card.classList.toggle('live', on.length > 0 && !server?.paused);
    card.append(el('header', {}, logo, el('div', {}, el('h3', {}, nameOf(toolkit)), el('span', {}, tools ? `${nAllow} allowed${nAsk ? `, ${nAsk} ask first` : ''} · ${tools.length} calls` : 'Connected'))));
    if (!tools) { card.append(el('p', {}, error || (server && !server.appsReady ? 'Its calls appear once the MCP server has its Composio key. Agents cannot use this app yet.' : 'Its calls are not loaded. Agents cannot use this app yet.'))); return card; }
    const name = nameOf(toolkit), header = card.querySelector('header');
    const toggle = button(editing.has(toolkit) ? 'Done' : 'Edit', () => {
      if (editing.has(toolkit)) { editing.delete(toolkit); open.delete(toolkit); filters.delete(toolkit); advice.delete(toolkit); } else editing.add(toolkit);
      drawServer();
      apps.querySelector(`[data-app="${CSS.escape(toolkit)}"] .ms-edit`)?.focus();
    });
    toggle.classList.add('ms-edit');
    toggle.setAttribute('aria-expanded', String(editing.has(toolkit)));
    toggle.setAttribute('aria-label', editing.has(toolkit) ? `Done editing ${name}` : `Edit what agents can do in ${name}`);
    header.append(toggle);
    if (!editing.has(toolkit)) return card;
    if (reviews.has(toolkit)) { card.append(reviewBox(toolkit, tools)); return card; }
    const reads = tools.filter(t => t.kind === 'read'), changes = tools.filter(t => t.kind !== 'read');
    const asks = server?.suggests && tools.some(t => modeOf(t) === 'block');
    card.append(el('div', { className: 'ra-row' }, button('Ask Rose what to allow', () => startReview(toolkit), true), reads.some(t => modeOf(t) !== 'allow') && button(`Allow all ${reads.length} that only look`, () => setCallMode(toolkit, reads, 'allow')),
      changes.some(t => modeOf(t) === 'block') && button(`Ask first for all ${changes.length} that change things`, () => setCallMode(toolkit, changes.filter(t => modeOf(t) === 'block'), 'ask')),
      on.length ? button('Block all', () => setCallMode(toolkit, on, 'block')) : null));
    if (asks && advice.has(toolkit)) card.append(adviceBox(toolkit, tools));
    const find = (filters.get(toolkit) ?? '').toLowerCase();
    if (all && tools.length > 12) {
      const search = el('input', { type: 'search', placeholder: `Find a ${nameOf(toolkit)} call`, 'aria-label': `Find a ${nameOf(toolkit)} call`, value: filters.get(toolkit) ?? '' });
      search.oninput = () => { filters.set(toolkit, search.value); drawServer(); const again = apps.querySelector(`[data-app="${CSS.escape(toolkit)}"] input`); again?.focus(); again?.setSelectionRange(again.value.length, again.value.length); };
      card.append(search);
    }
    for (const [kind, title] of GROUPS) {
      const mine = tools.filter(t => t.kind === kind && (!all || !find || `${callName(t, toolkit)} ${t.slug}`.toLowerCase().includes(find))).sort((a, b) => RANK[modeOf(a)] - RANK[modeOf(b)]);
      // Closed cards still show everything that is allowed.
      const used = mine.filter(t => modeOf(t) !== 'block').length;
      const shown = all ? mine : mine.slice(0, Math.max(3, used));
      if (shown.length) card.append(el('h4', {}, `${title} · ${used} of ${mine.length} on`), el('ul', { className: 'ms-calls' }, shown.map(t => callRow(t, toolkit))));
    }
    if (tools.length > 9) card.append(button(all ? 'Show fewer' : `Show all ${tools.length} calls`, () => { if (all) open.delete(toolkit); else open.add(toolkit); drawServer(); }));
    return card;
  }
  // The one control that is always there. Everything on the paper itself is something really connected.
  const toolName = el('input', { placeholder: 'Tool name', 'aria-label': 'Name of the tool to connect' });
  const connect = button('Connect', async () => {
    const meta = toolName.value.trim() && window.toolMeta(toolName.value.trim());
    if (!meta) return toolName.focus();
    if (meta.slug === 'twilio') { problem.textContent = 'Twilio cannot be added to the MCP server yet.'; return; }
    problem.textContent = '';
    return window.startComposioConnect(meta, connect);
  }, true);
  toolName.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); connect.click(); } });
  const connectForm = el('div', { className: 'ms-connect', hidden: true }, toolName, connect);
  const opener = button('Connect a tool', () => { opener.hidden = true; connectForm.hidden = false; toolName.focus(); });
  const problem = el('p', { className: 'gp-bad', role: 'alert' });
  board.before(el('div', { className: 'ms-bar' }, opener, connectForm, problem));
  // A new server: say what to do first instead of showing blank paper.
  const empty = el('div', { className: 'ms-empty', hidden: true },
    el('h2', {}, 'Connect your first tool'),
    el('p', {}, 'Gmail, Google Calendar, Slack, Notion and more. Nothing is allowed until you switch it on, call by call.'),
    button('Connect a tool', () => { connecting = true; empty.hidden = true; opener.click(); }, true));
  let connecting = false;
  sheet.append(empty);
  function wire() {
    const box = sheet.getBoundingClientRect(), from = hub.getBoundingClientRect(), wide = sheet.offsetWidth >= 560;
    wires.replaceChildren(...(wide ? [...apps.querySelectorAll('.ms-app')] : []).map(card => {
      const to = card.getBoundingClientRect(), path = document.createElementNS(SVG, 'path');
      const x1 = from.right - box.left, y1 = from.top - box.top + 40, x2 = to.left - box.left, y2 = to.top - box.top + 40;
      path.setAttribute('d', `M${x1} ${y1}H${x1 + 20}V${y2}H${x2}`);
      path.setAttribute('class', card.classList.contains('live') ? 'live' : '');
      return path;
    }));
  }
  async function joined(toolkit) {
    const card = apps.querySelector(`[data-app="${CSS.escape(toolkit)}"]`);
    if (!card || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    card.classList.add('new');
    card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    const box = sheet.getBoundingClientRect(), at = card.getBoundingClientRect();
    says.textContent = `Added ${nameOf(toolkit)}. Choose what to allow`;
    rose.hidden = false;
    rose.classList.add('flip');
    rose.style.transform = `translate(${at.right - box.left - 40}px,${at.top - box.top - 16}px)`;
    await wait(4000);
    rose.hidden = true;
  }
  function drawServer() {
    if (mode !== 'work') return;
    const known = drawServer.known;
    // When the server cannot answer, the connected apps are still drawn, with nothing claimed about their calls.
    const list = server ? server.apps : connectedConnections.map(toolkit => ({ toolkit, tools: null }));
    // Nothing connected: blank paper.
    hub.hidden = !list.length && !server?.keys.length;
    empty.hidden = !loaded || list.length > 0 || connecting;
    // While the prompt is up it is the one way to connect, so the small button above stays out of the way.
    opener.style.visibility = empty.hidden ? '' : 'hidden';
    ideas.hidden = !list.length;
    drawHub();
    const fresh = loaded && known && list.find(a => !known.has(a.toolkit));
    if (fresh) { editing.add(fresh.toolkit); if (fresh.tools && !fresh.tools.some(t => modeOf(t) !== 'block')) setTimeout(() => startReview(fresh.toolkit)); }
    apps.replaceChildren(...list.map(appCard));
    wire();
    if (!loaded) return;
    drawServer.known = new Set(list.map(a => a.toolkit));
    if (fresh) joined(fresh.toolkit);
  }
  new ResizeObserver(wire).observe(sheet);
  board.addEventListener('scroll', wire, { passive: true });

  function setMode(value) {
    mode = value;
    right.classList.toggle('ws-on', mode === 'work');
    workButton.classList.toggle('on', mode === 'work');
    widgetButton.classList.toggle('on', mode !== 'work');
    if (mode === 'work') { drawServer(); draw().catch(failed); }
  }
  const failed = error => { trouble = error.message; loaded = true; drawServer(); };
  async function draw() {
    view = await api('state');
    server = await api('server');
    trouble = ''; loaded = true;
    drawServer();
    if (started) loadJobs();
  }
  const settings = (change = {}) => {
    const p = view.business.policy, a = p.actions;
    return { paused: p.paused, quote: a.quote_request.enabled, booking: a.booking_request.enabled, callback: a.callback_request.enabled,
      maxAmount: a.quote_request.agentMayDecide ? a.quote_request.maxAmount ?? '' : '', perDay: a.booking_request.perDay ?? '', ...change };
  };
  const publish = () => api('publish');
  async function testRun() {
    const made = await api('test', { type: 'quote_request' });
    view = await api('state');
    const request = view.requests.find(r => r.id === made.request_id) ?? view.requests[0];
    note = request.offer ? `Test done: an offer of $${request.offer.terms.amount} went out. ` : 'Test done: the request is waiting for you.';
  }

  // ---- The chat: every message goes to Rose, who answers and proposes. Nothing changes until a button is pressed. ----
  const builder = window.runRoseLlm;
  const LABEL = { quote: 'Accept quotes', booking: 'Accept bookings', callback: 'Accept callbacks', paused: 'Pause everything', maxAmount: 'Send listed prices up to', perDay: 'Most bookings a day' };
  const shownValue = (key, value) => (typeof value === 'boolean' ? (value ? 'on' : 'off') : value === '' ? (key === 'maxAmount' ? 'you decide each one' : 'no limit') : key === 'maxAmount' ? `$${value}` : value);
  // The old page would answer some questions about tools itself, about its own widget. Here only Rose answers.
  if (typeof window.handleToolManagementQuestion === 'function') window.handleToolManagementQuestion = async () => null;
  // Before the first message: one way in, once there is something to have ideas about.
  const ideas = el('div', { className: 'ra-ideas', hidden: true }, button('What do you suggest?', () => say('What do you suggest?')));
  document.getElementById('emptyState')?.append(ideas);
  const say = text => { input.value = text; document.getElementById('commandForm').requestSubmit(); };
  // One proposal in plain words. The exact calls are one press away, and what matters is never hidden there:
  // deleting is always said, and so is changing things without asking.
  const HOW = { allow: 'On their own', ask: 'Ask you first', block: 'Never' };
  function proposal(access) {
    const calls = access.map(a => ({ ...a, list: a.tools.map(slug => server?.apps.find(x => x.toolkit === a.toolkit)?.tools?.find(t => t.slug === slug) ?? { slug, name: slug, kind: 'change' }) }));
    const plain = a => a.label || (a.mode === 'block' ? 'Use these calls' : a.list.every(t => t.kind === 'read') ? 'Look things up' : a.list.every(t => t.kind === 'delete') ? 'Delete things' : 'Add or change things');
    const total = calls.reduce((n, a) => n + a.list.length, 0), several = new Set(access.map(a => a.toolkit)).size > 1;
    return [el('dl', { className: 'ra-plan' }, calls.map(a => el('div', { className: a.mode }, el('dt', {}, HOW[a.mode]),
      el('dd', {}, several ? `${nameOf(a.toolkit)}: ${plain(a)}` : plain(a), a.mode !== 'block' && a.list.some(t => t.kind === 'delete') ? el('em', {}, 'Can delete') : a.mode === 'allow' && a.list.some(t => t.kind === 'change') && el('em', {}, 'Can change things'))))),
    el('details', { className: 'ra-exact' }, el('summary', {}, total === 1 ? 'See the exact call' : `See all ${total} calls`),
      calls.map(a => [el('b', {}, `${HOW[a.mode]}: ${nameOf(a.toolkit)}`), el('ul', {}, a.list.map(t => el('li', {}, callName(t, a.toolkit))))]).flat())];
  }
  // forJob: the job that was open when the owner asked. They may have moved to another one before pressing Apply.
  function offer(said, forJob) {
    const access = ['allow', 'ask', 'block'].flatMap(m => (said.access ?? []).filter(a => a.mode === m)), choices = said.choices ?? [];
    document.querySelectorAll('.ra-choices').forEach(x => x.remove()); // options from an earlier reply are out of date
    if (!said.change && !said.step && !said.connect && !access.length && !choices.length) return;
    const wait = setInterval(() => {
      const bubble = [...document.querySelectorAll('#messages .turn.assistant .bubble')].at(-1);
      if (!bubble || bubble.classList.contains('thinking') || bubble.classList.contains('typing') || !bubble.textContent.trim()) return;
      clearInterval(wait);
      const pick = choices.length && el('div', { className: 'ra-choices' }, choices.map(c => button(c, () => say(c))));
      if (said.change || said.step || said.connect || access.length) {
        const box = el('div', { className: 'builder-approval ra-offer' });
        const finish = (text, more) => box.replaceChildren(...[el('small', { role: 'status' }, text), more && el('div', { className: 'ra-choices' }, button('What else do you suggest?', () => say('What else do you suggest?')))].filter(Boolean));
        const go = (label, work, done) => button(label, async () => {
          box.querySelectorAll('button').forEach(b => { b.disabled = true; });
          try { await work(); finish(done(), access.length); if (forJob && access.length) { box.append(agentMaker(forJob)); loadJobs(); } } catch (error) { finish(`Not done: ${error.message}`); }
          await draw().catch(failed);
        }, true);
        const row = el('div', { className: 'ra-row' });
        if (access.length || said.change) row.append(go('Apply', async () => {
          for (const { toolkit, tools, mode } of access) server = await api('mode', { toolkit, tools, mode, ...(forJob ? { job: forJob.id } : {}) });
          if (said.change) { view = await api('state'); await api('rules', settings(said.change)); }
        }, () => (access.length || view.business.published ? 'Done. It is in effect now.' : 'Saved. Publish when you want customers\' agents to see it.')));
        else if (said.step === 'publish') row.append(go('Publish', publish, () => 'Published.'));
        else if (said.step === 'test') row.append(go('Run a test', testRun, () => note));
        else row.append(button(`Connect ${window.toolMeta(said.connect)?.name || said.connect}`, () => { opener.click(); toolName.value = said.connect; connect.click(); box.remove(); }, true));
        row.append(button('Not now', () => box.remove()));
        const [plan, exact] = access.length ? proposal(access) : [];
        box.append(...(plan ? [plan] : []), ...(said.change ? [el('ul', {}, Object.entries(said.change).map(([key, value]) => el('li', {}, `${LABEL[key]}: ${shownValue(key, value)}`)))] : []), row, ...(exact ? [exact] : []));
        bubble.append(box);
      }
      if (pick) bubble.append(pick);
      bubble.lastElementChild.scrollIntoView({ block: 'nearest' });
    }, 120);
    setTimeout(() => clearInterval(wait), 30_000);
  }
  if (typeof builder === 'function') window.runRoseLlm = async (command, options = {}) => {
    const attached = typeof pendingDocuments !== 'undefined' && pendingDocuments.length;
    // Files still go to the old builder: they become business knowledge.
    if (options.approvedPlan || attached) return builder(command, options);
    const history = typeof chatHistory === 'undefined' ? [] : chatHistory.slice(0, -1).slice(-10);
    const names = Object.fromEntries((server?.apps ?? []).map(a => [a.toolkit, nameOf(a.toolkit)]));
    const forJob = job;
    try {
      const said = await api('command', { message: command, history, names, ...(forJob ? { job: forJob.id } : {}) });
      offer(said, forJob);
      return said.reply || 'Rose did not answer that. Please send it again.';
    } catch (error) { return `I could not answer just now: ${error.message}. Nothing was changed. You can still use Edit on each tool.`; }
  };

  // ---- Jobs: the left side starts as a few jobs agents can do. Picking one opens Rose's chat about that job,
  // and at the end an agent comes out that can do that job and nothing else (the server enforces it). ----
  let job = null, jobs = [], lastJob = null; // lastJob: where "Back to the chat" returns to
  const thread = document.getElementById('messages'), left = thread?.parentElement;
  const jobsPanel = el('section', { className: 'wg2-jobs', 'aria-label': 'Jobs for agents' });
  const jobBar = el('div', { className: 'wg2-jobbar' });
  if (left) { left.insertBefore(jobsPanel, thread); left.insertBefore(jobBar, thread); }
  const slugName = text => (text || 'agent').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'agent';
  function agentMaker(forJob) {
    const box = el('div', { className: 'wg2-agent' });
    const make = button(`Make the agent for "${forJob.title}"`, async () => {
      make.disabled = true;
      try {
        const { key } = await api('key', { apps: true, job: forJob.id, name: forJob.title });
        const line = `claude mcp add --transport http ${slugName(forJob.title)} ${server.endpoint} --header "Authorization: Bearer ${key}"`;
        const code = el('code', {}, line);
        box.replaceChildren(el('b', {}, 'Your agent is ready'), el('p', {}, `It can only ${forJob.title.toLowerCase()}, with the settings you applied. Run this in Claude Code to add it. The key is shown once.`), code,
          el('div', { className: 'ra-row' }, button('Copy', async () => { await navigator.clipboard?.writeText(line).catch(() => {}); }, true)));
        loadJobs();
      } catch (error) { make.disabled = false; box.append(el('p', { className: 'gp-bad', role: 'alert' }, error.message)); }
    }, true);
    box.append(make);
    return box;
  }
  // Line icons, one per job, drawn in the page's own stroke style.
  const ICONS = {
    emails: 'M4 6h16v12H4z M4 7l8 6 8-6', calendar: 'M4 6h16v14H4z M4 10h16 M9 3v5 M15 3v5', customers: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6 M16 5.5a3 3 0 0 1 0 5.5 M18 14.5c1.8.8 3 2.6 3 5.5',
    money: 'M6 3h12v18l-3-2-3 2-3-2-3 2z M9 8h6 M9 12h6 M9 16h3', catchup: 'M4 5h16v11H9l-5 4z M8 9h8 M8 12h5', files: 'M3 7h7l2 2h9v10H3z',
    posts: 'M4 10v4l12 5V5L4 10z M16 9a3 3 0 0 1 0 6 M7 14l1 5h3l-1-4', other: 'M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z' };
  const icon = id => { const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), path = document.createElementNS(ns, 'path');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); path.setAttribute('d', ICONS[id] || ICONS.other); svg.append(path); return el('span', { className: 'wg2-icon' }, svg); };
  // The same logos the tool cards on the right use (the old page's own helper, which escapes).
  const logos = list => el('span', { className: 'wg2-logos' }, list.slice(0, 4).map(k => { const chip = el('span', { className: 'wg2-logo', title: nameOf(k) });
    chip.innerHTML = window.workflowLogoHtml ? window.workflowLogoHtml(k, nameOf(k)) : ''; return chip; }));
  function showJobs() {
    job = null;
    document.body.classList.add('wg2-picking');
    const ready = jobs.filter(j => j.calls || j.ready.length).sort((a, b) => (b.calls ? 1 : 0) - (a.calls ? 1 : 0)), later = jobs.filter(j => !j.calls && !j.ready.length);
    const talked = thread && thread.querySelector('.turn');
    const card = j => el('button', { type: 'button', className: `wg2-job${j.calls ? ' done' : ''}`, onclick: () => pickJob(j) },
      icon(j.id),
      el('span', { className: 'wg2-job-body' }, el('strong', {}, j.title), el('span', {}, j.line),
        el('span', { className: 'wg2-job-foot' }, el('span', { className: 'wg2-uses' }, logos(j.ready), el('small', {}, j.ready.map(nameOf).join(', '))),
          el('em', { className: j.calls ? 'set' : 'go' }, j.calls ? (j.agents ? `Set up · ${j.agents} agent${j.agents === 1 ? '' : 's'}` : 'Set up · make its agent') : 'Set up'))),
      el('span', { className: 'wg2-job-arrow', 'aria-hidden': 'true' }, '›'));
    const row = j => el('button', { type: 'button', className: 'wg2-job-row', onclick: () => pickJob(j) }, icon(j.id),
      el('span', {}, el('strong', {}, j.title), el('small', {}, `Needs ${j.apps.slice(0, 2).map(nameOf).join(' or ')}`)), el('em', {}, 'Connect ›'));
    jobsPanel.replaceChildren(
      el('p', { className: 'wg2-eyebrow' }, 'Jobs for your agents'),
      el('h1', {}, `What should agents do for ${server?.name || 'your business'}?`),
      el('p', { className: 'wg2-jobs-lead' }, 'Pick a job. Rose sets up exactly what it needs, then makes an agent that can only do that job.'),
      ready.length ? el('div', { className: 'wg2-job-grid' }, ready.map(card))
        : el('div', { className: 'wg2-jobs-hint' }, el('strong', {}, 'Connect your first tool'), el('span', {}, 'Jobs light up here when a tool they use is connected on the right.')),
      later.length ? el('p', { className: 'wg2-section' }, ready.length ? 'More jobs, once you connect a tool' : 'Jobs you can set up') : '',
      later.length ? el('div', { className: 'wg2-job-rows' }, later.map(row)) : '',
      el('button', { type: 'button', className: 'wg2-job-own', onclick: () => openChat(null) }, icon('other'), el('span', {}, el('strong', {}, 'Something else'), el('span', {}, 'Tell Rose in your own words'))),
      talked ? el('button', { type: 'button', className: 'wg2-back-chat', onclick: () => openChat(jobs.find(j => j.id === lastJob) ?? null) }, 'Back to the chat ›') : '');
  }
  function openChat(picked) {
    job = picked;
    lastJob = picked?.id ?? null;
    document.body.classList.remove('wg2-picking');
    jobBar.replaceChildren(el('button', { type: 'button', className: 'wg2-jobbar-back', 'aria-label': 'All jobs', title: 'All jobs', onclick: showJobs }, '‹'),
      icon(picked?.id || 'other'), el('span', { className: 'wg2-jobbar-title' }, el('small', {}, picked ? 'Job' : 'Rose'), el('strong', {}, picked ? picked.title : 'Something else')),
      picked?.calls ? el('span', { className: 'wg2-jobbar-make' }, agentMaker(picked)) : '');
    input.focus();
  }
  function pickJob(picked) {
    openChat(picked);
    // The title speaks to the owner; the message is the owner speaking.
    say(`Help me set up agents to ${picked.title.toLowerCase().replace(/\byour\b/g, 'my').replace(/\byou\b/g, 'me')}.`);
  }
  async function loadJobs() {
    try { jobs = (await api('jobs')).jobs; } catch { jobs = []; }
    if (job) job = jobs.find(j => j.id === job.id) ?? job;
    if (document.body.classList.contains('wg2-picking')) showJobs();
  }

  // Start once the old page has accepted the sign-in.
  const begin = () => {
    if (started || !document.body.classList.contains('account-validated') || !building()) return;
    started = true;
    setMode('work');
    document.body.classList.add('wg2-picking');
    loadJobs();
    // The old page adds to its list when the AI answers or the account loads.
    setInterval(() => { if (mode !== 'work') return; input.placeholder = job ? `Tell Rose more about how to ${job.title.toLowerCase()}…` : 'Tell Rose what agents may do with your tools…'; const now = connectedConnections.join(); if (now !== linked) { linked = now; draw().catch(failed); } }, 700);
  };
  new MutationObserver(begin).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  // Calls waiting for the owner are checked often: an agent is waiting on the answer.
  setInterval(() => { if (started && !document.hidden && mode === 'work') refreshApprovals(); }, 8000);
  // Shows new calls from agents while the page is open.
  setInterval(() => { if (started && !document.hidden && building() && mode === 'work') { if (!hub.contains(document.activeElement) && !apps.contains(document.activeElement)) draw().catch(failed); } }, 45_000);
  nav.addEventListener('click', () => setTimeout(() => { if (building() && mode === 'work') draw().catch(failed); }));
  begin();
})();
