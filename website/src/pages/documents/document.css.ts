import { globalStyle, style } from "@vanilla-extract/css"
import { flowRight } from "lodash-es"
import { important, position } from "polished"
import { button } from "src/components/button.css"
import { rightButton } from "src/components/carousel.css"
import {
  annotationSection,
  documentBlock,
  inlineBlock,
  wordGroup,
  wordGroupInline,
} from "src/segment.css"
import {
  colors,
  fonts,
  hspace,
  layers,
  mediaQueries,
  radii,
  thickness,
  vspace,
} from "src/style/constants"
import { paddingX, paddingY } from "src/style/utils"
import { largeDialog, std } from "src/style/utils.css"

export const docTitle = std.fullWidth

export const annotationContents = style({
  width: "100%",
  flex: 2,
})

export const topMargin = style({
  marginTop: vspace.half,
})

export const alignRight = style({
  marginBottom: vspace.half,
  display: "flex",
  justifyContent: "right",
})

export const bottomPadded = style({
  marginBottom: vspace.half,
  display: "flex",
  flexFlow: "row wrap",
  alignItems: "center",
  justifyContent: "space-between",
  "@media": {
    [mediaQueries.print]: {
      display: "none",
    },
  },
})

export const displayModeArea = style({
  backgroundColor: colors.body,
  position: "sticky",
  top: `calc(55px + ${vspace[1.75]})`,
  width: "100%",
  zIndex: layers.base,
  paddingTop: vspace.quarter,
  paddingBottom: vspace.quarter,
  "@media": {
    [mediaQueries.medium]: {
      top: vspace[1.75],
    },
    [mediaQueries.print]: {
      display: "none",
      height: 0,
    },
  },
})

export const wideAndTop = style({
  left: 0,
  display: "flex",
  flexFlow: "column nowrap",
  alignItems: "center",
  position: "sticky",
  top: 55,
  width: "100%",
  zIndex: layers.base,
  "@media": {
    [mediaQueries.medium]: {
      top: 0,
    },
    [mediaQueries.print]: {
      display: "none",
      height: 0,
    },
  },
})

export const docTab = style({
  borderRadius: 0,
  border: "none",
  flexGrow: 1,
  cursor: "pointer",
  fontFamily: fonts.header,
  fontSize: "1.1rem",
  backgroundColor: colors.secondary,
  color: colors.secondaryContrast,
  outlineColor: colors.secondaryContrast,
  selectors: {
    '&[aria-selected="true"]': {
      borderBottom: `2px solid ${colors.secondaryContrast}`,
    },
  },
})

export const docTabs = style([
  std.fullWidth,
  important({
    margin: 0,
  }),
  {
    display: "flex",
    flexFlow: "row nowrap",
    height: vspace[1.75],
  },
])
export const docTabPanel = style([
  std.fullWidth,
  paddingX(hspace.halfEdge),
  {
    "@media": {
      [mediaQueries.medium]: paddingX(0),
      [mediaQueries.print]: { display: "none" },
    },
    selectors: {
      "&:focus": {
        outline: "none",
      },
    },
  },
])

export const imageTabPanel = style([
  std.fullWidth,
  {
    outline: "none",
    "@media": {
      [mediaQueries.print]: { display: "none" },
    },
  },
])

export const docHeader = style([
  std.fullWidth,
  paddingY(0),
  paddingX(hspace.edge),
  {
    "@media": {
      [mediaQueries.print]: { display: "none" },
    },
  },
])

export const morphemeDialog = style([
  largeDialog,
  {
    borderRadius: radii.medium,
    borderColor: colors.borders,
    borderWidth: thickness.thin,
    backgroundColor: colors.body,
    position: "fixed",
    top: "50%",
    left: "50%",
    transform: "translate(-50%, -50%)",
    maxWidth: "100vw",
    margin: 0,
    zIndex: layers.top,
  },
])

export const unpaddedMorphemeDialog = style([
  morphemeDialog,
  {
    padding: 0,
  },
])

export const morphemeDialogBackdrop = style({
  position: "fixed",
  inset: 0,
  backgroundColor: "rgba(0,0,0,0.2)",
  zIndex: layers.third,
})

export const annotatedDocument = style({
  alignItems: "center",
  "@media": {
    [mediaQueries.medium]: paddingX(hspace.edge),
    [mediaQueries.print]: { paddingBottom: vspace.double },
  },
})

export const audioContainer = style([
  {
    display: "flex",
    flexFlow: "row nowrap",
  },
  topMargin,
  bottomPadded,
])

export const documentAudioContainer = style([
  {
    display: "flex",
    flexFlow: "row nowrap",
    alignItems: "center",
    //justifyContent: "space-between",
  },
])

export const hideOnPrint = style({
  "@media": {
    print: { display: "none" },
  },
})

export const paragraph = style([topMargin, hideOnPrint])

export const contentContainer = style({
  display: "flex",
  flexDirection: "row",
  flexWrap: "nowrap",
})

export const contentSection2 = style({
  display: "none",
  width: "20rem",
  minWidth: 0,
  "@media": {
    [mediaQueries.medium]: {
      display: "block",
    },
  },
})

export const mobileWordPanel = style([
  position("fixed", 0, 0, 0, "initial"),
  {
    width: "15.5rem",
    maxWidth: "90vw",
    backgroundColor: colors.body,
    fontFamily: fonts.header,
    transition: "transform 150ms ease-in-out",
    transform: "translateX(16rem)",
    selectors: {
      "&[data-enter]": {
        transform: "translateX(0)",
      },
    },
    "@media": {
      [mediaQueries.medium]: {
        display: "none",
      },
    },
  },
])

// export const hideScrollTop = style({
//   display: "flex",
//   flexFlow: "column nowrap",
//   justifyContent: "flex-end",
//   alignContent: "center",
//   alignItems: "center",
//   alignSelf: "flex-end",
//   position: "sticky",
//   zIndex: 1,
//   top: `calc(100vh + 100px)`,
//   right: 0,
//   padding: vspace.quarter,
//   color: colors.secondaryContrast,
//   outlineColor: colors.secondaryContrast,
//   backgroundColor: colors.secondary,
//   visibility: "visible",
//   opacity: 1,
//   transition: "top 0.8s",
// })

// export const showScrollTop = style(
//   {
//   display: "flex",
//   flexFlow: "column nowrap",
//   justifyContent: "flex-end",
//   alignContent: "center",
//   alignItems: "center",
//   alignSelf: "flex-end",
//   position: "sticky",
//   zIndex: 1,
//   top: `calc(100vh - 100px)`,
//   right: 0,
//   padding: vspace.quarter,
//   color: colors.secondaryContrast,
//   outlineColor: colors.secondaryContrast,
//   backgroundColor: colors.secondary,
//   visibility: "visible",
//   opacity: 1,
//   transition: "top 0.5s",
//   }
// )

export const scrollTop = style({
  display: "flex",
  flexFlow: "column nowrap",
  justifyContent: "flex-end",
  alignContent: "center",
  alignItems: "center",
  alignSelf: "flex-end",
  position: "sticky",
  zIndex: 1,
  right: 0,
  padding: vspace.quarter,
  color: colors.secondaryContrast,
  outlineColor: colors.secondaryContrast,
  backgroundColor: colors.secondary,
  "@media": {
    [mediaQueries.print]: { display: "none" },
  },
})

export const BookmarkButton = style([
  button,
  paddingX(hspace.large),
  paddingY(vspace.medium),
  {
    display: "flex",
    justifyContent: "space-around",
    marginLeft: hspace.small,
  },
])
export const hideScrollTop = style([
  scrollTop,
  {
    top: `calc(100vh + 100px)`,
    visibility: "visible",
    opacity: 1,
    transition: "top 0.8s",
  },
])

export const showScrollTop = style([
  scrollTop,
  {
    top: `calc(100vh - 100px)`,
    visibility: "visible",
    opacity: 1,
    transition: "top 0.5s",
  },
])

export const noScrollTop = style({
  visibility: "hidden",
  opacity: 0,
})

export const messageOverlay = style({
  position: "fixed",
  inset: 0,
  background: "rgba(0, 0, 0, 0.6)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  zIndex: 9999,
})

export const messageBox = style({
  background: "white",
  color: "black",
  padding: "20px 24px",
  borderRadius: "10px",
  minWidth: "320px",
  display: "flex",
  flexDirection: "column",
  justifyContent: "space-between",
  alignItems: "center",
  gap: "12px",
})

export const messageButtonGroup = style({
  display: "flex",
  flexDirection: "row",
  justifyContent: "center",
  gap: "2rem",
})

export const messageContent = style({
  padding: "16px",
})

export const messageText = style({
  fontSize: "24px",
  fontFamily: fonts.body,
})

export const closeButton = style({
  textDecoration: "none",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  gap: "8px",
  padding: "16px 35px",
  backgroundColor: "white",
  boxShadow: "0 3px 6px rgba(0, 0, 0, 0.3)",
  color: "#4E4E4E",
  fontFamily: fonts.header,
  fontWeight: "600",
  fontSize: "18px",
  borderWidth: "3px",
  borderColor: "#3B3B3B",
  cursor: "pointer",
  transition: "background-color 0.2s ease",
  minWidth: "140px",
  ":hover": {
    backgroundColor: "#3B3B3B",
    color: "white",
    boxShadow: "0 6px 10px rgba(0, 0, 0, 0.4)",
    transform: "scale(1.02)",
  },
})

export const messageSubtext = style({
  fontSize: "18px",
  fontFamily: fonts.body,
  color: "#4E4E4E",
  marginBottom: "16px",
})

export const printSectionHeading = style({
  display: "none",
  "@media": {
    [mediaQueries.print]: {
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      fontFamily: `"Quattrocento", serif`,
      fontSize: "1.158rem",
      fontWeight: 700,
      lineHeight: 1.2,
      marginTop: vspace.one,
      marginBottom: 0,
      breakBefore: "avoid",
      breakAfter: "avoid",
    },
  },
})

export const printSectionHeadingRule = style({
  display: "none",
  "@media": {
    [mediaQueries.print]: {
      display: "block",
      width: "418px",
      borderTop: `1px solid ${colors.text}`,
      marginTop: vspace.quarter,
    },
  },
})

export const printPageBreak = style({
  display: "none",
  "@media": {
    [mediaQueries.print]: {
      display: "block",
      breakBefore: "page",
    },
  },
})

export const printImageSource = style({
  display: "none",
  "@media": {
    [mediaQueries.print]: {
      display: "block",
      fontFamily: "serif",
      fontStyle: "normal",
      fontWeight: 400,
      fontSize: "14px",
      lineHeight: 1.2,
      width: "636px",
      height: "17px",
      textAlign: "center",
      marginBottom: "16px",
    },
  },
})

export const printBodyContent = style({
  display: "none",
  "@media": {
    [mediaQueries.print]: {
      display: "block",
      width: "100%",
      marginTop: 0,
      breakBefore: "avoid",
    },
  },
})

export const printPronunciationMode = style({})

globalStyle(
  `.${printBodyContent}.${printPronunciationMode} .${annotationSection.story}`,
  {
    "@media": {
      [mediaQueries.print]: {
        gridTemplateColumns: "repeat(3, 188px)",
        columnGap: vspace.half,
      },
    },
  }
)

globalStyle(
  `.${printBodyContent}.${printPronunciationMode} .${wordGroupInline} div`,
  {
    "@media": {
      [mediaQueries.print]: {
        width: "188px",
      },
    },
  }
)

export const printHideParagraphTranslation = style({
  "@media": {
    [mediaQueries.print]: { display: "block" },
  },
})

globalStyle(`.${printHideParagraphTranslation} .${inlineBlock}`, {
  "@media": {
    [mediaQueries.print]: { display: "none" },
  },
})

globalStyle(
  `.${printBodyContent} .${wordGroup}, .${printBodyContent} .${wordGroupInline}`,
  {
    "@media": {
      [mediaQueries.print]: {
        display: "block",
        marginRight: 0,
        marginBottom: vspace.quarter,
        paddingTop: 0,
        paddingBottom: 0,
        breakInside: "avoid",
      },
    },
  }
)

globalStyle(
  `.${printBodyContent} .${annotationSection.story} .${wordGroupInline}`,
  {
    "@media": {
      [mediaQueries.print]: {
        display: "block",
        marginRight: 0,
        marginBottom: vspace.quarter,
      },
    },
  }
)

globalStyle(
  `.${printBodyContent} .${documentBlock.story}, .${printBodyContent} .${documentBlock.wordByWord}`,
  {
    "@media": {
      [mediaQueries.print]: {
        marginTop: vspace.quarter,
        marginBottom: vspace.quarter,
        paddingBottom: 0,
        breakAfter: "avoid",
        breakBefore: "avoid",
      },
    },
  }
)

globalStyle(
  `.${printBodyContent} .${annotationSection.story}, .${printBodyContent} .${annotationSection.wordParts}`,
  {
    "@media": {
      [mediaQueries.print]: {
        display: "grid",
        gridTemplateColumns: "repeat(3, 212px)",
        columnGap: vspace.one,
        rowGap: vspace.one,
        marginBottom: 0,
      },
    },
  }
)

globalStyle(
  `.${printBodyContent} .${documentBlock.story}:first-child, .${printBodyContent} .${documentBlock.wordByWord}:first-child`,
  {
    "@media": {
      [mediaQueries.print]: {
        borderBottom: `1px solid ${colors.text}`,
      },
    },
  }
)

globalStyle(
  `.${printBodyContent} .${wordGroup}:nth-child(3n+1):last-child, .${printBodyContent} .${wordGroupInline}:nth-child(3n+1):last-child`,
  {
    "@media": {
      [mediaQueries.print]: {
        breakAfter: "page",
      },
    },
  }
)
