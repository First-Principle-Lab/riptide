// bounds.mjs pack... : bounding boxes of the meshes in a pack
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
for (const p of process.argv.slice(2)) {
  const b = gunzipSync(readFileSync(`public/packs/${p}.bin`));
  const n = b.readUInt32LE(0),
    h = JSON.parse(b.subarray(4, 4 + n).toString());
  console.log(
    p +
      ': ' +
      h.meshes
        .map(
          m =>
            `${m.n} x${m.lo[0].toFixed(1)}..${(m.lo[0] + m.ext[0]).toFixed(1)} y${m.lo[1].toFixed(1)}..${(m.lo[1] + m.ext[1]).toFixed(1)} z${m.lo[2].toFixed(1)}..${(m.lo[2] + m.ext[2]).toFixed(1)}`,
        )
        .join(' | '),
  );
}
