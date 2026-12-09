/* coughtriage.js — cough-biomarker screening triage: a persistent
 * cough is a screening question, never a diagnosis.
 *
 * TB kills quietly in low-bandwidth villages: two weeks of cough,
 * night sweats, coughing blood — the screening flags are well known,
 * but the patient describes them in Hausa, Yoruba, Igbo, or Pidgin,
 * and the transcript arrives hours later over a mesh relay. This
 * package screens the cough voice note for those flags and routes
 * screen-positive notes to a TB-screen booking — a screening
 * outcome, NEVER a diagnosis.
 *
 * Doctrine:
 * - SCREENING IS NOT DIAGNOSIS: outcomes are "book-tb-screen" |
 *   "routine" — a screen-positive flag books a test, it never names
 *   a disease.
 * - BIOMARKERS ARE DECLARED, NEVER GUESSED: acoustic biomarker flags
 *   (wet/dry, whoop) arrive as operator-recorded data on the note; an
 *   unobserved biomarker is stated "unobserved", never assumed.
 * - THE AUDIO IS THE RECORD: intake refuses without the mxc ref.
 * - THE LEXICON IS FOUR-EYES DATA: screening phrases are a closed
 *   registry per language; matching is exact-phrase and the verdict
 *   names WHICH phrase fired; a language without a lexicon refuses —
 *   screened in silence is malpractice.
 * - MEDASR IS THE TRANSCRIPT SEAM: transcripts come through the
 *   medasr package; live transcription is stated unverified, canned
 *   transcripts are pinned data.
 * - k-ANONYMITY ON THE BOARD: the screening board reports counts by
 *   band, never a per-patient list to a non-clinical screen.
 */

import { MedASR, MedASRError, CANNED_TRANSCRIPTS,
         ADAPTER_CANNED } from "../medasr/medasr.js";

export const COUGHTRIAGE_VERSION = "coughtriage@1.0.0";

/* Screening lexicon: TB-screen and pertussis-screen phrases per
 * language. Closed data — a phrase not in the registry never screens
 * positive, and an empty registry for a language refuses at intake. */
export const SCREENING_LEXICON = Object.freeze({
  en: ["cough two weeks", "coughing blood", "cough blood",
       "night sweats", "whooping cough"],
  pcm: ["cough don dey reach two weeks", "I dey cough blood",
        "night sweat dey soak me"],
  ha: ["kwarari yana da maka biyu", "yana kwarar jini"],
  yo: ["iko ti le di osu kan", "o n tu eje"],
  ig: ["uko kwa aboro izu ano", "o na-kwak obara"],
});

/* Declared acoustic biomarkers — recorded by an operator or a
 * verified device, never inferred here. */
export const BIOMARKERS = Object.freeze(["wet", "dry", "whoop"]);

export const OUTCOMES = Object.freeze(["book-tb-screen", "routine",
                                       "unscored"]);

export class CoughTriageError extends Error {}

export class CoughTriage {
  constructor({ langs = Object.keys(SCREENING_LEXICON),
                asr = new MedASR({ adapter: ADAPTER_CANNED }) } = {}) {
    for (const l of langs) {
      if (!SCREENING_LEXICON[l] || SCREENING_LEXICON[l].length === 0) {
        throw new CoughTriageError(
          `no screening lexicon for ${l} — stated`);
      }
    }
    this.langs = langs;
    this.asr = asr;
    this.queue = [];
  }

  /* note: { mxc, durationS, lang, biomarkers|null } — biomarkers are
   * declared data; unobserved is stated, never guessed. Transcripts
   * come THROUGH the medasr seam; a note without a canned transcript
   * is "unscored" — queued for human listen, never fake-screened. */
  intake(note, { patientRef } = {}) {
    if (!note || !note.mxc || !note.mxc.startsWith("mxc://")) {
      throw new CoughTriageError(
        "the audio is the record — intake refuses without it");
    }
    if (!patientRef) {
      throw new CoughTriageError(
        "patient ref required — anonymous screening is no screening");
    }
    if (!this.langs.includes(note.lang)) {
      throw new CoughTriageError(
        `lang ${note.lang} has no lexicon — screened in silence is ` +
        "malpractice");
    }
    const biomarkers = note.biomarkers || [];
    for (const b of biomarkers) {
      if (!BIOMARKERS.includes(b)) {
        throw new CoughTriageError(
          `unknown biomarker: ${b} — declared, never guessed`);
      }
    }
    const entry = { patientRef, mxc: note.mxc, lang: note.lang,
                    durationS: note.durationS,
                    biomarkersDeclared: biomarkers,
                    biomarkerUnobserved: biomarkers.length === 0,
                    receivedAt: Date.now() };

    let transcript;
    try {
      transcript = this.asr.transcribe(note);
    } catch (err) {
      if (err instanceof MedASRError) {
        entry.priority = "unscored";
        entry.note = "no transcript — queued for human listen, stated";
        this.queue.push(entry);
        return entry;
      }
      throw err;
    }
    const text = transcript.text.toLowerCase();
    const fired = SCREENING_LEXICON[note.lang]
      .filter(p => text.includes(p.toLowerCase()));
    entry.transcriptDraft = true;              // interpretation, never the record
    entry.transcriptChars = text.length;       // chars, never the text itself
    entry.flagsFired = fired;                  // WHICH phrase fired — auditable
    entry.whoopDeclared = biomarkers.includes("whoop");
    if (fired.length || entry.whoopDeclared) {
      entry.priority = "screen-positive";
      entry.outcome = "book-tb-screen";
    } else {
      entry.priority = "routine";
      entry.outcome = "routine";
    }
    this.queue.push(entry);
    return entry;
  }

  /* Screening is not diagnosis — the refusal is an entry point so it
   * is auditable. */
  diagnose() {
    throw new CoughTriageError(
      "a screen-positive flag books a TB screen — it never names a " +
      "disease");
  }

  /* The screening board: counts by band, never a per-patient list on
   * a non-clinical screen. */
  screeningBoard() {
    const bands = {};
    for (const e of this.queue) {
      bands[e.priority] = (bands[e.priority] || 0) + 1;
    }
    return bands;
  }

  census() {
    return {
      package: "coughtriage",
      version: COUGHTRIAGE_VERSION,
      lexicon_langs: this.langs.slice().sort(),
      lexicon_phrases: this.langs.reduce(
        (n, l) => n + SCREENING_LEXICON[l].length, 0),
      biomarkers: [...BIOMARKERS],
      outcomes: [...OUTCOMES],
      asr: this.asr.census(),
      posture: {
        diagnoses: false,
        biomarker_guessed: false,
        screened_in_silence: false,
        audio_dropped: false,
        live_asr_verified: false,
      },
    };
  }
}
