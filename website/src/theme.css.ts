import { createTheme } from "@vanilla-extract/css"
import { appThemeContract } from "src/style/app-theme-contract.css"
import { color, fontFamily } from "src/style/design-tokens"

/** Default DAILP theme */
export const themeClass = createTheme(appThemeContract, {
  colors: {
    primary: color.actionPrimary.base,
    primaryDark: color.actionPrimary.hover,
    primaryContrast: color.background.surface,
    primaryText: color.text.inverse,
    secondary: color.accent.base,
    secondaryDark: color.accent.dark,
    secondaryContrast: color.accent.contrast,
    secondaryText: color.text.primary,
    body: color.background.surface,
    bodyDark: color.background.surfaceDark,
    text: color.text.primary,
    link: color.link,
    focus: color.focus,
    headings: color.text.heading,
    borders: color.border.default,
  },
  fonts: {
    header: fontFamily.ui,
    body: fontFamily.body,
    cherokee: fontFamily.cherokee,
    smallCaps: fontFamily.smallCaps,
  },
})