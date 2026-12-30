import { createTheme } from "@vanilla-extract/css"
import { appThemeContract } from "src/style/app-theme-contract.css"
import { color, cwkwColor, fontFamily } from "src/style/design-tokens"

/** CWKW collection theme */
export const themeClass = createTheme(appThemeContract, {
  colors: {
    primary: color.actionPrimary.base,
    primaryDark: cwkwColor.primaryDark,
    primaryContrast: color.background.surface,
    primaryText: color.text.inverse,
    secondary: cwkwColor.accent.base,
    secondaryDark: cwkwColor.accent.dark,
    secondaryContrast: cwkwColor.accent.contrast,
    secondaryText: color.text.inverse,
    body: color.background.surface,
    bodyDark: cwkwColor.surfaceDark,
    text: color.text.primary,
    link: color.link,
    headings: cwkwColor.heading,
    focus: cwkwColor.focus,
    borders: color.border.default,
  },
  fonts: {
    header: fontFamily.ui,
    body: fontFamily.body,
    cherokee: fontFamily.cherokee,
    smallCaps: fontFamily.smallCaps,
  },
})