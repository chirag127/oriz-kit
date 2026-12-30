// Shared render helpers for the shell part tests. The Astro parts render through the Astro container API with the
// React renderer; the React parts render with react-dom/server. `shape` reduces HTML to tags, kept attributes,
// sorted classes and text, so an Astro part and its React twin can be compared.
import reactRenderer from '@astrojs/react/server.js';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { Window } from 'happy-dom';

let container: AstroContainer | undefined;

async function getContainer(): Promise<AstroContainer> {
  if (!container) {
    container = await AstroContainer.create();
    container.addServerRenderer({ name: '@astrojs/react', renderer: reactRenderer });
    container.addClientRenderer({ name: '@astrojs/react', entrypoint: '@astrojs/react/client.js' });
  }
  return container;
}

// biome-ignore lint/suspicious/noExplicitAny: Astro component factories have loose types in tests.
export async function astro(component: any, props: Record<string, unknown>, path = '/tools/text/'): Promise<string> {
  const c = await getContainer();
  return c.renderToString(component, { props, request: new Request(`https://oriz.in${path}`) });
}

export function doc(html: string): Document {
  const window = new Window({ url: 'https://oriz.in/' });
  window.document.body.innerHTML = html;
  return window.document as unknown as Document;
}

/** A full page (doctype, head, body) as a document of its body content. */
export const bodyDoc = (html: string): Document =>
  doc(html.replace(/^[\s\S]*?<body/, '<div').replace(/<\/body>[\s\S]*$/, '</div>'));

const KEEP = /^(class|href|id|role|type|open|for|rel|target|aria-.+|data-oriz-.+|data-theme-choice|data-toc)$/;
const SKIP = new Set(['ASTRO-ISLAND', 'SCRIPT', 'STYLE', 'TEMPLATE', 'LINK']);

/** Tag, kept attributes (classes sorted), own text and children, as one string. */
export function shape(el: Element): string {
  if (SKIP.has(el.tagName)) return '';
  const attrs = [...el.attributes]
    .filter((a) => KEEP.test(a.name))
    .map((a) =>
      a.name === 'class' ? `class=${a.value.split(/\s+/).filter(Boolean).sort().join(' ')}` : `${a.name}=${a.value}`,
    )
    .sort();
  const text = [...el.childNodes]
    .filter((n) => n.nodeType === 3)
    .map((n) => n.textContent ?? '')
    .join('')
    .replace(/\s+/g, '');
  const kids = [...el.children].map(shape).filter(Boolean);
  return `<${el.tagName.toLowerCase()} ${attrs.join(' ')}>${text}${kids.join('')}</>`;
}

export const firstShape = (html: string, selector: string): string => {
  const el = doc(html).querySelector(selector);
  if (!el) throw new Error(`no ${selector} in output`);
  return shape(el);
};

export const classes = (el: Element | null): string[] => (el?.getAttribute('class') ?? '').split(/\s+/).filter(Boolean);

export const hrefs = (root: ParentNode | null | undefined, selector = 'a'): (string | null)[] =>
  [...(root?.querySelectorAll(selector) ?? [])].map((a) => a.getAttribute('href'));
