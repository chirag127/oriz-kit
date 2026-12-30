import { Window } from 'happy-dom';
import { vi } from 'vitest';

/** Fresh page identity; inert script transport lets each test deliver load/error explicitly. */
export function installDocument() {
  const page = new Window({ url: 'https://ads.example.invalid', settings: { disableJavaScriptFileLoading: true, enableJavaScriptEvaluation: false } });
  const createElement = page.document.createElement.bind(page.document);
  const createElementSpy = vi.spyOn(page.document, 'createElement').mockImplementation((...args: Parameters<typeof createElement>) => {
    const element = createElement(...args);
    if (args[0].toLowerCase() === 'script') element.setAttribute('type', 'application/x-offline-test');
    return element;
  });
  for (const key of ['window', 'document', 'navigator', 'localStorage', 'Event', 'CustomEvent', 'HTMLElement', 'HTMLIFrameElement', 'Node'] as const) {
    vi.stubGlobal(key, key === 'window' ? page : page[key]);
  }
  return async () => {
    try {
      await page.happyDOM.close();
    } finally {
      createElementSpy.mockRestore();
      vi.unstubAllGlobals();
    }
  };
}
