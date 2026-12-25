/**
 * MyDukanBook design tokens. Direction: the shop counter, not a SaaS dashboard.
 * Dark green ink on cool paper, the logo's green for the main action, its mint for
 * the running bill total and the current tab, and the khata's own two colours: red for "you'll get",
 * green for money received. Everything else stays quiet.
 */
export const color = {
  paper: '#F4F6F3',      // app background, cool not cream
  surface: '#FFFFFF',
  sunk: '#EAEFEB',       // input wells, pressed rows
  ink: '#0B2E22',        // text and primary buttons (logo dark)
  inkSoft: '#2F4840',
  muted: '#56665F',      // secondary text, 5.6:1 on paper
  faint: '#87938D',      // placeholders, disabled
  line: '#D8DFDA',       // hairlines
  brand: '#0E7A4F',      // logo green: New bill button (white text, 5.4:1)
  brandPressed: '#0B6340',
  mint: '#8FD6B0',       // logo mint: bill total bar, current tab (ink text on it, 8.7:1)
  brandDeep: '#0A5C3B',  // green text on brandWash (7:1)
  brandWash: '#E3F4EA',  // notes and the selected rail item
  lena: '#B3261E',       // they owe you / "you'll get"
  lenaWash: '#FBEAE8',
  mila: '#1C7445',       // money received / "you'll give"
  milaWash: '#E5F3EA',
  focus: '#0E7A4F',     // brand green focus ring (keyboard-only on web)
  overlay: 'rgba(11,46,34,0.45)',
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
