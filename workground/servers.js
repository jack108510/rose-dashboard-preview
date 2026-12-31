// The page before Workground 2.0: every MCP server this sign-in owns, and a way to add one.
// Text is always added as text, never as HTML.
(() => {
  const SERVICE = window.ROSE_AGENT_SERVICE ?? 'https://wg2.wildeautomations.com';
  const el = (tag, props = {}, ...kids) => {
    const node = document.createElement(tag);
    Object.entries(props).forEach(([k, v]) => { if (k.startsWith('on') || k in node) node[k] = v; else node.setAttribute(k, v); });
    node.append(...kids.flat().filter(Boolean));
    return node;
  };
  const token = () => localStorage.getItem('wildroseDashboardToken') || localStorage.getItem('roseDashboardToken') || '';
  const api = async (op, body = {}) => {
    const res = await fetch(`${SERVICE}/agent-api/${op}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token()}` }, body: JSON.stringify(body) })
      .catch(() => { throw new Error('Could not reach your MCP servers. Check your connection and refresh.'); });
    const data = await res.json().catch(() => ({}));
    // A sign-in that no longer works is cleared first, as the old page does; otherwise the sign-in page sends you straight back here, forever.
    if (res.status === 401) {
      localStorage.removeItem('wildroseDashboardToken');
      localStorage.removeItem('roseDashboardToken');
      location.replace('../login.html?next=workground/v2.html');
      throw new Error('Sign in again');
    }
    if (!res.ok) throw new Error(data.error || 'Something went wrong');
    return data;
  };
  const open = id => { location.href = `v2.html?server=${encodeURIComponent(id)}`; };
  const ago = at => {
    const m = Math.round((Date.now() - at) / 60000);
    return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
  };
  const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

  const root = document.getElementById('servers');
  document.getElementById('status').remove();
  document.title = 'Your MCP servers · Rose Workground 2.0';
  root.hidden = false;

  let servers = null, trouble = '', adding = false;
  function card(s) {
    const on = Object.values(s.customers ?? {}).filter(Boolean).length, state = s.paused ? 'Paused' : s.published ? 'Open to customers\' agents' : 'Not published yet';
    return el('button', { type: 'button', className: 'sv-card', onclick: () => open(s.id) },
      el('div', { className: 'sv-title' }, el('img', { src: 'logos/wildrose.png', alt: '' }), el('h2', {}, s.name)),
      el('p', { className: `sv-status${!s.paused && s.published ? ' on' : ''}` }, el('i'), state),
      el('dl', {},
        el('div', {}, el('dt', {}, 'Customers can'), el('dd', {}, `${on} of 4`)),
        el('div', {}, el('dt', {}, 'Bookings'), el('dd', {}, String(s.booked ?? 0))),
        el('div', {}, el('dt', {}, 'Agents'), el('dd', {}, String(s.keys)))),
      el('p', { className: 'sv-meta' }, s.lastCall ? `Last used ${ago(s.lastCall)}` : 'Not used yet',
        s.waiting ? ` · ${plural(s.waiting, 'request')} waiting` : ''),
      s.asking ? el('p', { className: 'sv-wait' }, `${plural(s.asking, 'booking')} waiting for your OK`) : null,
      el('span', { className: 'sv-open' }, 'Open →'));
  }
  function addCard() {
    if (!adding) return el('button', { type: 'button', className: 'sv-card sv-new', onclick: () => { adding = true; draw(); root.querySelector('input')?.focus(); } }, el('span', {}, '+'), 'New MCP server');
    const name = el('input', { placeholder: 'Business name', 'aria-label': 'Name of the new MCP server', maxLength: 80 });
    const note = el('p', { className: 'sv-bad', role: 'alert' });
    const make = async event => {
      event.preventDefault();
      if (!name.value.trim()) { note.textContent = 'Give it a name.'; return; }
      submit.disabled = true;
      try { open((await api('create', { name: name.value })).id); } catch (error) { note.textContent = error.message; submit.disabled = false; }
    };
    const submit = el('button', { type: 'submit', className: 'ra-button ra-primary' }, 'Create');
    return el('form', { className: 'sv-card sv-form', onsubmit: make },
      el('h2', {}, 'New MCP server'),
      el('p', {}, 'It starts with everything off. You pick what customers\' agents can do next.'),
      name, note,
      el('div', { className: 'sv-row' }, submit, el('button', { type: 'button', className: 'ra-button', onclick: () => { adding = false; draw(); } }, 'Cancel')));
  }
  function draw() {
    root.replaceChildren(el('div', { className: 'sv-inner' },
      el('header', { className: 'sv-head' },
        el('div', {}, el('p', { className: 'sv-kicker' }, 'Rose Workground 2.0'), el('h1', {}, 'Your MCP servers'),
          el('p', {}, 'Where your customers\' agents reach your business. Each one has its own address and its own rules.'))),
      trouble && el('p', { className: 'sv-bad', role: 'alert' }, trouble),
      !servers && !trouble && el('p', {}, 'Loading…'),
      servers && el('div', { className: 'sv-grid' }, ...servers.map(card), addCard())));
  }
  draw();
  api('list').then(r => { servers = r.servers; trouble = ''; draw(); })
    .catch(error => { trouble = error.message === 'Not found' ? 'The MCP server needs its update before it can list servers.' : error.message; draw(); });
})();
