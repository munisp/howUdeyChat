/* medasr.js — MedASR seam: medical speech recognition as a stated
 * refusal, never a silent gap.
 *
 * Google's MedASR showed medical dictation can beat generic ASR on
 * clinical vocabulary. But howUdeyChat deployments are offline-first
 * and low-bandwidth: a live transcription endpoint is a network call
 * the village clinic cannot guarantee. So the seam is honest:
 *
 * Doctrine:
 * - THE AUDIO IS THE RECORD: every transcript carries the mxc ref of
 *   the audio it interprets; a transcript without its audio is an
 *   orphan, refused.
 * - LIVE IS UNVERIFIED, STATED: the live adapter refuses with
 *   "live-adapter-unverified" — never a silent fallback to a canned
 *   answer pretending to be live.
 * - CANNED IS DATA: canned transcripts are operator-ratified pinned
 *   data keyed by mxc ref; an unknown mxc refuses — absence is not a
 *   value — and the note queues for human listen (voicetriage's
 *   "unscored" band), never fake-scored.
 * - A TRANSCRIPT IS AN INTERPRETATION: transcripts are DRAFT, marked
 *   as interpretation, never the record; commit=true refuses.
 * - NEVER DIAGNOSES: diagnosis is a stated refusal entry point.
 */

export const MEDASR_VERSION = "medasr@1.0.0";

export const ADAPTER_CANNED = "stdlib-canned";
export const ADAPTER_LIVE = "medasr-live";

export class MedASRError extends Error {}

/* Pinned operator-ratified canned transcripts — data, not inference.
 * Keys are mxc refs; the map ships empty and deployments pin their
 * own fixtures. Deterministic: the same mxc always yields the same
 * transcript. */
export const CANNED_TRANSCRIPTS = Object.freeze({
  "mxc://hs/cough-0001": "cough don dey reach two weeks, e dey worse for night",
  "mxc://hs/cough-0002": "I dey cough blood small since morning",
  "mxc://hs/refill-0003": "I need my routine drug refill",
});

export const POSTURE = Object.freeze({
  transcribes_live: false,
  emits_confidence: false,
  diagnoses: false,
  silent_fallback: false,
  transcript_is_record: false,   // interpretation, never the record
});

export function transcribeLive() {
  throw new MedASRError(
    "live-adapter-unverified: no live MedASR endpoint has been " +
    "verified against this deployment — a silent fallback is a " +
    "transcript nobody verified");
}

export function diagnose() {
  throw new MedASRError(
    "a transcript service never diagnoses — triage is not diagnosis");
}

export class MedASR {
  constructor({ adapter = ADAPTER_CANNED, canned = CANNED_TRANSCRIPTS } = {}) {
    if (![ADAPTER_CANNED, ADAPTER_LIVE].includes(adapter)) {
      throw new MedASRError(`unknown adapter: ${adapter}`);
    }
    this.adapter = adapter;
    this.canned = canned;
  }

  /* note: { mxc, lang, ... } — the audio is the record, always. */
  transcribe(note, { commit = false } = {}) {
    if (!note || !note.mxc || !note.mxc.startsWith("mxc://")) {
      throw new MedASRError(
        "a transcript without its audio is an orphan — refused");
    }
    if (commit) {
      throw new MedASRError(
        "a transcript is DRAFT — an interpretation, never the record; " +
        "commit refuses");
    }
    if (this.adapter === ADAPTER_LIVE) transcribeLive();
    const text = this.canned[note.mxc];
    if (text === undefined) {
      throw new MedASRError(
        `no canned transcript for ${note.mxc} — absence is not a ` +
        "value; queue for human listen, stated");
    }
    return { mxc: note.mxc, lang: note.lang || null, text, draft: true,
             adapter: this.adapter, interpretation: true };
  }

  census() {
    return {
      package: "medasr",
      version: MEDASR_VERSION,
      adapters: [ADAPTER_LIVE, ADAPTER_CANNED],
      adapter_declared: this.adapter,
      canned_entries: Object.keys(this.canned).length,
      posture: { ...POSTURE },
      live_status: "live-adapter-unverified",
    };
  }
}
