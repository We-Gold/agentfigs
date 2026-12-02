/** Wait for the figure to finish drawing; return 'no-root' or 'pending' if it never did, or null once it's ready. */
export async function waitUntilReady(timeout) {
  const start = Date.now();

  // Wait for the root to exist without data-pending
  while (true) {
    const root = document.querySelector('[data-figure]');
    if (root && !root.hasAttribute('data-pending')) break;
    if (Date.now() - start > timeout) return root ? 'pending' : 'no-root';
    await new Promise((resolve) => setTimeout(resolve, 50));
  }

  // Wait for fonts and any images still loading
  await document.fonts.ready;
  const loading = [...document.images].filter((image) => !image.complete);
  await Promise.all(
    loading.map((image) => new Promise((resolve) => {
      image.addEventListener('load', resolve);
      image.addEventListener('error', resolve);
    }))
  );
  return null;
}

/** Pin the root to the top-left corner with nothing else showing; return its size, whether it's nested, and any overflow. */
export function isolate(transparent) {
  const root = document.querySelector('[data-figure]');
  const nested = root.parentElement !== document.body;

  // Hide the rest of the page, keeping any wrapper around the root, and move the root to the corner
  const style = document.createElement('style');
  style.textContent = `
    @page { margin: 0; }
    html, body { margin: 0 !important; padding: 0 !important; min-width: 0 !important; min-height: 0 !important; overflow: hidden !important; }
    body > *:not([data-figure]):not(:has([data-figure])) { display: none !important; }
    [data-figure] { position: absolute !important; left: 0 !important; top: 0 !important; margin: 0 !important; transform: none !important; }
    * { print-color-adjust: exact !important; -webkit-print-color-adjust: exact !important; }
    ${transparent ? 'html, body, [data-figure] { background: transparent !important; }' : ''}
  `;
  document.head.appendChild(style);
  const box = root.getBoundingClientRect();

  // Measure how far drawn content reaches, skipping definitions that never render on their own
  const definitions = 'defs, marker, clipPath, mask, pattern, symbol, linearGradient, radialGradient, filter, title, desc, style, script';
  const reach = { left: 0, top: 0, right: box.width, bottom: box.height };
  for (const element of root.querySelectorAll('*')) {
    if (element.closest(definitions)) continue;
    const rect = element.getBoundingClientRect();
    if (!rect.width && !rect.height) continue;
    reach.left = Math.min(reach.left, rect.left - box.left);
    reach.top = Math.min(reach.top, rect.top - box.top);
    reach.right = Math.max(reach.right, rect.right - box.left);
    reach.bottom = Math.max(reach.bottom, rect.bottom - box.top);
  }

  // Keep each side where content passes the root's edge by more than a pixel
  const overflow = Object.fromEntries(
    Object.entries({
      left: Math.round(-reach.left),
      top: Math.round(-reach.top),
      right: Math.round(reach.right - box.width),
      bottom: Math.round(reach.bottom - box.height),
    }).filter(([, pixels]) => pixels > 1)
  );

  return { width: box.width, height: box.height, nested, overflow };
}

/** Count the root's top-level drawn elements and how many are <svg>; SVG export needs exactly one of each. */
export function svgShape() {
  const root = document.querySelector('[data-figure]');
  const drawn = [...root.children].filter((element) => !['STYLE', 'SCRIPT'].includes(element.tagName));
  return { elements: drawn.length, svgs: drawn.filter((element) => element.tagName.toLowerCase() === 'svg').length };
}

/** Serialize the root's single <svg> with computed styles inlined; call svgShape first to check there is one. */
export function serializeSvg() {
  const root = document.querySelector('[data-figure]');
  const svg = [...root.children].find((element) => element.tagName.toLowerCase() === 'svg');

  // Inherited properties are written only where they differ from the parent element
  const inherited = [
    'fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-dasharray',
    'stroke-dashoffset', 'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'font-family', 'font-size',
    'font-weight', 'font-style', 'letter-spacing', 'text-anchor', 'dominant-baseline', 'visibility',
    'marker-start', 'marker-mid', 'marker-end', 'paint-order',
  ];

  // Other properties are written only where they differ from their initial value
  const initial = {
    opacity: '1', 'stop-color': 'rgb(0, 0, 0)', 'stop-opacity': '1', 'clip-path': 'none', mask: 'none',
    filter: 'none', 'mix-blend-mode': 'normal', 'alignment-baseline': 'auto', 'text-decoration-line': 'none',
  };

  /** List the declarations an element needs to look the same outside the page. */
  const declarationsFor = (element, isRoot) => {
    const computed = getComputedStyle(element);
    const parent = isRoot ? null : getComputedStyle(element.parentElement);
    const declarations = [];

    for (const property of inherited) {
      const value = computed.getPropertyValue(property);
      if (value && (!parent || parent.getPropertyValue(property) !== value)) declarations.push(`${property}:${value}`);
    }
    for (const [property, initialValue] of Object.entries(initial)) {
      const value = computed.getPropertyValue(property);
      if (value && value !== initialValue) declarations.push(`${property}:${value}`);
    }
    if (computed.display === 'none') declarations.push('display:none');
    return declarations;
  };

  // Copy the SVG and replace classes with the computed styles they produced
  const clone = svg.cloneNode(true);
  const originals = [svg, ...svg.querySelectorAll('*')];
  const copies = [clone, ...clone.querySelectorAll('*')];
  originals.forEach((original, index) => {
    const declarations = declarationsFor(original, index === 0);
    copies[index].removeAttribute('class');
    if (declarations.length) copies[index].setAttribute('style', declarations.join(';'));
    else copies[index].removeAttribute('style');
  });

  // Give the file its rendered size, namespace and background
  const box = svg.getBoundingClientRect();
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(Math.round(box.width * 100) / 100));
  clone.setAttribute('height', String(Math.round(box.height * 100) / 100));
  const background = getComputedStyle(root).backgroundColor;
  if (background && background !== 'rgba(0, 0, 0, 0)') {
    const style = clone.getAttribute('style');
    clone.setAttribute('style', style ? `${style};background:${background}` : `background:${background}`);
  }

  return '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(clone);
}

/** Rebuild the figure page as one self-contained HTML file; return it with anything that couldn't be inlined. */
export async function standaloneHtml(url) {
  const base = new URL(url);
  const doc = new DOMParser().parseFromString(await (await fetch(url)).text(), 'text/html');
  const failed = [];

  /** Fetch a resource relative to the page. */
  const fetchFrom = (href) => fetch(new URL(href, base));

  /** Fetch a resource and encode it as a data URL. */
  const dataUrl = async (href) => {
    const blob = await (await fetchFrom(href)).blob();
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.readAsDataURL(blob);
    });
  };

  /** Run one inlining step, recording the resource if it fails. */
  const inline = async (href, work) => {
    try {
      await work();
    } catch {
      failed.push(href);
    }
  };

  // Replace linked stylesheets with their contents
  for (const link of doc.querySelectorAll('link[rel~="stylesheet"][href]')) {
    const href = link.getAttribute('href');
    await inline(href, async () => {
      const style = doc.createElement('style');
      style.textContent = await (await fetchFrom(href)).text();
      link.replaceWith(style);
    });
  }

  // Replace external scripts with their contents
  for (const script of doc.querySelectorAll('script[src]')) {
    const src = script.getAttribute('src');
    await inline(src, async () => {
      script.textContent = await (await fetchFrom(src)).text();
      script.removeAttribute('src');
    });
  }

  // Embed HTML and SVG images as data URLs
  for (const image of doc.querySelectorAll('img[src]')) {
    const src = image.getAttribute('src');
    if (src.startsWith('data:')) continue;
    await inline(src, async () => image.setAttribute('src', await dataUrl(src)));
  }
  for (const image of doc.querySelectorAll('image')) {
    const href = image.getAttribute('href') ?? image.getAttribute('xlink:href');
    if (!href || href.startsWith('data:') || href.startsWith('#')) continue;
    await inline(href, async () => image.setAttribute('href', await dataUrl(href)));
  }

  return { html: '<!doctype html>\n' + doc.documentElement.outerHTML, failed };
}
