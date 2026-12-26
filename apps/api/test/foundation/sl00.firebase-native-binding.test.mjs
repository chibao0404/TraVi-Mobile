import assert from "node:assert/strict";
import { test } from "node:test";
import {matchesNativeSpikeIdentity} from '../../dist/spikes/firebase-cloud-spike.js'

const project = "demo-ie307-sl00";
const uid = "fixture-native-uid";
const claims = provider => ({ aud: project, uid, firebase: { sign_in_provider: provider } });

test("SL00 native binding accepts the same project, UID and provider", () => {
  for (const provider of ["anonymous", "password"]) {
    assert.equal(matchesNativeSpikeIdentity(claims(provider), project, uid, provider), true);
  }
});

test("SL00 native binding rejects mismatches and missing identity fields", () => {
  const tokenClaims = claims("anonymous");
  const mismatches = [
    ["demo-other-project", uid, "anonymous"],
    [project, "other-uid", "anonymous"],
    [project, uid, "password"],
    [project, undefined, "anonymous"],
    [project, uid, undefined],
    [project, [uid], "anonymous"],
  ];
  for (const fields of mismatches) {
    assert.equal(matchesNativeSpikeIdentity(tokenClaims, ...fields), false);
  }
});
