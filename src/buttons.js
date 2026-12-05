// Shared button styles. Fretwork styles inline, from the theme tokens in
// THEMES (src/fretwork.jsx); these helpers take that theme object.

// Primary button: the punchy, solid-fill call to action. Same pill shape as
// the outline pills (pillStyle), filled with the brass root color and set in
// rootText, the pairing already used for the root note and the selected fret.
// Use sparingly: one primary action per view, or one row of equals.
export function primaryButtonStyle(colors) {
  return {
    padding: "8px 14px",
    borderRadius: 20,
    border: `1px solid ${colors.root}`,
    background: colors.root,
    color: colors.rootText,
    fontSize: 13,
    fontWeight: 600,
    fontFamily: "'IBM Plex Sans', sans-serif",
    whiteSpace: "nowrap",
    cursor: "pointer",
  };
}
