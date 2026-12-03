import { createHash } from "node:crypto";
import type { Client } from "@libsql/client";
import { fixturePhoto } from "./fixture-photo";

// Identify the old bundled media by both image variants, never by report ID alone.
const legacyPhotos = [
  { name: 'blank-badge', ids: ["CF-1042","CF-DEMO-ID-L","CF-DEMO-ID-F"], sensitive: true, digest: '2a03e0290d8a0106e8ec26fefac67dcad3ffac55c97ad3b60bd8c0b75fb1caf7' },
  { name: 'airpods-case', ids: ["CF-1041","CF-1043"], sensitive: false, digest: 'f0d98a7828d271e72abb548dabdacb77b6569d8cba5b6c7ef7c9cff83056caa5' },
  { name: 'wallet-front', ids: ["CF-1040","CF-DEMO-WALLET-F"], sensitive: false, digest: '50b2cd5eea7c6eb7d47871277ff0be7a7a9a57e8c075a7e90518cd082e5670e3' },
  { name: 'wallet-back', ids: ["CF-1044","CF-DEMO-WALLET-L"], sensitive: false, digest: '9cb62dbbeebfbf75935b75fff35d8934ac9bd3f3bbb2e5a398470e34f7ca8025' },
  { name: 'casio-f91w', ids: ["CF-1039"], sensitive: false, digest: '96061cc61948ebb2b7a806b31c6d0d3548cbe1bece0124a9e88de06bd47896a3' },
  { name: 'bike-key', ids: ["CF-1038"], sensitive: false, digest: '8ff7ad3de5ca0a0d87cf97c340b9e4187be31e1f9a344f7199567d4b84c3f498' },
  { name: 'anker-powercore', ids: ["CF-1037"], sensitive: false, digest: '47267f9d0d8a563a8bc09643d2e66e93720e5d17d515ab85108ed29aef507d29' },
  { name: 'keys-on-stone', ids: ["CF-DEMO-KEYS-L"], sensitive: false, digest: 'ed70bae98505f32dd87366fad4116b277b3fb26099877a9d5b8f2445f52a0447' },
  { name: 'keys-on-ring', ids: ["CF-DEMO-KEYS-F"], sensitive: false, digest: '2ba002d784db5de0a7ef72413f01ad2c124be572716a2167bbdc162bc54a779f' },
  { name: 'earbuds-and-case', ids: ["CF-DEMO-EARBUDS-L"], sensitive: false, digest: '53830b18e207ca6c77e316d25c1d200b10bafd1c57e78b0988dd1af3a2b5420f' },
  { name: 'earbuds-case', ids: ["CF-DEMO-EARBUDS-F"], sensitive: false, digest: '3568d591fcbfdf3990a18a715d994e2595b8df5b2390ba78e047e3d38f5c72c5' },
  { name: 'backpack', ids: ["CF-DEMO-BACKPACK-L","CF-DEMO-BACKPACK-F"], sensitive: false, digest: 'e01faa986657b569801015c0a41f67197d0bb7da91a6c30b4aa36a5630ccbd93' },
  { name: 'travel-wallet', ids: ["CF-DEMO-NYLON-WALLET"], sensitive: false, digest: '442d2e86cacafccc9ba7fcdd59b1b9d52b64448f7f963b4c6e2f1ae1df38f7c9' },
  { name: 'light-powerbank', ids: ["CF-DEMO-POWERBANK"], sensitive: false, digest: '55d2f4b27d69d9623a59cb7cc5d1da0adf1df5dda0d4559e07bee433c0f796a2' },
  { name: 'house-key', ids: ["CF-DEMO-HOUSE-KEY"], sensitive: false, digest: 'ffc62589f9a0c95993456d35716a7600a07ca65186871a8989b7a07e7538d689' },
];

export async function refreshBundledDemoPhotos(q: Pick<Client, "execute">) {
  const ids = legacyPhotos.flatMap(photo => photo.ids);
  const { rows } = await q.execute({
    sql: 'SELECT id,user_id,sensitive,public_image_url,private_image_url FROM items WHERE id IN (' + ids.map(() => '?').join(',') + ')',
    args: ids,
  });
  let updated = 0;
  for (const row of rows) {
    if (!["usr-student", "usr-finder", "usr-desk", "showcase-student", "showcase-finder", "showcase-desk"].includes(String(row.user_id))) continue;
    const legacy = legacyPhotos.find(photo => photo.ids.includes(String(row.id)));
    if (!legacy || Boolean(row.sensitive) !== legacy.sensitive || !row.public_image_url || !row.private_image_url) continue;
    const digest = createHash("sha256").update(String(row.public_image_url) + "\n" + String(row.private_image_url)).digest("hex");
    if (digest !== legacy.digest) continue;
    const media = await fixturePhoto(legacy.name, legacy.sensitive);
    const result = await q.execute({
      sql: 'UPDATE items SET public_image_url=?,private_image_url=? WHERE id=? AND public_image_url=? AND private_image_url=?',
      args: [media.publicImageUrl, media.privateImageUrl, row.id, row.public_image_url, row.private_image_url],
    });
    updated += result.rowsAffected;
  }
  return updated;
}
