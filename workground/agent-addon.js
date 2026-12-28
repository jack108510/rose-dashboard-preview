// The only new screens in the old Workground: a Requests tab, and an agent card under Settings.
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
    const res = await fetch(`${window.ROSE_AGENT_SERVICE || ''}/agent-api/${op}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token()}` }, body: JSON.stringify(body) });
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
  async function drawRequests() {
    const { requests, business } = await api('state');
    const card = r => {
      const amount = el('input', { type: 'number', placeholder: 'Amount ($)', value: r.offer?.terms.amount ?? '' });
      const note = el('input', { placeholder: 'Note or question' });
      const move = (action, extra = {}) => act(() => api('act', { id: r.id, action, version: r.version, ...extra }), drawRequests);
      const answer = (label, action, primary) => button(label, () => move(action, {
        terms: { ...(amount.value ? { amount: Number(amount.value) } : {}), ...(note.value ? { note: note.value } : {}) }, ...(note.value ? { message: note.value } : {}) })(), primary);
      const open = !['confirmed', 'rejected', 'withdrawn', 'expired'].includes(r.state);
      const { contact, contact_consent, ...facts } = r.details;
      return el('article', { className: 'ra-card' },
        el('h3', {}, `${words(r.type)} · ${words(r.state)}${r.test ? ' · test' : ''}`),
        el('p', {}, [...Object.entries(facts).map(([k, v]) => `${words(k)}: ${v}`), `${contact?.name ?? ''} ${contact?.email ?? contact?.phone ?? ''}`].join(' · ')),
        r.offer && el('p', {}, `On offer: ${Object.entries(r.offer.terms).map(([k, v]) => `${k} ${v}`).join(', ') || 'as requested'}`),
        r.state === 'waiting_on_business' && el('div', { className: 'ra-row' }, amount, note, answer('Approve', 'approve', true), answer('Counter', 'counter'), answer('Ask for info', 'ask_info')),
        open && el('div', { className: 'ra-row' }, button('Reject', move('reject')),
          r.test && r.state === 'approved' && button('Customer confirms', move('confirm', { asCustomer: true, offerId: r.offer.offerId })),
          r.test && r.state === 'countered' && button('Customer accepts', move('accept_counter', { asCustomer: true, offerId: r.offer.offerId }))));
    };
    panel.replaceChildren(el('div', { className: 'ra-inner' },
      el('div', { className: 'ra-row' }, el('h2', {}, 'Requests from customer agents'), button('Refresh', act(async () => {}, drawRequests))),
      !business.published && el('p', {}, 'Your agent is not published yet. Turn it on under Settings.'),
      message,
      ...(requests.length ? requests.map(card) : [el('p', {}, 'No requests yet.')])));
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
  nav.querySelector('[data-section="Settings"]').before(tab);
  // Before the old page's own handler, so it sets the mark on whichever tab was picked.
  nav.addEventListener('click', event => { if (!event.target.closest('.ra-tab')) show(false); }, true);
  document.body.append(panel);
  new MutationObserver(placeCard).observe(document.getElementById('messages'), { childList: true });

  // ---- Workstation: the builder AI keeps the chat; what it builds is shown on the right ----
  const right = document.querySelector('aside.right'), app = document.querySelector('.app'), input = document.getElementById('commandInput');
  if (!right || !app || !input) return;
  const KINDS = {
    quote_request: { name: 'Quotes', asks: 'Another business asks for a quote', needs: 'Service, location, contact and permission to share it' },
    booking_request: { name: 'Bookings', asks: 'Another business asks to book a job', needs: 'Service, date, location, contact and permission' },
    callback_request: { name: 'Callbacks', asks: 'Another business asks for a call back', needs: 'Reason, contact and permission' },
  };
  let mode = 'work', kind = 'quote_request', view = null, lit = null, started = false, note = '', shown = null;
  // The old page's own list of workflows and its own cards, so connect, test and publish work as they always have.
  const built = () => (typeof workflows === 'undefined' ? [] : workflows);
  const builds = el('div', { className: 'ws-builds' }), pipeline = el('div', { className: 'ws-b2b' });
  function drawBuilds() {
    const list = built(), now = list.map(w => w.id).join();
    if (now === shown) return;
    shown = now;
    builds.replaceChildren(el('div', { className: 'ws-head' }, el('div', {}, el('small', {}, 'Built with Rose'), el('h2', {}, 'Automations'))),
      // The old styles, and the old redraws, look for these two wrappers around a card.
      ...(list.length ? list.map(w => el('div', { className: 'workflows-page' }, el('div', { className: 'wf-detail-body' }, window.buildWorkflowCard(w, true))))
        : [el('p', { className: 'ws-empty' }, 'Tell Rose on the left what should happen. The automation and the apps it needs show up here.')]));
  }
  const board = el('div', { className: 'ws', 'aria-label': 'Automation workstation' });
  const modeButton = (label, value) => button(label, () => setMode(value));
  const workButton = modeButton('Automations', 'work'), widgetButton = modeButton('Widget', 'widget');
  right.prepend(el('div', { className: 'ws-switch' }, workButton, widgetButton), board);
  const building = () => document.querySelector('.section-tab.active:not(.ra-tab)')?.dataset.section === 'Appearance';

  function setMode(value) {
    mode = value;
    right.classList.toggle('ws-on', mode === 'work');
    workButton.classList.toggle('on', mode === 'work');
    widgetButton.classList.toggle('on', mode !== 'work');
    if (mode === 'work') { board.replaceChildren(builds, pipeline); drawBuilds(); draw().catch(failed); }
  }
  const failed = error => pipeline.replaceChildren(el('p', { className: 'ra-message' }, error.message));
  const current = () => view.business.policy.actions;
  const settings = (change = {}) => {
    const p = view.business.policy, a = p.actions;
    return { paused: p.paused, quote: a.quote_request.enabled, booking: a.booking_request.enabled, callback: a.callback_request.enabled,
      maxAmount: a.quote_request.agentMayDecide ? a.quote_request.maxAmount ?? '' : '', perDay: a.booking_request.perDay ?? '', ...change };
  };
  const rule = type => {
    const a = current()[type];
    if (type === 'quote_request') return a.agentMayDecide ? `Price on your list and $${a.maxAmount} or less: sent by itself. Anything else comes to you.` : 'You approve, counter or reject each one.';
    if (type === 'booking_request') return `You approve each one.${a.perDay === undefined ? '' : ` No more than ${a.perDay} a day.`}`;
    return 'It waits for you to answer.';
  };
  const status = type => (!current()[type].enabled ? 'Off' : view.business.policy.paused ? 'Paused' : view.business.published ? 'Live' : 'Draft');

  async function draw() {
    view = await api('state');
    const on = current()[kind].enabled;
    const decided = lit && ['approved', 'countered', 'confirmed'].includes(lit);
    const steps = [
      ['Trigger', KINDS[kind].asks, Boolean(lit)],
      ['Check', KINDS[kind].needs, Boolean(lit)],
      ['Your rule', rule(kind), Boolean(lit)],
      ['Answer', lit === 'waiting_on_business' ? 'Waiting on you' : 'An offer goes back to them', Boolean(lit)],
      ['They confirm', 'Nothing is agreed until they do', decided && lit === 'confirmed'],
      ['Done', kind === 'booking_request' ? 'The job goes on your calendar feed' : 'Marked confirmed in your pipeline', lit === 'confirmed'],
    ];
    const stage = (title, states) => {
      const items = view.requests.filter(r => states(r.state));
      return el('div', { className: 'ws-stage' }, el('b', {}, `${title} · ${items.length}`), items.slice(0, 3).map(r => el('div', { className: 'ws-deal' },
        el('span', {}, `${words(r.type).replace(' request', '')}${r.offer?.terms.amount ? ` · $${r.offer.terms.amount}` : ''}${r.test ? ' · test' : ''}`),
        r.test && r.state === 'approved' && button('They confirm', () => confirmTest(r)),
        r.state === 'waiting_on_business' && button('Answer', () => tab.click()))));
    };
    const a = current()[kind], p = view.business.policy;
    const enabled = el('input', { type: 'checkbox', checked: a.enabled });
    const limit = el('input', { type: 'number', min: 0, value: kind === 'quote_request' ? (a.agentMayDecide ? a.maxAmount : '') : a.perDay ?? '' });
    const key = { quote_request: 'quote', booking_request: 'booking', callback_request: 'callback' }[kind];
    const saveRule = () => run(async () => {
      await api('rules', settings({ [key]: enabled.checked, ...(kind === 'quote_request' ? { maxAmount: limit.value } : kind === 'booking_request' ? { perDay: limit.value } : {}) }));
      note = view.business.published ? 'Saved. It is in effect now.' : 'Saved as a draft. Publish to turn it on.';
    });
    enabled.onchange = limit.onchange = saveRule;
    pipeline.replaceChildren(
      el('div', { className: 'ws-head' }, el('div', {}, el('small', {}, 'Business to business pipeline'), el('h2', {}, 'Requests from other businesses')),
        el('div', { className: 'ra-row' }, button('Test run', () => run(testRun)), button(view.business.published ? 'Publish changes' : 'Publish', () => run(publish), true))),
      el('div', { className: 'ws-kinds' }, Object.entries(KINDS).map(([type, k]) =>
        el('button', { type: 'button', className: type === kind ? 'on' : '', onclick: () => { kind = type; lit = null; draw().catch(failed); } }, k.name, el('i', {}, status(type))))),
      el('div', { className: 'ws-rule' }, el('label', {}, enabled, ` Accept ${KINDS[kind].name.toLowerCase()}`),
        kind === 'quote_request' && el('label', {}, 'Send listed prices by itself up to $', limit),
        kind === 'booking_request' && el('label', {}, 'Most bookings a day', limit),
        p.paused && button('Resume', () => run(() => api('rules', settings({ paused: false }))))),
      note && el('p', { className: 'ws-note', role: 'status' }, note),
      el('ol', { className: on ? 'ws-flow' : 'ws-flow ws-off' }, steps.map(([title, text, done]) => el('li', { className: done ? 'done' : '' }, el('b', {}, title), el('span', {}, text)))),
      el('div', { className: 'ws-pipeline' },
        stage('Waiting on you', s => s === 'waiting_on_business'),
        stage('With them', s => !['waiting_on_business', 'confirmed', 'rejected', 'withdrawn', 'expired'].includes(s)),
        stage('Confirmed', s => s === 'confirmed')));
  }
  const run = async work => { note = ''; try { await work(); } catch (error) { note = error.message; } await draw().catch(failed); };
  async function publish() {
    await api('publish');
    note = 'Published. Other businesses\' agents now see your rules and saved business facts.';
  }
  async function testRun() {
    const type = kind, made = await api('test', { type });
    await draw();
    const request = view.requests.find(r => r.id === made.request_id) ?? view.requests[0];
    lit = request.state;
    note = request.offer ? `Test run: the offer went out at $${request.offer.terms.amount}. Press "They confirm" to finish it.` : 'Test run: the request is waiting on you. Press "Answer" to approve, counter or reject it.';
  }
  const confirmTest = request => run(async () => {
    await api('act', { id: request.id, action: 'confirm', version: request.version, asCustomer: true, offerId: request.offer.offerId });
    lit = 'confirmed';
    note = 'The test customer confirmed.';
  });

  // ---- Builder chat: request rules in plain words ----
  // Anything that is not about customer agents goes to the builder exactly as before.
  const ABOUT = /\b(quot(e|es|ing)|bookings?|call ?backs?|requests?|agents?|chatgpt|claude|other business(es)?|waiting on me|(un)?pause|resume)\b/i;
  const builder = window.runRoseLlm;
  let following = false;
  const LABEL = { quote: 'Accept quotes', booking: 'Accept bookings', callback: 'Accept callbacks', paused: 'Pause everything', maxAmount: 'Send listed prices up to', perDay: 'Most bookings a day' };
  const shownValue = (key, value) => (typeof value === 'boolean' ? (value ? 'on' : 'off') : value === '' ? (key === 'maxAmount' ? 'you decide each one' : 'no limit') : key === 'maxAmount' ? `$${value}` : value);
  function offer(said) {
    if (!said.change && !said.step) return;
    const wait = setInterval(() => {
      const bubble = [...document.querySelectorAll('#messages .turn.assistant .bubble')].at(-1);
      if (!bubble || bubble.classList.contains('thinking') || bubble.classList.contains('typing') || !bubble.textContent.trim()) return;
      clearInterval(wait);
      const box = el('div', { className: 'builder-approval ra-offer' });
      const finish = text => box.replaceChildren(el('small', { role: 'status' }, text));
      const go = (label, work, done) => button(label, async () => {
        box.querySelectorAll('button').forEach(b => { b.disabled = true; });
        try { await work(); finish(done()); } catch (error) { finish(`Not done: ${error.message}`); }
        await draw().catch(failed);
      }, true);
      const parts = [];
      if (said.change) parts.push(el('ul', {}, Object.entries(said.change).map(([key, value]) => el('li', {}, `${LABEL[key]}: ${shownValue(key, value)}`))));
      const row = el('div', { className: 'ra-row' });
      if (said.change) row.append(go('Apply', async () => { view = await api('state'); await api('rules', settings(said.change)); }, () => (view.business.published ? 'Applied. It is in effect now.' : 'Saved. Publish when you want customers\' agents to see it.')));
      else if (said.step === 'publish') row.append(go('Publish', publish, () => 'Published.'));
      else row.append(go('Run a test', testRun, () => note));
      row.append(button('Not now', () => box.remove()));
      box.append(...parts, row);
      bubble.append(box);
      box.scrollIntoView({ block: 'nearest' });
    }, 120);
    setTimeout(() => clearInterval(wait), 30_000);
  }
  if (typeof builder === 'function') window.runRoseLlm = async (command, options = {}) => {
    const attached = typeof pendingDocuments !== 'undefined' && pendingDocuments.length;
    if (view?.ai && !options.approvedPlan && !attached && (following || ABOUT.test(command))) {
      const history = typeof chatHistory === 'undefined' ? [] : chatHistory.slice(0, -1).slice(-6);
      const said = await api('command', { message: command, history }).catch(() => ({ mine: false }));
      following = said.mine;
      if (said.mine) { offer(said); return said.reply; }
    }
    return builder(command, options);
  };

  // Start once the old page has accepted the sign-in.
  const begin = () => {
    if (started || !document.body.classList.contains('account-validated') || !building()) return;
    started = true;
    setMode('work');
    // The old page adds to its list when the AI answers or the account loads.
    setInterval(() => { if (mode === 'work') { drawBuilds(); input.placeholder = 'Tell Rose what to automate…'; } }, 700);
  };
  new MutationObserver(begin).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  nav.addEventListener('click', () => setTimeout(() => { if (building() && mode === 'work') draw().catch(failed); }));
  begin();
})();
