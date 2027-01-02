// Workground 2.0 on top of the old Workground page. Left: what a customer's agent can do with this business, and Rose's chat.
// Right: the business's MCP server as customers' agents meet it, and the tools that stay private behind it.
// Text is always added as text, never as HTML: requests and bookings come from other people's agents.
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
  const button = (label, onclick, primary) => el('button', { type: 'button', className: primary ? 'ra-button ra-primary' : 'ra-button', onclick }, label);
  const words = text => String(text).replaceAll('_', ' ');
  const nav = document.querySelector('nav.sections'), right = document.querySelector('aside.right'), input = document.getElementById('commandInput'), thread = document.getElementById('messages');
  if (!nav || !right || !input || !thread) return;

  // ---- fitting into the old page: only the chat and the server, no widget ----
  document.body.classList.add('wg2-only');
  nav.querySelector('[data-section="Workflows"]')?.setAttribute('hidden', '');
  const ASK = 'What should customers\' agents be able to do?';
  // This server's own chat. The old Workground's chat stays in the page, hidden: it is shared by the whole account.
  const talkBox = el('div', { className: 'thread', id: 'roseChat', role: 'log', 'aria-label': 'Chat with Rose about this MCP server' });
  thread.after(talkBox);
  for (const name of ['isDirectThemeRequest', 'glassPickerRequest', 'isVoicePickerRequest']) if (typeof window[name] === 'function') window[name] = () => false;
  if (typeof window.handleToolManagementQuestion === 'function') window.handleToolManagementQuestion = async () => null;
  const crumbName = el('span', { className: 'wg2-crumb-name' });
  document.querySelector('header.top .brand')?.after(el('nav', { className: 'wg2-crumb', 'aria-label': 'You are here' },
    el('a', { href: 'v2.html' }, 'MCP servers'), el('span', { className: 'wg2-crumb-sep', 'aria-hidden': 'true' }, '›'), crumbName));
  const building = () => document.querySelector('.section-tab.active:not(.ra-tab)')?.dataset.section === 'Appearance';

  // ---- state ----
  let server = null, trouble = '', loaded = false, started = false, linked = '', busy = false;
  const nameOf = toolkit => window.toolMeta(toolkit).name || toolkit;
  const run = async (op, body) => {
    if (busy) return false;
    busy = true;
    let done = false;
    try { server = await api(op, body); trouble = ''; done = true; } catch (error) { trouble = error.message; }
    busy = false; drawAll();
    return done;
  };
  // For the operations that answer with something else: do it, then read how things are.
  const then = async (op, body) => { let bad = ''; try { await api(op, body); } catch (error) { bad = error.message; } await load(); if (bad) { trouble = bad; drawHub(); } };
  const load = async () => {
    try { server = await api('customers'); trouble = ''; } catch (error) { trouble = error.message === 'Not found' ? 'The MCP server needs its update first.' : error.message; }
    loaded = true; drawAll();
  };
  const saveRules = async change => {
    const s = { ...server, ...change };
    // Plain booking requests stay as they were; real booking has its own rules.
    const { business } = await api('state'), old = business.policy.actions.booking_request;
    await api('rules', { paused: s.paused, quote: s.quote, callback: s.callback, maxAmount: s.maxAmount, booking: old.enabled, perDay: old.perDay ?? '' });
    await load();
  };
  const bookingOn = () => Boolean(server?.booking.rules?.on);
  const when = b => new Date(b.start).toLocaleString([], { timeZone: b.timezone, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

  // ---- the four things a customer's agent can do ----
  const ICONS = { answers: 'M4 5h16v11H9l-5 4z M8 9h8 M8 12h5', booking: 'M4 6h16v14H4z M4 10h16 M9 3v5 M15 3v5', quote: 'M6 3h12v18l-3-2-3 2-3-2-3 2z M9 8h6 M9 12h6', callback: 'M6 3h4l2 5-3 2a12 12 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 4 5a2 2 0 0 1 2-2z', other: 'M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z', agents: 'M3 5h11v8H7l-4 3z M10 16h7l4 3v-9h-4' };
  const icon = id => { const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), path = document.createElementNS(ns, 'path');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); path.setAttribute('d', ICONS[id]); svg.append(path); return el('span', { className: 'wg2-icon' }, svg); };
  const ACTIONS = [
    { id: 'answers', title: 'Get answers', line: 'From info you approve', on: () => server.published },
    { id: 'booking', title: 'Book a time', line: 'In your calendar', on: bookingOn },
    { id: 'quote', title: 'Ask for a quote', line: 'You send the price', on: () => server.quote },
    { id: 'callback', title: 'Ask for a call back', line: 'You get in touch', on: () => server.callback },
  ];

  // ---- the left side is only Rose's chat. A route's details open in a drawer over the map. ----
  const side = el('section', { className: 'wg2-jobs' }), drawer = el('div', { className: 'ms-drawer', role: 'dialog', 'aria-label': 'Route details', hidden: true }, side);
  right.append(drawer);
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && at !== 'chat') go('chat'); });
  let resume = false; // rules are waiting for a calendar
  let at = 'chat', draft = null, formError = '', saved = '', calendars = null, preview = null;
  const go = to => { if (to === 'answers') return checkInfo(); if (to !== 'info') deleting = false; at = to; formError = ''; saved = ''; preview = null; if (to === 'booking') startBooking(); if (to === 'tools') { ending = ''; loadTools(); } drawSide(); if (server) drawHub(); if (to !== 'chat') side.scrollTop = 0; };
  const back = label => el('div', { className: 'wg2-head' }, el('h1', {}, label), el('button', { type: 'button', className: 'wg2-jobbar-back', 'aria-label': 'Close', onclick: () => go('chat') }, '×'));
  function drawSide() {
    drawer.hidden = at === 'chat';
    if (at === 'chat') return;
    if (!server) return side.replaceChildren(el('p', { className: 'wg2-jobs-lead', role: 'status' }, loaded ? trouble : 'Loading…'));
    side.replaceChildren(...{ booking: bookingView, tools: toolsView, info: infoView, quote: quoteView, callback: callbackView }[at]().flat().filter(Boolean));
  }
  // ---- the server's address and how to share it; deleting it, after typing its name ----
  let deleting = false, confirmName = '';
  const copyBox = (label, text, hint) => el('div', { className: 'ms-copy' }, el('span', {}, label), el('code', {}, text),
    el('div', { className: 'ra-row' }, button('Copy', event => { navigator.clipboard.writeText(text).then(() => { event.target.textContent = 'Copied'; }, () => { event.target.textContent = 'Select and copy it'; }); })), hint && el('small', {}, hint));
  function infoView() {
    const name = server.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'my-business';
    return [back('Server settings'),
      el('p', { className: 'wg2-jobs-lead' }, server.paused ? 'Paused. Customers\' agents cannot do anything here until you resume.' : server.published ? 'Open. Customers\' agents can reach it at this address.' : 'Not published yet. Customers\' agents can reach this address once you publish.'),
      copyBox('MCP address', server.endpoint, 'Give this to anyone whose agent should reach you.'),
      server.snippet && copyBox('Add to your website', server.snippet, 'Put it in your site\'s <head>. Agents that visit your site find this server from it.'),
      server.agentJson && el('p', { className: 'ms-small' }, 'Discovery file: ', el('a', { href: server.agentJson, target: '_blank', rel: 'noopener' }, server.agentJson.replace(/^https:\/\//, ''))),
      copyBox('Try it in Claude Code', `claude mcp add --transport http ${name} ${server.endpoint}`, 'Acts like a customer\'s agent. Works once it is published.'),
      deleteSection()];
  }
  function deleteSection() {
    if (!deleting) return el('section', { className: 'ms-danger' }, el('h2', {}, 'Delete this MCP server'), el('p', {}, 'Removes its address, routes and keys for good.'),
      button('Delete this MCP server', () => { deleting = true; confirmName = ''; formError = ''; drawSide(); side.querySelector('.ms-danger input')?.focus(); }));
    const open = server.booking.bookings.filter(b => ['waiting', 'held'].includes(b.state)).length + waitingRequests().length;
    const kept = server.booking.bookings.filter(b => b.state === 'confirmed' && b.end > Date.now()).length;
    const box = el('input', { value: confirmName, autocomplete: 'off', spellcheck: false, id: 'ms-confirm' });
    const remove = button('Delete forever', async () => {
      if (busy || box.value.trim() !== server.name) return;
      busy = true; remove.disabled = true; formError = '';
      try { await api('delete', { server: server.id, confirm: box.value.trim() }); location.href = 'v2.html'; }
      catch (error) { formError = error.message; busy = false; drawSide(); }
    });
    remove.classList.add('ms-delete'); remove.disabled = box.value.trim() !== server.name;
    box.oninput = () => { confirmName = box.value; remove.disabled = box.value.trim() !== server.name; };
    box.onkeydown = event => { if (event.key === 'Enter') { event.preventDefault(); remove.click(); } };
    return el('section', { className: 'ms-danger open', role: 'alertdialog', 'aria-label': 'Delete this MCP server' }, el('h2', {}, `Delete ${server.name}?`),
      el('ul', {}, el('li', {}, 'Its MCP address stops working right away, and every agent key with it.'), el('li', {}, 'Its routes, facts and listing are removed. This cannot be undone.'),
        open ? el('li', { className: 'warn' }, `${open} ${open === 1 ? 'request is' : 'requests are'} still waiting for you and will be dropped.`) : null,
        el('li', {}, kept ? `${kept} upcoming ${kept === 1 ? 'booking stays' : 'bookings stay'} in your calendar. Customers are not told.` : 'Bookings already in your calendar stay there.'),
        el('li', {}, server.toolsShared ? 'Its tools are your Rose account\'s, so they stay connected.' : 'The tools connected to this server are disconnected. Your other servers keep theirs.')),
      el('label', { htmlFor: 'ms-confirm' }, 'Type ', el('b', {}, server.name), ' to confirm'), box, note(),
      el('div', { className: 'ra-row' }, remove, button('Cancel', () => { deleting = false; confirmName = ''; formError = ''; drawSide(); })));
  }
  const note = () => [formError && el('p', { className: 'gp-bad', role: 'alert' }, formError), saved && el('p', { className: 'wg2-saved', role: 'status' }, saved)];
  const act = work => async () => { if (busy) return; formError = ''; saved = ''; busy = true; try { saved = await work() || ''; } catch (error) { formError = error.message; } busy = false; drawSide(); if (server) drawHub(); };
  // ---- what agents may say: checked and approved in Rose's chat, not in a panel ----
  // Rose shows what she found, the owner says it is right or changes it, she asks for each common thing still missing
  // (one question at a time, each can be skipped), then one Publish. These turns stay on this page; nothing is saved
  // until Publish.
  const SECTIONS = [['About'], ['Hours'], ['Address'], ['Phone'], ['Email'], ['Service area'], ['Services', 1], ['Prices', 1], ['How to book'], ['Privacy', 1], ['Good to know', 1], ['Never promise', 1]];
  const ASKS = [['Hours', 'What are your hours?'], ['Address', 'What is your address?'], ['Phone', 'What phone number should agents give customers?'], ['Service area', 'What area do you serve?']];
  let info = null, asked = '', skipped = new Set(), waiting = null;
  async function loadInfo() {
    info = null;
    try { const got = await api('facts'); info = { ...got, rows: got.rows.map(r => ({ ...r })) }; } catch (error) { info = { rows: [], host: '', error: '', failed: error.message }; }
  }
  const has = label => info.rows.some(r => r.label === label && r.text.trim());
  const say_ = (bubble, text) => { bubble.querySelector('.bubble-text').textContent = text; };
  // Long lines read as several points: split them at sentence ends (display only; the saved text is unchanged).
  const points = text => text.length < 110 ? [text] : text.split(/(?<=[.!?])\s+(?=[A-Z0-9])/).map(t => t.trim()).filter(Boolean);
  function infoList(editing, only) {
    const box = el('div', { className: `rc-info${editing ? ' editing' : ''}` });
    const editRow = row => {
      const t = el('textarea', { rows: 1, value: row.text, 'aria-label': row.label, placeholder: `Add ${row.label.toLowerCase()}` });
      const fit = () => { t.style.height = 'auto'; t.style.height = `${t.scrollHeight}px`; };
      t.oninput = () => { row.text = t.value; row.source = 'owner'; row.added = true; fit(); };
      t.onkeydown = event => { if (event.key === 'Enter') { event.preventDefault(); t.blur(); } };
      requestAnimationFrame(fit);
      return el('div', { className: 'rv-row' }, t, el('button', { type: 'button', 'aria-label': `Remove: ${row.text || row.label}`, title: 'Remove', onclick: () => { info.rows.splice(info.rows.indexOf(row), 1); draw(); } }, '×'));
    };
    const add = label => { info.rows.push({ label, text: '', source: 'owner', added: true }); draw(); [...box.querySelectorAll(`[data-label="${label}"] textarea`)].at(-1)?.focus(); };
    const draw = () => box.replaceChildren(...SECTIONS.map(([label, many]) => {
      const rows = info.rows.filter(r => r.label === label && (editing || (r.text.trim() && (!only || r.added))));
      if (!rows.length && !editing) return null;
      return el('div', { className: 'rc-info-row', 'data-label': label }, el('b', {}, label === 'Never promise' ? 'Never promise (private)' : label),
        el('div', {}, editing ? rows.map(editRow) : many ? el('ul', {}, rows.flatMap(r => points(r.text)).map(t => el('li', {}, t))) : rows.map(r => el('span', {}, r.text)), editing && (many || !rows.length) && el('button', { type: 'button', className: 'wg2-add', onclick: () => add(label) }, '+ Add')));
    }).filter(Boolean));
    draw();
    return box;
  }
  async function checkInfo() {
    if (talking) return;
    go('chat'); await loadChat(); openChat(); clearOffers(); asked = ''; waiting = null; skipped = new Set();
    const bubble = turn('rose', 'Getting your info…'); down();
    await loadInfo();
    if (info.failed) { say_(bubble, `I could not get your info: ${info.failed}`); bubble.append(el('div', { className: 'ra-choices' }, button('Try again', checkInfo))); return down(); }
    const where = info.host ? ` on ${info.host}` : '';
    say_(bubble, server.published ? 'This is what customers\' agents can say. Change anything that is wrong.' : info.rows.some(r => r.text.trim()) ? `Last step. Here is what I found${where}. Agents only say what you approve.` : `Last step. ${info.error ? 'I could not read your website, so' : 'I found nothing yet, so'} I will ask a few questions.`);
    const choices = el('div', { className: 'ra-offer rc-check' }, info.rows.some(r => r.text.trim()) && infoList(false),
      el('div', { className: 'ra-row' }, button('Looks right', () => { choices.remove(); turn('owner', 'Looks right.'); askNext(); }, true), button('Change something', () => editInfo(choices))));
    bubble.append(choices); down();
  }
  function editInfo(where) {
    const box = el('div', { className: 'ra-offer rc-check' }, infoList(true), el('div', { className: 'ra-row' }, button('Done', () => { box.remove(); turn('owner', 'Done.'); askNext(); }, true)));
    where.replaceWith(box); down();
  }
  function askNext() {
    const next = ASKS.find(([label]) => !has(label) && !skipped.has(label));
    if (!next) return ready();
    asked = next[0];
    turn('rose', next[1]).append(el('div', { className: 'ra-choices rc-check' }, button('Skip', () => answer('Skip'))));
    down(); input.focus();
  }
  // The owner's typed reply to Rose's question, or Skip.
  function answer(text) {
    const label = asked;
    asked = ''; clearOffers(); turn('owner', text);
    if (text === 'Skip') skipped.add(label); else info.rows.push({ label, text, source: 'owner', added: true });
    askNext();
  }
  function ready() {
    const bubble = turn('rose', server.published ? 'Save these changes? Agents say the new info right away.' : 'That is everything. Publish, and customers\' agents can reach you.');
    // Only what the owner added or changed here: the rest was shown in Rose's first message.
    const box = el('div', { className: 'ra-offer rc-check' }, info.rows.some(r => r.added && r.text.trim()) && infoList(false, true));
    const row = el('div', { className: 'ra-row' }, button(server.published ? 'Save changes' : 'Publish', async event => {
      row.querySelectorAll('button').forEach(b => { b.disabled = true; });
      try {
        server = await api('approve', { rows: info.rows.filter(r => r.text.trim()).map(({ label, text, source }) => ({ label, text, source })) });
        box.replaceChildren(el('small', { role: 'status' }, server.published ? 'Published. Customers\' agents can reach you now.' : 'Saved.'));
        drawAll();
      } catch (error) { row.querySelectorAll('button').forEach(b => { b.disabled = false; }); box.append(el('p', { className: 'gp-bad', role: 'alert' }, `Not saved: ${error.message}`)); }
      event.target.blur(); down();
    }, true), button('Change something', () => editInfoAgain(box)));
    box.append(row); bubble.append(box); down();
  }
  function editInfoAgain(box) {
    const again = el('div', { className: 'ra-offer rc-check' }, infoList(true), el('div', { className: 'ra-row' }, button('Done', () => { again.closest('.turn')?.remove(); ready(); }, true)));
    box.replaceWith(again); down();
  }

  // ---- custom routes: anything else customers' agents can ask for. Each one waits for the owner. ----
  const customs = () => (Array.isArray(server?.custom) ? server.custom : []).filter(c => c.enabled);
  const rose = (text, ...kids) => { const bubble = turn('rose', text); bubble.append(...kids.filter(Boolean)); down(); return bubble; };
  const ask = (text, reply, ...choices) => { waiting = reply; rose(text, choices.length ? el('div', { className: 'ra-choices' }, choices) : null); input.focus(); };
  async function startCustom() {
    if (talking || !server) return;
    go('chat'); await loadChat(); openChat(); clearOffers(); asked = ''; waiting = null;
    if (!Array.isArray(server.custom)) return rose('Custom routes need the MCP server\'s update first. Nothing was changed.');
    ask('What should customers\' agents be able to ask you for?', title => {
      const name = title.trim().replace(/\.$/, '').slice(0, 80);
      if (customs().some(c => c.title.toLowerCase() === name.toLowerCase())) return rose(`You already have "${name}".`);
      ask('What should the agent send you with it? List a few things, like "job address, date needed".', list => offerCustom(name, list),
        button('Nothing else', () => { waiting = null; clearOffers(); turn('owner', 'Nothing else.'); offerCustom(name, ''); }));
    });
  }
  function offerCustom(title, list) {
    const fields = [...new Set(list.split(/,|\n|;|\band\b/i).map(x => x.trim().replace(/\.$/, '')).filter(Boolean))].slice(0, 6).map(label => ({ label: label[0].toUpperCase() + label.slice(1, 60) }));
    const box = el('div', { className: 'ra-offer' }, el('dl', { className: 'rc-rules' },
      el('div', {}, el('dt', {}, 'Route'), el('dd', {}, el('span', {}, title))),
      el('div', {}, el('dt', {}, 'Agents send'), el('dd', {}, [...fields.map(f => f.label), 'Customer\'s name, and email or phone'].map(x => el('span', {}, x)))),
      el('div', {}, el('dt', {}, 'Then'), el('dd', {}, el('span', {}, 'It waits for you under Waiting for you')))));
    const row = el('div', { className: 'ra-row' }, button('Build it', async () => {
      row.querySelectorAll('button').forEach(b => { b.disabled = true; });
      try {
        server = await api('customroutes', { custom: [...server.custom, { title, fields }] }); drawAll();
        box.replaceChildren(el('small', { role: 'status' }, 'Built. It is on the map.'));
        if (!server.published) setTimeout(checkInfo);
      } catch (error) { row.querySelectorAll('button').forEach(b => { b.disabled = false; }); box.append(el('p', { className: 'gp-bad', role: 'alert' }, `Not built: ${error.message}`)); }
      down();
    }, true), button('Start again', () => startCustom()));
    box.append(row);
    rose(server.published ? 'Here is the route. Customers\' agents can use it as soon as you build it.' : 'Here is the route. Customers\' agents will see it once you publish.', box);
  }
  async function showCustom(c) {
    if (talking) return;
    go('chat'); await loadChat(); openChat(); clearOffers(); asked = ''; waiting = null;
    const box = el('div', { className: 'ra-offer' });
    const row = el('div', { className: 'ra-row' }, button('Remove it', async () => {
      row.querySelectorAll('button').forEach(b => { b.disabled = true; });
      try { server = await api('customroutes', { custom: server.custom.filter(x => x.id !== c.id) }); drawAll(); box.replaceChildren(el('small', { role: 'status' }, 'Removed. Agents cannot ask for it any more.')); }
      catch (error) { row.querySelectorAll('button').forEach(b => { b.disabled = false; }); box.append(el('p', { className: 'gp-bad', role: 'alert' }, `Not removed: ${error.message}`)); }
      down();
    }));
    box.append(row);
    rose(`${c.title}. Agents send ${[...c.fields.map(f => f.label.toLowerCase()), 'the customer\'s name and email or phone'].join(', ')}. It waits for you.`, box);
  }

  // ---- tools: what is connected, and a search over everything that could be ----
  let book = null, ending = '', forBooking = false;
  const finder = el('input', { type: 'search', placeholder: 'Search tools', 'aria-label': 'Search tools', autocomplete: 'off' }), mineBox = el('div', { className: 'tl' }), foundBox = el('div', { className: 'tl' });
  const toolLogoOf = (slug, name) => { const img = el('img', { src: `https://logos.composio.dev/api/${encodeURIComponent(slug)}`, alt: '', loading: 'lazy' }), box = el('span', { className: 'tl-logo' }, img); img.onerror = () => box.replaceChildren(name.slice(0, 1).toUpperCase()); return box; };
  const nameFor = slug => book?.all.find(t => t[0] === slug)?.[1] || nameOf(slug);
  // Each MCP server has its own tool connections. A tool connects with a sign-in, or with details the owner types here
  // (an API key, a token, a user name and password). Those go once to the server and on to the tool service; nothing keeps them.
  let asking = null, waitingFor = '', moving = false;
  async function connectTool(slug, name) {
    asking = { slug, name, ways: null, mode: '', error: '', inputs: {} }; drawTools();
    try { asking.ways = (await api('toolways', { toolkit: slug })).ways; asking.mode = asking.ways[0]?.mode ?? ''; }
    catch (error) { asking.ways = []; asking.error = error.message; }
    if (asking?.slug === slug) drawTools();
  }
  // Until the sign-in in the other tab is done, look again when the owner comes back, and every few seconds for a while.
  let watchUntil = 0;
  const watchSignIn = slug => { waitingFor = slug; watchUntil = Date.now() + 5 * 60_000; };
  window.addEventListener('focus', () => { if (waitingFor) load(); });
  setInterval(() => { if (waitingFor && Date.now() < watchUntil && !document.hidden) load(); }, 4000);
  function askRow() {
    const a = asking, name = a.name;
    if (!a.ways) return el('div', { className: 'tl-row asking', 'data-tool': a.slug }, el('p', { role: 'status' }, `Checking how ${name} connects…`));
    const cancel = button('Cancel', () => { asking = null; drawTools(); });
    if (!a.ways.length) return el('div', { className: 'tl-row asking', 'data-tool': a.slug }, el('p', {}, a.error || `${name} needs its own developer app to connect, which Rose cannot set up yet.`), el('div', { className: 'ra-row' }, cancel));
    const way = a.ways.find(w => w.mode === a.mode) ?? a.ways[0];
    const pick = a.ways.length > 1 && el('div', { className: 'tl-ways', role: 'group', 'aria-label': `How to connect ${name}` }, ...a.ways.map(w => {
      const b = button(w.oauth ? 'Sign in' : w.label, () => { a.mode = w.mode; a.error = ''; drawTools(); }); b.setAttribute('aria-pressed', String(w.mode === way.mode)); return b; }));
    const inputs = way.fields.map(f => {
      const key = `${way.mode}:${f.name}`;
      a.inputs[key] ??= el('input', { type: f.secret ? 'password' : 'text', autocomplete: f.secret ? 'new-password' : 'off', spellcheck: false, required: f.required, value: f.value ?? '', id: `tl-f-${f.name}` });
      return el('label', { className: 'tl-field', htmlFor: `tl-f-${f.name}` }, el('span', {}, f.label, !f.required && el('small', {}, ' optional')), a.inputs[key], f.about && el('small', {}, f.about));
    });
    const go = el('button', { type: 'submit', className: 'ra-button primary' }, way.oauth ? `Sign in to ${name}` : `Connect ${name}`);
    const form = el('form', { className: 'tl-row asking tl-ask', 'data-tool': a.slug, onsubmit: async event => {
      event.preventDefault();
      const values = Object.fromEntries(way.fields.map(f => [f.name, a.inputs[`${way.mode}:${f.name}`].value]).filter(([, v]) => v.trim()));
      // The sign-in page opens in a new tab. It is opened now, while the click still counts, so it is not blocked.
      const tab = way.oauth ? window.open('', '_blank') : null;
      if (tab) tab.opener = null; // the other site gets no hold on this page
      go.disabled = true; a.error = '';
      try {
        const out = await api('connect', { toolkit: a.slug, mode: way.mode, values });
        if (out.url) { if (tab) tab.location.href = out.url; else window.open(out.url, '_blank', 'noopener'); asking = null; watchSignIn(a.slug); drawTools(); return; }
        tab?.close(); server = out; asking = null; saved = out.connected ? `${name} is connected to this server.` : `${name} did not finish connecting. Try again.`; if (out.connected) finder.value = ''; drawSide(); drawAll();
      } catch (error) { tab?.close(); a.error = error.message; go.disabled = false; drawTools(); }
    } },
      el('p', {}, way.oauth ? `${name} opens in a new tab to sign in. It connects to this MCP server only.` : `Connects to this MCP server only. What you type goes straight to ${name}'s connection and is not shown or kept here.`),
      pick, ...inputs, a.error && el('p', { className: 'gp-bad', role: 'alert' }, a.error), el('div', { className: 'ra-row' }, go, cancel));
    return form;
  }
  // The account's first server may still be on the tools connected to the whole Rose account, from before.
  function sharedBox() {
    const lost = server.apps.map(nameFor), cal = server.apps.includes('googlecalendar') && bookingOn();
    if (!moving) return el('div', { className: 'tl-shared' }, el('p', {}, 'This server still uses the tools connected to your whole Rose account, which Rose on your website uses too. Give it its own connections to add tools here.'),
      el('div', { className: 'ra-row' }, button('Use separate connections', () => { moving = true; drawSide(); }, true)));
    return el('div', { className: 'tl-shared open', role: 'alertdialog', 'aria-label': 'Use separate connections' }, el('h3', {}, 'Give this server its own connections?'),
      el('ul', {}, el('li', {}, lost.length ? `It starts with no tools. ${lost.join(', ')} ${lost.length === 1 ? 'stays' : 'stay'} connected to your Rose account, just not to this server.` : 'It starts with no tools.'),
        cal ? el('li', { className: 'warn' }, 'Booking turns off until you connect a calendar to this server. Bookings already made stay, and can still be cancelled.') : null,
        el('li', {}, 'Your other MCP servers already have their own.')),
      el('div', { className: 'ra-row' }, button('Use separate connections', act(async () => { const out = await api('separate'); server = out; moving = false; return out.lost?.length ? `This server has its own connections now. Connect what it needs below.` : 'This server has its own connections now.'; }), true),
        button('Cancel', () => { moving = false; drawSide(); })));
  }
  const CALENDARS = ['googlecalendar', 'outlook', 'calendly', 'cal', 'zoho_calendar', 'acuity_scheduling'];
  const openTools = (query = '', booking = false) => { finder.value = query; forBooking = booking; go('tools'); if (!query) finder.focus(); };
  async function loadTools() { try { book = await api('tools'); } catch (error) { book = { all: [], error: error.message }; } if (at === 'tools') drawTools(); }
  function drawTools() {
    const mine = server.apps;
    if (waitingFor && mine.includes(waitingFor)) { waitingFor = ''; finder.value = ''; }
    mineBox.replaceChildren(...(mine.length ? mine.map(slug => {
      const name = nameFor(slug), used = slug === 'googlecalendar' && bookingOn();
      if (ending === slug) return el('div', { className: 'tl-row asking' }, el('p', {}, server.toolsShared ? `Disconnect ${name}? ${used ? 'Booking stops working. ' : ''}It is your Rose account's, so Rose on your website stops using it too.` : `Disconnect ${name} from this server? ${used ? 'Booking stops working. ' : ''}Your other servers are not affected.`), el('div', { className: 'ra-row' },
        button('Disconnect', act(async () => { server = await api('disconnect', { toolkit: slug }); ending = ''; window.refreshBackendConnections?.(false); drawTools(); return `${name} is disconnected.`; }), true), button('Keep it', () => { ending = ''; drawTools(); })));
      return el('div', { className: 'tl-row', 'data-tool': slug }, toolLogoOf(slug, name), el('span', {}, el('strong', {}, name), el('small', {}, used ? 'Used by Book a time' : 'Private, no route uses it')), button('Disconnect', () => { ending = slug; drawTools(); }));
    }) : [el('p', { className: 'tl-none' }, 'Nothing connected yet.')]));
    if (!book) return foundBox.replaceChildren(el('p', { className: 'tl-none', role: 'status' }, 'Loading tools…'));
    if (book.error) return foundBox.replaceChildren(el('p', { className: 'gp-bad', role: 'alert' }, book.error));
    const q = finder.value.trim().toLowerCase(), rank = ([, name, , about]) => { const n = name.toLowerCase(); return n === q ? 0 : n.startsWith(q) ? 1 : n.includes(` ${q}`) ? 2 : n.includes(q) ? 3 : q.length > 3 && about.includes(q) ? 4 : 9; };
    const hits = book.all.filter(t => !mine.includes(t[0])).map((t, i) => ({ t, i, r: q ? rank(t) : 0 })).filter(h => h.r < 9 && (q || h.t[2])).sort((a, b) => b.t[2] - a.t[2] || a.r - b.r || a.i - b.i).slice(0, q ? 30 : 12);
    if (server.toolsShared) return foundBox.replaceChildren(sharedBox());
    const row = ([slug, name, easy], sub = '') => asking?.slug === slug ? askRow() : waitingFor === slug ? el('div', { className: 'tl-row asking', 'data-tool': slug }, el('p', { role: 'status' }, `Finish signing in to ${name} in the new tab. It shows here once it is connected.`), el('div', { className: 'ra-row' }, button('Check again', () => load()), button('Stop waiting', () => { waitingFor = ''; drawTools(); }))) : el('div', { className: `tl-row${easy ? '' : ' off'}`, 'data-tool': slug }, toolLogoOf(slug, name), el('span', {}, el('strong', {}, name), (!easy || sub) && el('small', {}, easy ? sub : 'Not available yet')),
      easy && button('Connect', () => connectTool(slug, name)));
    // Setting up booking: the popular calendars first. Only ones this server can really connect are shown.
    if (forBooking && !q) {
      const cals = CALENDARS.map(slug => book.all.find(t => t[0] === slug)).filter(t => t && !mine.includes(t[0]));
      if (cals.length) return foundBox.replaceChildren(el('p', { className: 'tl-sub' }, 'Popular calendars'), ...cals.map(t => row(t, t[0] === 'googlecalendar' ? 'Works with Book a time' : 'Book a time uses Google Calendar for now')), el('p', { className: 'tl-sub' }, 'Or search above for any other tool.'));
    }
    foundBox.replaceChildren(...(hits.length ? hits.map(({ t }) => row(t)) : [el('p', { className: 'tl-none' }, book.all.length ? `No tool called "${finder.value.trim()}".` : 'No tools can be connected here right now.')]));
  }
  finder.addEventListener('input', () => drawTools());
  const toolsView = () => { drawTools(); return [back('Manage connections'), el('h2', { className: 'tl-h' }, 'Connected'), mineBox, note(), el('h2', { className: 'tl-h' }, 'Add a tool'),
    !server.toolsShared && finder, foundBox]; };
  const quoteView = () => {
    const max = el('input', { type: 'number', min: 0, value: server.maxAmount, id: 'q-max' });
    return [back('Ask for a quote'), el('p', { className: 'wg2-jobs-lead' }, 'You send the price. The customer has to agree before it counts.'),
      field('Send listed prices by themselves, up to ($)', max, 'Blank: you answer every quote.'),
      el('div', { className: 'ra-row' }, button(server.quote ? 'Save' : 'Add it', act(async () => { await saveRules({ quote: true, maxAmount: max.value === '' ? '' : Number(max.value) }); return 'Saved. It is on.'; }), true),
        server.quote && button('Remove', act(async () => { await saveRules({ quote: false }); return 'Removed.'; }))), note()];
  };
  const callbackView = () => [back('Ask for a call back'), el('p', { className: 'wg2-jobs-lead' }, 'Agents send a name, a way to reach them and why. You get in touch.'),
    el('div', { className: 'ra-row' }, button(server.callback ? 'Remove' : 'Add it', act(async () => { const on = !server.callback; await saveRules({ callback: on }); return on ? 'Added.' : 'Removed.'; }), !server.callback)), note()];

  // ---- booking rules. Every field starts empty: nothing is decided for the owner. ----
  const DAYS = [['mon', 'Mon'], ['tue', 'Tue'], ['wed', 'Wed'], ['thu', 'Thu'], ['fri', 'Fri'], ['sat', 'Sat'], ['sun', 'Sun']];
  const blank = () => ({ calendarId: '', calendarName: '', timezone: '', services: [{ name: '', minutes: '' }], hours: {}, noticeHours: '', daysAhead: '', gapMinutes: '', perDay: '', approval: '' });
  function startBooking() {
    draft ??= { ...blank(), ...structuredClone(server?.booking.rules ?? {}) };
    if (server?.apps.includes('googlecalendar') && !Array.isArray(calendars)) {
      calendars = 'loading';
      api('calendars').then(r => { calendars = r.calendars; }, error => { calendars = null; formError = `Your calendars could not be listed: ${error.message}`; }).then(() => { if (at === 'booking') drawSide(); });
    }
  }
  const field = (label, control, hint) => el('label', { className: 'wg2-field' }, el('span', {}, label), control, hint && el('small', {}, hint));
  const bind = (key, props = {}) => { const box = el('input', { value: draft[key] ?? '', ...props }); box.oninput = () => { draft[key] = box.value; }; return box; };
  const saveBooking = on => act(async () => {
    await api('savebooking', { rules: { ...draft, on } });
    draft = null; await load(); startBooking();
    return on ? (server.published ? 'Saved. Customers\' agents can book inside these rules now.' : 'Saved. Last step: check your info, so agents can reach you.') : 'Booking is off. Bookings already made stay in your calendar.';
  });
  function bookingView() {
    const lead = el('p', { className: 'wg2-jobs-lead' }, 'Agents only see open times, never your events. They can only cancel bookings they made.');
    if (!server.apps.includes('googlecalendar')) return [back('Book a time'), lead, el('div', { className: 'ra-row' }, button('Set it up in the chat', bookingChat, true)), note()];
    startBooking();
    const list = Array.isArray(calendars) ? calendars : [];
    const pick = el('select', {}, el('option', { value: '' }, calendars === 'loading' ? 'Loading your calendars…' : 'Pick a calendar'), [...list, ...(draft.calendarId && !list.some(c => c.id === draft.calendarId) ? [{ id: draft.calendarId, name: draft.calendarName || 'Saved calendar' }] : [])].map(c => el('option', { value: c.id }, c.name)));
    pick.value = draft.calendarId;
    pick.onchange = () => { const c = list.find(x => x.id === pick.value); draft.calendarId = pick.value; draft.calendarName = c?.name ?? ''; if (c?.timezone && !draft.timezone) draft.timezone = c.timezone; drawSide(); };
    const zone = el('select', {}, el('option', { value: '' }, 'Pick your time zone'), [...new Set([...(draft.timezone ? [draft.timezone] : []), ...Intl.supportedValuesOf('timeZone')])].map(z => el('option', { value: z }, words(z))));
    zone.value = draft.timezone; zone.onchange = () => { draft.timezone = zone.value; };
    // Neither is picked until the owner picks one.
    const choice = (value, label, sub) => { const r = el('input', { type: 'radio', name: 'wg2-approval', value, checked: draft.approval === value }); r.onchange = () => { draft.approval = value; };
      return el('label', { className: 'wg2-choice' }, r, el('span', {}, el('strong', {}, label), el('small', {}, sub))); };
    const service = (s, i) => { const name = el('input', { value: s.name, placeholder: 'Service name', 'aria-label': 'Service name' }), minutes = el('input', { type: 'number', value: s.minutes, placeholder: 'Minutes', 'aria-label': 'How many minutes it takes' });
      name.oninput = () => { s.name = name.value; }; minutes.oninput = () => { s.minutes = minutes.value; };
      return el('div', { className: 'wg2-service' }, name, minutes, draft.services.length > 1 && el('button', { type: 'button', 'aria-label': 'Remove this service', onclick: () => { draft.services.splice(i, 1); drawSide(); } }, '×')); };
    // Days are chips; only open days get a row with their hours.
    const chip = ([key, label]) => { const tick = el('input', { type: 'checkbox', checked: Boolean(draft.hours[key]) });
      // A newly ticked day copies the day before it, once the owner has given one.
      tick.onchange = () => { if (tick.checked) draft.hours[key] = { ...(Object.values(draft.hours).at(-1) ?? { from: '', to: '' }) }; else delete draft.hours[key]; drawSide(); };
      return el('label', { className: 'wg2-chip' }, tick, label); };
    const hours = ([key, label]) => { const h = draft.hours[key]; if (!h) return null;
      const time = end => { const box = el('input', { type: 'time', value: h[end] ?? '', 'aria-label': `${label} ${end === 'from' ? 'opens' : 'closes'}` }); box.oninput = () => { h[end] = box.value; }; return box; };
      return el('div', { className: 'wg2-day' }, el('b', {}, label), time('from'), el('span', {}, 'to'), time('to')); };
    const step = (n, title, ...kids) => el('section', { className: 'wg2-step' }, el('h2', {}, el('i', {}, String(n)), title), ...kids);
    const on = bookingOn(), open = DAYS.filter(([key]) => draft.hours[key]);
    return [back('Book a time'), lead,
      step(1, 'Where bookings go', field('Calendar', pick), field('Time zone', zone)),
      step(2, 'What they can book', el('div', { className: 'wg2-services' }, draft.services.map(service)),
        el('button', { type: 'button', className: 'wg2-add', onclick: () => { draft.services.push({ name: '', minutes: '' }); drawSide(); } }, '+ Add another service')),
      step(3, 'When you are open', el('div', { className: 'wg2-chips' }, DAYS.map(chip)),
        open.length ? el('div', { className: 'wg2-days' }, open.map(hours)) : el('p', { className: 'wg2-hint' }, 'Tick the days you take bookings.')),
      step(4, 'Limits', el('div', { className: 'wg2-pair' }, field('Notice you need (hours)', bind('noticeHours', { type: 'number', min: 0 })), field('Gap between (minutes)', bind('gapMinutes', { type: 'number', min: 0 })),
        field('How far ahead (days)', bind('daysAhead', { type: 'number', min: 1 })), field('Most in a day', bind('perDay', { type: 'number', min: 1, placeholder: 'No limit' })))),
      step(5, 'When an agent books', el('div', { className: 'wg2-choices' }, choice('auto', 'Goes straight in my calendar', 'Inside the rules above.'), choice('ask', 'Waits for my OK', 'It shows under Waiting for you.'))),
      on && el('div', { className: 'wg2-preview' }, el('strong', {}, 'See what a customer\'s agent sees'),
        el('div', { className: 'ra-row' }, server.booking.rules.services.map(s => button(s.name, act(async () => { preview = await api('opentimes', { service: s.name }); })))),
        preview && (preview.times.length ? el('ul', {}, preview.times.slice(0, 8).map(t => el('li', {}, new Date(t).toLocaleString([], { timeZone: preview.timezone, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })))) : el('p', {}, 'No open times in the next two weeks.'))),
      el('div', { className: 'wg2-actions' }, note(), el('div', { className: 'ra-row' }, button(on ? 'Save' : 'Save and turn on', saveBooking(true), true), on && button('Remove', saveBooking(false))))];
  }

  // ---- right: the server, and what stays behind it ----
  const SVG = 'http://www.w3.org/2000/svg', wires = document.createElementNS(SVG, 'svg');
  wires.setAttribute('class', 'gp-wires');
  // Left to right: customers' agents, the business's MCP server, the tools that stay behind it. Below: what needs the owner.
  const hub = el('section', { className: 'ms-hub', 'aria-label': 'Your MCP server' }), cards = el('div', { className: 'ms-apps' });
  const visitors = el('section', { className: 'ms-agents', 'aria-label': 'Customers\' agents' }), below = el('div', { className: 'ms-below' });
  const sheet = el('div', { className: 'gp-sheet' }, wires, el('div', { className: 'ms-grid' }, visitors, hub, cards), below), board = el('div', { className: 'ws gp', 'aria-label': 'MCP server' }, sheet);
  right.prepend(board);
  const barEnd = el('div', { className: 'ms-bar-end' });
  board.before(el('div', { className: 'ms-bar' }, barEnd));

  const waitingRequests = () => server.requests.filter(r => r.state === 'waiting_on_business');
  // A price typed but not sent yet survives the page refreshing itself.
  const prices = new Map();
  function requestCard(r) {
    const amount = el('input', { type: 'number', placeholder: 'Price ($)', 'aria-label': 'Price in dollars', value: prices.get(r.id) ?? '', oninput: event => prices.set(r.id, event.target.value) }), { contact, contact_consent, ...facts } = r.details;
    const answer = (action, extra = {}) => async () => { if (busy) return; busy = true; try { await api('act', { id: r.id, action, version: r.version, ...extra }); trouble = ''; } catch (error) { trouble = error.message; } busy = false; await load(); };
    const quote = r.type === 'quote_request', own = r.type === 'custom_request' ? (server.custom ?? []).find(c => c.id === r.details.route) : null;
    const { route, ...shown } = facts, label = k => own?.fields.find(f => f.name === k)?.label.toLowerCase() ?? words(k);
    return el('article', { className: 'ms-ask' }, el('p', { className: 'ms-ask-kind' }, `${quote ? 'Quote' : r.type === 'custom_request' ? own?.title ?? 'Request' : 'Call back'}${r.test ? ' · test' : ''}`), el('p', { className: 'ms-ask-title' }, contact?.name ?? ''),
      el('ul', { className: 'ms-args' }, [...Object.entries(r.type === 'custom_request' ? shown : facts), ['reach them at', contact?.email || contact?.phone || '']].map(([k, v]) => el('li', {}, el('b', {}, label(k)), ' ', typeof v === 'string' ? v : JSON.stringify(v)))),
      el('div', { className: 'ra-row' }, quote && amount, button(quote ? 'Send price' : 'I will call', () => { if (quote && amount.value === '') return amount.focus(); return answer('approve', { terms: quote ? { amount: Number(amount.value) } : { note: 'The business will get in touch' } })(); }, true), button('Decline', answer('reject'))));
  }
  // A big logo from the website is made icon-sized once, and the small one is kept.
  let shrinking = false;
  async function shrinkLogo() {
    if (shrinking) return;
    shrinking = true;
    try {
      const img = new Image(); img.src = (await api('logo')).logo; await img.decode();
      const w = img.naturalWidth || 160, h = img.naturalHeight || 160, k = Math.min(1, 160 / Math.max(w, h)), canvas = el('canvas', { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) });
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      server = await api('savelogo', { logo: canvas.toDataURL('image/png') }); drawHub();
    } catch (error) { console.warn('The logo could not be made smaller', error); }
  }
  const logoSrc = () => (/^data:image\//.test(server.logo ?? '') && server.logo) || document.querySelector('header.top .brand img')?.src || 'logos/wildrose.png';
  const keysForCustomers = () => server.keys.filter(k => !k.apps).length;
  const panel = (title, ...kids) => el('section', { className: 'ms-panel' }, el('h3', {}, title), ...kids);
  function agentsView() {
    const open = server.published && !server.paused;
    return [icon('agents'), el('h3', {}, 'Customers\' agents'), el('p', { className: `ms-reach${open ? ' on' : ''}` }, open ? 'Can reach you' : server.paused ? 'Paused' : 'Not published yet')];
  }
  // A route is one thing customers' agents can do, added through Rose. Only added routes are drawn.
  const routes = () => [...ACTIONS.filter(a => a.on()), ...customs().map(c => ({ id: c.id }))];
  const limit = () => server.maxAmount !== '' && server.maxAmount != null;
  const subOf = a => (a.id === 'quote' && limit() ? `Sends prices up to $${server.maxAmount}` : a.id === 'booking' ? (server.booking.rules.approval === 'ask' ? 'Waits for your OK' : 'Straight into your calendar') : a.id === 'answers' ? `${server.facts} ${server.facts === 1 ? 'fact' : 'facts'}` : a.line);
  const door = a => el('li', { className: `ms-door on${at === a.id ? ' open' : ''}`, 'data-route': a.id },
    el('button', { type: 'button', className: 'ms-door-main', onclick: () => go(a.id) }, icon(a.id), el('span', {}, el('strong', {}, a.title), el('small', {}, subOf(a))), el('b', { 'aria-hidden': 'true' }, '›')));
  // What could be added next: only things that really work.
  // Pressing one starts the conversation with Rose; she builds the route.
  function possible() {
    // One card for each thing agents can do. Rose works out everything it needs, so nothing is split up here,
    // and no tool is named until the owner has connected one.
    const out = [], add = (id, title, line, text) => out.push({ id, title, line, text });
    if (!bookingOn()) add('booking', 'Book a time', 'Services, hours and calendar', 'Help me set up booking for customers\' agents');
    if (!server.quote) add('quote', 'Ask for a quote', 'You send the price, or Rose does', 'Let customers\' agents ask for a quote');
    if (!server.callback) add('callback', 'Ask for a call back', 'You get in touch', 'Let customers\' agents ask me to call back');
    if (!server.published) add('answers', 'Get answers', 'From info you approve', '');
    if (Array.isArray(server.custom)) add('other', 'Custom route', 'Anything else they can ask for', '');
    return out;
  }
  function maybeView() {
    const list = possible();
    return list.length ? [el('section', { className: 'ms-maybe', 'aria-label': 'Possible routes' }, el('h3', {}, 'Possible routes'),
      ...list.map(m => el('button', { type: 'button', className: 'ms-ghost', 'data-maybe': m.title, onclick: () => { if (m.id === 'answers') return checkInfo(); if (m.id === 'other') return startCustom(); if (m.id === 'booking') return bookingChat(); go('chat'); say(m.text); } }, icon(m.id), el('span', {}, el('strong', {}, m.title), el('small', {}, m.line)), el('b', { 'aria-hidden': 'true' }, '+'))))] : [];
  }
  // What Rose knows the business from. Pressing it reads the website again (the server allows once a minute).
  function siteLine() {
    const site = server.site;
    if (!server.website || !site) return null;
    const host = site.host || server.website.replace(/^https?:\/\/(www\.)?/i, '').split('/')[0];
    const label = site.reading ? `Reading ${host}…` : site.error ? `Could not read ${host}: ${site.error}` : site.readAt ? `Read from ${host}` : `Read ${host}`;
    return el('button', { type: 'button', className: `ms-site${site.error ? ' bad' : ''}`, disabled: Boolean(site.reading) || busy, title: 'Read the website again',
      onclick: () => { server.site.reading = true; drawHub(); return then('readsite'); } }, label);
  }
  function hubView() {
    const list = ACTIONS.filter(a => a.on()), state = server.paused ? 'paused' : server.published ? 'on' : '';
    return [
      el('div', { className: 'ms-title' }, el('span', { className: 'ms-mark' }, el('img', { src: logoSrc(), alt: '' })), el('div', {}, el('h2', {}, server.name), el('span', {}, 'MCP server'))),
      el('p', { className: `ms-status ${state}` }, el('i'), server.paused ? 'Paused' : server.published ? 'Open to customers\' agents' : 'Not published yet'),
      // What Rose knows the business from. The server reads the website; the host comes from it, as text.
      siteLine(),
      // Where customers' agents reach this server. Pressing it opens everything needed to share it.
      el('button', { type: 'button', className: `ms-addr${at === 'info' ? ' open' : ''}`, onclick: () => go('info') }, el('small', {}, 'MCP address'), el('span', {}, server.endpoint.replace(/^https:\/\//, '')), el('b', { 'aria-hidden': 'true' }, '›')),
      el('h3', {}, list.length || customs().length ? 'Routes' : 'No routes yet'),
      list.length || customs().length ? el('ul', { className: 'ms-doors' }, list.map(door), customs().map(c => el('li', { className: 'ms-door on', 'data-route': c.id },
        el('button', { type: 'button', className: 'ms-door-main', onclick: () => showCustom(c) }, icon('other'), el('span', {}, el('strong', {}, c.title), el('small', {}, 'Waits for you')), el('b', { 'aria-hidden': 'true' }, '›'))))) : el('p', { className: 'ms-hint' }, 'Pick a possible route, or tell Rose.'),
      trouble && el('p', { className: 'gp-bad', role: 'alert' }, trouble),
    ].filter(Boolean);
  }
  const connectAgent = async () => {
    if (talking || !server) return;
    go('chat'); await loadChat(); openChat(); clearOffers();
    const bubble = turn('rose', 'Making a key for a customer\'s agent…'); down();
    const slug = server.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'my-business';
    let command;
    try { command = `claude mcp add --transport http ${slug} ${server.endpoint} --header "Authorization: Bearer ${(await api('key', { name: 'Customer\'s agent' })).key}"`; } catch (error) { say_(bubble, `I could not make a key: ${error.message}`); return down(); }
    say_(bubble, server.published ? 'Paste this into Claude Code to try it as a customer\'s agent. The key is shown once, so copy it now.' : 'Paste this into Claude Code to try it as a customer\'s agent once you publish. The key is shown once, so copy it now.');
    bubble.append(el('div', { className: 'ra-offer rc-key' }, el('code', {}, command), el('div', { className: 'ra-row' }, button('Copy', event => { navigator.clipboard.writeText(command).then(() => { event.target.textContent = 'Copied'; }, () => { event.target.textContent = 'Select and copy it'; }); }, true))));
    down(); await load();
  };
  const barView = () => [button('Manage connections', () => openTools()), button(server.paused ? 'Resume' : 'Pause all', () => then('pause', { paused: !server.paused }))];
  function belowView() {
    const waiting = server.booking.bookings.filter(b => b.state === 'waiting'), coming = server.booking.bookings.filter(b => b.state === 'confirmed' && b.end > Date.now()).sort((a, b) => a.start - b.start), unsure = server.booking.bookings.filter(b => ['confirming', 'cancelling'].includes(b.state)), asks = waitingRequests();
    return [
      (waiting.length || asks.length) ? el('section', { className: 'ms-panel ms-waiting', 'aria-label': 'Waiting for you' }, el('h3', {}, 'Waiting for you', el('b', {}, String(waiting.length + asks.length))), el('div', { className: 'ms-asks' },
        waiting.map(b => el('article', { className: 'ms-ask' }, el('p', { className: 'ms-ask-kind' }, 'Booking'), el('p', { className: 'ms-ask-title' }, `${b.service}: ${when(b)}`), el('ul', { className: 'ms-args' }, el('li', {}, el('b', {}, 'for'), ` ${b.contact.name}, ${b.contact.email || b.contact.phone}`), b.notes && el('li', {}, el('b', {}, 'notes'), ` ${b.notes}`)),
          el('div', { className: 'ra-row' }, button('Book it', () => run('answerbooking', { booking: b.id, approve: true }), true), button('Say no', () => run('answerbooking', { booking: b.id, approve: false }))))), asks.map(requestCard))) : null,
      unsure.length ? el('p', { className: 'gp-bad ms-wide' }, `${unsure.length} ${unsure.length === 1 ? 'booking is' : 'bookings are'} not settled yet. Check your calendar if this stays.`) : null,
      coming.length ? panel('Booked by customers\' agents', el('ul', { className: 'ms-list' }, coming.slice(0, 10).map(b => el('li', {}, el('span', {}, when(b), el('small', {}, `${b.service} · ${b.contact.name}, ${b.contact.email || b.contact.phone}`)),
        button('Cancel', () => { if (confirm(`Cancel ${b.contact.name}'s booking and take it out of your calendar? They are not told automatically.`)) run('cancelbooking', { booking: b.id }); }))))) : null,
      server.activity.length ? panel('Latest from agents', el('ul', { className: 'ms-list' }, server.activity.map(e => el('li', { className: e.kind === 'agent_call' ? '' : 'gp-bad' }, el('span', {}, words(e.detail.split(':')[0]).replace(/^./, c => c.toUpperCase()), el('small', {}, `${{ agent_call: 'Done', blocked: 'Refused', failed_call: 'Failed' }[e.kind]} · ${window.timeAgo(e.at)}`)))))) : null,
      server.keys.length ? panel('Keys', el('ul', { className: 'ms-list' }, server.keys.map(k => el('li', {}, el('span', {}, k.name, el('small', {}, `${k.apps ? 'Your own agent, from before. It can use tool calls you allowed.' : 'Customer\'s agent'} · added ${window.timeAgo(k.createdAt)}`)), button('Remove', () => then('revoke', { key: k.id })))))) : null,
    ].filter(Boolean);
  }
  // Where each route lands. Google Calendar says what agents can and never do there. Tools no route uses are not drawn.
  const lines = (list, kind) => el('ul', { className: 'wg2-can' }, list.map(t => el('li', { className: kind }, t)));
  const toolLogo = toolkit => { const logo = el('span', { className: 'gp-icon' }); logo.innerHTML = window.workflowLogoHtml(toolkit, nameOf(toolkit)); return logo; }; // the old page's own helper, which escapes
  function landings() {
    const on = new Set(routes().map(a => a.id)), out = [], waiting = waitingRequests().length + server.booking.bookings.filter(b => b.state === 'waiting').length;
    if (on.has('answers')) out.push(el('section', { className: 'ms-app', 'data-for': 'answers' }, el('header', {}, icon('answers'), el('div', {}, el('h3', {}, 'Your approved info'), el('span', {}, `${server.facts} things agents can say`)))));
    if (on.has('booking')) {
      const there = server.apps.includes('googlecalendar'), live = !server.paused && there;
      if (!there) out.push(el('section', { className: 'ms-app', 'data-for': 'booking' }, el('header', {}, icon('booking'), el('div', {}, el('h3', {}, 'No calendar connected'), el('span', {}, 'Booking is stopped until you connect it')), button('Connect', () => openTools('', true)))));
      else       out.push(el('section', { className: `ms-app${live ? ' live' : ''}`, 'data-for': 'booking', 'data-app': 'googlecalendar', 'aria-label': nameOf('googlecalendar') },
        el('header', {}, toolLogo('googlecalendar'), el('div', {}, el('h3', {}, nameOf('googlecalendar')), el('span', {}, server.booking.rules.calendarName || 'Your calendar'))),
        el('div', { className: 'ms-two' },
          el('div', {}, el('h4', {}, 'Agents can'), lines(['See open times', 'Hold a time', server.booking.rules.approval === 'ask' ? 'Book, which waits for your OK' : 'Book inside your rules', 'Cancel their own booking'], 'yes')),
          el('div', {}, el('h4', {}, 'They never'), lines(['See your events', 'Change your events'], 'no')))));
    }
    if (on.has('quote') || on.has('callback') || customs().length) out.push(el('section', { className: 'ms-app', 'data-for': ['quote', 'callback', ...customs().map(c => c.id)].join(' ') }, el('header', {}, icon('callback'), el('div', {}, el('h3', {}, 'You'), el('span', {}, waiting ? `${waiting} waiting for you` : 'Requests wait for you, below')))));
    return out;
  }
  function drawHub() {
    // Redrawing must not lose a keyboard user's place on the switches.
    const held = hub.contains(document.activeElement) ? [document.activeElement.className, document.activeElement.getAttribute('aria-label') ?? document.activeElement.textContent] : hub.held;
    if (server) { hub.classList.toggle('paused', server.paused); hub.replaceChildren(...hubView()); visitors.replaceChildren(...agentsView()); below.replaceChildren(...belowView()); barEnd.replaceChildren(...barView()); const picked = document.activeElement?.dataset?.maybe; cards.replaceChildren(...landings(), ...maybeView()); if (picked) [...cards.querySelectorAll('.ms-ghost')].find(b => b.dataset.maybe === picked)?.focus({ preventScroll: true }); }
    else hub.replaceChildren(el('p', { className: trouble ? 'gp-bad' : '' }, trouble || 'Loading…'));
    hub.held = held;
    const again = held && (document.activeElement === document.body || hub.contains(document.activeElement)) && [...hub.querySelectorAll('button')].find(b => b.className === held[0] && (b.getAttribute('aria-label') ?? b.textContent) === held[1]);
    if (again && !again.disabled) { again.focus({ preventScroll: true }); hub.held = null; } else if (!again) hub.held = null;
    wire();
  }
  function drawAll() {
    crumbName.textContent = server?.name || '';
    drawHub();
    if (server?.bigLogo) shrinkLogo();
    if (at === 'tools' && server) drawTools();
    // The calendar the rules were waiting for is here: carry on where they left off.
    if (resume && server?.apps.includes('googlecalendar')) { resume = false; go('booking'); }
    if (calChat && server?.apps.includes('googlecalendar')) { calChat = false; waitingFor = ''; talkBox.querySelectorAll('.rc-cals').forEach(x => x.closest('.ra-offer').replaceWith(el('small', { role: 'status' }, 'Google Calendar is connected.'))); readCalendar(); }
    // A form someone is filling in is never redrawn under them.
    if (!drawn || (at === 'booking' && !(side.contains(document.activeElement) && document.activeElement.matches('input,select')))) drawSide();
    drawn = Boolean(server);
    const n = server ? waitingRequests().length + server.booking.bookings.filter(b => b.state === 'waiting').length : 0;
    document.title = n ? `(${n}) ${baseTitle}` : baseTitle;
    wire();
  }
  const baseTitle = document.title;
  let drawn = false, known = null;
  // Each route is a wire from customers' agents into the server, and on to where it lands. A new route draws itself in.
  function wire() {
    if (!server) return wires.replaceChildren();
    const box = sheet.getBoundingClientRect(), from = hub.getBoundingClientRect(), guest = visitors.getBoundingClientRect(), x = r => r - box.left, y = r => r - box.top;
    const beside = guest.width && guest.right < from.left && Math.abs(guest.top - from.top) < 4, now = new Set(routes().map(a => a.id)), fresh = known ? [...now].filter(id => !known.has(id)) : [];
    known = now;
    const open = server.published && !server.paused, out = [];
    const line = (d, live, grow) => { const path = document.createElementNS(SVG, 'path'); path.setAttribute('d', d); path.setAttribute('class', `${live ? 'live' : ''}${grow ? ' grow' : ''}`); return path; };
    for (const row of hub.querySelectorAll('[data-route]')) {
      const id = row.dataset.route, r = row.getBoundingClientRect(), ry = y(r.top + r.height / 2), grow = fresh.includes(id);
      if (beside) { const gx = x(guest.right), gy = y(guest.top) + 40, mid = (gx + x(from.left)) / 2; out.push(line(`M${gx} ${gy}H${mid}V${ry}H${x(from.left)}`, open, grow)); }
      const land = [...cards.querySelectorAll('[data-for]')].find(c => c.dataset.for.split(' ').includes(id));
      if (!land) continue;
      const t = land.getBoundingClientRect(); if (t.left <= from.right) continue;
      const lx = x(from.right), tx = x(t.left), ty = y(t.top) + Math.min(30, t.height / 2), mid = (lx + tx) / 2;
      out.push(line(`M${lx} ${ry}H${mid}V${ty}H${tx}`, !server.paused, grow));
    }
    // Possible routes hang off the server on one faint line.
    const ghosts = [...cards.querySelectorAll('.ms-ghost')].map(g => g.getBoundingClientRect()).filter(g => g.left > from.right);
    if (ghosts.length) {
      const lx = x(from.right), tx = x(ghosts[0].left), mid = (lx + tx) / 2 + 9, sy = y(from.bottom) - 22, ys = ghosts.map(g => y(g.top) + g.height / 2);
      const path = line(`M${lx} ${sy}H${mid}M${mid} ${Math.min(sy, ...ys)}V${Math.max(sy, ...ys)}${ys.map(v => `M${mid} ${v}H${tx}`).join('')}`, false, false);
      path.classList.add('maybe'); out.unshift(path);
    }
    wires.replaceChildren(...out);
  }
  new ResizeObserver(wire).observe(sheet);

  // ---- Rose's chat: she answers and proposes; a button does it ----
  // A button's message is a new topic: it never answers a question Rose asked earlier.
  const say = text => { waiting = null; asked = ''; input.value = text; document.getElementById('commandForm').requestSubmit(); };
  const LABEL = { quote: 'Quote requests', callback: 'Call back requests', paused: 'Pause everything', maxAmount: 'Send listed prices by themselves up to' };
  const shown = (key, value) => (typeof value === 'boolean' ? (value ? 'on' : 'off') : value === '' ? 'never, you answer each one' : `$${value}`);
  // Rose's offer to add a route builds it with one press. Booking rules she gathered are saved as they are;
  // anything still missing opens in the drawer on the map, with what the server said.
  // What the owner has said so far is kept with this server's chat on the server, so nothing is asked twice.
  const DAY = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' };
  const clock = t => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`; };
  const length = m => (m % 60 ? (m > 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`) : `${m / 60} ${m === 60 ? 'hour' : 'hours'}`);
  // Exactly what Build it will save, from the rules themselves and not from Rose's words.
  function rulesView(r) {
    const days = Object.keys(DAY).filter(d => r.hours?.[d]), groups = [];
    for (const d of days) { const t = `${clock(r.hours[d].from)} to ${clock(r.hours[d].to)}`, last = groups.at(-1); if (last?.t === t && Object.keys(DAY).indexOf(d) === last.end + 1) last.end += 1; else groups.push({ t, start: Object.keys(DAY).indexOf(d), end: Object.keys(DAY).indexOf(d) }); }
    const name = i => Object.values(DAY)[i], hours = groups.map(g => `${name(g.start)}${g.end > g.start ? ` to ${name(g.end)}` : ''}, ${g.t}`);
    const row = (label, ...lines) => el('div', {}, el('dt', {}, label), el('dd', {}, lines.map(l => el('span', {}, l))));
    return el('dl', { className: 'rc-rules' }, r.services ? row('Services', ...r.services.map(v => (v.minutes ? `${v.name}, ${length(v.minutes)}` : v.name))) : null, hours.length ? row('Hours', ...hours) : null,
      r.noticeHours === undefined ? null : row('Notice', r.noticeHours ? `At least ${r.noticeHours % 24 ? `${r.noticeHours} ${r.noticeHours === 1 ? 'hour' : 'hours'}` : `${r.noticeHours / 24} ${r.noticeHours === 24 ? 'day' : 'days'}`}` : 'None needed'), r.daysAhead === undefined ? null : row('How far ahead', `Up to ${r.daysAhead} ${r.daysAhead === 1 ? 'day' : 'days'}`),
      r.gapMinutes === undefined ? null : row('Between bookings', r.gapMinutes ? length(r.gapMinutes) : 'No gap'), r.perDay ? row('Most in a day', String(r.perDay)) : null, r.approval === undefined ? null : row('Approval', r.approval === 'ask' ? 'You OK each one' : 'Straight into your calendar'));
  }
  // Booking is set up here in the chat, one step at a time: connect the calendar, Rose reads it and suggests hours,
  // then services, limits, and Build it. The Book a time panel is only for changing it later.
  let calChat = false, bk = null;
  async function bookingChat() {
    if (talking || !server) return;
    go('chat'); await loadChat(); openChat(); clearOffers(); asked = ''; waiting = null;
    turn('owner', 'Set up booking.');
    if (server.apps.includes('googlecalendar')) return readCalendar();
    if (server.toolsShared) return rose('This server still uses your Rose account\'s tools. Give it its own connections first.', el('div', { className: 'ra-choices' }, button('Open Manage connections', () => openTools('', true), true)));
    const bubble = rose('First, connect the calendar bookings go in. Customers\' agents only ever see open times, never what is in it.');
    bubble.append(await calPicker()); down();
  }
  async function calPicker() {
    if (!book) await loadTools();
    const list = el('div', { className: 'tl rc-cals' }), search = el('input', { type: 'search', placeholder: 'Search tools', 'aria-label': 'Search tools', autocomplete: 'off' });
    const row = ([slug, name, easy]) => {
      const ok = slug === 'googlecalendar' && easy;
      return el('div', { className: `tl-row${ok ? '' : ' off'}`, 'data-tool': slug }, toolLogoOf(slug, name), el('span', {}, el('strong', {}, name), el('small', {}, ok ? 'Works with booking' : 'Not for booking yet')), ok && button('Connect', event => signIn(event.currentTarget, slug, name), true));
    };
    const draw = () => {
      const q = search.value.trim().toLowerCase(), all = book?.all ?? [];
      if (book?.error || !all.length) return list.replaceChildren(el('p', { className: 'tl-none' }, book?.error || 'No tools can be connected here right now.'));
      const hits = q ? all.filter(([, n, , about]) => n.toLowerCase().includes(q) || (q.length > 3 && String(about).toLowerCase().includes(q))).slice(0, 8) : CALENDARS.map(s => all.find(t => t[0] === s)).filter(Boolean);
      list.replaceChildren(...[!q && el('p', { className: 'tl-sub' }, 'Popular calendars'), ...(hits.length ? hits.map(row) : [el('p', { className: 'tl-none' }, `No tool called "${search.value.trim()}".`)])].filter(Boolean));
    };
    search.oninput = draw; draw();
    return el('div', { className: 'ra-offer rc-form' }, search, list);
  }
  async function signIn(btn, slug, name) {
    // The sign-in page opens in a new tab, opened now while the click still counts, so it is not blocked.
    const tab = window.open('', '_blank'); if (tab) tab.opener = null;
    btn.disabled = true;
    try {
      const way = (await api('toolways', { toolkit: slug })).ways.find(w => w.oauth);
      if (!way) throw new Error(`${name} cannot be signed in to here`);
      const out = await api('connect', { toolkit: slug, mode: way.mode, values: {} });
      calChat = true;
      if (out.url) {
        if (tab) tab.location.href = out.url; else window.open(out.url, '_blank', 'noopener');
        watchSignIn(slug); btn.closest('.ra-offer')?.remove();
        rose(`Finish signing in to ${name} in the new tab. I carry on here once it is connected.`, el('div', { className: 'ra-choices' }, button('Check again', () => load())));
        return;
      }
      tab?.close(); server = out; drawAll();
    } catch (error) { tab?.close(); btn.disabled = false; rose(`${name} did not connect: ${error.message}`); }
  }
  async function readCalendar() {
    const bubble = rose('Reading your calendar…');
    let g;
    try { g = await api('bookingguess'); } catch (error) {
      // An MCP server from before this step does not know it: set booking up by hand in the panel instead.
      if (/not found/i.test(error.message)) { say_(bubble, 'Reading your calendar needs the MCP server\'s update first. You can set booking up by hand for now.'); bubble.append(el('div', { className: 'ra-choices' }, button('Set it up by hand', () => go('booking'), true))); return down(); }
      say_(bubble, `I could not read your calendar: ${error.message}`);
      bubble.append(el('div', { className: 'ra-choices' }, button('Try again', () => { bubble.closest('.turn')?.remove(); readCalendar(); })));
      return down();
    }
    if (!g.calendars?.length) { say_(bubble, 'Your Google account has no calendar Rose can add bookings to.'); return down(); }
    if (!info) await loadInfo();
    // From the website: Services lines, and the names in Prices lines ("Drain clearing: $150").
    const known = [...new Set((info?.rows ?? []).flatMap(r => r.label === 'Services' ? [r.text.trim()] : r.label === 'Prices' ? [r.text.split(/[:–—-]\s*\$|\s\$|:/)[0].trim()] : []).filter(t => t.length >= 3 && t.length <= 80))];
    bk = { ...blank(), ...structuredClone(server.booking.rules ?? {}), calendarId: g.calendarId, calendarName: g.calendarName, timezone: g.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone, hours: g.hours ?? server.booking.rules?.hours ?? {}, known, found: g.services ?? [] };
    say_(bubble, g.hours ? `I read ${g.calendarName}. Over the last 4 weeks you were usually busy at these times, so I think these are your hours.` : `I read ${g.calendarName}, but it did not show a clear pattern. Tick the days you take bookings.`);
    bubble.append(hoursStep(g)); down();
  }
  const bad = (box, text) => { box.querySelector('.gp-bad')?.remove(); box.querySelector('.ra-row').before(el('p', { className: 'gp-bad', role: 'alert' }, text)); };
  // Days in a row with the same hours read as one: "Mon to Fri, 8:30 am to 4:30 pm".
  const hoursText = hours => { const keys = Object.keys(DAY), out = [];
    for (const d of keys.filter(k => hours[k])) { const t = `${clock(hours[d].from)} to ${clock(hours[d].to)}`, last = out.at(-1); if (last?.t === t && keys.indexOf(d) === last.end + 1) last.end += 1; else out.push({ t, start: keys.indexOf(d), end: keys.indexOf(d) }); }
    return out.map(g => `${DAY[keys[g.start]]}${g.end > g.start ? ` to ${DAY[keys[g.end]]}` : ''}, ${g.t}`).join('; '); };
  function hoursStep(g) {
    const cal = g.calendars.length > 1 && el('select', { 'aria-label': 'Calendar bookings go in', onchange: event => { const c = g.calendars.find(x => x.id === event.target.value); bk.calendarId = c.id; bk.calendarName = c.name; if (c.timezone) { bk.timezone = c.timezone; zone.textContent = c.timezone; } } },
      ...g.calendars.map(c => el('option', { value: c.id, selected: c.id === bk.calendarId }, c.name)));
    const zone = el('b', {}, bk.timezone);
    const rows = Object.keys(DAY).map(d => {
      const h = bk.hours[d], on = el('input', { type: 'checkbox', checked: Boolean(h), 'aria-label': DAY[d] });
      const from = el('input', { type: 'time', value: h?.from ?? '09:00', step: 900, 'aria-label': `${DAY[d]} from` }), to = el('input', { type: 'time', value: h?.to ?? '17:00', step: 900, 'aria-label': `${DAY[d]} to` });
      return { d, on, from, to, node: el('div', { className: 'rc-day' }, el('label', {}, on, el('span', {}, DAY[d])), from, el('i', {}, 'to'), to) };
    });
    const box = el('div', { className: 'ra-offer rc-form' }, cal && el('label', { className: 'rc-line' }, el('span', {}, 'Calendar'), cal), el('p', { className: 'rc-line' }, el('span', {}, 'Time zone'), zone),
      el('div', { className: 'rc-days' }, rows.map(r => r.node)),
      el('div', { className: 'ra-row' }, button('These are my hours', () => {
        const hours = {};
        for (const r of rows) if (r.on.checked) { if (!(r.from.value && r.to.value && r.from.value < r.to.value)) return bad(box, `${DAY[r.d]}: the start must be before the end.`); hours[r.d] = { from: r.from.value, to: r.to.value }; }
        if (!Object.keys(hours).length) return bad(box, 'Tick at least one day.');
        bk.hours = hours; box.remove(); turn('owner', hoursText(hours)); servicesStep();
      }, true)));
    return box;
  }
  // Every service Rose found, once each: what was set before, the business's tools, its website, then repeating calendar events.
  // Calendar ones start unticked: a repeating event is not always something customers book.
  function serviceList() {
    const all = new Map(), add = (name, minutes, why, on) => { const key = name.toLowerCase(), had = all.get(key); if (had) { had.minutes ??= minutes; if (why && !had.why.includes(why)) had.why.push(why); had.on ||= on; } else all.set(key, { name, minutes: minutes ?? null, why: why ? [why] : [], on }); };
    for (const s of bk.services ?? []) if (s.name) add(s.name, s.minutes || null, '', true);
    for (const f of bk.found.filter(f => f.from !== 'your calendar')) add(f.name, f.minutes, `from ${nameFor(f.from)}`, true);
    for (const name of bk.known) add(name, null, 'from your info', true);
    for (const f of bk.found.filter(f => f.from === 'your calendar')) add(f.name, f.minutes, `${f.seen} times in your calendar`, false);
    return [...all.values()].slice(0, 20).map(v => ({ ...v, why: v.why.join(', ') }));
  }
  function servicesStep() {
    const rows = el('div', { className: 'rc-svc' });
    const row = (name, on, minutes = '', why = '') => {
      const tick = el('input', { type: 'checkbox', checked: on, 'aria-label': name }), mins = el('input', { type: 'number', min: 5, max: 720, step: 5, value: minutes, placeholder: '60', 'aria-label': `Minutes for ${name}` });
      const r = el('div', { className: 'rc-svc-row' }, el('label', {}, tick, el('span', {}, name, why && el('small', {}, why))), mins, el('small', {}, 'min')); r.v = { name, tick, mins }; return r;
    };
    rows.append(...serviceList().map(v => row(v.name, v.on, v.minutes ?? '', v.why)));
    const more = el('input', { type: 'text', maxLength: 80, placeholder: 'Add something else', 'aria-label': 'Add something customers can book' });
    const add = () => { const name = more.value.trim(); if (!name) return more.focus(); if (![...rows.children].some(r => r.v.name.toLowerCase() === name.toLowerCase())) rows.append(row(name, true)); more.value = ''; rows.lastChild.querySelector('input[type=number]').focus(); };
    more.onkeydown = event => { if (event.key === 'Enter') { event.preventDefault(); add(); } };
    const box = el('div', { className: 'ra-offer rc-form' }, rows, el('div', { className: 'rc-add' }, more, button('Add', add)),
      el('div', { className: 'ra-row' }, button('Next', () => {
        const picked = [...rows.children].map(r => r.v).filter(v => v.tick.checked);
        if (!picked.length) return bad(box, 'Tick or add at least one thing customers can book.');
        const missing = picked.find(v => !(Number(v.mins.value) >= 5 && Number(v.mins.value) <= 720));
        if (missing) { missing.mins.focus(); return bad(box, `How many minutes does "${missing.name}" take? From 5 to 720.`); }
        bk.services = picked.map(v => ({ name: v.name, minutes: Number(v.mins.value) }));
        box.remove(); turn('owner', bk.services.map(s => `${s.name}, ${length(s.minutes)}`).join('; ')); limitsStep();
      }, true)));
    const n = rows.childElementCount, where = [...new Set(bk.found.map(f => (f.from === 'your calendar' ? 'your calendar' : nameFor(f.from))))];
    rose(n ? `What can customers book, and how long does each take? I found ${n === 1 ? 'this' : `these ${n}`} in ${[...where, bk.known.length ? 'your info' : ''].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' and $1') || 'what you set before'}. Untick anything customers should not book.` : 'What can customers book, and how long does each take? I could not find any in your tools or info, so add them here.', box);
  }
  function limitsStep() {
    const num = (label, value, min, max, unit) => { const i = el('input', { type: 'number', min, max, value, 'aria-label': label }); return [i, el('label', { className: 'rc-line' }, el('span', {}, label), i, el('small', {}, unit))]; };
    const pre = (v, d) => (v === '' || v === undefined || v === null ? d : v);
    const [notice, a] = num('Notice you need', pre(bk.noticeHours, 24), 0, 720, 'hours');
    const [ahead, b] = num('Book up to', pre(bk.daysAhead, 30), 1, 80, 'days ahead');
    const [gap, c] = num('Gap between bookings', pre(bk.gapMinutes, 15), 0, 240, 'minutes');
    const [per, d] = num('Most in a day', pre(bk.perDay, ''), 1, 200, 'optional');
    let approval = bk.approval || 'ask';
    const pick = (value, text) => { const x = button(text, () => { approval = value; group.querySelectorAll('button').forEach(y => y.setAttribute('aria-pressed', String(y === x))); }); x.setAttribute('aria-pressed', String(value === approval)); return x; };
    const group = el('div', { className: 'tl-ways', role: 'group', 'aria-label': 'New bookings' }, pick('ask', 'Wait for my OK'), pick('auto', 'Straight into my calendar'));
    const box = el('div', { className: 'ra-offer rc-form' }, a, b, c, d, el('p', { className: 'rc-line' }, el('span', {}, 'New bookings')), group,
      el('div', { className: 'ra-row' }, button('Next', () => {
        Object.assign(bk, { noticeHours: notice.value === '' ? '' : Number(notice.value), daysAhead: ahead.value === '' ? '' : Number(ahead.value), gapMinutes: gap.value === '' ? '' : Number(gap.value), perDay: per.value === '' ? '' : Number(per.value), approval });
        box.remove(); turn('owner', 'Those limits are right.'); finishStep();
      }, true)));
    rose('Last, a few limits. I filled in common choices. Change any of them.', box);
  }
  function finishStep() {
    const { known, ...rules } = bk;
    const box = el('div', { className: 'ra-offer' }, rulesView(rules), el('div', { className: 'ra-row' },
      button('Build it', async event => {
        event.currentTarget.disabled = true;
        try { await api('savebooking', { rules: { ...rules, on: true } }); bk = null; await load(); box.replaceChildren(el('small', { role: 'status' }, 'Built. It is on the map.')); if (!server.published) setTimeout(checkInfo); }
        catch (error) { event.target.disabled = false; bad(box, `Not built: ${error.message}`); }
      }, true),
      button('Start again', () => { box.closest('.turn')?.remove(); bookingChat(); })));
    rose(`Here is booking, into ${rules.calendarName || 'your calendar'}. Customers' agents can find an open time, hold it and book it inside these rules.`, box);
  }
  function buildButtons(said, doIt) {
    if (said.open === 'settings') return [button('Open Server settings', () => go('info'), true)];
    if (said.open === 'tools') return [button('Open Manage connections', () => openTools(), true)];
    if (said.open === 'agent') return [button('Connect a customer\'s agent', connectAgent, true)];
    const a = ACTIONS.find(x => x.id === said.open), done = 'Built. It is on the map.';
    // Agents cannot reach anything until the owner has approved their info, so that is offered as the last step.
    const built = () => { if (!server.published) setTimeout(checkInfo); return [el('small', { role: 'status' }, done)]; };
    if (a.on() && !said.booking) return [button(`Open "${a.title}"`, () => go(a.id))];
    if (a.id === 'answers') return [button('Check my info', checkInfo, true)];
    if (a.id !== 'booking') return [doIt('Build it', () => saveRules({ [a.id]: true }), built)];
    const rules = { ...blank(), ...structuredClone(server.booking.rules ?? {}), ...structuredClone(said.booking ?? {}) };
    if (!said.booking && !server.booking.rules?.calendarId) return [button('Set it up', bookingChat, true)];
    // Without a calendar yet, connect it first. The rules wait in the drawer.
    if (!server.apps.includes('googlecalendar')) return [button('Connect a calendar', bookingChat, true)];
    return [button('Build it', async event => {
      event.target.disabled = true;
      try { await api('savebooking', { rules: { ...rules, on: true } }); draft = null; await load(); event.target.replaceWith(el('div', {}, built())); }
      catch (error) { draft = rules; go('booking'); formError = error.message; drawSide(); event.target.replaceWith(el('small', { role: 'status' }, 'Almost: fill in the rest on the right.')); }
    }, true)];
  }
  // Step one of booking: everything that could be booked. The owner unticks, adds, and approves it.
  function pickView(list) {
    const rows = el('div', { className: 'rc-picks' }), ok = button('These are right', () => { const names = chosen(); if (names.length) talk(`Customers can book: ${names.join(', ')}.`, { services: names }); }, true);
    const chosen = () => [...rows.querySelectorAll('input:checked')].map(x => x.value), check = () => { ok.disabled = !chosen().length; };
    const row = (name, on) => el('label', {}, el('input', { type: 'checkbox', value: name, checked: on, onchange: check }), el('span', {}, name));
    rows.append(...list.map(v => row(v.name, v.on)));
    const box = el('input', { type: 'text', maxLength: 80, placeholder: 'Add something else', 'aria-label': 'Add something customers can book' });
    const add = () => { const name = box.value.trim(); if (!name) return box.focus(); const old = [...rows.querySelectorAll('input')].find(x => x.value.toLowerCase() === name.toLowerCase()); if (old) old.checked = true; else rows.append(row(name, true)); box.value = ''; check(); box.focus(); };
    box.onkeydown = event => { if (event.key === 'Enter') { event.preventDefault(); add(); } };
    check();
    return el('div', { className: 'ra-offer rc-pick' }, rows, el('div', { className: 'rc-add' }, box, button('Add', add)), el('div', { className: 'ra-row' }, ok));
  }
  function offer(said, bubble) {
    if (said.pick) return bubble.append(pickView(said.pick));
    const choices = said.choices ?? [], box = el('div', { className: 'ra-offer' }), row = el('div', { className: 'ra-row' });
    const finish = text => box.replaceChildren(...(typeof text === 'function' ? text() : [el('small', { role: 'status' }, text)]));
    const doIt = (label, work, done) => button(label, async () => { box.querySelectorAll('button').forEach(b => { b.disabled = true; }); try { await work(); finish(done); } catch (error) { finish(`Not done: ${error.message}`); } }, true);
    if (said.change) row.append(doIt('Apply', () => saveRules(said.change), 'Done. It is in effect now.'));
    else if (said.step === 'publish') row.append(button('Check my info', checkInfo, true));
    else if (said.connect) row.append(button('Connect a calendar', bookingChat, true));
    else if (said.open) row.append(...buildButtons(said, doIt));
    if (row.childElementCount) {
      if (said.change) box.append(el('ul', {}, Object.entries(said.change).map(([k, v]) => el('li', {}, `${LABEL[k]}: ${shown(k, v)}`))));
      if (said.booking) box.append(rulesView(said.booking));
      box.append(row); bubble.append(box);
    }
    if (said.suggested) bubble.append(el('div', { className: 'ra-offer' }, rulesView(said.suggested), el('div', { className: 'ra-row' }, button('Use these', () => talk('Use these.', { accept: true }), true), button('Change something', () => { input.focus(); }))));
    if (choices.length) bubble.append(el('div', { className: 'ra-choices' }, choices.map(c => button(c, () => say(c)))));
  }
  let talking = false, chatReady = false;
  const down = () => { talkBox.scrollTop = talkBox.scrollHeight; };
  const openChat = () => { chatReady = true; if (talkBox.classList.contains('rc-empty') || !talkBox.childElementCount) { talkBox.classList.remove('rc-empty'); talkBox.replaceChildren(newChat()); } };
  const clearOffers = () => talkBox.querySelectorAll('.ra-choices, .ra-offer:not(.rc-pick):not(.rc-key):has(button)').forEach(x => x.remove());
  const turn = (role, text) => { const bubble = el('div', { className: 'bubble' }, el('span', { className: 'bubble-text' }, text)); talkBox.append(el('div', { className: `turn ${role === 'owner' ? 'user' : 'assistant'}` }, el('span', { className: 'role' }, role === 'owner' ? 'You' : 'Rose'), bubble)); return bubble; };
  const newChat = () => el('button', { type: 'button', className: 'rc-new', onclick: async () => { if (talking) return; asked = ''; waiting = null; try { await api('clearchat'); drawChat([]); input.focus(); } catch (error) { turn('rose', `I could not start over: ${error.message}`); } } }, 'Start over');
  function drawChat(turns) {
    talkBox.replaceChildren(); talkBox.classList.toggle('rc-empty', !turns.length);
    if (!turns.length) return talkBox.append(el('div', { className: 'empty' }, el('h1', {}, ASK)));
    talkBox.append(newChat());
    turns.forEach((t, i) => { const bubble = turn(t.role, t.text); if (t.role === 'rose' && i === turns.length - 1 && t.offer && server) offer(t.offer, bubble); });
    down();
  }
  async function loadChat() {
    if (chatReady || talking) return;
    try { const { turns } = await api('chat'); if (!chatReady && !talking) { chatReady = true; drawChat(turns); } } catch { if (!talkBox.childElementCount) drawChat([]); }
  }
  async function talk(text, more = {}) {
    if (talking) return;
    talking = true; chatReady = true;
    asked = ''; waiting = null; openChat();
    clearOffers(); // options from an earlier reply are out of date
    const picks = [...talkBox.querySelectorAll('.rc-picks input')];
    if (picks.length && !more.services) more = { ...more, ticked: picks.filter(x => x.checked).map(x => x.value) };
    talkBox.querySelectorAll('.rc-pick').forEach(x => x.remove());
    turn('owner', text);
    const dots = turn('rose', ''); dots.classList.add('rc-thinking'); dots.replaceChildren(el('span', { role: 'status', 'aria-label': 'Rose is thinking' }, el('i'), el('i'), el('i'))); down();
    try { const said = await api('talk', { message: text, ...more }); dots.closest('.turn').remove(); offer(said, turn('rose', said.reply)); }
    catch (error) { dots.closest('.turn').remove(); turn('rose', `I could not answer just now: ${error.message}. Nothing was changed.`).append(el('div', { className: 'ra-choices' }, button('Try again', () => talk(text, more)))); }
    talking = false; down();
  }
  const files = () => typeof pendingDocuments !== 'undefined' && pendingDocuments.length > 0;
  // Messages go to this server's chat. Only attached files still go through the old page, which turns them into business knowledge.
  window.addEventListener('submit', event => {
    if (event.target.id !== 'commandForm' || !building()) return;
    const text = input.value.trim();
    if (files()) { thread.querySelectorAll(':scope > *').forEach(x => { x.hidden = true; }); document.body.classList.add('rc-files'); return; }
    event.preventDefault(); event.stopImmediatePropagation();
    if (!text || talking) return;
    document.body.classList.remove('rc-files');
    input.value = ''; input.style.height = 'auto';
    if (waiting) { const reply = waiting; waiting = null; clearOffers(); turn('owner', text); return reply(text); }
    if (asked) return answer(text);
    talk(text);
  }, true);
  // The + beside the message box: everything that is not a message. The old page's "Add to Builder" menu is not used here.
  const plus = document.getElementById('attachDoc'), item = (label, run) => el('button', { type: 'button', role: 'menuitem', onclick: () => { closeMenu(); run(); } }, label);
  const menu = el('div', { className: 'rc-menu', role: 'menu', 'aria-label': 'More', hidden: true },
    item('Add a custom route', startCustom), item('Connect a customer\'s agent', connectAgent), item('Manage connections', () => openTools()), item('Server settings', () => go('info')),
    item('Attach a file', () => document.getElementById('docInput')?.click()));
  document.getElementById('commandForm').append(menu);
  plus?.setAttribute('aria-label', 'More'); plus?.setAttribute('aria-haspopup', 'menu');
  const closeMenu = () => { menu.hidden = true; plus?.setAttribute('aria-expanded', 'false'); };
  plus?.addEventListener('click', event => {
    if (!building()) return;
    event.preventDefault(); event.stopImmediatePropagation();
    menu.hidden = !menu.hidden; plus.setAttribute('aria-expanded', String(!menu.hidden));
    if (!menu.hidden) menu.querySelector('button').focus();
  }, true);
  document.addEventListener('click', event => { if (!menu.hidden && !menu.contains(event.target) && event.target !== plus) closeMenu(); });
  menu.addEventListener('keydown', event => { if (event.key === 'Escape') { event.stopPropagation(); closeMenu(); plus?.focus(); } });
  const builder = window.runRoseLlm;
  // Nothing else in the old page may start its own builder here.
  if (typeof builder === 'function') window.runRoseLlm = async (text, options = {}) => (options.approvedPlan || files() ? builder(text, options) : '');

  // ---- start once the old page has accepted the sign-in ----
  const begin = () => {
    if (started || !document.body.classList.contains('account-validated') || !building()) return;
    started = true;
    right.classList.add('ws-on');
    drawSide(); load().then(loadChat);
    setInterval(() => { input.placeholder = 'Message Rose…'; const now = connectedConnections.join(); if (now !== linked) { linked = now; load(); } }, 700);
    // New requests and bookings show up while the page is open.
    setInterval(() => { if (!document.hidden && !busy && !(right.contains(document.activeElement) && document.activeElement.matches('input'))) load(); }, 15_000);
  };
  new MutationObserver(begin).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  begin();
})();
