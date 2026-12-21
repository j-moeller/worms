/* Building the page in code: an element with its attributes and children, never from a string of HTML. A string
 * child is always text (a text node), so nothing in it can become markup, whatever it holds; the game has no HTML
 * parser to feed, and the page forbids one: index.html turns on Trusted Types with no policy, so the browser
 * refuses innerHTML and the like outright (and lint bans them in the source, eslint.config.js). */

export const SVGNS = 'http://www.w3.org/2000/svg';

/** an attribute's value: true sets it empty (a flag), false, null and undefined leave it out */
export type Attr = string | number | boolean | null | undefined;
export type Attrs = Readonly<Record<string, Attr>>;
/** what an element holds: nodes, text (strings and numbers), lists of these; false, null and undefined are nothing */
export type Kid = Node | string | number | false | null | undefined | readonly Kid[];

/** puts attributes on el (see Attr); event handlers are not attributes here: set them on the element */
export function attrs<E extends Element>(el: E, at?: Attrs | null): E {
  if (at) {
    for (const k in at) {
      const v = at[k];
      if (/^on/i.test(k)) throw new Error(`no handler attributes (${k}): set the element's ${k.toLowerCase()} instead`);
      if (v === false || v === null || v === undefined) continue;
      el.setAttribute(k, v === true ? '' : String(v));
    }
  }
  return el;
}
/** appends the kids to el, text as text */
export function append(el: ParentNode, kids: readonly Kid[]): void {
  for (const k of kids) {
    if (k === false || k === null || k === undefined) continue;
    if (Array.isArray(k)) append(el, k as readonly Kid[]);
    else el.append(typeof k === 'object' ? (k as Node) : String(k));
  }
}

/** an HTML element: h('button', { class: 'btn', 'aria-label': 'Back' }, icon('back'), 'Back') */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, at?: Attrs | null, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const el = attrs(document.createElement(tag), at);
  append(el, kids);
  return el;
}
/** an SVG element, the same way */
export function svgEl<K extends keyof SVGElementTagNameMap>(tag: K, at?: Attrs | null, ...kids: Kid[]): SVGElementTagNameMap[K] {
  const el = attrs(document.createElementNS(SVGNS, tag), at);
  append(el, kids);
  return el;
}
/** several nodes to put in at once (a fragment) */
export function frag(...kids: Kid[]): DocumentFragment {
  const f = document.createDocumentFragment();
  append(f, kids);
  return f;
}
/** el's children become kids */
export function fill(el: ParentNode, ...kids: Kid[]): void {
  el.replaceChildren();
  append(el, kids);
}
