// Packs an existing catalog.meta.json + catalog.vec.bin into compact
// production artifacts:
//   - catalog.meta.json.gz  (gzipped metadata, ~3.5x smaller)
//   - catalog.vec.int8.bin  (or --in-place to quantize catalog.vec.bin to Int8, 4x smaller)
//
// Usage:
//   npm --prefix server run pack-catalog [-- --out-dir=server/data/dist]

import fs from 'fs/promises';
import path from 'path';
import { CATALOG_META_FILE, CATALOG_VEC_FILE, DATA_DIR } from '../content/paths.js';
import { loadCatalogArtifacts, saveCatalogArtifacts } from '../content/catalog.js';

function parseArgs(argv) {
  const opts = { outDir: path.join(DATA_DIR, 'compact') };
  for (const arg of argv) {
    if (arg.startsWith('--out-dir=')) opts.outDir = path.resolve(arg.split('=')[1]);
  }
  return opts;
}

async function main() {
  const { outDir } = parseArgs(process.argv.slice(2));
  const loaded = await loadCatalogArtifacts(CATALOG_META_FILE, CATALOG_VEC_FILE);
  if (!loaded) {
    console.error('No catalog found. Run "npm --prefix server run build-catalog" first.');
    process.exit(1);
  }

  const outMeta = path.join(outDir, 'catalog.meta.json.gz');
  const outVec = path.join(outDir, 'catalog.vec.bin');

  await saveCatalogArtifacts(outMeta, outVec, {
    movies: loaded.movies,
    vectors: loaded.vectors,
    dim: loaded.dim,
    model: loaded.model,
    region: loaded.region,
    dtype: 'int8',
    compress: true,
  });

  const [metaStat, vecStat] = await Promise.all([fs.stat(outMeta), fs.stat(outVec)]);
  const metaMb = (metaStat.size / (1024 * 1024)).toFixed(2);
  const vecMb = (vecStat.size / (1024 * 1024)).toFixed(2);
  const totalMb = ((metaStat.size + vecStat.size) / (1024 * 1024)).toFixed(2);

  console.log(
    `Packed ${loaded.movies.length} films (${loaded.dim}d Int8 + gzip) -> ${outDir}\n` +
      `  catalog.meta.json.gz : ${metaMb} MB\n` +
      `  catalog.vec.bin      : ${vecMb} MB\n` +
      `  Total                : ${totalMb} MB`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
