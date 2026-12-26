import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { S3Client, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import Groq from "groq-sdk";
import { Expo } from "expo-server-sdk";
import sharp from "sharp";

const profile = JSON.parse(await readFile(new URL("../../../../packages/contracts/spec/runtime_profile.json", import.meta.url), "utf8"));

test("fixture disables paid inference, push delivery and weather network calls", () => {
  assert.equal(profile.ai.paidInferenceAuthorized, false);
  for (const flag of ["aiText", "aiVision", "aiStt", "pushDelivery", "weatherLive"]) assert.equal(profile.flags[flag], false);
  assert.equal(profile.flags.demoFixtures, true);
});

test("Groq SDK strict structured output, tool and STT request wrappers with fixture transport", async () => {
  const requests = [];
  const replies = [
    { choices: [{ message: { tool_calls: [{ id: "fixture", type: "function", function: { name: "search_rooms", arguments: "{}" } }] } }] },
    { choices: [{ message: { content: '{"ok":true}' } }] },
    { choices: [{ message: { content: '{"room":true}' } }] },
    { text: "Phòng cho hai khách" },
  ];
  const client = new Groq({
    apiKey: "fixture-only",
    fetch: async (input, init) => {
      const url = String(input);
      const payload = init.body;
      requests.push({ url, payload });
      return Response.json(replies[requests.length - 1]);
    },
    maxRetries: 0,
  });
  const tool = { type: "function", function: { name: "search_rooms", parameters: { type: "object", properties: {}, additionalProperties: false } } };
  await client.chat.completions.create({ model: profile.ai.textModel, messages: [{ role: "user", content: "Phòng cho hai khách" }], tools: [tool] });
  const json = { type: "json_schema", json_schema: { name: "probe", strict: true, schema: { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"], additionalProperties: false } } };
  const composed = await client.chat.completions.create({ model: profile.ai.textModel, messages: [{ role: "user", content: "Fixture" }], response_format: json });
  assert.equal(JSON.parse(composed.choices[0].message.content).ok, true);
  await client.chat.completions.create({
    model: profile.ai.visionModel,
    messages: [{ role: "user", content: [{ type: "text", text: "Fixture" }, { type: "image_url", image_url: { url: "data:image/png;base64,AA==" } }] }],
    response_format: json,
  });
  const transcription = await client.audio.transcriptions.create({
    model: profile.ai.sttModel,
    language: "vi",
    file: new File([new Uint8Array([0, 1])], "fixture.wav", { type: "audio/wav" }),
  });
  assert.equal(transcription.text, "Phòng cho hai khách");
  assert.equal(JSON.parse(requests[0].payload).tools[0].function.name, "search_rooms");
  assert.equal(JSON.parse(requests[1].payload).response_format.json_schema.strict, true);
  assert.ok(!("tools" in JSON.parse(requests[1].payload)));
  assert.equal(JSON.parse(requests[2].payload).model, profile.ai.visionModel);
  assert.match(requests[3].url, /audio\/transcriptions$/);
  assert.equal(requests.length, 4);
});

test("approved room asset decodes and normalizes locally; R2 command presigns offline", async () => {
  const original = await readFile(new URL("../../../../packages/design-tokens/assets/IMG-A-01.png", import.meta.url));
  const image = await sharp(original, { limitInputPixels: profile.media.imageMaxPixels }).autoOrient()
    .resize({ width: profile.media.imageMaxLongEdge, height: profile.media.imageMaxLongEdge, fit: "inside", withoutEnlargement: true })
    .jpeg().toBuffer();
  assert.ok(image.length <= profile.media.imageNormalizedMaxBytes);
  const info = await sharp(image).metadata();
  assert.equal(info.exif, undefined);
  assert.ok(Math.max(info.width, info.height) <= profile.media.imageMaxLongEdge);
  const client = new S3Client({
    endpoint: "https://example.invalid", region: "auto", forcePathStyle: true,
    credentials: { accessKeyId: "fixture", secretAccessKey: "fixture-local" },
  });
  const signed = new URL(await getSignedUrl(client, new GetObjectCommand({ Bucket: "fixture", Key: "catalog/IMG-A-01.png" }), { expiresIn: 300 }));
  assert.equal(signed.hostname, "example.invalid");
  assert.equal(signed.pathname, "/fixture/catalog/IMG-A-01.png");
  assert.equal(signed.searchParams.get("X-Amz-Expires"), "300");
  assert.equal(Expo.isExpoPushToken("ExponentPushToken[fixture]"), true);
  assert.equal(Expo.isExpoPushToken("invalid"), false);
});
