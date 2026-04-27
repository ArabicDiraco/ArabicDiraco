How to use in another app
Install:

bash
npm install @neuriy/auth
Init once:

ts
initNeuriyAuth({ apiKey: '...', authDomain: '...', projectId: '...' });
Use the hook:

tsx
const { user, loading } = useNeuriyAuth();
Publish to npm when ready:

bash
cd sdk && npm publish --access public
