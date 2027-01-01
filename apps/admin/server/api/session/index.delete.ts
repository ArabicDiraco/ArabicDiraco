export default defineAdminHandler(async (event) => {
  await signOut(event);
  return { ok: true };
});
