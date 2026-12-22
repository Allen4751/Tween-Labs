# Signature Character pack

148 transparent cutouts (32 poses, 16 expressions, 20 mouths, 20 blank bodies,
20 eye pairs, 20 arms/hands, 20 legs/feet) shown in Templates & Cutout Cast
as the "Signature Character" and "Signature Parts" packs.

Each `<category>.json` maps a cutout id to a WebP data URI (trimmed,
max 640px for bodies/poses, 448px for parts). They are stored as JSON text
so the pack can be pushed through the GitHub integration, which cannot
upload binary files, and are fetched lazily only when the pack is opened.
Source: signature-character-animation-pack.zip (2026-12-20).
