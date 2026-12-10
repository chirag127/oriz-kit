// Lazy loader for the Cloudflare Turnstile script (explicit rendering). Nothing loads until it is called.

export const TURNSTILE_SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const SCRIPT_ID = 'oriz-auth-turnstile';

export interface TurnstileRenderOptions {
  sitekey: string;
  callback?: (token: string) => void;
  'expired-callback'?: () => void;
  'error-callback'?: () => void;
  theme?: 'auto' | 'light' | 'dark';
  size?: 'normal' | 'flexible' | 'compact';
  action?: string;
}

export interface TurnstileApi {
  render(container: HTMLElement, options: TurnstileRenderOptions): string | undefined;
  reset(widgetId?: string): void;
  remove(widgetId: string): void;
}

let loading: Promise<TurnstileApi> | null = null;

function currentApi(): TurnstileApi | undefined {
  return (window as Window & { turnstile?: TurnstileApi }).turnstile;
}

export function loadTurnstile(): Promise<TurnstileApi> {
  const ready = currentApi();
  if (ready) return Promise.resolve(ready);
  if (loading) return loading;
  const attempt = new Promise<TurnstileApi>((resolve, reject) => {
    let script = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement('script');
      script.id = SCRIPT_ID;
      script.src = TURNSTILE_SCRIPT_URL;
      script.async = true;
      document.head.appendChild(script);
    }
    script.addEventListener('load', () => {
      const api = currentApi();
      if (api) resolve(api);
      else reject(new Error('Turnstile did not load'));
    });
    script.addEventListener('error', () => reject(new Error('Turnstile did not load')));
  });
  loading = attempt;
  attempt.catch(() => {
    loading = null;
    document.getElementById(SCRIPT_ID)?.remove();
  });
  return attempt;
}
