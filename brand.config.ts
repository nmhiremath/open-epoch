/**
 * Public brand layer for Open Epoch.
 *
 * Package names, directories, and the repo stay `open-epoch`.
 * The name people see is "Open Epoch".
 *
 * Colors live in `tokens.json`. This file only points at the paper
 * color used for browser chrome (`themeColor`) so a tab tint and the
 * page surface cannot drift. The foundation check compares them.
 */
export const brand = {
  codename: "open-epoch",
  name: "Open Epoch",
  tagline: "Feel how long history actually is.",
  description:
    "A login-free atlas of deep time. Open Epoch draws proportional timelines from one shared scene contract, with uncertainty and more than one viewpoint kept visible.",
  metadata: {
    title: "Open Epoch",
    titleTemplate: "%s · Open Epoch",
    description:
      "A login-free atlas of deep time. See how empty the past is, how wide the uncertainty is, and how many sources disagree.",
    applicationName: "Open Epoch",
    locale: "en",
    themeColor: "#F3EEE4",
    keywords: ["deep time", "timeline", "history", "geology", "cosmology"],
  },
  social: {
    ogType: "website",
    twitterCard: "summary_large_image",
    ogImageAlt: "Open Epoch — a horizontal atlas of deep time on warm paper.",
  },
  links: {
    repository: "https://github.com/nmhiremath/open-epoch",
  },
  tokens: "tokens.json",
  mark: {
    logo: "brand/logo.svg",
    favicon: "brand/favicon.svg",
  },
} as const;

export default brand;
