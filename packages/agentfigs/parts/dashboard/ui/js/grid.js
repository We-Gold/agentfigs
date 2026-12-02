import { openDetail } from './detail.js';
import { byId, element } from './dom.js';
import { applyThemeDraft, fitCard } from './frames.js';
import { api, onRender, refresh, render, state, visibleFigures } from './store.js';
import { showError } from './toasts.js';

// Cards stay alive across renders so their previews don't reload
const cards = new Map();

/** Re-render the grid, selection bar and empty message. */
export function renderGrid() {
  forgetRemovedFigures();

  // Show the cards that pass the filter, in registry order
  const visible = visibleFigures();
  byId('grid').replaceChildren(...visible.map((figure) => updateCard(cards.get(figure.slug) ?? createCard(figure.slug), figure)));
  byId('grid').classList.toggle('selecting', state.selected.size > 0);

  // Explain an empty grid
  const empty = byId('empty');
  empty.hidden = visible.length > 0;
  empty.innerHTML = state.data.figures.length
    ? 'No figures match this filter.'
    : 'No figures yet. Ask your agent for one, or run <code>npm run new -- my-figure</code>.';

  // Show how many figures are selected for export
  const count = state.selected.size;
  byId('selection-bar').hidden = count === 0;
  byId('selection-count').textContent = `${count} selected`;
  byId('export-visible').textContent = count ? `Export ${count} selected` : 'Export';
}

/** Reload the previews of one figure, or of all figures for '*'. */
export function reloadCards(slug) {
  for (const card of cards.values()) {
    if (slug === '*' || slug === card.slug) card.frame.contentWindow?.location.reload();
  }
}

/** Fit every card preview to its card again. */
export function refitCards() {
  for (const card of cards.values()) fitCard(card.frame, card.preview);
}

/** Drop cards and selections for figures that no longer exist. */
function forgetRemovedFigures() {
  const present = new Set(state.data.figures.map((figure) => figure.slug));
  for (const slug of cards.keys()) if (!present.has(slug)) cards.delete(slug);
  for (const slug of state.selected) if (!present.has(slug)) state.selected.delete(slug);
}

/** Build a card with a live preview of the figure. */
function createCard(slug) {
  const frame = element('iframe', { loading: 'lazy', tabIndex: -1, src: `/src/${encodeURIComponent(slug)}/?view=embed` });
  const checkbox = element('input', { className: 'select-box', type: 'checkbox', attrs: { 'aria-label': 'Select figure' } });
  const preview = element('div', { className: 'preview' }, [checkbox, frame]);
  const title = element('strong');
  const pill = element('span', { className: 'pill' });
  const meta = element('div', { className: 'card-meta' });
  const problem = element('div', { className: 'problem', hidden: true });
  preview.append(problem);

  const root = element('article', { className: 'card', draggable: true, onClick: () => openDetail(slug) }, [
    preview,
    element('div', { className: 'card-body' }, [element('div', { className: 'card-title' }, [title, pill]), meta]),
  ]);
  const card = { slug, root, preview, frame, checkbox, title, pill, meta, problem };

  // Fit the preview once it loads and whenever the card resizes
  frame.addEventListener('load', () => {
    applyThemeDraft(frame);
    fitCard(frame, preview);
  });
  new ResizeObserver(() => fitCard(frame, preview)).observe(preview);

  // Toggle selection without opening the detail view
  checkbox.addEventListener('click', (event) => event.stopPropagation());
  checkbox.addEventListener('change', () => {
    if (checkbox.checked) state.selected.add(slug);
    else state.selected.delete(slug);
    renderGrid();
  });

  addDragHandlers(card);
  cards.set(slug, card);
  return card;
}

/** Fill a card with the figure's current title, status, size, labels and export state; return its element. */
function updateCard(card, figure) {
  const selected = state.selected.has(figure.slug);
  card.root.classList.toggle('selected', selected);
  card.checkbox.checked = selected;
  card.title.textContent = figure.title;
  card.title.title = figure.title;
  card.pill.className = `pill ${figure.status}`;
  card.pill.textContent = figure.status === 'final' ? 'Final' : 'Draft';

  // List slug, size, collection, tags and one badge per export format
  card.meta.replaceChildren(
    element('span', { className: 'slug', textContent: figure.slug }),
    element('span', { textContent: sizeLabel(figure.size) }),
    ...(figure.collection ? [element('span', { className: 'tag', textContent: figure.collection })] : []),
    ...figure.tags.map((tag) => element('span', { className: 'tag', textContent: `#${tag}` })),
    ...figure.exports.map(exportBadge)
  );

  // Show why a figure can't be previewed
  const error = figure.size.error ?? (figure.kind === 'empty' ? 'Folder has no index.html or figure.* file' : null);
  card.problem.hidden = !error;
  card.problem.textContent = error ?? '';
  return card.root;
}

/** Build a badge for one export format, with how its last export went as the tooltip. */
function exportBadge(item) {
  return element('span', { className: `format ${item.state}`, textContent: item.format, title: exportSummary(item) });
}

/** Describe how an export last went, with the reasons when it failed or has warnings. */
function exportSummary(item) {
  if (item.state === 'failed') return `Failed: ${item.error}`;
  if (item.state === 'warnings') return ['Exported with warnings:', ...item.warnings.map((warning) => `• ${warning}`)].join('\n');
  if (item.state === 'stale') return 'Outdated: the figure changed since this export';
  if (item.state === 'missing') return 'Not exported yet';
  return 'Up to date';
}

/** Describe a figure's size as its preset name or its dimensions. */
function sizeLabel(size) {
  if (size.error) return 'size?';
  if (size.preset) return size.preset;
  if (!size.width) return 'natural size';
  return `${size.width}×${size.height ?? 'auto'}`;
}

/** Let cards be dragged onto each other to reorder the registry, when the full unfiltered list is showing. */
function addDragHandlers(card) {
  const { root } = card;
  const reorderable = () => state.filter.type === 'all' && !state.search.trim();

  root.addEventListener('dragstart', (event) => {
    if (!reorderable()) return event.preventDefault();
    event.dataTransfer.setData('text/plain', card.slug);
    event.dataTransfer.effectAllowed = 'move';
    root.classList.add('dragging');
  });
  root.addEventListener('dragend', () => root.classList.remove('dragging'));

  // Mark the drop position while hovering
  root.addEventListener('dragover', (event) => {
    if (!reorderable()) return;
    event.preventDefault();
    root.classList.add('drop-before');
  });
  root.addEventListener('dragleave', () => root.classList.remove('drop-before'));

  // Move the dragged figure in front of this one and save the order
  root.addEventListener('drop', async (event) => {
    event.preventDefault();
    root.classList.remove('drop-before');
    const moved = event.dataTransfer.getData('text/plain');
    if (!moved || moved === card.slug) return;

    const order = state.data.figures.map((figure) => figure.slug).filter((slug) => slug !== moved);
    order.splice(order.indexOf(card.slug), 0, moved);
    try {
      await api('POST', '/api/order', { slugs: order });
      await refresh();
    } catch (error) {
      showError(error);
    }
  });
}

/** Clear the export selection. */
export function clearSelection() {
  state.selected.clear();
  render();
}

onRender(renderGrid);
