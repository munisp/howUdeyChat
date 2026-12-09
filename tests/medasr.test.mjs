// medasr.test.mjs — interpretation is not a transcript; live is refused;
// absence is not a value; orphan audio refuses.
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  MEDASR_VERSION, ADAPTER_CANNED, ADAPTER_LIVE,
  MedASRError, CANNED_TRANSCRIPTS, MedASR, POSTURE,
  transcribeLive, diagnose,
} from "../packages/medasr/medasr.js";

const note = (over = {}) => ({ mxc: "mxc://hs/cough-0001", lang: "pcm", ...over });

test("version stamp", () => assert.equal(MEDASR_VERSION, "medasr@1.0.0"));

test("posture is all false — no live, no confidence, no diagnosis, no silent fallback", () => {
  assert.equal(Object.isFrozen(POSTURE), true);
  for (const k of ["transcribes_live", "emits_confidence", "diagnoses",
                   "silent_fallback", "transcript_is_record"]) {
    assert.equal(POSTURE[k], false);
  }
});

test("canned transcripts are frozen and keyed by mxc ref", () => {
  assert.equal(Object.isFrozen(CANNED_TRANSCRIPTS), true);
  assert.equal(Object.keys(CANNED_TRANSCRIPTS).length, 3);
});

test("transcribe returns a draft interpretation, never a record", () => {
  const asr = new MedASR();
  const t = asr.transcribe(note());
  assert.equal(t.draft, true);
  assert.equal(t.interpretation, true);
  assert.equal(t.adapter, ADAPTER_CANNED);
  assert.equal(t.mxc, "mxc://hs/cough-0001");
  assert.equal(typeof t.text, "string");
  assert.equal(t.lang, "pcm");
});

test("unknown adapter refuses at construction", () => {
  assert.throws(() => new MedASR({ adapter: "bogus" }), /unknown adapter/);
});

test("live adapter refuses — live-adapter-unverified, never a silent fallback", () => {
  const asr = new MedASR({ adapter: ADAPTER_LIVE });
  assert.throws(() => asr.transcribe(note()), /live-adapter-unverified/);
});

test("commit is refused — draft stays draft", () => {
  const asr = new MedASR();
  assert.throws(() => asr.transcribe(note(), { commit: true }), /commit refuses/);
});

test("orphan audio (no mxc) refuses — the audio is the record", () => {
  const asr = new MedASR();
  assert.throws(() => asr.transcribe(undefined), /orphan — refused/);
  assert.throws(() => asr.transcribe({ mxc: "http://not-audio" }), /orphan — refused/);
});

test("absence is not a value — unknown mxc queues for human listen, stated", () => {
  const asr = new MedASR();
  assert.throws(() => asr.transcribe(note({ mxc: "mxc://hs/nope" })),
    /absence is not a value/);
});

test("transcribeLive and diagnose are stated refusals", () => {
  assert.throws(transcribeLive, MedASRError);
  assert.throws(() => diagnose(), /never diagnoses/);
});

test("census is data", () => {
  const c = new MedASR().census();
  assert.equal(c.version, "medasr@1.0.0");
  assert.equal(c.adapter_declared, ADAPTER_CANNED);
  assert.equal(c.canned_entries, 3);
  assert.equal(c.live_status, "live-adapter-unverified");
  assert.deepEqual(c.adapters.sort(), [ADAPTER_CANNED, ADAPTER_LIVE].sort());
  assert.equal(c.posture.transcribes_live, false);
});
