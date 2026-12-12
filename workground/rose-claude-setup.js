(function(){
  'use strict';
  const scriptUrl=document.currentScript?.src;
  const roseLogo=scriptUrl&&new URL(scriptUrl).pathname.startsWith('/workground/')?new URL('logos/wildrose.png',scriptUrl).href:'/workground-wildrose.png';
  // Claude mark: Simple Icons (CC0), https://simpleicons.org/?q=claude.
  const claudeMark='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="'+'m4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z'+'"/></svg>';
  const copyMark='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg>';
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
        <div class="rcs-eyebrow">ROSE + CLAUDE <span class="rcs-badge">Early access</span></div>
        <div class="rcs-brand-bridge" aria-label="Rose connects to Claude"><div class="rcs-brand rcs-brand-rose"><img src="${roseLogo}" alt="Rose logo" width="42" height="42"><span>Rose</span></div><span class="rcs-brand-connection" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M8 12h8m-3-3 3 3-3 3" stroke-linecap="round" stroke-linejoin="round"/></svg></span><div class="rcs-brand rcs-brand-claude"><span class="rcs-claude-mark" role="img" aria-label="Claude logo">${claudeMark}</span><span>Claude</span></div></div>
        <h2>Bring your Rose<br>into Claude.</h2>
        <p>Edit your agent, connect apps and build workflows in a conversation. It’s the same saved work you use here.</p>
        <div class="rcs-actions"><a class="rcs-primary" href="${addUrl}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer"><span class="rcs-button-mark">${claudeMark}</span>Add to Claude <span class="rcs-button-arrow" aria-hidden="true">↗</span></a><a class="rcs-manual-link" href="#rose-claude-manual" data-rcs-manual>Set up manually</a></div>
        <div class="rcs-caption">Opens Claude with Rose’s server address filled in. You review and approve access.</div>
      </header>

      <section class="rcs-how" aria-label="How to connect Rose to Claude"><h3>Three steps. Then just ask.</h3>
        <ol class="rcs-steps">
          <li><span class="rcs-number" aria-hidden="true">1</span><div><h4>Add Rose to Claude</h4><p>Click <strong>Add to Claude</strong> above. Review the server address and follow Claude’s setup prompts. If Rose is already there, open its existing connection.</p></div></li>
          <li><span class="rcs-number" aria-hidden="true">2</span><div><h4>Sign in to your Rose account</h4><p>Choose <strong>Connect</strong>, sign in on Rose’s secure page and review access. Use the account that owns your saved work. No API key to copy.</p></div></li>
          <li><span class="rcs-number" aria-hidden="true">3</span><div><h4>Start a conversation</h4><p>Open a new Claude chat, enable Rose if needed, and ask: <strong>“Show my saved Rose agent.”</strong></p></div></li>
        </ol>
      </section>

      <section class="rcs-try" aria-label="Starter prompts"><div class="rcs-section-head"><h3>What will you ask first?</h3><span>Click to copy</span></div><div class="rcs-prompts">${prompts.map((p,i)=>`<button type="button" data-rcs-prompt="${i}"><span>${p}</span><span class="rcs-copy-icon" aria-hidden="true">${copyMark}</span></button>`).join('')}</div></section>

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
