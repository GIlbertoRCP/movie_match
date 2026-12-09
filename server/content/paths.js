import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));

export const DATA_DIR = process.env.DATA_DIR || path.join(here, '..', 'data');

// Legacy trivia pool file (still supported for --from-pool migration).
export const POOL_FILE = process.env.POOL_FILE || path.join(DATA_DIR, 'pool.json');

// MovieMatch v2 catalog metadata + flat L2-normalized Float32Array embedding buffer.
export const CATALOG_META_FILE =
  process.env.CATALOG_META_FILE || path.join(DATA_DIR, 'catalog.meta.json');
export const CATALOG_VEC_FILE =
  process.env.CATALOG_VEC_FILE || path.join(DATA_DIR, 'catalog.vec.bin');
