import { tx } from '$lib/i18n';

/** The emirates and Al Ain, which has its own addresses. In other countries people type their city. */
export const CITIES: Record<string, string[]> = {
  AE: [tx('Abu Dhabi'), tx('Ajman'), tx('Al Ain'), tx('Dubai'), tx('Fujairah'), tx('Ras Al Khaimah'), tx('Sharjah'), tx('Umm Al Quwain')]
};
