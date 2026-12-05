export function updateMarkup(root: Element, markup: string) {
  const incoming = document.createElement('template');
  incoming.innerHTML = markup;
  syncChildren(root, incoming.content);
}
const identity = [
  'id',
  'data-job',
  'data-line',
  'data-exporter',
  'data-trade-law',
  'data-tax-law',
  'data-economy-law',
  'data-parliament',
  'data-metric',
  'data-top-alert',
  'data-nation-effect',
  'data-research-project',
  'data-resource',
];
function syncChildren(root: ParentNode, incoming: ParentNode) {
  const existing = Array.from(root.childNodes),
    next = Array.from(incoming.childNodes);
  for (const [i, updated] of next.entries()) {
    const current = existing[i];
    if (!current) {
      root.append(updated);
      continue;
    }
    if (
      current.nodeName !== updated.nodeName ||
      (current instanceof Element &&
        updated instanceof Element &&
        identity.some((key) => current.getAttribute(key) !== updated.getAttribute(key)))
    ) {
      current.replaceWith(updated);
      continue;
    }
    if (current instanceof Element && updated instanceof Element) {
      for (const attr of Array.from(current.attributes)) {
        if (
          !updated.hasAttribute(attr.name) &&
          attr.name !== 'data-hint' &&
          !(attr.name === 'open' && current instanceof HTMLDetailsElement)
        )
          current.removeAttribute(attr.name);
      }
      for (const attr of Array.from(updated.attributes)) {
        if (attr.name === 'title' && current.hasAttribute('data-hint')) {
          if (current.getAttribute('data-hint') !== attr.value)
            current.setAttribute('data-hint', attr.value);
        } else if (current.getAttribute(attr.name) !== attr.value)
          current.setAttribute(attr.name, attr.value);
      }
      syncChildren(current, updated);
    } else if (current.nodeValue !== updated.nodeValue) current.nodeValue = updated.nodeValue;
  }
  for (const node of existing.slice(next.length)) node.remove();
}
