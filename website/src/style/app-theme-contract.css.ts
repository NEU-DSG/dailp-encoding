import { createThemeContract } from "@vanilla-extract/css"

/**
 * App-level theme contract.
 *
 * Declares the values a collection is allowed to restyle. Each collection theme
 * (src/theme.css.ts for DAILP, src/pages/cwkw/theme.css.ts for CWKW) fills in every
 * key with semantic tokens from src/style/design-tokens.ts. Components read these
 * values through the colors and fonts exports, which design-tokens.ts re-exports.
 *
 * Anything that should look the same in every collection belongs in
 * design-tokens.ts instead of here.
 */

export const appThemeContract = createThemeContract({
  colors: {
    /** Main brand color (e.g., primary buttons, nav bar) */
    primary: null,
    /** Background used on top of primary areas that need a lighter contrast */
    primaryContrast: null,
    /** Hover and active state for primary */
    primaryDark: null,
    /** Text and icons placed on a primary background */
    primaryText: null,

    /** Accent color (e.g., secondary buttons, highlighted panels, footer) */
    secondary: null,
    /** Color that contrasts with secondary, used for accent text and icons */
    secondaryContrast: null,
    /** Hover and active state for secondary */
    secondaryDark: null,
    /** Text placed on a secondary background */
    secondaryText: null,

    /** Page background */
    body: null,
    /** Darker page background for hover states and inset areas */
    bodyDark: null,
    /** Default body text */
    text: null,
    /** Inline link text */
    link: null,
    /** Heading text */
    headings: null,
    /** Default border and divider color */
    borders: null,
    /** Focus outline for keyboard navigation */
    focus: null,
  },
  fonts: {
    /** Heading, navigation, and button text */
    header: null,
    /** Default font for page text */
    body: null,
    /** Cherokee syllabary text */
    cherokee: null,
    /** Grammatical tags in morpheme glosses */
    smallCaps: null,
  },
})

export const colors = appThemeContract.colors

export const fonts = appThemeContract.fonts