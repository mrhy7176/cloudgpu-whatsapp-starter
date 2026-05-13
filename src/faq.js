/**
 * Cheap-but-effective FAQ matching. No embeddings, no vector DB, no Redis —
 * tens of FAQ rows fit in RAM, regex'd in microseconds.
 *
 * Strategy: count how many keyword tokens from each FAQ entry appear in the
 * user message (case-insensitive, sub-word matches OK for short keywords).
 * The best-scoring entry wins if its score >= MIN_HITS, else fall through to AI.
 */

const MIN_HITS = 1; // require at least one keyword hit to claim a match
const TIE_TIEBREAK_LONGER_KEYWORDS = true; // prefer the more-specific FAQ

/** @param {string} userText @param {Array<{keywords:string[], answer:string}>} faq */
export function matchFaq(userText, faq) {
  if (!userText || !faq?.length) return null;
  const lower = userText.toLowerCase();

  let best = null;
  let bestScore = 0;
  let bestKwLen = 0;

  for (const entry of faq) {
    let score = 0;
    let kwLen = 0;
    for (const kw of entry.keywords || []) {
      const kwLow = kw.toLowerCase();
      kwLen += kwLow.length;
      if (lower.includes(kwLow)) score += 1;
    }
    if (
      score > bestScore ||
      (TIE_TIEBREAK_LONGER_KEYWORDS && score === bestScore && kwLen > bestKwLen)
    ) {
      best = entry;
      bestScore = score;
      bestKwLen = kwLen;
    }
  }
  return bestScore >= MIN_HITS ? best : null;
}

/**
 * Build a string the AI can read as context: the full FAQ flattened, so the
 * model can pull the right answer when keyword match doesn't fire. ~500 tokens
 * max for typical small-business FAQ rows; cheap to send every request.
 */
export function faqToContext(faq) {
  if (!faq?.length) return "";
  return faq.map((e, i) => `FAQ ${i + 1}: ${e.answer}`).join("\n");
}
