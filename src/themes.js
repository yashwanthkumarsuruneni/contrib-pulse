export const THEMES = {
  dark: {
    bgFrom: '#0b1020', bgTo: '#121a33', glow: '#3b82f6', border: '#ffffff', borderOpacity: 0.08,
    text: '#e6edf3', muted: '#8b949e', tile: '#ffffff', tileOpacity: 0.04, track: '#ffffff', trackOpacity: 0.06,
  },
  light: {
    bgFrom: '#ffffff', bgTo: '#f3f6fb', glow: '#3b82f6', border: '#0d1117', borderOpacity: 0.1,
    text: '#1f2328', muted: '#656d76', tile: '#0d1117', tileOpacity: 0.035, track: '#0d1117', trackOpacity: 0.06,
    // Darker badge text so pastel badges stay readable on white.
    badgeText: { graduated: '#0f766e', incubating: '#b45309', sandbox: '#4f46e5', community: '#475569' },
  },
  // Slate grey in the spirit of GitHub's "dark dimmed". Muted text is lifted from
  // #768390 (3.4:1, fails AA) to #8b98a5 (4.5:1+) so small labels stay readable.
  dim: {
    bgFrom: '#22272e', bgTo: '#2a313b', glow: '#539bf5', glowOpacity: 0.18, border: '#adbac7', borderOpacity: 0.14,
    text: '#adbac7', muted: '#8b98a5', tile: '#adbac7', tileOpacity: 0.06, track: '#adbac7', trackOpacity: 0.1,
    badgeText: { sandbox: '#9ba3f9' },
  },
  // No background: blends into whatever page it sits on. Text flips with the
  // viewer's prefers-color-scheme; everything else uses mid-tones that read on
  // both white and near-black.
  transparent: {
    transparent: true, glow: '#3b82f6', border: '#808a96', borderOpacity: 0.35,
    text: '#1f2328', muted: '#59636e', textDark: '#e6edf3', mutedDark: '#9198a1',
    tile: '#808a96', tileOpacity: 0.12, track: '#808a96', trackOpacity: 0.22,
    // Badge text also flips with the colour scheme (dark-on-light, light-on-dark).
    badgeText: { graduated: '#0f766e', incubating: '#b45309', sandbox: '#4f46e5', community: '#475569' },
    badgeTextDark: { graduated: '#2dd4bf', incubating: '#fbbf24', sandbox: '#818cf8', community: '#94a3b8' },
  },
  // Pure black and white, solid badges: every text pair is WCAG AAA (7:1+).
  'high-contrast': {
    bgFrom: '#000000', bgTo: '#000000', glow: '#ffffff', glowOpacity: 0, border: '#ffffff', borderOpacity: 0.75,
    text: '#ffffff', muted: '#e6edf3', tile: '#ffffff', tileOpacity: 0.1, track: '#ffffff', trackOpacity: 0.28,
    solidBadges: true,
  },
};

// Contribution kinds share colours across tiles, bars and legend.
export const KIND_COLORS = { prs: '#a371f7', reviews: '#3fb950', issues: '#f0883e', commits: '#58a6ff' };

export const MATURITY = {
  graduated: { label: 'Graduated', color: '#2dd4bf' },
  incubating: { label: 'Incubating', color: '#fbbf24' },
  sandbox: { label: 'Sandbox', color: '#818cf8' },
  community: { label: 'Community', color: '#94a3b8' },
};

const HEX_RE = /^[0-9a-f]{3}([0-9a-f]{3})?$/i;

export function resolveTheme(params) {
  const theme = { ...(THEMES[params.get('theme')] ?? THEMES.light) }; // light by default: GitHub's default theme
  const accent = params.get('accent');
  if (accent && HEX_RE.test(accent)) theme.glow = `#${accent}`;
  theme.hideBorder = params.get('hide_border') === 'true';
  return theme;
}
