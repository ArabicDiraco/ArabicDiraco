import type { Reroute } from '@sveltejs/kit';
import { stripLang } from '$lib/i18n/paths';

// /en/plans and /ar/plans are both the page in routes/plans.
export const reroute: Reroute = ({ url }) => stripLang(url.pathname);
