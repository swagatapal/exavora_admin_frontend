import { theme, ThemeConfig } from 'antd';

/** Exvora palette (DESIGN.md): shared with the student app. */
export const brand = {
  indigo: '#3730A3', violet: '#7C3AED', midnight: '#0F172A', cloud: '#F8FAFC',
  success: '#16A34A', error: '#DC2626', amber: '#F59E0B',
};

export const chartColors = [brand.indigo, brand.violet, brand.amber, brand.success, '#0EA5E9', brand.error];

export function themeConfig(dark: boolean): ThemeConfig {
  return {
    algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
    token: {
      colorPrimary: brand.indigo, colorSuccess: brand.success, colorError: brand.error, colorWarning: brand.amber, colorInfo: brand.violet,
      colorTextBase: dark ? '#E2E8F0' : brand.midnight, colorBgLayout: dark ? '#0B1120' : brand.cloud,
      borderRadius: 10, fontFamily: "Inter, Roboto, system-ui, -apple-system, 'Segoe UI', sans-serif",
    },
    components: { Layout: { siderBg: dark ? '#0F172A' : '#1E1B4B', headerBg: dark ? '#111827' : '#FFFFFF' }, Menu: { darkItemBg: 'transparent' } },
  };
}
