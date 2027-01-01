import type { RequestHandler } from './$types';
import { answerReport } from '$lib/server/reports';

/** A report from the site. */
export const POST: RequestHandler = answerReport;
