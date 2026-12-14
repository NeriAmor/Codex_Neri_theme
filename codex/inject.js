(() => {
  if (window.__codexPrism) return;
  let style, settingsStyle, button, signature = '', escapeCount = 0, escapeAt = 0;
  const queue = [];
  let suppressed = false, escapeDownSeen = false;
  // 宿主显式选择优先于系统；模式变化立即同步，无需重启。
  const systemAppearance = matchMedia('(prefers-color-scheme: light)');
  let lastPayload;
  function appearance() {
    const root = document.documentElement;
    if (root.dataset.theme === 'light' || root.dataset.theme === 'dark') return root.dataset.theme;
    if (root.classList.contains('light')) return 'light';
    if (root.classList.contains('dark')) return 'dark';
    return systemAppearance.matches ? 'light' : 'dark';
  }
  function syncAppearance() {
    const mode = appearance();
    if (document.documentElement.dataset.neriAppearance === mode) return;
    document.documentElement.dataset.neriAppearance = mode;
    if (lastPayload) window.__codexPrism?.apply(lastPayload);
  }
  const appearanceObserver = new MutationObserver(syncAppearance);
  appearanceObserver.observe(document.documentElement, {attributes:true, attributeFilter:['class','data-theme']});
  systemAppearance.addEventListener('change', syncAppearance);
  syncAppearance();
  const css = `

html[data-codex-prism] body {background:transparent!important;isolation:isolate}
html[data-codex-prism] :where(#root,#app,[data-app-shell-frame],[data-app-shell-active-page],[data-app-shell-page-surface],[data-app-shell-main-surface],[data-app-shell-surface-backing]) {background:transparent!important}
html[data-codex-prism] [data-app-shell-frame] {--color-token-main-surface-primary:transparent;--color-token-main-surface-secondary:transparent;--color-background:transparent;--color-bg-primary:transparent}
html[data-codex-prism] [data-app-shell-main-surface] {background:var(--cp-glass)!important;backdrop-filter:blur(var(--cp-blur,0px));-webkit-backdrop-filter:blur(var(--cp-blur,0px))}
html[data-codex-prism] [data-app-shell-main-surface] [data-sticky][data-expand-search],
html[data-codex-prism] [data-app-shell-main-surface] [data-sticky][data-expand-search]::before,
html[data-codex-prism] [data-app-shell-main-surface] [data-sticky][data-expand-search]::after {background:transparent!important;box-shadow:none!important}
html[data-codex-prism] [data-app-shell-page-surface] {--app-shell-content-fade:none!important}
html[data-codex-prism] [data-app-shell-main-surface] [class*="--app-shell-content-fade"] {background-image:none!important}
html[data-codex-prism] [data-app-shell-main-surface] .pointer-events-none.absolute:has([data-thread-scroll-footer])::before,
html[data-codex-prism] [data-app-shell-main-surface] .pointer-events-none.absolute:has([data-thread-scroll-footer])::after {background:none!important;box-shadow:none!important}
html[data-codex-prism] :is([data-app-shell-sidebar],[data-testid="sidebar"],aside) {background:var(--cp-glass)!important;backdrop-filter:blur(var(--cp-blur))}
/* 侧栏只绘制一层玻璃；外层 aside 不再叠加同样的背景和模糊。 */
html[data-codex-prism] aside:has(#app-shell-sidebar) {background:transparent!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
html[data-codex-prism] :is(pre,[role="dialog"],[role="menu"],[data-radix-popper-content-wrapper]) {background:var(--cp-card,#202124f5)!important}
html[data-codex-prism] :is([data-user-message-bubble],[data-markdown-text-style="assistant-message"]:not(:empty),[data-composer-surface-variant]) {color:var(--cp-message-text)!important;box-shadow:inset 0 0 0 1px var(--cp-message-edge),inset 0 1px 0 #ffffff0a,0 6px 20px #00000014!important}
html[data-codex-prism] [data-user-message-bubble] {background:var(--cp-user-glass)!important}
html[data-codex-prism] [data-markdown-text-style="assistant-message"]:not(:empty) {background:var(--cp-reply-glass)!important;border-radius:16px;padding:14px 18px;margin-block:4px;min-width:0}
html[data-codex-prism] [data-composer-surface-variant] {background:var(--cp-input-glass)!important}
html[data-codex-prism] [data-composer-surface-variant]:focus-within {box-shadow:inset 0 0 0 1px var(--cp-focus-edge),0 8px 24px #00000020!important}
#codex-prism-button {position:relative;display:flex;align-items:center;justify-content:center;width:36px;height:36px;flex:0 0 36px;border:1px solid #ffffff18;border-radius:10px;background:transparent;color:#EDE6F0;padding:6px;cursor:pointer;-webkit-app-region:no-drag}
#codex-prism-button::before {content:'';width:24px;height:24px;background:var(--neri-settings-icon) center/contain no-repeat;border-radius:0;pointer-events:none}
#codex-prism-button:hover{background:#e87da622}
#codex-prism-button[aria-pressed="true"]{background:rgba(243,139,194,.18)}
#codex-prism-button[aria-pressed="true"]::after{content:"";position:absolute;left:-1px;top:9px;width:3px;height:18px;border-radius:3px;background:#F38BC2;box-shadow:0 0 8px #F38BC2;pointer-events:none}
#codex-prism-button[hidden]{display:none!important}
html[data-codex-prism] [data-codex-prism-provider-label] {display:none!important}
html[data-codex-prism] [data-neri-empty-tinyfish-card] {display:none!important}
/* NERI_THEME_CSS */
`;
  // Codex displays the custom model provider name beneath the account header.
  const providerLabel = '[role="menu"] [role="menuitem"].cursor-default.select-text.text-codex-description';
  function hideProviderLabel(labels) {
    for (const label of labels) {
      label.toggleAttribute('data-codex-prism-provider-label', label.textContent.trim() === '晚照云');
    }
  }
  const providerLabelObserver = new MutationObserver(records => {
    const labels = new Set();
    for (const record of records) {
      const target = record.target.nodeType === Node.ELEMENT_NODE ? record.target : record.target.parentElement;
      const label = target?.closest(providerLabel);
      if (label) labels.add(label);
      for (const node of record.addedNodes) {
        if (node.nodeType !== Node.ELEMENT_NODE) continue;
        if (node.matches(providerLabel)) labels.add(node);
        for (const item of node.querySelectorAll(providerLabel)) labels.add(item);
      }
    }
    hideProviderLabel(labels);
  });
  providerLabelObserver.observe(document.documentElement, {childList:true, subtree:true, characterData:true});
  hideProviderLabel(document.querySelectorAll(providerLabel));
  function mount() {
    /* NERI_FRAME_SCRIPT */
    /* NERI_CHAT_MENU_ICONS */
    /* NERI_QUOTA_SCRIPT */
    if (!style?.isConnected) {
      style = document.createElement('style');
      style.textContent = css;
      settingsStyle = document.createElement('style');
      document.head.append(style, settingsStyle);
    }
    if (!button) {
      button = document.createElement('button');
      button.id = 'codex-prism-button';
      button.setAttribute('aria-label','音理主题设置');
      button.title = '打开主题设置 · Shift+点击开关主题 · Ctrl+Alt+W';
      button.onclick = e => e.shiftKey ? queue.push('toggle') : togglePanel();
    }
  }

  const regions = '#app-shell-sidebar,[data-app-navigation-rail],[data-app-shell-titlebar]';
  const topIcons = {
    more:'button:is([aria-label="聊天操作"],[aria-label="Chat actions"],[aria-label="More options"])',
    share:'button:is([aria-label="分享"],[aria-label="Share"])',
    list:'button[data-thread-summary-panel-toggle]',
    panel:'button[data-app-shell-workspace-layout-toggle="main"]',
  };
  function syncChrome() {
    for (const [name,selector] of Object.entries(topIcons)) {
      for (const item of document.querySelectorAll('[data-app-shell-titlebar] '+selector)) {
        if (item.dataset.neriTopIcon !== name) item.dataset.neriTopIcon = name;
      }
    }
    const sidebar = document.getElementById('app-shell-sidebar');
    for (const item of sidebar?.querySelectorAll('button') || []) {
      item.toggleAttribute('data-neri-new-chat', /^(新聊天|New chat)$/.test(item.textContent.trim()));
      const label = item.getAttribute('aria-label') || '';
      const mode = /^(切换模式|Switch mode)/i.test(label) ? label.match(/ChatGPT|Codex/i)?.[0].toLowerCase() : null;
      if (mode) {
        if (item.dataset.neriMode !== mode) item.dataset.neriMode = mode;
        item.querySelector('svg[data-no-autosize]')?.parentElement.toggleAttribute('data-neri-wordmark-slot',true);
      } else if (item.hasAttribute('data-neri-mode')) item.removeAttribute('data-neri-mode');
    }
    const rail = document.querySelector('[data-app-navigation-rail]');
    const more = rail?.querySelector('button[data-slot="popover-trigger"]');
    const group = more?.parentElement || rail?.querySelector('[data-appearance]');
    if (group && button.parentElement !== group) {
      if (more) more.after(button);
      else group.append(button);
      syncPanelButton();
    }
  }
  let chromeFrame = 0;
  let observedChrome = false;
  const chromeObserver = new MutationObserver(records => {
    if (chromeFrame) return;
    const changed = records.some(({target,addedNodes,attributeName}) => {
      if (target.matches?.('[data-markdown-text-style], [data-user-message-bubble]') ||
          target.closest?.('[data-app-action-timeline-scroll], [data-markdown-text-style], [data-user-message-bubble]')) return false;
      if (attributeName && !target.matches?.('button')) return false;
      if (target.closest?.(regions)) return true;
      return Array.from(addedNodes).some(node => node.matches?.(regions) || node.querySelector?.(regions));
    });
    if (changed) chromeFrame = requestAnimationFrame(() => { chromeFrame = 0; syncChrome(); });
  });
  function syncPanelButton() {
    const open = Boolean(window.__codexPrismPanel?.isOpen);
    button?.setAttribute('aria-pressed',String(open));
    button?.setAttribute('aria-expanded',String(open));
  }
  function clear() {
    window.__neriChatMenuIcons?.update('',false);
    document.querySelectorAll('[data-neri-empty-tinyfish-card]').forEach(node => node.removeAttribute('data-neri-empty-tinyfish-card'));
    document.documentElement.removeAttribute('data-codex-prism');
  }
  function togglePanel() { window.__codexPrismPanel?.toggle(); }
  function key(e) {
    if(e.key==='Escape'&&e.type==='keydown')escapeDownSeen=true;
    if (e.ctrlKey && e.altKey && e.code === 'KeyW') { e.preventDefault(); e.stopImmediatePropagation(); togglePanel(); return; }
    if(e.key==='Escape' && window.__codexPrismPanel?.isOpen){e.preventDefault();e.stopImmediatePropagation();window.__codexPrismPanel.close();escapeCount=0;return;}
    if ((e.ctrlKey && e.altKey && e.shiftKey && e.code === 'KeyR') || (e.key === 'Escape' && (++escapeCount >= 4) && Date.now()-escapeAt < 1600)) {
      suppressed = true; clear(); queue.push('disable');
    }
    if (e.key === 'Escape') { if (Date.now()-escapeAt >= 1600) escapeCount = 1; escapeAt = Date.now(); }
  }
  // Codex consumes Escape keydown before renderer listeners; keyup still reaches us.
  function panelKeyUp(e){if(e.key!=='Escape')return;if(!escapeDownSeen)key(e);escapeDownSeen=false;}
  window.addEventListener('keydown',key,true); window.addEventListener('keyup',panelKeyUp,true);
  window.__codexPrism = {
    themeOnly: true,
    syncPanelButton,
    apply(p) {
      if (!document.body) return;
      lastPayload = p;
      const mode = appearance();
      const nextSignature = JSON.stringify(p) + mode;
      if (nextSignature === signature) return;
      signature = nextSignature;
      document.documentElement.dataset.neriAppearance = mode;
      mount();
      if (!observedChrome) {
        observedChrome = true;
        syncChrome();
        chromeObserver.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-label']});
      }
      button.dataset.enabled = String(Boolean(p.enabled));
      syncPanelButton();
      if (!p.enabled) {
        window.__codexTypingEffects?.dispose();
        suppressed = false;
        clear();
        return;
      }
      if (suppressed) return;
      const c = p.config || {};
      const light = mode === 'light';
      settingsStyle.textContent = `html[data-codex-prism]{--cp-card:${light?'#f5f5f5f5':'#202124f5'};--cp-glass:rgba(${light?'247,249,252':'21,18,38'},${Math.max(.2,Math.min(.98,c.glassOpacity??.58))});--neri-opacity:${Math.max(.2,Math.min(.98,c.glassOpacity??.58))};--cp-blur:${Math.max(0,Math.min(40,c.glassBlur??18))}px;--cp-user-glass:${light?'rgba(239,244,250,.76)':'rgba(51,60,73,.68)'};--cp-reply-glass:${light?'rgba(250,251,253,.68)':'rgba(22,27,35,.58)'};--cp-input-glass:${light?'rgba(247,249,252,.76)':'rgba(33,39,49,.68)'};--cp-message-text:${light?'#17202c':'#f3f5f8'};--cp-message-edge:${light?'#ffffffb3':'#ffffff29'};--cp-focus-edge:${light?'#55678080':'#ffffff52'}}`;
      if(p.neriAssetBase) {
        const base=p.neriAssetBase.replace(/\/$/,'')+'/';
        // .mcp.json 的环境变量 CODEX_PRISM_NERI_OVERLAY_MODE=screen 可一键换滤色版。
        const mode=p.neriOverlayMode==='screen'?'screen':'transparent';
        const assets={'chrono-stop':'composer-actions/stop_chrono_seal.svg','chrono-send':'composer-actions/send_chrono_wing.svg','chrono-voice':'composer-actions/voice_chrono_wave.svg','turn-cap-top':'chat-navigator/astrolabe_top.svg','turn-cap-bottom':'chat-navigator/astrolabe_bottom.svg','turn-hover':'chat-navigator/tick_hover_prism.svg','turn-active':'chat-navigator/tick_active_prism.svg','composer-v4-tl':'composer-v4/corner_tl.svg','composer-v4-tr':'composer-v4/corner_tr.svg','composer-v4-bl':'composer-v4/corner_bl.svg','composer-v4-br':'composer-v4/corner_br.svg','composer-v4-crown':'composer-v4/top_crown.svg','composer-v4-lace':'composer-v4/bottom_lace_rail.svg','composer-v4-stardust':'composer-v4/inner_stardust.svg','dot-icon':'dot/neri_dot_icon.svg','dot-orbit':'dot/neri_dot_orbit.svg','chat-backdrop-art':'chat-backdrop/neri_backdrop_snow_stairs.webp','gpt-bubble-tr':'gpt-bubble/gpt_alt_tr.svg','gpt-bubble-bl':'gpt-bubble/gpt_alt_bl.svg','user-bubble-tr':'user-bubble/user_bubble_tr.svg','user-bubble-bl':'user-bubble/user_bubble_bl.svg','active-thread':'active/active_neri_feather.svg','avatar-frame':'avatar/neri_avatar_frame.svg','settings-icon':'plugin/neri_plugin_icon.svg','panel-ornament':'plugin/panel_header_ornament.svg','top-more':'navigation/top_more.svg','top-share':'navigation/top_share.svg','top-list':'navigation/top_list.svg','top-panel':'navigation/top_panel_right.svg','corner-tl':'border-starlight/corner_tl.svg','corner-tr':'border-starlight/corner_tr.svg','corner-bl':'border-starlight/corner_bl.svg','corner-br':'border-starlight/corner_br.svg','edge-horizontal':'border-starlight/edge_horizontal.svg','edge-vertical':'border-starlight/edge_vertical.svg','rail-home':'navigation/rail_home.svg','rail-cards':'navigation/rail_cards.svg','rail-tasks':'navigation/rail_tasks.svg','rail-explore':'navigation/rail_explore.svg','folder-open':'navigation/folder_open.svg','folder-closed':'navigation/folder_closed.svg','wordmark-codex':'wordmarks/codex_neri_wordmark.svg','wordmark-chatgpt':'wordmarks/chatgpt_neri_wordmark.svg',overlay:'overlays/transparent/neri-overlay-transparent.png',lace:'overlays/transparent/neri-lace-transparent.png',divider:'overlays/transparent/neri-divider-transparent.png',trim:'overlays/transparent/neri-composer-trim-transparent.png',bow:'icons/icon-bow.png',cat:'icons/icon-cat.png','cat-clean':'icons/icon-cat-clean.png',hairpin:'icons/icon-hairpin.png','white-bow':'icons/icon-white-bow.png',notebook:'icons/icon-notebook.png',line:'icons/icon-line.png'};
        Object.assign(assets, {
          'sidebar-data-space': 'sidebar-more/01_data_space.svg',
          'sidebar-plugins': 'sidebar-more/02_plugins.svg',
          'sidebar-more': 'sidebar-more/03_more.svg',
          'model-header': 'model-picker/icon_header_star.svg',
          'model-check': 'model-picker/icon_selected_star_check.svg',
          'effort-fast-bolt': 'effort-popover/icon_fast_bolt.svg',
          'effort-reset-orbit': 'effort-popover/icon_reset_orbit.svg',
          'effort-star-core': 'effort-popover/thumb_star_core.svg',
          'effort-stardust': 'effort-popover/track_stardust.svg',
        });
        settingsStyle.textContent+=':root{--neri-overlay-blend:'+(mode==='screen'?'screen':'normal')+';'+Object.entries(assets).map(([key,path])=>'--neri-'+key+':url('+JSON.stringify(base+path.replaceAll('transparent',mode))+');').join('')+'}';
      }
      document.documentElement.setAttribute('data-codex-prism','');
      window.__neriChatMenuIcons.update(p.neriAssetBase,true);
      window.__neriFrame.protectControls();
    },
    drain() { return queue.splice(0); },
    destroy() { window.__neriChatMenuIcons?.destroy(); appearanceObserver.disconnect(); systemAppearance.removeEventListener('change',syncAppearance); delete document.documentElement.dataset.neriAppearance; window.__neriFrame?.destroy(); window.__codexTypingEffects?.dispose(); window.__codexPrismQuota?.destroy(); providerLabelObserver.disconnect(); for (const name of ['data-neri-top-icon','data-neri-mode','data-neri-wordmark-slot','data-neri-new-chat']) { for (const node of document.querySelectorAll('['+name+']')) node.removeAttribute(name); } document.querySelectorAll('[data-codex-prism-provider-label]').forEach(label => label.removeAttribute('data-codex-prism-provider-label')); clear(); window.__codexPrismPanel?.destroy(); chromeObserver.disconnect(); cancelAnimationFrame(chromeFrame); style?.remove(); settingsStyle?.remove(); button?.remove(); window.removeEventListener('keydown',key,true); window.removeEventListener('keyup',panelKeyUp,true); delete window.__codexPrism; },
  };
})();
