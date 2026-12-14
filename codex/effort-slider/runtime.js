// Desktop Codex and ChatGPT native model-menu adapter.
if (window.__codexEffortSlider?.version === 6) return;
window.__codexEffortSlider?.destroy();
const effects = createUpstreamEffort();
const mounts = new Map();
const menuSelector = '[role="menu"]';
const labels = { none: '无', minimal: '极低', low: '轻度', medium: '中', high: '高', xhigh: '极高', max: 'Max', ultra: 'Ultra', persistent: '持续' };
const style = document.createElement('style');
style.id = 'codex-effort-slider-style';
style.textContent = sliderCss + `
[data-model-picker-power-slider][data-capsule-effort-mounted] > :not(.codex-effort-slider) { display:none!important }
.codex-effort-slider { width:100%;min-width:0;position:relative;--foreground:var(--color-text-primary,#eee);--muted-foreground:var(--color-text-secondary,#aaa);--popover:var(--color-surface-elevated-secondary,#242126);font:inherit }
.codex-effort-slider .ces-root { width:100%;min-width:0;outline-offset:3px }
.codex-effort-slider .ces-root:focus-visible { outline:2px solid #d5b5de;border-radius:20px }
@media (prefers-reduced-motion:reduce) { .codex-effort-slider .ces-star,.codex-effort-slider .ces-energy__sweep { animation-play-state:paused!important } }
`;
document.head.append(style);

function* currentProps(element) {
  const key = Object.keys(element).find(key => key.startsWith('__reactFiber$'));
  let fiber = key && element[key];
  if (fiber?.alternate) {
    let root = fiber;
    while (root.return) root = root.return;
    if (root.stateNode?.current && root !== root.stateNode.current) fiber = fiber.alternate;
  }
  for (let node = fiber; node; node = node.return) if (node.memoizedProps) yield node.memoizedProps;
}

function nativeState(trigger, host) {
  // The model catalogue can include tiers absent from this picker (e.g. persistent).
  // Read live tiers in both modes. Codex keeps the open menu through onSelectModel.
  let slider;
  for (const props of currentProps(host)) {
    if (!slider && Array.isArray(props.sections) && typeof props.onSelectOption === 'function' && typeof props.onCommitOption === 'function') {
      slider = props;
    }
    if (slider && document.querySelector('[data-neri-mode="codex"]')) break;
    const selected = props.selectedPowerSelection;
    if (!slider || !selected?.model || !selected.reasoningEffort) continue;
    // Auto chat combines Instant and Thinking models on the same native track.
    // Preserve section order and retain each exact option for the host commit.
    const options = slider.sections.flat();
    if (options.some(o => !o || typeof o.reasoningEffort !== 'string' || o.isLocked || o.isAvailable === false)) return null;
    const current = options.find(o => selected.id != null ? o.id === selected.id :
      o.model === selected.model && o.reasoningEffort === selected.reasoningEffort);
    const distinct = new Set(options.map(o => o.reasoningEffort)).size === options.length;
    const key = o => distinct ? o.reasoningEffort : o.id;
    if (!current || options.some(o => !key(o)) || new Set(options.map(key)).size !== options.length) return null;
    return {
      baseName: selected.modelLabel || selected.model,
      levels: options.map(o => ({ effort: key(o), label: o.sliderLabel || labels[o.reasoningEffort] || o.reasoningEffort })),
      currentEffort: key(current),
      locked: Boolean(slider.disabled || props.disabled),
      select(effort) {
        const option = options.find(o => key(o) === effort);
        if (!option || option === current) return;
        slider.onSelectOption(option);
        slider.onCommitOption(option, selected);
      },
    };
  }
  for (const props of currentProps(trigger)) {
    if (props && typeof props.onSelectModel === 'function' && Array.isArray(props.models) && typeof props.model === 'string' && 'reasoningEffort' in props) {
      const model = props.models.find(model => model.model === props.model);
      if (!model || props.showReasoningEffortControls === false) return null;
      const offered = slider?.sections.flat().filter(item => item?.model === props.model);
      if (offered && (!offered.some(item => item.reasoningEffort === props.reasoningEffort) || offered.some(item => item.isLocked))) return null;
      const levels = (offered ?? model.supportedReasoningEfforts)?.map(item => ({ effort: item.reasoningEffort, label: labels[item.reasoningEffort] || item.reasoningEffort })) || [];
      return {
        baseName: model.displayName || props.model,
        levels,
        currentEffort: props.reasoningEffort,
        locked: Boolean(slider?.disabled || props.disabled || props.reasoningEffortDisabled),
        select: effort => props.onSelectModel(props.model, effort),
      };
    }
  }
  return null;
}

function unmount(host, mount) {
  mount.slider.unmount();
  mount.container.remove();
  host.removeAttribute('data-capsule-effort-mounted');
  if (mount.row) {
    if (mount.tabIndex === null) mount.row.removeAttribute('tabindex');
    else mount.row.setAttribute('tabindex', mount.tabIndex);
  }
  mounts.delete(host);
}

function sync() {
  const active = new Set();
  for (const host of document.querySelectorAll('[role="menu"][data-state="open"] [data-model-picker-power-slider]')) {
    if (!host.getBoundingClientRect().width || host.closest('[inert],[aria-hidden="true"]')) continue;
    const menu = host.closest('[role="menu"]');
    const trigger = document.getElementById(menu.getAttribute('aria-labelledby'));
    const state = trigger && nativeState(trigger, host);
    // If the host interface changes, leave the native slider fully functional.
    if (!state || state.levels.length < 2) continue;
    active.add(host);
    const display = { baseName: state.baseName, effortLevels: state.levels, currentEffort: state.currentEffort, locked: state.locked };
    let mount = mounts.get(host);
    if (mount && (mount.trigger !== trigger || mount.container.parentElement !== host)) {
      unmount(host, mount);
      mount = null;
    }
    if (!mount) {
      const container = document.createElement('div');
      container.className = 'codex-effort-slider';
      const row = host.closest('[data-reasoning-slider]');
      const seat = {
        selectEffort(item) {
          const current = nativeState(trigger, host);
          if (!current || current.locked || !current.levels.some(level => level.effort === item.effort)) return;
          current.select(item.effort);
        },
      };
      const tabIndex = row?.getAttribute('tabindex') ?? null;
      row?.setAttribute('tabindex', '-1');
      host.append(container);
      const slider = effects.mountCodexEffortSlider({ container, row: container, seat, caption: '思考强度' });
      mount = { slider, seat, container, trigger, row, tabIndex, signature: '' };
      mounts.set(host, mount);
      host.setAttribute('data-capsule-effort-mounted', '');
      // Keep Radix's menu keyboard shortcuts from adjusting a second native slider.
      container.addEventListener('keydown', event => {
        if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', ' '].includes(event.key)) event.stopPropagation();
      });
    }
    const signature = JSON.stringify(display);
    if (signature !== mount.signature) {
      mount.signature = signature;
      Object.assign(mount.seat, display);
      mount.slider.refresh();
    }
  }
  for (const [host, mount] of mounts) if (!active.has(host)) unmount(host, mount);
}

// Only menu changes can add or replace the native model controls.
let scheduled = false;
const observer = new MutationObserver(records => {
  if (scheduled) return;
  const menuChanged = records.some(({target, addedNodes, type}) => {
    if (target.closest?.('.codex-effort-slider')) return false;
    if (target.closest?.(menuSelector)) return true;
    return type === 'childList' && [...addedNodes].some(node =>
      node.nodeType === Node.ELEMENT_NODE && (node.matches(menuSelector) || node.querySelector(menuSelector)));
  });
  if (!menuChanged && ![...mounts.keys()].some(host => !host.isConnected)) return;
  if (!scheduled) {
    scheduled = true;
    queueMicrotask(() => { scheduled = false; sync(); });
  }
});
observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-state'] });
const timer = setInterval(() => { if (mounts.size) sync(); }, 400);
function sliderKey(event) {
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
  const container = event.target.closest?.('.codex-effort-slider');
  if (!container) return;
  for (const mount of mounts.values()) if (mount.container === container) {
    event.stopImmediatePropagation();
    mount.slider.handleKeyDown(event);
    break;
  }
}
// Codex's delegated menu handlers can consume End before the slider's keydown.
window.addEventListener('keydown', sliderKey, true);
window.__codexEffortSlider = {
  version: 6,
  destroy() {
    observer.disconnect();
    clearInterval(timer);
    window.removeEventListener('keydown', sliderKey, true);
    for (const [host, mount] of mounts) unmount(host, mount);
    style.remove();
    delete window.__codexEffortSlider;
  },
};
sync();
