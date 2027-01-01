/** What the page about the chatbot needs. Anything else over there doesn't open from here. */
const QUESTIONS: [string, RegExp][] = [
  ['GET', /^\/overview$/],
  ['POST', /^\/approvals\/[\w-]{1,64}$/],
  ['POST', /^\/(?:backup|drain)$/]
];

/** Passes questions on to the chatbot for social media. Who approved an answer comes from the session, not from the page. */
export default defineAdminHandler(async (event) => {
  const who = await needAdmin(event);
  const path = restOf(event, '/api/telebey-social');
  if (!QUESTIONS.some(([method, address]) => method === event.method && address.test(path))) throw new Refusal(404, 'Not found.');
  return giveBack(event, await askChatbot(who.name, event.method, path, await wholeBody(event, 64 * 1024)), 'The chatbot');
});
