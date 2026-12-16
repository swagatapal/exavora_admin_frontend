import { theme, ThemeConfig } from 'antd';

/**
 * Exvora admin design tokens. Colours, radii, shadows, sizes and motion live here; antd derives every
 * component state (hover, focus, disabled, dark mode) from them. app.css only holds what tokens can't express.
 * Primary is indigo-600: the admin brand, AA-contrast with white text. Teal echoes the student app's palette.
 */
export const brand = {
  indigo: '#4F46E5', violet: '#7C3AED', teal: '#0D9488', blue: '#3B82F6', rose: '#E11D48',
  success: '#10B981', amber: '#F59E0B', error: '#EF4444',
  midnight: '#0F172A', slate: '#64748B', border: '#E2E8F0', cloud: '#F5F7FB',
};

/** Accent tones for stat tiles and module icons, in display order. */
export const tones = [brand.indigo, brand.teal, brand.violet, brand.amber, brand.blue, brand.rose, brand.success];
/** Soft tile background for a tone (~12% alpha, readable in light and dark mode). */
export const tint = (hex: string) => `${hex}1F`;

export const chartColors = [brand.indigo, brand.teal, brand.amber, brand.violet, brand.blue, brand.error];

export function themeConfig(dark: boolean): ThemeConfig {
  const c = dark
    ? { text: '#E2E8F0', text2: '#94A3B8', bg: '#0B1120', card: '#111827', border: '#334155', border2: '#1F2937', head: '#0F172A', hover: '#1E293B', selBg: '#312E81', selFg: '#C7D2FE' }
    : { text: brand.midnight, text2: brand.slate, bg: brand.cloud, card: '#FFFFFF', border: '#CBD5E1', border2: brand.border, head: '#F8FAFC', hover: '#F1F5F9', selBg: '#EEF2FF', selFg: brand.indigo };
  return {
    algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
    token: {
      colorPrimary: brand.indigo, colorLink: brand.indigo, colorInfo: brand.blue, colorSuccess: brand.success, colorWarning: brand.amber, colorError: brand.error,
      colorTextBase: c.text, colorTextSecondary: c.text2, colorBgLayout: c.bg, colorBgContainer: c.card,
      colorBorder: c.border, colorBorderSecondary: c.border2, colorSplit: c.border2,
      fontFamily: "Inter, system-ui, -apple-system, 'Segoe UI', sans-serif", fontSize: 14,
      borderRadius: 10, borderRadiusLG: 14, borderRadiusSM: 6,
      controlHeight: 36,
      boxShadowSecondary: '0 12px 32px -8px rgba(15,23,42,.18), 0 2px 6px rgba(15,23,42,.06)',
      motionDurationFast: '0.15s', motionDurationMid: '0.2s', motionDurationSlow: '0.25s',
    },
    components: {
      Layout: { siderBg: c.card, headerBg: 'transparent', bodyBg: c.bg, headerHeight: 64, headerPadding: '0 24px' },
      Menu: {
        itemBg: 'transparent', subMenuItemBg: 'transparent', itemHeight: 38, itemBorderRadius: 8, itemMarginInline: 10,
        itemSelectedBg: c.selBg, itemSelectedColor: c.selFg, itemHoverBg: c.hover, itemColor: c.text2, activeBarBorderWidth: 0,
        groupTitleColor: c.text2, groupTitleFontSize: 11, iconSize: 16, collapsedIconSize: 18,
      },
      Card: { headerFontSize: 17, headerHeight: 60, paddingLG: 20 },
      Table: { headerBg: c.head, headerColor: c.text2, headerSplitColor: 'transparent', rowHoverBg: c.hover, cellPaddingBlock: 12, headerBorderRadius: 10 },
      Button: { fontWeight: 600, primaryShadow: '0 1px 2px rgba(79,70,229,.3)', defaultShadow: 'none', dangerShadow: 'none' },
      Drawer: { footerPaddingBlock: 12, footerPaddingInline: 20 },
      Statistic: { contentFontSize: 26 },
      Tooltip: { colorBgSpotlight: brand.midnight },
    },
  };
}
