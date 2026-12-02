import { byId, element, setPressed } from './dom.js';
import { countBy, onRender, render, state } from './store.js';

/** Re-render the sidebar from the current figures. */
export function renderSidebar() {
  const figures = state.data.figures;
  const items = [
    heading('Figures'),
    filterButton('All figures', figures.length, 'all'),
    filterButton('Draft', figures.filter((figure) => figure.status === 'draft').length, 'status', 'draft'),
    filterButton('Final', figures.filter((figure) => figure.status === 'final').length, 'status', 'final'),
  ];

  // List collections, plus figures without one
  const collections = countBy((figure) => (figure.collection ? [figure.collection] : []));
  if (collections.length) {
    items.push(heading('Collections'));
    for (const [name, count] of collections) items.push(filterButton(name, count, 'collection', name));
    const loose = figures.filter((figure) => !figure.collection).length;
    if (loose) items.push(filterButton('No collection', loose, 'collection', ''));
  }

  // List tags
  const tags = countBy((figure) => figure.tags);
  if (tags.length) {
    items.push(heading('Tags'));
    for (const [name, count] of tags) items.push(filterButton(`#${name}`, count, 'tag', name));
  }

  byId('sidebar').replaceChildren(...items);
}

/** Build a section heading. */
function heading(text) {
  return element('h3', { textContent: text });
}

/** Build a filter button with its count, pressed when it's the active filter. */
function filterButton(label, count, type, value = null) {
  const button = element(
    'button',
    {
      className: 'filter',
      type: 'button',
      onClick: () => {
        state.filter = { type, value };
        render();
      },
    },
    [element('span', { textContent: label }), element('span', { className: 'count', textContent: String(count) })]
  );
  setPressed(button, state.filter.type === type && state.filter.value === value);
  return button;
}

onRender(renderSidebar);
