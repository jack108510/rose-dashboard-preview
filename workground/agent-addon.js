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
  nav.querySelector('[data-section="Settings"]').before(tab);
  // Before the old page's own handler, so it sets the mark on whichever tab was picked.
  nav.addEventListener('click', event => { if (!event.target.closest('.ra-tab')) show(false); }, true);
  document.body.append(panel);
  new MutationObserver(placeCard).observe(document.getElementById('messages'), { childList: true });

  // ---- The sheet: manage real automations and requests on graph paper ----
  // Everything shown comes from the account. Buttons use the old page's own functions, so its checks still apply.
  const right = document.querySelector('aside.right'), app = document.querySelector('.app'), input = document.getElementById('commandInput');
  if (!right || !app || !input) return;
  let mode = 'work', view = null, started = false, note = '', chosen = '', shown = '', drawnSteps = '', asked = false, turn = 0, drawing = false, trouble = '';
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const SVG = 'http://www.w3.org/2000/svg';
  const wires = document.createElementNS(SVG, 'svg');
  wires.setAttribute('class', 'gp-wires');
  const says = el('span', { className: 'gp-says' });
  const rose = el('div', { className: 'gp-agent', hidden: true }, el('span', { className: 'gp-mark' }, el('img', { src: 'logos/wildrose.png', alt: '' })), says);
  const head = el('div', { className: 'gp-head' }), steps = el('ol', { className: 'gp-steps' }), page = el('div', { className: 'gp-page' });
  const sheet = el('div', { className: 'gp-sheet' }, wires, head, steps, page, rose);
  const board = el('div', { className: 'ws gp', 'aria-label': 'Automations' }, sheet);
  const modeButton = (label, value) => button(label, () => setMode(value));
  const workButton = modeButton('Automations', 'work'), widgetButton = modeButton('Widget', 'widget');
  right.prepend(el('div', { className: 'ws-switch' }, workButton, widgetButton), board);
  const building = () => document.querySelector('.section-tab.active:not(.ra-tab)')?.dataset.section === 'Appearance';

  const list = () => (typeof workflows === 'undefined' ? [] : window.uniqueWorkflows());
  const lastRun = wf => workflowRunHistory.get(wf.id)?.[0];
  const waiting = () => (view?.requests ?? []).filter(r => r.state === 'waiting_on_business');
  const emails = () => (typeof emailApprovals === 'undefined' ? [] : emailApprovals.filter(e => e.status === 'pending'));

  const wait = ms => new Promise(done => setTimeout(done, ms));
  function moveRose(x, y, text) {
    rose.hidden = false;
    rose.style.transform = `translate(${x}px,${y}px)`;
    says.textContent = text;
    rose.classList.toggle('flip', x + 60 + says.offsetWidth > board.clientWidth);
  }
  // Everything sits on the 20px squares of the paper.
  const snap = n => Math.round(n / 20) * 20;
  function place(items) {
    const top = snap(head.offsetTop + head.offsetHeight + 30);
    if (!items.length) { wires.replaceChildren(); sheet.style.height = ''; return; }
    const wide = board.clientWidth, narrow = wide < 560, width = narrow ? wide - 60 : 280;
    const tall = Math.max(160, Math.min(190, (board.clientHeight - top - 20) / items.length));
    sheet.style.height = `${Math.max(board.clientHeight, snap(top + 20 + tall * items.length))}px`;
    items.forEach((item, i) => {
      const middle = wide / 2, x = narrow ? 20 : snap(i % 2 ? middle + 10 : middle - width - 10);
      Object.assign(item.style, { left: `${x}px`, top: `${snap(top + tall * i)}px`, width: `${snap(width)}px` });
    });
    wires.replaceChildren(...items.slice(1).map((to, i) => {
      const from = items[i], path = document.createElementNS(SVG, 'path');
      const x1 = from.offsetLeft + from.offsetWidth / 2, y1 = from.offsetTop + from.offsetHeight, x2 = to.offsetLeft + to.offsetWidth / 2, y2 = to.offsetTop;
      path.setAttribute('d', `M${x1} ${y1}V${snap((y1 + y2) / 2)}H${x2}V${y2}`);
      path.setAttribute('pathLength', '1');
      if (from.classList.contains('drawn') && to.classList.contains('drawn')) path.classList.add('drawn');
      return path;
    }));
  }

  // ---- what one automation can do next ----
  function connect(slug, from, wf) {
    if (slug === 'twilio') return window.openWorkflowDetail(wf); // Twilio needs its own form, which the details window has
    return window.startComposioConnect(window.toolMeta(slug), from);
  }
  function nextAction(wf) {
    // The old card decides which step comes next; its button is pressed from here.
    const main = window.buildWorkflowCard(wf, true).querySelector('.wf-detail-focus .workflow-actions button');
    if (!main) return null;
    const d = main.dataset, settingsStep = 'workflowOpenSetup' in d || 'workflowSampleSend' in d || 'workflowSampleConfirm' in d;
    const go = button(main.textContent.trim(), () => {
      if (d.workflowConnect) return connect(d.workflowConnect, go, wf);
      if (!settingsStep) return main.click();
      window.openWorkflowDetail(wf);
      if ('workflowOpenSetup' in d) window.setWorkflowDetailView(document.querySelector('#workflowDetailDialog .workflow-card'), 'settings');
    }, !wf.active);
    go.disabled = main.disabled;
    return go;
  }
  function drawHead(wf) {
    const chip = (id, label, tone, count) => el('button', { type: 'button', className: chosen === id ? 'gp-chip on' : 'gp-chip', 'aria-pressed': String(chosen === id), onclick: () => { chosen = id; refresh(); } },
      tone && el('i', { className: `gp-dot ${tone}` }), label, count ? el('b', {}, String(count)) : null);
    const mail = emails().length;
    const chips = el('nav', { className: 'gp-chips', 'aria-label': 'Automations' },
      list().map(w => chip(w.id, window.workflowDisplayTitle(w), window.workflowStatus(w).tone)),
      chip('requests', 'Customer requests', '', waiting().length),
      mail ? el('button', { type: 'button', className: 'gp-chip', onclick: () => window.showSection('Workflows') }, 'Emails to approve', el('b', {}, String(mail))) : null,
      el('button', { type: 'button', className: 'gp-chip', onclick: () => { input.value = ''; input.focus(); } }, '+ New'));
    if (!wf) return head.replaceChildren(chips);
    const status = window.workflowStatus(wf), run = lastRun(wf), bad = run && ['failed', 'error'].includes(run.status), saved = workflowNotes.get(wf.id);
    head.replaceChildren(chips,
      el('div', { className: 'gp-bar' },
        el('div', { className: 'gp-about' }, el('strong', {}, status.label), el('span', {}, status.next),
          run ? el('span', { className: bad ? 'gp-bad' : '' }, `Last run ${bad ? 'failed' : words(run.status)} ${window.timeAgo(run.finishedAt || run.startedAt)}${bad && run.error ? `: ${String(run.error).slice(0, 140)}` : ''}`) : null,
          saved ? el('span', {}, String(saved)) : null),
        el('div', { className: 'gp-do' }, nextAction(wf), button('Settings', () => window.openWorkflowDetail(wf)), button('Delete', () => window.deleteWorkflow(wf)))));
  }

  function stepsOf(wf) {
    const nodes = wf.nodes?.length ? wf.nodes : [['Trigger', 'New Rose lead', 'trigger'], ['Rose AI', 'Decide next step', 'ai'], [wf.tool || 'App', 'Run the action', 'app']];
    return nodes.map((n, i) => {
      const name = window.wfNodeName(n), type = window.wfNodeType(n);
      const kind = type === 'trigger' || i === 0 ? 'trigger' : type === 'ai' || /^rose/i.test(name) ? 'rose' : 'app';
      const meta = kind === 'app' ? window.toolMeta(n.app || name) : null;
      return { kind, label: kind === 'trigger' ? 'When' : kind === 'rose' ? 'Rose' : meta.name || name, text: window.wfNodeDesc(n) || name, slug: meta?.slug, only: n.when === 'hot_lead' ? n.conditionLabel || 'Urgent leads only' : '' };
    });
  }
  const icon = step => {
    const box = el('span', { className: 'gp-icon' });
    if (step.kind === 'rose') box.append(el('img', { src: 'logos/wildrose.png', alt: '' }));
    else if (step.kind === 'app') box.innerHTML = window.workflowLogoHtml(step.slug, step.label); // the old page's own helper, which escapes
    else box.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13.2 2 4 13.6h6.6L9.4 22 20 9.8h-6.9L13.2 2Z"/></svg>';
    return box;
  };
  function footOf(step, wf) {
    if (step.kind !== 'app' || !step.slug) return step.only ? el('small', {}, step.only) : null;
    if (!isConnected(step.slug)) { const go = button(`Connect ${step.label}`, () => connect(step.slug, go, wf)); return go; }
    const ran = lastRun(wf)?.steps?.find(s => window.toolMeta(s.provider).slug === step.slug), bad = ran && ['failed', 'error'].includes(ran.status);
    return el('small', { className: bad ? 'gp-bad' : '' }, [ran ? `Last run: ${words(ran.status)}${bad && ran.reason ? `, ${String(ran.reason).slice(0, 80)}` : ''}` : 'Connected', step.only].filter(Boolean).join(' · '));
  }
  async function drawSteps(wf, byRose) {
    const mine = turn += 1, plan = stepsOf(wf), gone = () => mine !== turn || mode !== 'work';
    const items = plan.map(step => el('li', { className: `gp-step gp-${step.kind}${byRose ? '' : ' drawn'}` }, icon(step), el('div', {}, el('b', {}, step.label),
      el('button', { type: 'button', className: 'gp-text', title: 'Open settings', onclick: () => window.openWorkflowDetail(wf) }, step.text), footOf(step, wf))));
    steps.replaceChildren(...items);
    rose.hidden = true;
    place(items);
    drawing = byRose;
    if (!byRose) return;
    for (const [i, item] of items.entries()) {
      wires.children[i - 1]?.classList.add('drawn');
      moveRose(item.offsetLeft + item.offsetWidth - 26, item.offsetTop + item.offsetHeight - 14, i ? 'Adding the next step' : 'Building your automation');
      if (sheet.offsetHeight > board.clientHeight) board.scrollTo({ top: item.offsetTop - board.clientHeight / 2, behavior: 'smooth' });
      await wait(600); if (gone()) return;
      item.classList.add('drawn');
      await wait(450); if (gone()) return;
    }
    drawing = false;
    rose.hidden = true;
    board.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function drawRequestsPage() {
    const rules = el('section', { className: 'ra-card ra-agent' }, el('h3', {}, 'Customer agents'));
    const open = (view?.requests ?? []).filter(isOpen).sort((a, b) => (b.state === 'waiting_on_business') - (a.state === 'waiting_on_business'));
    page.replaceChildren(
      ...(trouble ? [el('p', { className: 'ra-card' }, trouble)] : open.length ? open.map(r => requestCard(r, draw)) : [el('p', { className: 'ra-card' }, 'Nothing is waiting. New requests show up here.')]), rules);
    if (!trouble) agentCard(rules).catch(error => rules.append(el('p', {}, error.message)));
  }

  // Redraws only what changed, so a half-typed answer is not wiped by a background refresh.
  function refresh() {
    if (mode !== 'work' || !board.clientWidth) return;
    const all = list(), known = refresh.known, fresh = asked && known && all.find(w => !known.has(w.id));
    refresh.known = new Set(all.map(w => w.id));
    if (fresh) chosen = fresh.id;
    if (chosen !== 'requests' && !all.some(w => w.id === chosen)) chosen = all[0]?.id ?? 'none';
    const wf = all.find(w => w.id === chosen);
    const now = JSON.stringify([chosen, trouble, all.map(w => [w.id, w.title, w.active, w.testing, window.workflowStatus(w)]), waiting().length, emails().length, wf && [workflowNotes.get(wf.id), lastRun(wf), stepsOf(wf), stepsOf(wf).map(s => s.slug && isConnected(s.slug))],
      chosen === 'requests' && view?.requests.map(r => [r.id, r.version])]);
    if (now === shown) return;
    shown = now;
    drawHead(wf);
    if (wf) {
      page.replaceChildren();
      const plan = JSON.stringify([wf.id, stepsOf(wf)]);
      const byRose = !calm.matches && asked && (fresh || (drawnSteps && JSON.parse(drawnSteps)[0] === wf.id && drawnSteps !== plan));
      if (byRose || drawnSteps !== plan || !drawing) drawSteps(wf, byRose);
      else place([...steps.children]); // while Rose is drawing, let her finish
      drawnSteps = plan;
      if (wf.testing) moveRose(30, head.offsetTop + head.offsetHeight - 4, 'Testing. Nothing is sent to customers');
      return;
    }
    turn += 1; drawing = false; drawnSteps = ''; rose.hidden = true;
    steps.replaceChildren(); place([]);
    if (chosen === 'requests') drawRequestsPage();
    else page.replaceChildren(el('div', { className: 'gp-empty' }, el('h2', {}, 'No automations yet'), el('p', {}, 'Tell Rose on the left what should happen. She will build it here, and you can test it, turn it on and manage it from this page.')));
  }
  new ResizeObserver(() => { if (board.clientWidth) { if (steps.children.length) place([...steps.children]); else refresh(); } }).observe(board);

  function setMode(value) {
    mode = value;
    right.classList.toggle('ws-on', mode === 'work');
    workButton.classList.toggle('on', mode === 'work');
    widgetButton.classList.toggle('on', mode !== 'work');
    shown = '';
    if (mode === 'work') { refresh(); draw().catch(failed); }
  }
  // Automations still work when the request service does not answer.
  const failed = error => { trouble = error.message; refresh(); };
  async function draw() { view = await api('state'); trouble = ''; refresh(); }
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
      if (said.mine) { chosen = 'requests'; refresh(); }
      if (said.mine) { offer(said); return said.reply; }
    }
    asked = true;
    return builder(command, options);
  };

  // Start once the old page has accepted the sign-in.
  const begin = () => {
    if (started || !document.body.classList.contains('account-validated') || !building()) return;
    started = true;
    setMode('work');
    // The old page adds to its list when the AI answers or the account loads.
    setInterval(() => { if (mode === 'work') { refresh(); input.placeholder = 'Tell Rose what to automate…'; } }, 700);
  };
  new MutationObserver(begin).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  // New requests, run results and emails to approve arrive while the page is open.
  setInterval(() => { if (started && !document.hidden && building() && mode === 'work') { draw().catch(failed); window.loadWorkflowRuns(); window.loadEmailApprovals(); } }, 45_000);
  nav.addEventListener('click', () => setTimeout(() => { if (building() && mode === 'work') draw().catch(failed); }));
  begin();
})();
