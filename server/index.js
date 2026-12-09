import 'dotenv/config'; // first, so every module below sees .env
import { createGameServer } from './app.js';
import { allowedOriginsFromEnv } from './origins.js';
import { CATALOG_META_FILE, CATALOG_VEC_FILE } from './content/paths.js';
import { loadVectorStore } from './engine/vectorStore.js';
import { createLocalMediaConnector } from './content/localMedia.js';

const PORT = process.env.PORT || 5001;
const allowedOrigins = allowedOriginsFromEnv();

const store = await loadVectorStore({
  metaFile: CATALOG_META_FILE,
  vecFile: CATALOG_VEC_FILE,
  logger: console,
});
const localMedia = createLocalMediaConnector();

const { httpServer } = createGameServer({ allowedOrigins, store, localMedia });

httpServer.listen(PORT, () => {
  console.log(`MovieMatch v2 server listening on http://localhost:${PORT}`);
  console.log(`Catalog: ${store.count} films (${store.dim}d, ${store.model})`);
  if (localMedia.enabled) {
    console.log(`Local media connector enabled: ${localMedia.provider}`);
  }
  console.log(`Allowed origins: ${[...allowedOrigins].join(', ') || '(same-origin only)'}`);
});
