# howUdeyChat

**The sovereign patient channel** — a WhatsApp-alternative for healthcare
that a ministry, state, or NGO owns end-to-end. Not a go-to-market play:
the backup that keeps care running if WhatsApp is ever banned, throttled,
or turned into leverage against a developing country.

Android · iOS · PWA — one codebase. Offline-first. Security-first.
Speaks English, Naija (Pidgin), Hausa, Yorùbá, Igbo.

## What it does

- **Chat with your clinic** over a self-hosted [Matrix](https://matrix.org)
  homeserver (Synapse/Dendrite, Apache-2.0) — no Meta, no foreign platform
  in the critical path.
- **Rich content, not just text**: photos (x-rays, wound checks), voice
  notes, video, files, **live-style location sharing**, and structured
  health artifacts — appointment cards, prescriptions, facility pins with
  maps.
- **Zero-tile offline maps**: locations render on canvas — no tile server,
  no CDN, no Google. Maps work where the network doesn't.
- **Built for 2G and worse**: queue-first sending (durable before network),
  idempotent retries with backoff, cache-first media (a downloaded x-ray
  opens in airplane mode), the whole app shell precached.
- **Store-and-forward relay** (Go) for clinic hotspots and LGA hubs:
  patients keep chatting on the LAN when the internet drops; the relay
  spools outbound messages to disk (HMAC integrity) and replays them in
  order on recovery.
- **The clinic side already exists**: [OpenHealth OS](../openhealthOS)'s
  channel gateway (ADR-0038) speaks this same protocol, so booking,
  coverage checks, results, and wellness logging work identically on
  WhatsApp and howUdeyChat — patients migrate by installing an app, not by
  changing behaviour.

## Layout

```
packages/matrix-lite/   clean-room Matrix client core (JS/TS types, no SDK)
packages/sign/          shared HMAC-SHA256 signing on WebCrypto
packages/artifacts/     actionable health artifacts (one-tap confirm/reschedule)
packages/consent-gate/  scoped, expiring, revocable contact grants (fail-closed)
packages/triage/        on-device multilingual triage with red-flag escalation
packages/adherence/     medication adherence loops -> lakefeed contract events
packages/verify/        signed staff badges, HUC1 QR, offline verification
packages/carecircle/    family proxy rooms, one-level delegation, expiring scopes,
                        magic-link onboarding (magiclink.js), care-load fairness
                        ledger (ledger.js, signed entries + minimal settlement)
packages/kiosk/           one-screen patient view: meds, appointment, I'm-okay
packages/monitor/         passive monitoring: missing-signal alerts, escalation
                        ladder (signed acks, climbs to the clinic), composite HA
                        rules (rules.js) · Home Assistant bridge (ha_adapter.js —
                        mosquitto_sub owns the MQTT wire, we own the translation)
packages/broadcast/     cohort campaigns with quiet hours and honest tallies
packages/shredder/      per-thread retention TTL, content-free audit, panic wipe
packages/bulletin/      signed offline clinic notices (hours/outbreak/stock)
packages/domainpack/    generalized seam contract: worklists in, field reports out, any sector
packages/identity/      phone-number identity, OTP verification, private hashed discovery
packages/wagateway/     WhatsApp Business Cloud API gateway (honest spike without creds)
packages/voicenote/     first-class voice notes: duration cap, language tag, honest transcripts
packages/otpchannel/    pluggable OTP delivery (SMS/USSD/tablet), honest spike without a provider
packages/pushlane/       push lanes as registry entries: ntfy sovereign + FCM optional, token TTL
packages/ladder/         channel ladder: corridor plans as data, stated escalation, costed ledger
packages/ussdwire/       USSD aggregator wire + single-use resume tokens for telco session drops
packages/flashcall/      missed-call verification for zero-balance phones
packages/deliverysla/    per-lane delivery SLAs; stuck messages escalate; floored corridor stats
packages/e2eetrust/      device identity, SAS verification, care-circle social recovery
packages/mediagov/       compression tiers with diagnostic floors; stated data budgets
packages/d2drelay/       opportunistic device-to-device sync protocol (BLE/Nearby binding)
packages/voicetriage/    store-and-forward voice triage with per-language red flags
packages/medasr/         medical ASR seam — live stated unverified, canned pinned data, DRAFT transcripts
packages/coughtriage/    cough screening triage — 5-lang TB lexicon, declared biomarkers, never diagnosis
apps/pwa/               the app — service worker, offline shell, i18n, renderers
apps/console/           staff console — claim escalations, chat/call patients
apps/android/           Capacitor shell (build notes)
apps/ios/               Capacitor shell (build notes)
relay/                  Go store-and-forward relay (clinic hotspot / LGA edge)
+ mesh.go: relay-to-relay forwarding with HMAC hop chain
admin/                  Go provisioning & management service (registration desk)
core/huc-core/          Rust crypto/util core — SHA-256, HMAC, ct-compare (pure std)
demo/                   offline-chat: e2e against a simulated Nigerian network
tests/                  node unit tests (sync, outbox, media, artifacts, i18n)
docs/architecture/      ADRs
```

## Verify it yourself

```sh
node --test tests/                 # unit tests
(cd relay && go test ./...)        # relay: spool, replay, tamper-quarantine
(cd admin && go test ./...)        # admin: provision, fail-closed activation, revoke
(cd core/huc-core && cargo test)   # crypto vectors
sh demo/offline-chat.sh            # e2e: up → down → recovery, rich content
```

## Phase 2 (shipped): closing the WhatsApp gap

- **E2EE** ([ADR-0005](docs/architecture/adr-0005-e2ee.md)): Megolm-shaped
  group sessions on WebCrypto AES-256-GCM + HKDF ratchet — the homeserver
  holds ciphertext only; key share rides `m.room_key` to-device; outbox
  never holds cleartext; out-of-order safe. Portable Rust envelope cipher
  (AES-256-CTR + HMAC, NIST vectors) in `core/huc-core`.
- **Voice/video calls** ([ADR-0006](docs/architecture/adr-0006-calls.md)):
  `m.call.*` signaling + WebRTC, TURN-configurable for CGNAT reality,
  injected-RTC seam so the state machine is fully unit-tested.
- **Social semantics** ([ADR-0007](docs/architecture/adr-0007-social-semantics.md)):
  reactions, redaction, read receipts, typing — the care-relevant ones only.
- Why Matrix and not Signal: [docs/signal-vs-matrix.md](docs/signal-vs-matrix.md)

```sh
sh demo/phase2.sh   # e2e: E2EE roundtrip, call signaling, reactions
sh demo/phase3.sh   # e2e: group calls, editing, device sync
```

## Phase 3 (shipped): scale + daily-use polish

- **Group calls** ([ADR-0008](docs/architecture/adr-0008-group-calls-sfu.md)):
  MSC3401-shaped — the room is the call, `m.call.member` state converges on
  flaky links, deterministic focus agreement, operator-run SFU seam
  (LiveKit, Apache-2.0), TURN-configured for CGNAT.
- **Call UI**: incoming-call overlay, answer/mute/video/hang-up, in all five
  languages; 1:1 calls from any thread header.
- **Multi-device** ([ADR-0009](docs/architecture/adr-0009-multi-device-push-editing.md)):
  new phone adopts E2EE sessions via a one-time transfer key (sealed
  payload, ratchet continues, wrong key fails closed).
- **Web Push**: content-free nudge → sync → render locally; optional FCM on
  Android, graceful without Play services.
- **Message editing** (`m.replace`): safety-critical corrections with audit
  trail and plain-text fallback.

## Phase 4 (shipped): provisioning & management

Patient onboarding ([ADR-0010](docs/architecture/adr-0010-provisioning-admin.md))
is clinic-assisted, end to end, in `admin/` (std-only Go):

1. **Registration desk** — operator calls `POST /v1/provision` with the patient
   ID + phone; the service verifies both against the OpenHealth registry
   (fail-closed: unknown patient or phone mismatch → 404), creates the Matrix
   account via Synapse shared-secret registration, and prints a card with
   username + one-time setup code. Only the code's SHA-256 hash is stored.
2. **Patient activates at home** — `POST /v1/activate` with username + patient
   ID + phone + setup code + chosen PIN. Every failure is the same 404 (no
   oracle); success sets the PIN with `logout_devices: true` and burns the
   code (single-use).
3. **Management** — `GET /v1/accounts`, `POST /v1/revoke` (lost phone →
   homeserver deactivation). Homeserver down? Creates/revokes spool to disk
   and replay until they land. Every action hits an append-only `audit.log`.

```sh
sh demo/admin.sh   # e2e: provision → activate → fail-closed paths → revoke
```

## Phase 5 (shipped): staff engagement

A nurse or doctor engages a patient as a peer on the same homeserver
([ADR-0011](docs/architecture/adr-0011-staff-engagement.md)):

- **Staff provisioning** — `POST /v1/staff/provision` gated against the
  professional registry: licence number + role + phone must all match
  (MDCN/NMCN/CHW rosters). Roles are a closed set (`doctor|nurse|chw|admin`);
  activation is the same fail-closed single-use-code flow as patients.
- **Escalation queue** — patient app or triage bot calls `POST /v1/escalate`;
  staff poll `/v1/queue`; first claim wins (409 for latecomers), only the
  claimer resolves. Queue persists across restarts.
- **Staff console** (`apps/console/`) — sign in, see waiting patients, claim,
  chat + voice/video call in the patient's room, resolve. Built on the same
  matrix-lite core as the patient app: engagement is a room, not a feature.

```sh
sh demo/phase5.sh   # e2e: licence gate → activate → escalate → claim → chat → resolve
```

## Phase 6 (shipped): power & memory budgets

The patient device is a budget Android phone on an unreliable grid; battery
and storage are clinical resources ([ADR-0012](docs/architecture/adr-0012-power-and-memory-budgets.md)):

- **Idle-adaptive sync** — foreground long-polls grow 30s → 90s while the
  account is quiet; activity snaps back to 30s.
- **Background short-polls** — app hidden ⇒ `timeout=0` polls every 30s
  (radio sleeps between checks); real-time background delivery rides the
  WebPush pusher, not the sync loop.
- **Timeline pruning** — newest 500 events per room, every 5 min; the
  server holds the archive, the phone holds the window.
- **Media LRU cache** — 50MB byte cap, least-recently-used evicted on every
  insert.
- **Bounded ciphertext parking** — undecryptable map capped at 500.
- **Telemetry hooks** — `onTelemetry` counters prove the budget on real
  devices (opt-in, clinical-detail-free).

```sh
node --test tests/   # 32 checks incl. the power/memory budget suite
```

## Phase 7 (shipped): ten patient-channel innovations (ADR-0013)

Actionable appointment cards (signed, idempotent, one-tap confirm) ·
consent-gated clinician contact (scoped, expiring, fail-closed) · on-device
multilingual triage with red-flag escalation · medication adherence loops
feeding OpenHealth chronic registries in the lakefeed contract · signed
staff badges with HUC1 QR (offline-verifiable, anti-fraud) · care circles
with one-level proxy grants and magic-link invites (signed, scoped,
expiring, one-time — a member joins without creating an account) · kiosk
mode — one screen: today's meds, next appointment, one-tap I'm-okay ·
care-load ledger — signed visit/expense/task entries, fairness report with
minimal settlement (the cared-for person is the beneficiary, never a debtor) ·
refill relay — low-stock plans become claimable signed tasks, collection only
by the claimant · visit roster with coverage-gap detection · voice-note digests
(en + pcm scripts for the TTS layer, alerts read first, quiet days honest) ·
bereavement & handover — owner-only close, final settlement, all grants
revoked, signed content-minimal receipt ·
passive monitoring — a missed morning check-in or 4h-overdue med alerts the
receive_results circle; no signal history is itself an alert, never quiet ·
escalation ladder — one member at a time, signed acks, silence climbs to the
clinic · HA composite rules — night wandering, unattended stove, possible-fall
(family-laddered, precision stated), hub-offline gating (hub silence is never
patient silence), med-cabinet cross-check (remind in-home first) ·
cohort broadcast campaigns with quiet hours ·
retention shredder + panic wipe with content-free audit · signed offline
health bulletins · relay mesh — a stranded clinic spool hops to a peer
relay over an HMAC-chained handoff.

## Phase 8 (shipped): domain packs — one client, any sector

`packages/domainpack/` generalizes the seam pattern the health build proved
(structured NDJSON lines: worklists in, field reports out, fail-closed
validation) into a loadable pack contract — so the same client serves
agriculture, cooperatives, education, logistics without forking the app.
A pack is data (domain, version, inbound/outbound kinds with required
fields); the engine enforces the contract: unversioned seams refuse,
version mismatches refuse, missing fields reject loudly with counts,
absence is never defaulted into a value. Ships with two seed packs —
agriculture extension (field reports, market prices, officer worklists,
advisories) and cooperative (dues worklists, contribution lines for
reconciliation, meeting notices, attendance) — 8 contract tests prove the
pattern holds outside health. See ADR-0015.

corridor key rotation — dual-secret 7-day grace so a downed peer is a phone call not an outage, old-key intakes counted and surfaced, runbook at docs/runbooks/corridor-key-rotation.md (5 Go tests) · OTP delivery channels — pluggable SMS/USSD/tablet providers, refuses to pretend without one, codes 5-minute TTL and one-time, audit log stores hashed phone only (8 tests) ·
## Phase 9 (shipped): universal client (ADR-0016)

relay federation — bilateral corridors between sovereign deployments,
per-pair secrets, origin-path loop prevention, quarantine on bad MAC /
unknown peer / sender mismatch (7 Go tests) · phone identity with private
discovery — E.164 + OTP-verified registration, HMAC-hashed opt-in
discovery that answers but can never be listed, rate-limited against
enumeration (7 tests) · WhatsApp Business gateway — meet users where they
are: template sends, verified webhooks, sent ≠ delivered ≠ read kept
honest, unconfigured refuses loudly (7 tests) · voice notes — first-class
m.audio with duration cap, required language (en/pcm/ha/yo/ig), honest
transcript states, hold-to-record UX spec (6 tests) ·

## Phase 10 (shipped): robustness wave — the honest gaps closed

**wagateway@1.1.0** — webhook idempotency (Meta retries dedupe), status
monotonicity (sent < delivered < read, `failed` terminal, backwards walks
recorded as anomalies, never applied), four-eyes `TemplateRegistry`
(per-language variants, unratified templates refuse before Meta ever sees
them), media upload, declared `MessagingTier` caps named at refusal ·
**pushlane@1.0.0** — push as four-eyes registry entries: self-hosted ntfy
(the sovereign lane) + optional FCM; 90-day token TTL with stated eviction;
dead tokens reaped on 410; push carries a nudge + opaque ref, never
clinical content; "sent" never claimed as "delivered" · **ladder@1.0.0** —
channel ladder: corridor plans as data (push → whatsapp → sms → ussd with
declared ack windows and costs); every escalation reason recorded ON the
message record; unconfirmed never success; per-corridor cost ledger with
sha256 statements · **ussdwire@1.0.0** — aggregator registry (callback
field mapping as data), cumulative-text chain parsing, HMAC-signed
single-use resume tokens for the telco's 30–60s session drops ·
**flashcall@1.0.0** — missed-call verification for zero-balance phones:
the CLI pool is real numbers, the number IS the code, 3 guesses then
burned, one-shot · **deliverysla@1.0.0** — per-lane declared SLAs;
stuck-at-sent escalates exactly once naming lane/wait/SLA/target; corridor
stats suppressed below k-floor 5 · **e2eetrust@1.0.0** — ECDSA device
identities, SAS ceremony (MITM key-swap changes the emojis; confirmation
is a human act), trust list gating key-share, care-circle social recovery
(quorum 3 pre-nominated vouchers + officer countersign; voucher never
countersigns; old device revoked-lost) · **mediagov@1.0.0** — compression
tiers with diagnostic floors (a blurry wound photo refuses), per-plan
daily data budgets with stated exhaustion · **bg-sync@1.0.0** — capability
detected not assumed (one-shot/periodic/foreground-poll), battery budget
with stated deferral · **d2drelay@1.0.0** — opportunistic device-to-device
anti-entropy over injectable links (BLE/Nearby binding deployment-side):
manifest exchange, checksum-verified payloads, hop horizon 4, chaos-tested
drops · **voicetriage@1.0.0** — voice-note triage: the audio is the record,
untranscribed queues for human listen (stated), red-flag lexicon per
language, duty board emergencies-first · **medasr@1.0.0** — medical
speech-recognition seam: live transcription stated unverified (never a
silent fallback), canned transcripts pinned operator-ratified data keyed
by mxc ref, every transcript a DRAFT interpretation (commit refuses),
absence is not a value · **coughtriage@1.0.0** — cough screening triage:
five-language TB-screen lexicon with the fired phrase named, acoustic
biomarkers declared never guessed, whoop screens positive outright,
screening books a test never names a disease, k-anonymity duty board ·
**CI**: mobile-build workflow
produces the Android APK per push (JS suite gates the build); iOS sync
verified unsigned (signing is release-side, stated).

Suite: 217 node tests across 29 files + Go relay green (incl. -race).

## Doctrine

- **Compose, don't fork.** Homeserver is off-the-shelf Apache-2.0; our code
  is the client, the relay, and the grammar.
- **Zero third-party runtime dependencies** in the core. Capacitor
  (Apache-2.0) only at the shell boundary.
- **BSL/SSPL/Elastic-licensed code is never embedded** — re-implemented
  clean-room instead.
- **Every language boundary is a tested contract.**

Licence: Apache-2.0. See [SECURITY.md](SECURITY.md) for the security model.
