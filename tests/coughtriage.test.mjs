// coughtriage.test.mjs — a screen-positive flag books a TB screen — it
// never names a disease. Biomarkers declared, never guessed. Untranscribed
// is unscored, never fake-scored.
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  CoughTriage, COUGHTRIAGE_VERSION,
  SCREENING_LEXICON, BIOMARKERS, OUTCOMES,
} from "../packages/coughtriage/coughtriage.js";

const note = (over = {}) => ({ mxc: "mxc://hs/cough-0001", durationS: 42,
                               lang: "pcm", ...over });

test("version stamp", () => assert.equal(COUGHTRIAGE_VERSION, "coughtriage@1.0.0"));

test("lexicon is frozen, five languages", () => {
  assert.equal(Object.isFrozen(SCREENING_LEXICON), true);
  assert.deepEqual(Object.keys(SCREENING_LEXICON).sort(),
    ["en", "ha", "ig", "pcm", "yo"]);
});

test("biomarkers declared, never guessed", () => {
  assert.deepEqual([...BIOMARKERS].sort(), ["dry", "wet", "whoop"]);
  const ct = new CoughTriage();
  const e = ct.intake(note({ biomarkers: ["wet"] }), { patientRef: "p1" });
  assert.deepEqual(e.biomarkersDeclared, ["wet"]);
  assert.equal(e.biomarkerUnobserved, false);
  const e2 = ct.intake(note(), { patientRef: "p2" });
  assert.deepEqual(e2.biomarkersDeclared, []);
  assert.equal(e2.biomarkerUnobserved, true);
  assert.throws(
    () => ct.intake(note({ biomarkers: ["dry-cough"] }), { patientRef: "p3" }),
    /declared, never guessed/);
});

test("no audio, no intake; anonymous is no screening", () => {
  const ct = new CoughTriage();
  assert.throws(() => ct.intake({ lang: "en" }, { patientRef: "p1" }),
    /the audio is the record/);
  assert.throws(() => ct.intake(note(), {}),
    /anonymous screening is no screening/);
  assert.throws(() => ct.intake(note({ lang: "fr" }), { patientRef: "p1" }),
    /no lexicon/);
});

test("screen-positive pidgin cough books a TB screen — never names a disease", () => {
  const ct = new CoughTriage();
  // canned cough-0001: "cough don dey reach two weeks, e dey worse for night"
  const e = ct.intake(note(), { patientRef: "p4" });
  assert.equal(e.priority, "screen-positive");
  assert.equal(e.outcome, "book-tb-screen");
  assert.equal(e.flagsFired.includes("cough don dey reach two weeks"), true);
  assert.equal(e.transcriptDraft, true);
  assert.equal(typeof e.transcriptChars, "number");
  assert.equal(e.transcriptText, undefined); // chars counted, never stored
});

test("coughing blood (en) screens positive with the phrase named", () => {
  const ct = new CoughTriage();
  const e = ct.intake(note({ mxc: "mxc://hs/cough-0002", lang: "en" }),
    { patientRef: "p5" });
  assert.equal(e.outcome, "book-tb-screen");
  assert.equal(e.flagsFired.includes("cough blood"), true);
});

test("no screening flag means routine", () => {
  const ct = new CoughTriage();
  const e = ct.intake(note({ mxc: "mxc://hs/refill-0003", lang: "en" }),
    { patientRef: "p6" });
  assert.equal(e.priority, "routine");
  assert.equal(e.outcome, "routine");
  assert.equal(e.flagsFired.length, 0);
});

test("whoop declared books a screen outright", () => {
  const ct = new CoughTriage();
  const e = ct.intake(note({ mxc: "mxc://hs/refill-0003", lang: "en",
                             biomarkers: ["whoop"] }),
    { patientRef: "p7" });
  assert.equal(e.whoopDeclared, true);
  assert.equal(e.outcome, "book-tb-screen");
});

test("unscored on ASR absence — human listen, stated, never fake-scored", () => {
  const ct = new CoughTriage();
  const e = ct.intake(note({ mxc: "mxc://hs/absent" }), { patientRef: "p8" });
  assert.equal(e.priority, "unscored");
  assert.match(e.note, /queued for human listen, stated/);
});

test("outcomes are the three stated bands only", () => {
  assert.deepEqual([...OUTCOMES].sort(), ["book-tb-screen", "routine", "unscored"]);
});

test("screening board counts by band — k-anonymity, no patient refs", () => {
  const ct = new CoughTriage();
  ct.intake(note(), { patientRef: "a" });                        // screen-positive
  ct.intake(note({ mxc: "mxc://hs/cough-0002", lang: "en" }),
    { patientRef: "b" });                                        // screen-positive
  ct.intake(note({ mxc: "mxc://hs/refill-0003", lang: "en" }),
    { patientRef: "c" });                                        // routine
  ct.intake(note({ mxc: "mxc://hs/absent" }),
    { patientRef: "d" });                                        // unscored
  const board = ct.screeningBoard();
  assert.equal(board["screen-positive"], 2);
  assert.equal(board.routine, 1);
  assert.equal(board.unscored, 1);
  assert.equal(JSON.stringify(board).includes("patient"), false);
});

test("census is data — posture all false, ASR seam nested", () => {
  const c = new CoughTriage().census();
  assert.equal(c.version, "coughtriage@1.0.0");
  assert.deepEqual(c.lexicon_langs, ["en", "ha", "ig", "pcm", "yo"]);
  assert.equal(c.lexicon_phrases, 5 + 3 + 2 + 2 + 2);
  assert.deepEqual([...c.biomarkers].sort(), ["dry", "wet", "whoop"]);
  assert.equal(c.posture.diagnoses, false);
  assert.equal(c.posture.biomarker_guessed, false);
  assert.equal(c.posture.screened_in_silence, false);
  assert.equal(c.posture.audio_dropped, false);
  assert.equal(c.posture.live_asr_verified, false);
  assert.equal(c.asr.version, "medasr@1.0.0");
});
