(function(){
  'use strict';
  const endpoint='https://partners-pilot.wildroseautomations.ca/rose-designer/mcp';
  const params=new URLSearchParams({connectorName:'Rose Designer',connectorUrl:endpoint,modal:'add-custom-connector'});
  const addUrl='https://claude.ai/customize/connectors?'+params;
  const organizationUrl='https://claude.ai/admin-settings/connectors?'+params;
  const command='claude mcp add --transport http rose '+endpoint;
  const prompts=['Show my saved Rose agent.','Show the apps I can connect to Rose.','Open my saved workflows.','Get my Rose installation code. Keep it as a draft.'];

  function mount(root){
    if(!root||root.dataset.roseClaudeMounted)return;
    root.dataset.roseClaudeMounted='true';
    root.innerHTML=`<div class="rcs-setup">
      <header class="rcs-hero">
        <div class="rcs-eyebrow"><span class="rcs-dot" aria-hidden="true"></span> ROSE + CLAUDE <span class="rcs-badge">Early access</span></div>
        <h2>Bring your Rose<br>into Claude.</h2>
        <p>Edit your agent, connect apps and build workflows in a conversation. It’s the same saved work you use here.</p>
        <div class="rcs-actions"><a class="rcs-primary" href="${addUrl}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">Add to Claude <span aria-hidden="true">↗</span></a><a class="rcs-manual-link" href="#rose-claude-manual" data-rcs-manual>Set up manually</a></div>
        <div class="rcs-caption">Opens Claude with Rose’s server address filled in. You review and approve access.</div>
      </header>

      <section class="rcs-how" aria-label="How to connect Rose to Claude"><h3>Three steps. Then just ask.</h3>
        <ol class="rcs-steps">
          <li><span class="rcs-number" aria-hidden="true">1</span><div><h4>Add Rose to Claude</h4><p>Click <strong>Add to Claude</strong> above. Review the server address and follow Claude’s setup prompts. If Rose is already there, open its existing connection.</p></div></li>
          <li><span class="rcs-number" aria-hidden="true">2</span><div><h4>Sign in to your Rose account</h4><p>Choose <strong>Connect</strong>, sign in on Rose’s secure page and review access. Use the account that owns your saved work. No API key to copy.</p></div></li>
          <li><span class="rcs-number" aria-hidden="true">3</span><div><h4>Start a conversation</h4><p>Open a new Claude chat, enable Rose if needed, and ask: <strong>“Show my saved Rose agent.”</strong></p></div></li>
        </ol>
      </section>

      <section class="rcs-try" aria-label="Starter prompts"><div class="rcs-section-head"><h3>What will you ask first?</h3><span>Click to copy</span></div><div class="rcs-prompts">${prompts.map((p,i)=>`<button type="button" data-rcs-prompt="${i}"><span>${p}</span><span class="rcs-copy-icon" aria-hidden="true">⧉</span></button>`).join('')}</div></section>

      <div class="rcs-assurance"><span aria-hidden="true">✓</span><p>Your agents and workflows stay in your Rose account. Saving a draft, getting install code, publishing and activating a workflow are separate actions. Your existing plan and permissions apply.</p></div>

      <details id="rose-claude-manual" class="rcs-details"><summary>Prefer to add it manually?</summary><div class="rcs-detail-body"><p>In Claude, open <strong>Customize → Connectors</strong> (or <strong>Settings → Plugins</strong>), choose <strong>Add custom connector</strong>, and enter Rose’s server address. If asked for a name, use <strong>Rose Designer</strong>.</p><label class="rcs-field">Name<input readonly value="Rose Designer" aria-label="Rose connector name"></label><label class="rcs-field">Server address<div class="rcs-copy-row"><input readonly value="${endpoint}" aria-label="Rose connector server address"><button type="button" data-rcs-copy-url>Copy URL</button></div></label><p>Use <strong>OAuth</strong> with <strong>Automatic registration (DCR)</strong> if asked. Leave client ID, client secret and API-key fields blank. Add the connector, then connect and sign in to Rose.</p></div></details>

      <details class="rcs-details"><summary>Using a Team or Enterprise account?</summary><div class="rcs-detail-body"><p>Your organization owner or an authorized administrator adds Rose first. Each member then connects using their own Rose account and permissions.</p><a class="rcs-secondary" href="${organizationUrl}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">Add for my organization <span aria-hidden="true">↗</span></a></div></details>

      <details class="rcs-details"><summary>Using Claude Code?</summary><div class="rcs-detail-body"><p>Run this command once, then use <code>/mcp</code> in Claude Code to authenticate:</p><div class="rcs-command"><code>${command}</code><button type="button" data-rcs-copy-command>Copy command</button></div></div></details>

      <footer class="rcs-foot"><p>Rose is available here as a custom connector. A public directory listing is not available yet. This setup page doesn’t connect an account or start a subscription.</p><p>To disconnect, open Rose’s connection settings in Claude and choose <strong>Disconnect</strong>. Your saved Rose work stays in your account.</p><a href="https://wildroseautomations.ca/rose-connectors/support.html" target="_blank" rel="noopener noreferrer">Connection help ↗</a></footer>
      <p class="rcs-status" role="status" aria-live="polite"></p>
    </div>`;

    const status=root.querySelector('.rcs-status');
    async function copy(value,label,input){
      try{await navigator.clipboard.writeText(value);status.textContent=label+' copied.';}
      catch{if(input){input.focus();input.select();status.textContent='Select and copy the address, then paste it into Claude.';}else{status.textContent='Copy this text: '+value;}}
    }
    root.querySelector('[data-rcs-manual]').addEventListener('click',event=>{event.preventDefault();const section=root.querySelector('#rose-claude-manual');section.open=true;section.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});section.querySelector('summary').focus();});
    root.querySelector('[data-rcs-copy-url]').addEventListener('click',()=>copy(endpoint,'Connector URL',root.querySelector('[aria-label="Rose connector server address"]')));
    root.querySelector('[data-rcs-copy-command]').addEventListener('click',()=>copy(command,'Claude Code command'));
    root.querySelectorAll('[data-rcs-prompt]').forEach(button=>button.addEventListener('click',()=>copy(prompts[Number(button.dataset.rcsPrompt)],'Prompt')));
  }
  window.RoseClaudeSetup={mount};
  const auto=()=>document.querySelectorAll('[data-rose-claude-setup]').forEach(mount);
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',auto,{once:true});else auto();
})();
