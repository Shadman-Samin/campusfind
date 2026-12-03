# CampusFind original demo artwork

All bundled JPEGs in this directory are original, unbranded object illustrations created for CampusFind. They contain no third-party photographs, real personal information, source credits, or watermarks. The demo locations, owners and histories are fictional.

These illustrations and their generator, `scripts/generate-demo-art.mjs`, are dedicated to the public domain under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). No attribution is required. Run `node scripts/generate-demo-art.mjs` from the project root to reproduce the assets.

The ordinary and showcase seeds process these illustrations through the existing JPEG pipeline. The public ID illustration is additionally blurred, just like an uploaded sensitive image.

On local startup, old bundled report images are replaced only when the known fixture ID, demo owner, sensitivity flag and exact hashes of both stored image variants match. Custom uploads, incomplete image pairs, report text and recovery history are preserved. New user uploads retain their uploader's rights.

`LEGACY-PHOTOS.md` preserves the source and licensing record for photographs used in older demo databases. Those photographs are no longer bundled here. The archive applies to old copies that still contain those images, not the replacement artwork.
