/** An address that doesn't exist gets a short no, not a whole page. */
export default defineAdminHandler(async () => {
  throw new Refusal(404, 'Not found.');
});
