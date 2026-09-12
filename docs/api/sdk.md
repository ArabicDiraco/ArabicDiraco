# Official SDKs & Client Libraries

W1 maintains official client libraries generated directly from the OpenAPI 3.0 specification:

- **TypeScript / Node.js**: [`packages/w1-sdk-typescript`](file:///Users/marktplaats/.gemini/antigravity/worktrees/w1.com/personalization_and_monetization/packages/w1-sdk-typescript)
- **Python**: [`packages/w1-sdk-python`](file:///Users/marktplaats/.gemini/antigravity/worktrees/w1.com/personalization_and_monetization/packages/w1-sdk-python)
- **iOS / Swift**: [`packages/w1-sdk-swift`](file:///Users/marktplaats/.gemini/antigravity/worktrees/w1.com/personalization_and_monetization/packages/w1-sdk-swift)
- **Android / Kotlin**: [`packages/w1-sdk-kotlin`](file:///Users/marktplaats/.gemini/antigravity/worktrees/w1.com/personalization_and_monetization/packages/w1-sdk-kotlin)

## Quickstart (TypeScript)
```typescript
import { W1Client } from "@w1/sdk";

const client = new W1Client({ apiKey: "w1_live_..." });
const { items } = await client.getArticles();
console.log(items);
```

## Quickstart (Python)
```python
from w1_sdk import W1Client

client = W1Client(api_key="w1_live_...")
news = client.get_articles()
print(news)
```
