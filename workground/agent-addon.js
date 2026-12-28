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

  // ---- The sheet: the right side is graph paper with one automation on it, drawn by Rose ----
  const right = document.querySelector('aside.right'), app = document.querySelector('.app'), input = document.getElementById('commandInput');
  if (!right || !app || !input) return;
  let mode = 'work', view = null, started = false, note = '', shown = '', about = 'workflow', turn = 0;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const SVG = 'http://www.w3.org/2000/svg';
  const wires = document.createElementNS(SVG, 'svg');
  wires.setAttribute('class', 'gp-wires');
  const says = el('span', { className: 'gp-says' });
  const rose = el('div', { className: 'gp-agent', hidden: true }, el('span', { className: 'gp-mark' }, el('img', { src: 'logos/wildrose.png', alt: '' })), says);
  const steps = el('ol', { className: 'gp-steps' });
  const sheet = el('div', { className: 'gp-sheet' }, wires, steps, rose);
  const board = el('div', { className: 'ws gp', 'aria-label': 'Automation' }, sheet);
  const modeButton = (label, value) => button(label, () => setMode(value));
  const workButton = modeButton('Automation', 'work'), widgetButton = modeButton('Widget', 'widget');
  right.prepend(el('div', { className: 'ws-switch' }, workButton, widgetButton), board);
  const building = () => document.querySelector('.section-tab.active:not(.ra-tab)')?.dataset.section === 'Appearance';

  // What to draw: the newest automation built in the chat, or how requests from customers' agents are handled.
  function automation() {
    const list = typeof workflows === 'undefined' ? [] : workflows;
    const wf = about === 'workflow' && list[0];
    if (wf) {
      const nodes = wf.nodes?.length ? wf.nodes : [['Trigger', 'New Rose lead', 'trigger'], ['Rose AI', 'Decide next step', 'ai'], [wf.tool || 'App', 'Run the action', 'app']];
      return nodes.slice(0, 8).map((n, i) => {
        const name = window.wfNodeName(n), type = window.wfNodeType(n);
        const kind = type === 'trigger' || i === 0 ? 'trigger' : type === 'ai' || /^rose/i.test(name) ? 'rose' : 'app';
        const meta = kind === 'app' ? window.toolMeta(n.app || name) : null;
        return { kind, label: kind === 'trigger' ? 'When' : kind === 'rose' ? 'Rose' : meta.name || name, text: window.wfNodeDesc(n) || name, slug: meta?.slug };
      });
    }
    const quote = view?.business.policy.actions.quote_request;
    return [
      { kind: 'trigger', label: 'When', text: 'A customer\'s AI agent asks for a quote' },
      { kind: 'rose', label: 'Rose', text: 'Checks the job, the location and permission to share contact details' },
      { kind: 'rose', label: 'Rose', text: quote?.enabled && quote.agentMayDecide ? `Sends your listed price if it is $${quote.maxAmount} or less` : 'Brings the request to you to decide' },
      { kind: 'trigger', label: 'Then', text: 'The customer confirms the offer' },
    ];
  }

  const icon = step => {
    const box = el('span', { className: 'gp-icon' });
    if (step.kind === 'rose') box.append(el('img', { src: 'logos/wildrose.png', alt: '' }));
    else if (step.kind === 'app') box.innerHTML = window.workflowLogoHtml(step.slug, step.label); // the old page's own helper, which escapes
    else box.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13.2 2 4 13.6h6.6L9.4 22 20 9.8h-6.9L13.2 2Z"/></svg>';
    return box;
  };
  const wait = ms => new Promise(done => setTimeout(done, ms));
  const thinking = () => Boolean(document.querySelector('#messages .bubble.thinking'));
  function moveRose(x, y, text) {
    rose.hidden = false;
    rose.style.transform = `translate(${x}px,${y}px)`;
    says.textContent = text;
    rose.classList.toggle('flip', x + 60 + says.offsetWidth > board.clientWidth);
  }
  // Everything sits on the 20px squares of the paper.
  const snap = n => Math.round(n / 20) * 20;
  function place(items) {
    const wide = board.clientWidth, narrow = wide < 560, width = narrow ? wide - 60 : 280;
    const tall = Math.max(150, Math.min(190, (board.clientHeight - 120) / items.length));
    sheet.style.height = `${Math.max(board.clientHeight, snap(100 + tall * items.length))}px`;
    items.forEach((item, i) => {
      const middle = wide / 2, x = narrow ? 20 : snap(i % 2 ? middle + 10 : middle - width - 10);
      Object.assign(item.style, { left: `${x}px`, top: `${snap(80 + tall * i)}px`, width: `${snap(width)}px` });
    });
    wires.replaceChildren(...items.slice(1).map((to, i) => {
      const from = items[i], path = document.createElementNS(SVG, 'path');
      const x1 = from.offsetLeft + from.offsetWidth / 2, y1 = from.offsetTop + from.offsetHeight, x2 = to.offsetLeft + to.offsetWidth / 2, y2 = to.offsetTop;
      const bend = snap((y1 + y2) / 2);
      path.setAttribute('d', `M${x1} ${y1}V${bend}H${x2}V${y2}`);
      path.setAttribute('pathLength', '1');
      if (from.classList.contains('drawn') && to.classList.contains('drawn')) path.classList.add('drawn');
      return path;
    }));
  }

  async function perform(plan) {
    const mine = turn += 1, stop = () => mine !== turn || mode !== 'work';
    const items = plan.map(step => el('li', { className: `gp-step gp-${step.kind}` }, icon(step), el('div', {}, el('b', {}, step.label), el('p', {}, step.text))));
    steps.replaceChildren(...items);
    place(items);
    if (calm.matches) { items.forEach(item => item.classList.add('drawn')); place(items); rose.hidden = true; return; }
    const at = (item, text) => {
      moveRose(item.offsetLeft + item.offsetWidth - 26, item.offsetTop + item.offsetHeight - 14, text);
      if (sheet.offsetHeight > board.clientHeight) board.scrollTo({ top: item.offsetTop - board.clientHeight / 2, behavior: 'smooth' });
    };
    // Rose draws it.
    for (const [i, item] of items.entries()) {
      if (i) wires.children[i - 1]?.classList.add('drawn');
      at(item, i ? 'Adding the next step' : 'Drawing your automation');
      await wait(650); if (stop()) return;
      item.classList.add('drawn');
      const line = item.querySelector('p');
      for (let n = 0; n <= plan[i].text.length; n += 2) { line.textContent = plan[i].text.slice(0, n); await wait(16); if (stop()) return; }
      line.textContent = plan[i].text;
      await wait(220); if (stop()) return;
    }
    // Then walks through it. The label says it is a walk-through, because nothing is being sent.
    while (!stop()) {
      for (const [i, item] of items.entries()) {
        while (thinking()) { says.textContent = 'Working on your message'; await wait(300); if (stop()) return; }
        at(item, 'Showing how it runs');
        wires.children[i - 1]?.classList.add('busy');
        await wait(600); if (stop()) return;
        item.classList.add('busy');
        await wait(1300); if (stop()) return;
        item.classList.remove('busy');
        wires.children[i - 1]?.classList.remove('busy');
      }
      await wait(2500);
    }
  }
  // Redrawn only when the automation itself changes.
  function drawSheet() {
    if (mode !== 'work' || !board.clientWidth) return;
    const plan = automation(), now = JSON.stringify(plan);
    if (now === shown) return;
    shown = now;
    perform(plan);
  }
  new ResizeObserver(() => { if (board.clientWidth && steps.children.length) place([...steps.children]); }).observe(board);

  function setMode(value) {
    mode = value;
    right.classList.toggle('ws-on', mode === 'work');
    workButton.classList.toggle('on', mode === 'work');
    widgetButton.classList.toggle('on', mode !== 'work');
    shown = '';
    if (mode === 'work') draw().catch(failed);
  }
  // The sheet can still be drawn when the request service does not answer.
  const failed = error => { console.warn('Workground 2.0:', error.message); drawSheet(); };
  async function draw() { view = await api('state'); drawSheet(); }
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
    note = request.offer ? `Test done: an offer of $${request.offer.terms.amount} went out. It is in the Requests tab.` : 'Test done: the request is waiting for you in the Requests tab.';
  }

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
      about = said.mine ? 'requests' : 'workflow';
      if (said.mine) { offer(said); return said.reply; }
    }
    about = 'workflow';
    return builder(command, options);
  };

  // Start once the old page has accepted the sign-in.
  const begin = () => {
    if (started || !document.body.classList.contains('account-validated') || !building()) return;
    started = true;
    setMode('work');
    // The old page adds to its list when the AI answers or the account loads.
    setInterval(() => { if (mode === 'work') { drawSheet(); input.placeholder = 'Tell Rose what to automate…'; } }, 700);
  };
  new MutationObserver(begin).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  nav.addEventListener('click', () => setTimeout(() => { if (building() && mode === 'work') draw().catch(failed); }));
  begin();
})();
