// Share links for the referral loop. Pure: no DOM, no network.
// Adds utm_source=share&utm_medium=<app>&utm_campaign=referral to the app's public address,
// so BY5 can count visits that came from a shared link. Nothing about the sharer is added.
// Same file in every tool.

/** https://.../<app>/ -> https://.../<app>/?utm_source=share&utm_medium=<app>&utm_campaign=referral */
export function referralUrl(baseUrl, app) {
  let u;
  try { u = new URL(String(baseUrl)); } catch { return String(baseUrl || ''); }
  u.search = '';
  u.hash = '';
  u.searchParams.set('utm_source', 'share');
  u.searchParams.set('utm_medium', String(app || '').replace(/[^a-z0-9-]/gi, '') || 'app');
  u.searchParams.set('utm_campaign', 'referral');
  return u.toString();
}

/** True when a link already carries the referral tags. */
export function isReferralUrl(url) {
  try {
    const p = new URL(String(url)).searchParams;
    return p.get('utm_source') === 'share' && p.get('utm_campaign') === 'referral';
  } catch {
    return false;
  }
}
