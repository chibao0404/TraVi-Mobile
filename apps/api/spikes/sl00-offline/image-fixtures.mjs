import { readFile } from "node:fs/promises";
import sharp from "sharp";

export const manifest = JSON.parse(await readFile(new URL("fixtures/image-manifest.json", import.meta.url)));

export async function loadImageFixture(row) {
  const source = await readFile(new URL("../../../../packages/design-tokens/assets/" + row.source + ".png", import.meta.url));
  let variant = source;
  if (row.transform === "small-72") variant = await sharp(source).resize({ width: 72, height: 72, fit: "inside" }).png().toBuffer();
  if (row.transform === "blur-2") variant = await sharp(source).blur(2).png().toBuffer();
  if (row.transform === "blur-9") variant = await sharp(source).blur(9).png().toBuffer();
  return { source, variant };
}
