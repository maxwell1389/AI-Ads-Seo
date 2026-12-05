/**
 * CJK tokenisation.
 *
 * Chinese, Japanese and Korean do not put spaces between words. Splitting on
 * non-alphanumerics — which is correct for Latin text — turns a whole clause
 * into a single token: "在终端里运行，可以直接读写你的代码仓库" becomes two
 * tokens instead of nine. The consequences are not a slightly-wrong metric,
 * they are a blind one. Two unrelated Chinese pages share no tokens at all, so
 * near-duplicate similarity reads 0 for everything and the gate passes pages it
 * should reject. A gate that fails silently is worse than no gate, because it
 * also removes the reason to look.
 *
 * Node ships ICU, so `Intl.Segmenter` does dictionary-based word segmentation
 * with no dependency and no native build. It is used only when the text
 * actually contains CJK, leaving the Latin path — which is faster and already
 * covered by tests — untouched.
 *
 * Two deliberate asymmetries with the English path:
 *
 *   - Single-character tokens are kept. 不, 万 and 元 are words, not noise. The
 *     Latin "length >= 2" filter would discard them, so it is not applied here.
 *   - Negation is not a stopword. 不支持 and 支持 are opposite facts one
 *     character apart; treating 不 as a function word would make a page that
 *     reverses a claim look identical to the original. The English list does
 *     drop "no"/"not", which is a known inconsistency and errs the other way.
 */

/** CJK unified ideographs, compatibility ideographs, kana and hangul. */
const CJK = /[㐀-䶿一-鿿豈-﫿぀-ヿ가-힯]/;

export function containsCjk(text: string): boolean {
  return CJK.test(text);
}

/**
 * Chinese function words.
 *
 * Excludes negation (不, 没, 没有, 别, 无) and excludes words that carry the
 * claim rather than the grammar. Over-removing here is the safer-looking mistake
 * and the more damaging one: it inflates similarity between pages that actually
 * differ.
 */
export const CJK_STOPWORDS: ReadonlySet<string> = new Set([
  "的", "了", "着", "是", "在", "和", "与", "及", "以及", "或", "或者",
  "也", "都", "就", "而", "而且", "并且", "于", "对", "对于", "从", "自",
  "到", "为", "为了", "以", "被", "把", "让", "使", "会", "能", "能够",
  "可以", "可", "应该", "应当", "需要", "一个", "一款", "一种", "每个",
  "这个", "那个", "这些", "那些", "这样", "那样", "它", "他们", "她们",
  "它们", "我们", "你们", "您", "你", "我", "他", "她", "很", "更", "最",
  "非常", "比较", "十分", "已经", "曾经", "还", "又", "再", "才", "只",
  "只是", "但是", "但", "然而", "因为", "由于", "所以", "因此", "如果",
  "假如", "虽然", "尽管", "不过", "然后", "之后", "之前", "时候", "之一",
  "之类", "等等", "该", "其", "此", "其中", "关于", "通过", "根据",
  "按照", "依照", "有些", "一些", "许多", "很多", "大量", "本文", "本页",
  "本节", "下面", "上面", "以上", "以下", "目前", "现在", "通常",
  "一般来说", "例如", "比如", "也就是", "的话", "来说", "方面", "进行",
  "作为", "成为", "属于", "位于", "处于", "各种", "任何", "某个", "某种",
  "什么", "怎么", "怎样", "为什么", "哪个", "哪些", "哪里", "多少",
  "及其", "与否", "是否",
]);

/**
 * Word-like segments from ICU. Returns lowercased tokens with punctuation and
 * whitespace dropped, mirroring what the Latin path produces.
 */
export function segmentCjk(text: string, locale = "zh-Hans"): string[] {
  const segmenter = new Intl.Segmenter(locale, { granularity: "word" });
  const out: string[] = [];
  for (const part of segmenter.segment(text)) {
    if (!part.isWordLike) continue;
    const token = part.segment.toLowerCase();
    if (token.length > 0) out.push(token);
  }
  return out;
}
