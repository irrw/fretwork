// Tokens from DESIGN.md (repo root), for UI rebuilt to that spec. DESIGN.md is
// the source of truth; design.test.js fails if a color here drifts from it.
// The older THEMES palette in src/fretwork.jsx still drives everything not yet
// rebuilt; migrate a surface to these tokens when it's redesigned.

export const DESIGN_COLORS = {
  light: {
    page: "#F6F1E7",
    surface: "#FFFFFF",
    ink: "#1C1714",
    "ink-muted": "#5F5447",
    rule: "#D9CFBF",
    // Music data only (DESIGN.md): playback position, in-scale rings.
    brass: "#8F6418",
    teal: "#1F7F77",
    accent: "#1C1714",
    "on-accent": "#FFFFFF",
    scrim: "#1C171473",
  },
  dark: {
    page: "#14100D",
    surface: "#24201C",
    ink: "#F1EBE1",
    "ink-muted": "#B3A795",
    // Tier 3 secondary text in dark mode: AAA on surface.
    "ink-muted-overlay": "#C2B8A8",
    rule: "#3A3029",
    brass: "#D3A045",
    teal: "#46AFA5",
    accent: "#F1EBE1",
    "on-accent": "#14100D",
    scrim: "#00000099",
  },
};

// Tier 3 colors for a theme name ("light" | "dark"), with the secondary-text
// color already resolved per DESIGN.md (ink-muted-overlay in dark mode).
export function overlayColors(theme) {
  const t = DESIGN_COLORS[theme] ?? DESIGN_COLORS.dark;
  // scheme: lets native controls (checkboxes) match the theme.
  return { ...t, secondary: t["ink-muted-overlay"] ?? t["ink-muted"], scheme: t === DESIGN_COLORS.light ? "light" : "dark" };
}

export const FONT_DISPLAY = "'Newsreader', Georgia, serif";
export const FONT_SANS = "'IBM Plex Sans', sans-serif";

export const TYPE = {
  title: { fontFamily: FONT_DISPLAY, fontSize: 22, fontWeight: 500, lineHeight: 1.2 },
  body: { fontFamily: FONT_SANS, fontSize: 16, fontWeight: 400, lineHeight: 1.55 },
  label: { fontFamily: FONT_SANS, fontSize: 14, fontWeight: 500, lineHeight: 1.2 },
  caption: { fontFamily: FONT_SANS, fontSize: 12, fontWeight: 400, lineHeight: 1.4 },
};

export const RADIUS = { sm: 6, md: 10, lg: 14, full: 9999 };
export const SPACE = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, "2xl": 32, tap: 44 };

export const MOTION = {
  feedback: "120ms ease-out",
  reveal: "180ms ease-out",
  sheet: "200ms cubic-bezier(0.2, 0, 0, 1)",
  dialog: "280ms cubic-bezier(0.2, 0, 0, 1)",
};

// Tier 3 buttons, from DESIGN.md components. `oc` is overlayColors(theme).
// One primary per surface; anything else is a text button.
export function primaryButton(oc) {
  return {
    ...TYPE.label,
    height: 44,
    padding: `0 ${SPACE.lg}px`,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: SPACE.sm,
    border: "none",
    borderRadius: RADIUS.md,
    background: oc.accent,
    color: oc["on-accent"],
    whiteSpace: "nowrap",
    cursor: "pointer",
  };
}

export function textButton(oc) {
  return {
    ...TYPE.label,
    height: SPACE.tap,
    padding: `0 ${SPACE.md}px`,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    border: "none",
    background: "transparent",
    color: oc.ink,
    textDecoration: "underline",
    textUnderlineOffset: 3,
    cursor: "pointer",
  };
}

// Coach marks and hints: a quiet card set off by the surface color and a rule
// hairline. No shadow or glow (DESIGN.md, Elevation & Depth).
export function coachCard(oc) {
  return {
    background: oc.surface,
    color: oc.ink,
    border: `1px solid ${oc.rule}`,
    borderRadius: RADIUS.lg,
    fontFamily: FONT_SANS,
    colorScheme: oc.scheme,
  };
}

// Sheet section label: sentence case, Plex label weight, secondary color
// (DESIGN.md bans ALL-CAPS tracked labels).
export function sectionLabel(oc) {
  return { ...TYPE.label, color: oc.secondary, margin: `0 0 ${SPACE.sm}px` };
}

// Selectable chip in a tier 3 sheet: 44px, full round, outlined; selected is
// an ink fill (DESIGN.md: selected option = ink fill, no brass).
export function choiceChip(oc, selected) {
  return {
    ...TYPE.label,
    height: SPACE.tap,
    padding: `0 ${SPACE.lg}px`,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: SPACE.xs,
    borderRadius: RADIUS.full,
    border: `1px solid ${selected ? oc.accent : oc.rule}`,
    background: selected ? oc.accent : "transparent",
    color: selected ? oc["on-accent"] : oc.ink,
    whiteSpace: "nowrap",
    cursor: "pointer",
  };
}
