# 05 — Statement import (PDF → AI)

Used in onboarding step 1 and any time from **Spending → Import statement**.

## Flow
```
Upload PDF(s)
  → server: extract text (unpdf)
  → redact personal info
  → Gemini: structured extraction (JSON schema)
  → validate (Zod) + balance check
  → discard file & raw text
  → client: swipe cards to confirm categories
  → save transactions → detect recurring → report
```

## 1. Upload
- Client: `<input type="file" accept="application/pdf" multiple>`; up to 3 files, **max 4 MB each**. The client sends them **one file per request** (Vercel functions accept request bodies of only ~4.5 MB). Most bank statement PDFs are well under 1 MB.
- Sent to a **server route handler** (`/api/import`) as multipart. Never uploaded to Supabase Storage. Never written to disk — keep it in memory (`ArrayBuffer`).
- Rate limit: 10 imports per user per day.

## 2. Text extraction
- Use `unpdf` (or `pdfjs-dist`) server-side to get page text.
- If the pages have almost no text (scanned PDF): **not supported in v1.** Show "This looks like a scanned statement. Please download the statement from your online banking as a PDF instead (not a photo or scan)." Never send a PDF to Gemini without redaction.

## 3. Redaction (before any AI call)
Remove from the text:
- Lines in the first ~15 lines of page 1 that look like name/address (postal code pattern `[A-Z]\d[A-Z] ?\d[A-Z]\d`, street-number patterns)
- Any run of 7+ digits (account/card numbers) → keep only the last 4: `••••1234`
- Transit/institution numbers, SIN-like patterns (`\d{3}[- ]?\d{3}[- ]?\d{3}`)
- Email addresses and phone numbers
Unit-test the redactor with sample text from RBC, TD, Scotiabank, BMO, CIBC, Tangerine, Simplii, KOHO formats (make fake samples; never commit real statements).

## 4. Gemini extraction
- SDK: `@google/genai` (JS). Use the **paid tier** API key (paid-tier data isn't used to train Google's models; the free tier may be). Key only in server env: `GEMINI_API_KEY`.
- Model: the current Gemini **Flash** model (check the `gemini-api-dev` skill for the current name; don't hard-code deprecated `gemini-1.5-*` / `gemini-2.0-*`). Put the model name in one config constant.
- Use **structured output** (`responseMimeType: 'application/json'` + `responseSchema`):

```ts
const StatementSchema = {
  bank: string | null,                 // "RBC"
  accountType: 'chequing'|'savings'|'credit_card'|'line_of_credit'|'unknown',
  last4: string | null,
  periodStart: 'YYYY-MM-DD', periodEnd: 'YYYY-MM-DD',
  openingBalanceCents: number | null, closingBalanceCents: number | null,
  transactions: [{
    date: 'YYYY-MM-DD',
    description: string,               // raw merchant text
    amountCents: number,               // positive = money in, negative = money out
    suggestedCategory: Category,       // from our fixed list
    isRecurringGuess: boolean
  }]
}
```
- Prompt rules: extract only what's printed; never invent transactions; amounts in cents; for credit cards, purchases are negative and payments to the card are positive.

## 5. Validation
- Zod-parse the response. Reject on schema failure (retry once with the error message, then show "We couldn't read this statement").
- **Balance check:** `opening + Σ amounts ≈ closing` (±$1). If it fails, still show the cards but with a banner "Some transactions may be missing — please check."
- De-duplicate against existing transactions: same account + date + amount + normalized description.

## 6. Discard
After extraction, drop the buffer and the text. Log only: user id, page count, transaction count, success/failure, duration. **Never log statement text or AI responses.**

## 7. Swipe cards (client)
- One card per transaction (or per merchant group when > 5 from the same merchant: "Uber Eats × 9 · $212.40").
- Swipe right = accept suggested category. Swipe left = open category picker. Tap = edit amount/description/note.
- Progress bar; "Accept all remaining" button after the first 10.
- Categories (fixed in v1): Income · Rent/Housing · Utilities & Phone · Insurance · Groceries · Eating out · Delivery · Transport/Gas · Shopping · Subscriptions · Entertainment · Health · Debt payment · Transfer · Fees & Interest · Other.

## 7b. Credit card statements
Card purchases count as spending against the user's channels (fun, essentials) like any other spending. v1 does **not** model the card's balance growing from purchases. Instead, when a credit-card statement is imported and its last 4 / bank match a card account, offer: "Update Visa balance to $X (from your statement)?" → creates a `balance_correction` movement (see `06`). Users can also tap "Update balance" by hand.

## 8. Recurring detection (our code, not AI)
A merchant is **recurring** if it appears in ≥ 2 consecutive months (or ≥ 3 times at a weekly/biweekly interval) with amounts within ±5%. Recurring + category Subscriptions → **leak** candidate. Recurring + Income → pay schedule candidate. Recurring + Debt payment → debt candidate. Feeds onboarding pre-fill (`02`) and the Leaks list (`04`).

## 9. Wasted-money report
Computed from confirmed transactions for the statement period:
- Totals in / out
- Top 3 categories by spend
- Leaks: subscriptions + Delivery + Fees & Interest, each with monthly and yearly cost
- Debt impact line (engine `impactOf(sumOfLeaks)`)

## Privacy copy (show on upload screen)
"Your statement is read on our server, your name, address and account numbers are removed, and the remaining text is sent to Google's Gemini AI to find your transactions. The file is deleted right after — we only keep the transactions you confirm."

## Cost
Roughly a few thousand tokens per statement page on a Flash model — fractions of a cent per statement. Track monthly spend in the Google AI Studio dashboard; set a budget alert.
