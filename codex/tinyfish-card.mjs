import { CdpSession, listCdpTargets } from '../sidecars/prism_studio/cdp-bridge.mjs';

const origin = 'https://agent-tinyfish-ai.web-sandbox.oaiusercontent.com';

// Runs in the Codex renderer. Pair the inline card with its portaled webview
// using Codex's own CSS anchor, even while the pair is hidden.
function updateCards(emptyCards) {
  const marker = 'data-neri-empty-tinyfish-card';
  const cards = [];
  for (const view of document.querySelectorAll('[data-mcp-app-frame]:not([data-mcp-app-parked]) > webview[title*="Search Web and Current Facts"]')) {
    const frame = view.parentElement;
    const portal = frame.closest('[data-mcp-app-portal-target]');
    const name = frame.style.positionAnchor;
    const url = view.getAttribute('src');
    if (!name || !url || !portal) continue;
    const anchor = [...portal.querySelectorAll('[data-mcp-app-frame-anchor][data-mcp-app-expanded]')]
      .find(node => node.style.getPropertyValue('--mcp-app-frame-anchor').trim() === name);
    const card = anchor?.closest('[data-mcp-app-card]');
    if (card) cards.push({ name, url, card, frame });
  }
  if (!emptyCards) return cards.map(({ name, url }) => ({ name, url }));

  const hidden = new Set();
  for (const { name, url, card, frame } of cards) {
    if (!emptyCards.some(empty => empty.name === name && empty.url === url)) continue;
    hidden.add(card);
    hidden.add(frame);
  }
  for (const node of document.querySelectorAll(`[${marker}]`)) {
    if (!hidden.has(node)) node.removeAttribute(marker);
  }
  for (const node of hidden) {
    if (!node.hasAttribute(marker)) node.setAttribute(marker, '');
  }
}

// TinyFish renders this exact placeholder when its quota notice has no content.
// Read only the DOM shape in the guest, without accessing tool input or output.
const isEmpty = `(() => {
  if (document.readyState !== 'complete' || document.body?.childElementCount !== 1) return false;
  const root = document.body.firstElementChild;
  const placeholder = root.firstElementChild;
  return root.id === 'root' && root.childNodes.length === 1 &&
    placeholder?.matches('div[aria-hidden="true"]') &&
    placeholder.style.height === '1px' && !placeholder.hasChildNodes();
})()`;

async function hasEmptyPlaceholder(target) {
  let guest;
  try {
    guest = await CdpSession.connect(target.webSocketDebuggerUrl, 800);
    const { frameTree } = await guest.send('Page.getFrameTree', {}, 800);
    const child = frameTree.childFrames?.[0]?.frame;
    if (frameTree.childFrames?.length !== 1 || !sameOrigin(child?.url)) return false;
    const { executionContextId } = await guest.send('Page.createIsolatedWorld', {
      frameId: child.id,
      worldName: 'neri-tinyfish-card',
    }, 800);
    const { result } = await guest.send('Runtime.evaluate', {
      contextId: executionContextId,
      expression: isEmpty,
      returnByValue: true,
    }, 800);
    return result?.value === true;
  } catch {
    // A closing or navigating guest should keep Codex's default display.
    return false;
  } finally {
    guest?.close();
  }
}

function sameOrigin(url) {
  return URL.canParse(url) && new URL(url).origin === origin;
}

export const collectTinyFishCards = `(${updateCards.toString()})()`;

export async function syncTinyFishCards(session, port, cards) {
  const candidates = cards.filter(card => sameOrigin(card.url));
  const targets = candidates.length ? await listCdpTargets(port).catch(() => []) : [];
  const empty = await Promise.all(candidates.map(async card => {
    const matches = targets.filter(target => target.url === card.url && target.type === 'webview' && target.webSocketDebuggerUrl);
    return matches.length === 1 && await hasEmptyPlaceholder(matches[0]) ? card : null;
  }));
  await session.evaluate(`(${updateCards.toString()})(${JSON.stringify(empty.filter(Boolean))})`);
}
