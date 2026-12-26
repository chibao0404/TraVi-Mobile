import { readFile } from "node:fs/promises";
import sharp from "sharp";

const { media } = JSON.parse(await readFile(new URL("../../../../packages/contracts/spec/runtime_profile.json", import.meta.url)));
const samples = { edge: 256, tiles: 8, tileEdgeRms: 4 };

export async function normalizeImage(input) {
  if (!Buffer.isBuffer(input) || !input.length) return { reason: "INVALID_PAYLOAD" };
  if (input.length > media.imageMaxBytes) return { reason: "INPUT_BYTE_LIMIT" };
  const decode = sharp(input, { limitInputPixels: media.imageMaxPixels, failOn: "warning" });
  try {
    const meta = await decode.metadata();
    if (!media.imageMime.includes("image/" + meta.format)) return { reason: "UNSUPPORTED_FORMAT" };
    if ((meta.pages ?? 1) !== 1 || !meta.width || !meta.height) return { reason: "UNSUPPORTED_IMAGE_STRUCTURE" };
    const bytes = await decode.autoOrient().resize({ width: media.imageMaxLongEdge, height: media.imageMaxLongEdge,
      fit: "inside", withoutEnlargement: true }).jpeg({ quality: 78 }).toBuffer();
    if (bytes.length > media.imageNormalizedMaxBytes) return { reason: "NORMALIZED_BYTE_LIMIT" };
    return { bytes };
  } catch (error) {
    return { reason: /pixel limit/iu.test(error.message) ? "PIXEL_LIMIT" : "DECODE_FAILED" };
  }
}

export async function imageSignals(normalized) {
  const meta = await sharp(normalized).metadata();
  const { data, info } = await sharp(normalized)
    .resize({ width: samples.edge, height: samples.edge, fit: "inside", withoutEnlargement: true })
    .greyscale().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const blurred = await sharp(data, { raw: { width, height, channels: 1 } })
    .blur(1).greyscale().raw().toBuffer();
  const tileCount = samples.tiles ** 2;
  const tileEnergy = new Float64Array(tileCount);
  const tilePixels = new Uint32Array(tileCount);
  let sum = 0, squared = 0, blurredSquared = 0, count = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const lap = data[i - 1] + data[i + 1] + data[i - width] + data[i + width] - 4 * data[i];
      const smoothLap = blurred[i - 1] + blurred[i + 1] + blurred[i - width] + blurred[i + width] - 4 * blurred[i];
      blurredSquared += smoothLap * smoothLap;
      const tile = Math.floor(y * samples.tiles / height) * samples.tiles + Math.floor(x * samples.tiles / width);
      sum += lap;
      squared += lap * lap;
      count++;
      tileEnergy[tile] += lap * lap;
      tilePixels[tile]++;
    }
  }
  const supported = tileEnergy.filter((value, index) => tilePixels[index] &&
    Math.sqrt(value / tilePixels[index]) >= samples.tileEdgeRms).length;
  return { width: meta.width, height: meta.height, sampleWidth: width, sampleHeight: height,
    laplacianVariance: count ? squared / count - (sum / count) ** 2 : 0, fineDetailRatio: count ? squared / (blurredSquared + count) : 0, supportedTiles: supported, tileCount };
}

const policy = JSON.parse(await readFile(new URL("fixtures/image-quality-config.json", import.meta.url)));
export const qualityVersion = policy.version;
export async function assessImage(input) {
  const normalized = await normalizeImage(input);
  if (!normalized.bytes) return { quality: "REJECT", reason: normalized.reason, version: qualityVersion };
  const signals = await imageSignals(normalized.bytes);
  const fraction = signals.supportedTiles / signals.tileCount;
  const result = { version: qualityVersion, signals };
  if (signals.width < policy.minWidth || signals.height < policy.minHeight)
    return { ...result, quality: "UNCERTAIN", reason: "LOW_RESOLUTION" };
  if (signals.laplacianVariance <= policy.rejectVariance && fraction <= policy.rejectTileFraction)
    return { ...result, quality: "REJECT", reason: "INSUFFICIENT_DETAIL" };
  if (signals.laplacianVariance < policy.passVariance || signals.fineDetailRatio < policy.passDetailRatio || fraction < policy.passTileFraction)
    return { ...result, quality: "UNCERTAIN", reason: "QUALITY_EVIDENCE_WEAK" };
  return { ...result, quality: "PASS", reason: "DETAIL_AND_SPATIAL_SUPPORT", normalized: normalized.bytes };
}
