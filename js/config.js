// Settings for this tool's extras, all in one place. Same shape in every free BY5 tool.
// - analytics: anonymous usage stats sent to PostHog (see js/track.js). The key below is PostHog's
//   public client-side project key, which is meant to sit in front-end code. Set key to '' to turn
//   stats off everywhere, or change host/key to send them to another PostHog project.
// - ads: an empty, hidden sponsor slot below results. Set enabled: true only once an ad or sponsor
//   card is ready to drop into <aside id="sponsor-slot"> (and update privacy.html and the Play
//   Data safety form first). No ad network code is loaded today.
// - onboarding: the three steps on the "How it works" panel.

export const CONFIG = {
  app: 'hot-take-check',
  // BY5 free tries server (by5-tools-api/free-tries). '' = off: people need their own key.
  freeTriesUrl: 'https://by5-free-tries.eli-4c5.workers.dev',
  appName: "Hot Take Check",
  version: '1.1.0',
  url: 'https://hot-take-check.eli-4c5.workers.dev/',
  analytics: {
    host: 'https://us.i.posthog.com',
    key: 'phc_vw5Kr6upsKuYpKASdLhazjaT5trsWjWCBMFCuCWiPPxC',
  },
  ads: { enabled: false },
  onboarding: {
    steps: [
      "Type a basketball hot take and pick the time frame.",
      "Tap Check it. You get 5 free AI tries a day.",
      "Get a verdict, a heat score and stats for and against, then share the card.",
    ],
    keyNote: "Optional: add one for more than 5 checks a day. It is free with a Google account.",
    buttonClass: 'btn',
  },
};
