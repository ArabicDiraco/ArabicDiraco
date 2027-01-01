import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { exportTelebeyWorkbook, importTelebeyWorkbook } from '$lib/server/catalog/store';
import { sorry } from '$lib/server/sorry';

/** GET: Download the live Telebey catalog database in the 10-sheet TELEBEY PRODUCT IMPORT TEMPLATE v1.0 (.xlsx) format. */
export const GET: RequestHandler = async () => {
  try {
    const bytes = await exportTelebeyWorkbook();
    return new Response(new Uint8Array(bytes), {
      status: 200,
      headers: {
        'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'content-disposition': 'attachment; filename="telebey-product-catalog-database.xlsx"',
        'cache-control': 'no-store'
      }
    });
  } catch (err) {
    return sorry(err, 'Could not export Telebey Excel workbook.');
  }
};

/** POST: Import a filled 10-sheet TELEBEY PRODUCT IMPORT TEMPLATE (.xlsx) workbook (sent as base64 JSON). */
export const POST: RequestHandler = async ({ request, locals }) => {
  try {
    const body = (await request.json()) as { base64?: string; downloadImages?: boolean };
    const b64 = String(body.base64 ?? '').trim();
    if (!b64) return json({ error: 'base64 Excel workbook payload is required.' }, { status: 400 });
    const bytes = new Uint8Array(Buffer.from(b64, 'base64'));
    const summary = await importTelebeyWorkbook(bytes, {
      downloadImages: body.downloadImages !== false,
      actor: locals.admin?.name || 'admin'
    });
    return json({ summary }, { status: 201 });
  } catch (err) {
    return sorry(err, 'Could not import Excel workbook.');
  }
};
