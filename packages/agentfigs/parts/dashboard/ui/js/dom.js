/** Find an element by id. */
export const byId = (id) => document.getElementById(id);

/**
 * Create an element with properties, attributes and children.
 * Keys starting with "on" add event listeners; `attrs` sets attributes; `dataset` fills data-*.
 */
export function element(tag, { attrs = {}, dataset = {}, ...properties } = {}, children = []) {
  const node = document.createElement(tag);

  for (const [key, value] of Object.entries(properties)) {
    if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2).toLowerCase(), value);
    else node[key] = value;
  }
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, String(value));
  Object.assign(node.dataset, dataset);

  node.append(...children);
  return node;
}

/** Mark a toggle button as pressed or not. */
export function setPressed(button, pressed) {
  button.setAttribute('aria-pressed', String(pressed));
}

/** Set an input's value unless the person is typing in it. */
export function setValueUnlessFocused(input, value) {
  if (document.activeElement !== input) input.value = value;
}
