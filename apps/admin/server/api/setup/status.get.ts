export default defineAdminHandler(async () => {
  const status = await setupStatus();
  if (status.installed) return { installed: true };
  installCode(); // so it is in the log by the time somebody reads the page
  return status;
});
