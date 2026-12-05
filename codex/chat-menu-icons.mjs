export const chatMenuIconsScript = `(${installChatMenuIcons.toString()})();`;

function installChatMenuIcons() {
  if (window.__neriChatMenuIcons) return;
  const menuSelector = '[role="menu"]';
  const sidebarMenuSelector = '[role="menu"][data-overlay-owner="slate-sidebar"]:not([aria-labelledby])';
  const slotSelector = '[data-leading-icon-slot="menu"]';
  const triggerSelector = '[data-app-shell-titlebar] [data-neri-top-icon="more"]';
  const labels = [
    [/^(重命名|Rename)$/i, 'rename'],
    [/^(置顶(?:聊天)?|取消置顶(?:聊天)?|Pin(?: chat)?|Unpin(?: chat)?)$/i, 'pin'],
    [/^(创建聊天分叉|Fork(?: chat| conversation)?|Create (?:a )?(?:chat )?fork)$/i, 'fork'],
    [/^(复制|Copy)$/i, 'copy'],
    [/^(在新窗口中打开|Open in (?:a )?new window)$/i, 'open_window'],
    [/^(归档|归档聊天|Archive(?: chat)?)$/i, 'archive'],
    [/^(移至项目|Move to (?:a )?project)$/i, 'move_project'],
    [/^(?:从.+中移除|Remove from (?:project|.+))$/i, 'remove_project'],
  ];
  const sidebarLabels = [
    [/^(标记为(?:未读|已读)|Mark as (?:unread|read))$/i, 'unread'],
    [/^(项目|Project)$/i, 'move_project'],
    [/^(分区|Section)$/i, 'section'],
    [/^(继续|Continue)$/i, 'fork'],
    [/^(分享|Share)$/i, 'share'],
  ];
  const navigationAssets = {share: 'navigation/top_share.svg', section: 'navigation/top_list.svg'};
  let base = '';
  const activeMenus = new Set();

  function clear(menu) {
    menu.querySelectorAll('.neri-chat-menu-icon').forEach(icon => icon.remove());
    activeMenus.delete(menu);
  }

  function refresh(menu) {
    if (!menu || menu.dataset.state !== 'open' || !menu.isConnected) return;
    const trigger = document.getElementById(menu.getAttribute('aria-labelledby') || '');
    const toolbar = trigger?.matches(triggerSelector) && trigger.getAttribute('aria-controls') === menu.id;
    const sidebar = menu.matches(sidebarMenuSelector);
    if (!toolbar && !sidebar) return;

    const slots = [...menu.querySelectorAll(slotSelector)].filter(slot => slot.closest(menuSelector) === menu);
    const entries = slots.map(slot => {
      const label = slot.nextElementSibling?.textContent.trim() || '';
      const match = labels.find(([pattern]) => pattern.test(label)) ||
        (sidebar && sidebarLabels.find(([pattern]) => pattern.test(label)));
      return [slot, match?.[1]];
    });
    if (sidebar) {
      // Conversation menus have Archive and Rename or Copy. Some project chats omit Copy.
      const actions = new Set(entries.map(([, name]) => name));
      if (!actions.has('archive') || !(actions.has('rename') || actions.has('copy'))) {
        if (activeMenus.has(menu)) clear(menu);
        return;
      }
    }
    activeMenus.add(menu);

    for (const [slot, name] of entries) {
      const current = slot.querySelector('.neri-chat-menu-icon');
      if (current && current.dataset.icon === name) continue;
      current?.remove();
      if (!name) continue;
      const icon = document.createElement('img');
      icon.className = 'neri-chat-menu-icon';
      icon.alt = '';
      icon.setAttribute('aria-hidden', 'true');
      icon.draggable = false;
      icon.dataset.icon = name;
      icon.src = base + (navigationAssets[name] || 'menu/menu_' + name + '.svg');
      slot.append(icon);
    }
  }

  const observer = new MutationObserver(records => {
    for (const menu of activeMenus) {
      if (!menu.isConnected || menu.dataset.state !== 'open') clear(menu);
    }
    const candidates = new Set();
    for (const {target, addedNodes, type} of records) {
      if (type === 'attributes' && target.matches?.(triggerSelector)) {
        candidates.add(document.getElementById(target.getAttribute('aria-controls') || ''));
      }
      if (target.matches?.(menuSelector)) candidates.add(target);
      for (const menu of activeMenus) {
        if (menu.contains(target)) candidates.add(menu);
      }
      for (const node of addedNodes) {
        if (node.matches?.(menuSelector)) candidates.add(node);
        if (node.matches?.('[data-radix-popper-content-wrapper]')) {
          candidates.add(node.querySelector(menuSelector));
        }
      }
    }
    for (const menu of candidates) refresh(menu);
  });

  window.__neriChatMenuIcons = {
    update(assetBase, enabled) {
      const next = enabled && assetBase ? assetBase.replace(/\/$/, '') + '/' : '';
      if (next === base) return;
      observer.disconnect();
      for (const menu of activeMenus) clear(menu);
      base = next;
      if (!base) return;
      observer.observe(document.body, {childList: true, subtree: true, attributes: true, attributeFilter: ['aria-expanded', 'data-state']});
      const trigger = document.querySelector(triggerSelector);
      refresh(document.getElementById(trigger?.getAttribute('aria-controls') || ''));
      document.querySelectorAll(sidebarMenuSelector).forEach(refresh);
    },
    destroy() {
      this.update('', false);
      delete window.__neriChatMenuIcons;
    },
  };
}
