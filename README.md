# Veil — Client-Side PII Redaction Platform

> **Redact sensitive data before it ever leaves your browser. Zero uploads. Zero trust required.**

Veil is a privacy-first PII detection and redaction studio paired with a developer landing page. All regex matching, checksum validation (Luhn & Verhoeff), normalization, diff highlighting, and file exports run **100% locally** inside your browser tab and an isolated Web Worker—zero backend, zero API keys, and zero network egress carrying user input.

---

## Quick Start

```bash
npm install
npm run dev
```

Run the automated unit tests (Node v22+ native TypeScript runner):

```bash
npm test
```

Build for production:

```bash
npm run build
```

---

## Architecture

- **UI Layer (`src/components/`)**: React 19 + TypeScript + Tailwind CSS v4 adhering to strict surface tokens (`#050507` base, `#0B0D12` surface, `#12151E` elevated, frosted `backdrop-filter: blur(16px)` panels, cyan `#22D3EE` → violet `#8B5CF6` focal accents).
- **Detection & Redaction Engine (`src/engine/piiEngine.ts`, `src/engine/validators.ts`)**: Pure, deterministic TypeScript modules with zero DOM or network dependencies.
- **Background Processing (`src/worker/piiWorker.ts`)**: Runs redaction inside a dedicated module Web Worker so files up to **5 MB** never block the main UI thread. For inputs exceeding 140,000 characters, the diff viewer uses line-windowed pagination while Copy & Export always operate on the full sanitized document.
- **Memory & Storage Discipline**:
  - Zero `fetch`, `XMLHttpRequest`, `navigator.sendBeacon`, or `WebSocket` calls on user data.
  - Zero writes of raw input or Key Maps to `localStorage`, `sessionStorage`, or `document.cookie`.
  - React renders all user-supplied text strictly as escaped text nodes (never `innerHTML` or `dangerouslySetInnerHTML`).

---

## Detection Patterns & Validators

| Category | Pattern Scope | Deterministic Validator |
| :--- | :--- | :--- |
| **Credit Card** | 13–19 digits (contiguous, `4-4-4-4`, `4-6-5`, `4-4-4-4-3` with space or `-`) | Mandatory **Luhn (mod 10)** check; rejects all-zero strings and failed checksums |
| **PAN** | `^[A-Z]{5}[0-9]{4}[A-Z]$` with word-alphanumeric lookarounds | 4th character must belong to `{P, C, H, A, B, G, J, L, F, T}` |
| **Aadhaar** | 12 digits (`XXXX XXXX XXXX`, `XXXX-XXXX-XXXX`, or contiguous) | First digit cannot be `0` or `1`, plus **Verhoeff (D5)** checksum |
| **Email** | RFC 5322-style local + domain with `+` tags and subdomains | Rejects consecutive dots (`..`) in local part |
| **IPv4 / IPv6** | Dotted quads & full/compressed IPv6 (with optional IPv4-mapped tail) | IPv4 octets strictly `0–255` without leading zeros; IPv6 rejects timestamps (`12:34:56`) and MACs |
| **Phone** | `+CC` international (`+1-800-555-0199`, `+91 9876543210`), `098765-43210`, 10-digit `[6-9]` | Lookarounds prevent matching slices inside longer digit sequences |

### Luhn Implementation
`validateLuhn(digits)` in `src/engine/validators.ts` scans right-to-left, doubling every second digit (subtracting 9 if `> 9`), and accepts iff `sum % 10 === 0` for 13–19 non-zero digits. Failed candidates (e.g. `1234 5678 9012 3456`) increment `audit.rejected.card`.

### Verhoeff Implementation
`validateVerhoeff(digits)` uses the dihedral group $D_5$ multiplication table (`VERHOEFF_D`), position permutation table (`VERHOEFF_P`), and right-to-left cumulative state `c = D[c][P[i % 8][digit]]`, accepting iff `c === 0`. UIDAI rules additionally reject any 12-digit candidate starting with `0` or `1`.

---

## Edge-Case Decisions

1. **Conflict Resolution Priority**: Spans are resolved in strict priority order:
   `Credit Card > PAN > Aadhaar > Email > IP > Phone`
   Within the same priority tier, longer matches win; overlapping lower-priority spans are discarded in $O(N)$ linear merge time so no span is ever double-redacted.
2. **Preventing 12-Digit Aadhaar Matches Inside 16-Digit Order IDs**: Aadhaar lookarounds (`(?<!\d{4}[ -])` and `(?![ -]\d{4})`) block matching 12-digit prefixes/suffixes inside invalid 16-digit grouped numbers like `1234 5678 9012 3456`.
3. **CSV Structural Integrity**: Redaction replaces exact character spans in place without re-serializing CSV cells, preserving commas, surrounding quotes, and `\r\n` / `\n` newlines.
4. **Pseudonym Normalization**:
   - **Email**: lowercased (`John@Example.com` and `john@example.com` → `EMAIL_01`)
   - **Card / Aadhaar**: non-digits stripped (`4111-1111-1111-1111` and `4111 1111 1111 1111` → `CARD_01`)
   - **Phone**: punctuation stripped; regional Indian variants (`+91 9876543210`, `098765-43210`, `9876543210`) normalize to `+919876543210`
   - **IPv6**: expanded to canonical 8-hextet lowercase form
5. **Partial Masking Rules**:
   - Email: `j***@domain.com`
   - Phone: preserves country prefix if present, masks subscriber digits except last 4 (`+91 XXXXXX3210`, `+1-XXX-XXX-0199`)
   - Card / Aadhaar: preserves grouping separators and last 4 digits (`XXXX-XXXX-XXXX-1234`, `XXXX XXXX 9012`)
   - PAN: middle-masked (`ABXXX1234Z`)
   - IPv4: `192.168.XXX.XXX`

---

## How to Verify Zero Network Traffic in DevTools

1. Open Veil in Chrome, Edge, or Firefox.
2. Open **DevTools** (`F12`) → **Network** tab and check **Preserve log**.
3. Clear the network log after fonts finish loading.
4. Click **Load Sample Noisy Data**, toggle redaction modes, upload a local `.csv` or `.txt` file, copy output, and download `audit_log.json`.
5. Confirm **0 network requests** are recorded (or toggle **Offline** in the DevTools Network throttling dropdown and verify everything continues working).

---

## Built-In Test Verification

- Run `npm test` to execute `tests/piiEngine.test.ts` (asserting Luhn valid/invalid cases, IPv4 `192.168.1.999` rejection, Aadhaar `0`/`1` prefix and Verhoeff rejection, PAN invalid 4th-char rejection, pseudonym normalization, CSV preservation, audit log purity, and throughput).
- Inside the live UI under **Audit & Exports**, click **Run Built-in Validator Self-Tests** (or call `window.__VEIL_RUN_TESTS__()` in the browser console) to execute the verification suite interactively.
