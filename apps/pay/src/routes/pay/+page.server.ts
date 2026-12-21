import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { emptyInput, readInput, toInput, validate } from '$lib/payment';
import { readDraft, saveDraft } from '$lib/server/store';

/** Step 1: the payer fills in the details. Coming back from Review fills the form again. */
export const load: PageServerLoad = async ({ cookies, url, locals }) => {
  const draft = readDraft(cookies);
  const input = draft ? toInput(draft) : emptyInput();
  // A link from an invoice may carry the invoice number: /pay?reference=INV-2026-0142
  const reference = url.searchParams.get('reference');
  if (!draft && reference) input.reference = reference.slice(0, 40);
  // Signed in at auth.diraco.com: name and email for the receipt are filled in
  if (!draft && locals.user) {
    input.payerName = locals.user.displayName.slice(0, 100);
    input.payerEmail = locals.user.email;
  }
  return { input };
};

export const actions: Actions = {
  default: async ({ request, cookies }) => {
    const input = readInput(await request.formData());
    const { details, errors } = validate(input);
    if (!details) return fail(400, { input, errors });
    saveDraft(cookies, details);
    redirect(303, '/pay/review');
  }
};
