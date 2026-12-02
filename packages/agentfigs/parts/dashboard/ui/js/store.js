export const state = {
  data: null,                              // /api/state: figures, settings, sizes
  filter: { type: 'all', value: null },    // sidebar filter
  search: '',
  selected: new Set(),                     // slugs ticked for export
  detail: null,                            // slug open in the detail view
  zoom: 'fit',                             // detail view zoom: 'fit' or '1'
  theme: [],                               // tokens as saved in the theme file
  themeDraft: {},                          // unsaved token edits, previewed live
  exporting: false,
};

const listeners = new Set();
let refreshTimer = null;

/** Call the API and return its JSON, throwing its error message on failure. */
export async function api(method, url, body) {
  const response = await fetch(url, {
    method,
    headers: body ? { 'content-type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? response.statusText);
  return data;
}

/** Register a function to run whenever the state is re-rendered. */
export function onRender(listener) {
  listeners.add(listener);
}

/** Re-render everything from the current state. */
export function render() {
  for (const listener of listeners) listener();
}

/** Fetch fresh state from the server and re-render. */
export async function refresh() {
  state.data = await api('GET', '/api/state');
  render();
}

/** Refresh shortly, collapsing bursts of change events into one request. */
export function refreshSoon(onError) {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => refresh().catch(onError), 150);
}

/** Return the figures that pass the sidebar filter and the search box. */
export function visibleFigures() {
  const query = state.search.trim().toLowerCase();
  const { type, value } = state.filter;

  return state.data.figures.filter((figure) => {
    if (type === 'status' && figure.status !== value) return false;
    if (type === 'collection' && (figure.collection ?? '') !== value) return false;
    if (type === 'tag' && !figure.tags.includes(value)) return false;
    if (!query) return true;
    return [figure.title, figure.slug, figure.collection ?? '', ...figure.tags].some((text) => text.toLowerCase().includes(query));
  });
}

/** Count how many figures use each value of a field, sorted by name. */
export function countBy(valuesOf) {
  const counts = new Map();
  for (const figure of state.data.figures) {
    for (const value of valuesOf(figure)) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts].sort((first, second) => first[0].localeCompare(second[0]));
}

/** Find a figure in the current state by slug. */
export function figureBySlug(slug) {
  return state.data.figures.find((figure) => figure.slug === slug);
}
