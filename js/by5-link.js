// Builds links from this free tool to by5.app. Pure: no DOM, no network, no cookies.
// The only extra data in a link is UTM tags that say which tool and which spot the click
// came from (for example utm_source=receipt-box, utm_content=result). Nothing about the
// visitor, their files or their results ever goes into a link.
// The same file is used in every free BY5 tool.

export const BY5_ORIGIN = 'https://by5.app';
export const BY5_MEDIUM = 'free-app';
export const BY5_CAMPAIGN = 'free-tools';

const SAFE_PATH = /^\/[a-z0-9\-/]*$/;

/**
 * by5Link('/register', { plan: 'free', utm_source: 'receipt-box' })
 *   -> 'https://by5.app/register?plan=free&utm_source=receipt-box'
 * Params keep their order. Empty, null or undefined values are left out. Always by5.app.
 */
export function by5Link(path = '/', params = {}) {
  const p = String(path ?? '/').trim() || '/';
  if (!SAFE_PATH.test(p) || p.includes('//')) throw new Error(`by5Link: bad path ${p}`);
  const query = Object.entries(params ?? {})
    .filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v).trim())}`)
    .join('&');
  return `${BY5_ORIGIN}${p}${query ? `?${query}` : ''}`;
}

/** The four UTM tags every free tool link carries. source = repo name, content = placement. */
export function by5Utm(source, content) {
  return { utm_source: source, utm_medium: BY5_MEDIUM, utm_campaign: BY5_CAMPAIGN, utm_content: content };
}

/** Free business sign-up: https://by5.app/register?plan=free&utm_...[&trade=...] */
export function by5SignupLink(source, content, trade) {
  return by5Link('/register', { plan: 'free', ...by5Utm(source, content), trade });
}

/** Find a local pro (for homeowners and renters): https://by5.app/find-a-pro?utm_... */
export function by5FindProLink(source, content) {
  return by5Link('/find-a-pro', by5Utm(source, content));
}

/** BY5 home page: https://by5.app/?utm_... */
export function by5HomeLink(source, content) {
  return by5Link('/', by5Utm(source, content));
}
