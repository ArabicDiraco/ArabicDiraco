import type { Reroute } from '@sveltejs/kit';
import { stripLang } from '$lib/i18n';

/** "/en/agents" and "/ar/agents" are both served by the route "/agents". */
export const reroute: Reroute = ({ url }) => stripLang(url.pathname);
