/**
 * MyDukanBook design tokens. Direction: the shop counter, not a SaaS dashboard.
 * Ink on cool paper, one turmeric (haldi) yellow for the running bill total and
 * the current tab, and the khata's own two colours: red for "you'll get",
 * green for money received. Everything else stays quiet.
 */
export const color = {
  paper: '#F4F5F2',      // app background, cool not cream
  surface: '#FFFFFF',
  sunk: '#ECEEEA',       // input wells, pressed rows
  ink: '#16202B',        // text and primary buttons
  inkSoft: '#3A4552',
  muted: '#5D6773',      // secondary text, 5.6:1 on paper
  faint: '#8A929B',      // placeholders, disabled
  line: '#DADDD7',       // hairlines
  haldi: '#F2B705',      // the bill total bar, current tab marker
  haldiDeep: '#7A5A00',  // text on light haldi
  haldiWash: '#FFF4CC',
  lena: '#B3261E',       // they owe you / "you'll get"
  lenaWash: '#FBEAE8',
  mila: '#1C7445',       // money received / "you'll give"
  milaWash: '#E5F3EA',
  focus: '#1F5EFF',
  overlay: 'rgba(22,32,43,0.45)',
  white: '#FFFFFF',
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;

export const radius = { sm: 6, md: 10, lg: 14, pill: 999 } as const;

export const font = {
  regular: 'Mukta_400Regular',
  medium: 'Mukta_500Medium',
  semibold: 'Mukta_600SemiBold',
  bold: 'Mukta_700Bold',
} as const;

/** Type ramp. Line heights are generous because Devanagari needs room above and below. */
export const type = {
  display: { fontSize: 34, lineHeight: 44, fontFamily: font.bold },
  title: { fontSize: 24, lineHeight: 32, fontFamily: font.bold },
  heading: { fontSize: 19, lineHeight: 27, fontFamily: font.semibold },
  body: { fontSize: 16, lineHeight: 24, fontFamily: font.regular },
  bodyStrong: { fontSize: 16, lineHeight: 24, fontFamily: font.semibold },
  small: { fontSize: 14, lineHeight: 20, fontFamily: font.regular },
  smallStrong: { fontSize: 14, lineHeight: 20, fontFamily: font.semibold },
  tiny: { fontSize: 12, lineHeight: 17, fontFamily: font.medium },
} as const;

export type TypeVariant = keyof typeof type;

/** Wide layout (laptop, tablet landscape) from this width. */
export const WIDE = 900;
export const CONTENT_MAX = 1180;
