import Typography from "typography"
import { colors, fonts } from "./app-theme-contract.css"
import { palette } from "./palette"

export { fonts, colors }

export const rootFontSize = palette.fontSizes.px19

export const typography = new Typography({
  baseFontSize: rootFontSize,
  baseLineHeight: palette.lineHeights.lh1_47,
})

export const rhythm = typography.rhythm

export const tagColors = {
  story: palette.colors.hexC3E0EE,
  suggestion: palette.colors.hexF0D6C1,
  question: palette.colors.hexC3EEDE,
}

export const color = {
  actionPrimary: {
    base: palette.colors.hex405372,
    hover: palette.colors.hex6F85A9,
  },

  // Accent areas (e.g., secondary buttons, highlighted panels, the footer)
  accent: {
    base: palette.colors.hexF7EEED,
    dark: palette.colors.hexF7EEED_dark10,
    contrast: palette.colors.hex9F4C43,
  },

  // Keyboard focus outline
  focus: palette.colors.hex85586F,

  actionDanger: palette.colors.hexB72D3B,
  actionNeutral: palette.colors.hex6C757D,

  // Filled button for irreversible actions (e.g., discarding edits)
  actionDestructive: {
    base: palette.colors.hexD32F2F,
    hover: palette.colors.hexB40000,
  },

  // Outlined button that fills on hover (e.g., "Keep editing")
  actionOutline: {
    text: palette.colors.hex4E4E4E,
    border: palette.colors.hex3B3B3B,
    hoverBg: palette.colors.hex3B3B3B,
  },

  // "New collection" button on the homepage
  actionCreate: palette.colors.hex007BFF,

  // Cancel, submit, and close buttons in dialogs
  dialogAction: {
    border: palette.colors.hex5C3B37,
    submitBg: palette.colors.hex415373,
    closeBg: palette.colors.hex965F5A,
  },

  // Icon shown while recording audio
  recordIndicator: palette.colors.hexEB606E,

  actionMetadataEdit: {
    base: palette.colors.hex497CC7,
    hover: palette.colors.hex3867AD,
  },

  link: palette.colors.hex405372,

  border: {
    default: palette.colors.hexCCCCCC,
    subtle: palette.colors.hexEEEEEE,
    strong: palette.colors.hexADADAD,
  },

  background: {
    surface: palette.colors.hexFFFFFF,
    surfaceDark: palette.colors.hexE0E0E0,
    subtle: palette.colors.hexF9F9F9,
    overlayLight: palette.colors.hexCFCDCD_alpha65,
    overlayDark: palette.colors.hex000000_alpha20,
    overlayModal: palette.colors.hex000000_alpha50,
    overlayModalStrong: palette.colors.hex000000_alpha60,
    transparent: palette.colors.hex000000_alpha0,
    printCallout: palette.colors.hexF0F0F0_alpha82,
  },

  text: {
    primary: palette.colors.hex333333,
    secondary: palette.colors.hex666666,
    muted: palette.colors.hexAAAAAA,
    heading: palette.colors.hex9F4C43,
    inverse: palette.colors.hexFFFFFF,
  },

  status: {
    successText: palette.colors.hex28A745,
    successBg: palette.colors.hexF0FFF4,
    errorText: palette.colors.hexB00020,
    errorBg: palette.colors.hexFFEBEE,

    // Left border accents for status messages
    successAccent: palette.colors.hex2ECC71,
    errorAccent: palette.colors.hexE74C3C,

    // Banners in forms and modals
    successBannerText: palette.colors.hex137333,
    successBannerBg: palette.colors.hexE6FFED,
    errorBannerText: palette.colors.hexA50E0E,
    errorBannerBg: palette.colors.hexFFE6E6,
    errorBannerBorder: palette.colors.hexFF9999,
  },

  tagNewBg: palette.colors.hexDFEFFE,
  tagNewText: palette.colors.hex0771D4,

  badge: {
    publishedBg: palette.colors.hex405372,
    hiddenBorder: palette.colors.hexCCCCCC,
    hiddenText: palette.colors.hex666666,
  },
}

export const fontFamily = {
  ui: palette.fontFamilies.quattrocentoSans,
  body: palette.fontFamilies.charisSilDigohweli,
  cherokee: palette.fontFamilies.digohweliCharisSil,
  smallCaps: palette.fontFamilies.charisSil,
}

export const fontWeight = {
  body: palette.fontWeights.normal,
  label: palette.fontWeights.medium,
  emphasis: palette.fontWeights.semibold,
  strong: palette.fontWeights.bold,
}

export const lineHeight = {
  tight: palette.lineHeights.lh1_2,
  body: palette.lineHeights.lh1_5,
  loose: palette.lineHeights.lh1_6,
}

export const letterSpacing = {
  upperCaseLabel: palette.spacing.px0_5,
  badge: palette.letterSpacing.ls0_5,
}

export const borderStyle = {
  decorative: palette.borderStyle.ridge,
}

export const shadow = {
  dropdown: `${palette.shadowScale["2y8b"]} ${palette.colors.hex000000_alpha10}`,
  modal: `${palette.shadowScale["8y32b"]} ${palette.colors.hex000000_alpha10}`,
  button: `${palette.shadowScale["4y4b"]} ${palette.colors.hex000000_alpha30}`,
  buttonHover: `${palette.shadowScale["4y8b"]} ${palette.colors.hex000000_alpha20}`,
  card: `${palette.shadowScale["8y16b"]} ${palette.colors.hex000000_alpha20}`,
  cardStrong: `${palette.shadowScale["8x8y4b"]} ${palette.colors.hex000000_alpha20}`,
  actionButton: `${palette.shadowScale["3y6b"]} ${palette.colors.hex000000_alpha30}`,
  actionButtonHover: `${palette.shadowScale["6y10b"]} ${palette.colors.hex000000_alpha40}`,
}

export const transition = {
  backdrop: `${palette.transitionDurations.t100} ${palette.transitionEasings.easeInOut}`,
  panel: `${palette.transitionDurations.t150} ${palette.transitionEasings.easeInOut}`,
  hover: `${palette.transitionDurations.t200} ${palette.transitionEasings.ease}`,
  drawer: `${palette.transitionDurations.t250} ${palette.transitionEasings.ease}`,
  dropdownIcon: `${palette.transitionDurations.t300} ${palette.transitionEasings.ease}`,
  scrollIndicatorShow: `${palette.transitionDurations.t500} ${palette.transitionEasings.ease}`,
  scrollIndicatorHide: `${palette.transitionDurations.t800} ${palette.transitionEasings.ease}`,
}

export const zIndexRole = {
  dropdown: palette.zIndices.z10,
  modalOverlay: palette.zIndices.z1000,
}

export const opacityRole = {
  hidden: palette.opacity.none,
  visible: palette.opacity.o1,
  hoverFade: palette.opacity.o0_8,
}

export const transformRole = {
  hoverLift: palette.transform.translateYNeg3px,
  hoverGrowSm: palette.transform.scale1_02,
  hoverGrowMd: palette.transform.scale1_03,
}

export const radii = {
  none: palette.radii.none,
  small: palette.radii.px1,
  medium: palette.radii.px2,
  large: palette.radii.px4,
  round: palette.radii.px15,
}

export const thickness = {
  none: palette.borderWidths.none,
  thin: palette.borderWidths.px1,
  thick: palette.borderWidths.px2,
}

export const space = {
  [0]: 0,
  none: palette.spacing.none,
  xsmall: palette.spacing.px2,
  small: palette.spacing.px4,
  medium: palette.spacing.px8,
  large: palette.spacing.px16,
}

export const hspace = {
  ...space,
  halfEdge: palette.spacing.rem0_5,
  edge: palette.spacing.rem1,
  char: palette.spacing.ch1,
}

export const vspace = {
  ...space,
  eighth: rhythm(1 / 8),
  quarter: rhythm(1 / 4),
  half: rhythm(1 / 2),
  one: rhythm(1),
  [1.5]: rhythm(1.5),
  [1.75]: rhythm(1.75),
  double: rhythm(2),
}

const vsize = {
  [0]: 0,
  quarter: rhythm(1 / 4),
  half: rhythm(1 / 2),
  one: rhythm(1),
  full: palette.width.pct100,
  auto: "auto", // should this be part of the palette?
}

export const hsize = {
  [0]: 0,
  none: palette.width.none,
  full: palette.width.pct100,
  xsmall: palette.width.rem6,
  small: palette.width.rem20,
  medium: palette.width.rem41,
  large: palette.width.rem50,
  auto: "auto",
  edge: hspace.edge,
}

export const mediaQueries = {
  any: undefined,
  medium: `screen and (min-width: ${palette.width.em52})`,
  large: `screen and (min-width: ${palette.width.em64})`,
  print: "print",
}

export const selectors = {
  currentPage: "&[aria-current='page']",
}

export const buttonSize = {
  small: palette.width.rem4_5,
}

export const fontSize = {
  title: palette.fontSizes.px24,
  titleLarge: palette.fontSizes.px28,
  label: palette.fontSizes.px16,
  body: palette.fontSizes.px14,
  caption: palette.fontSizes.px12,
  icon: palette.fontSizes.px20,

  tiny: palette.fontSizes.rem0_8,
  small: palette.fontSizes.rem0_9,

  siteTitle: palette.fontSizes.rem2_5,
  dialogTitle: palette.fontSizes.px36,
  controlLabel: palette.fontSizes.rem0_85,
  controlText: palette.fontSizes.rem0_75,

  // Font sizes relative to the parent element's font size
  relativeSmall: palette.fontSizes.em0_85,
  relativeBase: palette.fontSizes.em1,
}

export const printFontSize = {
  body: palette.fontSizes.pt10,
  syllabary: palette.fontSizes.pt12,
  annotation: palette.fontSizes.pt10_67,
  infoTitle: palette.fontSizes.px19,
  infoSubtitle: palette.fontSizes.px8,
  sectionHeading: palette.fontSizes.rem1_158,
  breadcrumb: palette.fontSizes.rem1_105,
  glossaryHeading: palette.fontSizes.rem1_05,
}

export const layers = {
  top: palette.zIndices.z999,
  third: palette.zIndices.z3,
  second: palette.zIndices.z2,
  base: palette.zIndices.z1,
}

// CWKW collection colors
export const cwkwColor = {
  primaryDark: palette.colors.hex333333,
  accent: {
    base: palette.colors.hex5C3A37,
    dark: palette.colors.hex9D2832_dark20,
    contrast: palette.colors.hex9D2832_light60,
  },
  surfaceDark: palette.colors.hexFBF6EC_dark10,
  heading: palette.colors.hexAD7D77,
  focus: palette.colors.hexE6B469,
}
