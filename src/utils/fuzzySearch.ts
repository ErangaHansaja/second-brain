export type DuplicateKind = 'exact' | 'similar' | null;

const ROMAN_NUMERAL_VALUES: Record<string, string> = {
  i: '1',
  ii: '2',
  iii: '3',
  iv: '4',
  v: '5',
  vi: '6',
  vii: '7',
  viii: '8',
  ix: '9',
  x: '10',
  xi: '11',
  xii: '12',
};

const SEQUEL_PREFIX_KEYWORDS = new Set([
  'part',
  'pt',
  'vol',
  'volume',
  'season',
  's',
  'ep',
  'episode',
  'chapter',
  'ch',
  'act',
  'book',
  'phase',
]);

/**
 * Normalizes text for fuzzy matching: strips diacritics, lowercases,
 * converts punctuation/symbols to spaces, collapses whitespace, and trims.
 */
export function normalizeText(input: string): string {
  if (!input) return '';
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Returns normalized text with all whitespace removed (e.g. "Re:Zero" -> "rezero").
 */
export function compactText(input: string): string {
  return normalizeText(input).replace(/\s+/g, '');
}

/**
 * Bounded Levenshtein edit distance with O(min(m, n)) space and early bail-out.
 * Returns `maxEdits + 1` whenever the true distance exceeds `maxEdits`.
 */
function boundedLevenshtein(a: string, b: string, maxEdits: number): number {
  if (a === b) return 0;
  const lenA = a.length;
  const lenB = b.length;
  if (Math.abs(lenA - lenB) > maxEdits) {
    return maxEdits + 1;
  }
  if (lenA === 0) return lenB <= maxEdits ? lenB : maxEdits + 1;
  if (lenB === 0) return lenA <= maxEdits ? lenA : maxEdits + 1;

  // Keep `s1` as the shorter string to minimize row buffer allocation
  const s1 = lenA <= lenB ? a : b;
  const s2 = lenA <= lenB ? b : a;
  const m = s1.length;
  const n = s2.length;

  const row = new Array<number>(m + 1);
  for (let i = 0; i <= m; i++) {
    row[i] = i;
  }

  for (let j = 1; j <= n; j++) {
    let prevDiag = row[0] ?? 0;
    row[0] = j;
    let rowMin = j;
    const ch2 = s2.charCodeAt(j - 1);

    for (let i = 1; i <= m; i++) {
      const prevUp = row[i] ?? 0;
      const cost = s1.charCodeAt(i - 1) === ch2 ? 0 : 1;
      const del = prevUp + 1;
      const ins = (row[i - 1] ?? 0) + 1;
      const sub = prevDiag + cost;
      const next = del < ins ? (del < sub ? del : sub) : ins < sub ? ins : sub;

      prevDiag = prevUp;
      row[i] = next;
      if (next < rowMin) {
        rowMin = next;
      }
    }

    if (rowMin > maxEdits) {
      return maxEdits + 1;
    }
  }

  const finalDist = row[m] ?? maxEdits + 1;
  return finalDist <= maxEdits ? finalDist : maxEdits + 1;
}

function allowedTypoEdits(tokenLength: number): number {
  if (tokenLength >= 7) return 2;
  if (tokenLength >= 4) return 1;
  return 0;
}

function matchQueryTokenAgainstTarget(
  qToken: string,
  tTokens: string[],
  compTarget: string
): 'exact' | 'prefix' | 'substring' | 'typo' | null {
  let best: 'exact' | 'prefix' | 'substring' | 'typo' | null = null;
  const maxEdits = allowedTypoEdits(qToken.length);

  for (const tToken of tTokens) {
    if (tToken === qToken) return 'exact';
    if (tToken.startsWith(qToken)) {
      best = 'prefix';
    } else if (best !== 'prefix' && tToken.includes(qToken)) {
      best = 'substring';
    } else if (best === null && maxEdits > 0) {
      const dist = boundedLevenshtein(qToken, tToken, maxEdits);
      if (dist <= maxEdits) {
        best = 'typo';
      }
    }
  }

  if (best === null && qToken.length >= 2 && compTarget.includes(qToken)) {
    return 'substring';
  }
  return best;
}

/**
 * Scores a fuzzy match between `query` and `target`.
 * Returns `0` for no match, or a positive relevance score (higher = stronger match).
 */
export function scoreFuzzyMatch(query: string, target: string): number {
  const normQuery = normalizeText(query);
  const compQuery = normQuery.replace(/\s+/g, '');
  if (!compQuery) return 0;

  const normTarget = normalizeText(target);
  const compTarget = normTarget.replace(/\s+/g, '');
  if (!compTarget) return 0;

  // 1. Exact normalized or compact match
  if (normQuery === normTarget || compQuery === compTarget) {
    return 100;
  }

  // 2. Prefix match on full normalized or compact string, or target word start
  if (normTarget.startsWith(normQuery)) {
    return 95;
  }
  if (compTarget.startsWith(compQuery)) {
    return 90;
  }

  const qTokens = normQuery.split(' ').filter(Boolean);
  const tTokens = normTarget.split(' ').filter(Boolean);

  if (qTokens.length === 1) {
    const single = qTokens[0] ?? '';
    for (const token of tTokens) {
      if (token.startsWith(single)) {
        return 86;
      }
    }
  }

  // 3. Substring match on normalized or compact string
  if (normTarget.includes(normQuery)) {
    return 80;
  }
  if (compTarget.includes(compQuery)) {
    return 74;
  }

  // 4. Multi-token match in any order (e.g. "zero re", "estate developer")
  if (qTokens.length > 1) {
    let allMatched = true;
    let usedTypo = false;
    for (const qt of qTokens) {
      const kind = matchQueryTokenAgainstTarget(qt, tTokens, compTarget);
      if (!kind) {
        allMatched = false;
        break;
      }
      if (kind === 'typo') {
        usedTypo = true;
      }
    }
    if (allMatched) {
      return usedTypo ? 58 : 68;
    }
  }

  // 5. Light typo tolerance via bounded Levenshtein distance
  const maxEdits = allowedTypoEdits(compQuery.length);
  if (maxEdits > 0) {
    const fullDist = boundedLevenshtein(compQuery, compTarget, maxEdits);
    if (fullDist <= maxEdits) {
      return 62 - fullDist * 8;
    }

    if (qTokens.length === 1) {
      let bestWordDist = maxEdits + 1;
      for (const word of tTokens) {
        if (word.length < 3) continue;
        const dist = boundedLevenshtein(compQuery, word, maxEdits);
        if (dist < bestWordDist) {
          bestWordDist = dist;
        }
      }
      if (bestWordDist <= maxEdits) {
        return 56 - bestWordDist * 8;
      }
    }
  }

  return 0;
}

/**
 * Extracts numeric and sequel Roman numeral tokens (e.g. "2", "II", "Part III")
 * so distinct installments/seasons never trigger false duplicate warnings.
 */
function extractSequelTokens(input: string): string[] {
  const tokens = normalizeText(input).split(' ').filter(Boolean);
  const extracted: string[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (!tok) continue;

    if (/^\d+$/.test(tok)) {
      extracted.push(tok);
      continue;
    }

    const romanVal = ROMAN_NUMERAL_VALUES[tok];
    if (!romanVal) continue;

    const isTrailing = i === tokens.length - 1;
    const prev = i > 0 ? tokens[i - 1] : '';
    const afterPrefix = Boolean(prev && SEQUEL_PREFIX_KEYWORDS.has(prev));

    // Treat Roman numerals as sequel markers when trailing (excluding standalone "I")
    // or immediately following sequel keywords like "Part I", "Season II", "Vol III".
    if ((isTrailing && tok !== 'i') || afterPrefix) {
      extracted.push(romanVal);
    }
  }

  return extracted;
}

function sameSequence(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * Classifies duplicate likelihood between a candidate title and an existing sibling title:
 * - `'exact'`: normalized compact titles match identically (same sequel sequence)
 * - `'similar'`: close typo/plural variant (<= 2 edits for 5+ chars, <= 1 edit for 4 chars)
 * - `null`: distinct items or distinct numbered/Roman-numeral sequels
 */
export function detectDuplicateKind(
  inputTitle: string,
  existingTitle: string
): DuplicateKind {
  const compIn = compactText(inputTitle);
  const compEx = compactText(existingTitle);
  if (!compIn || !compEx) return null;

  // Sequel / Number Guard: any differing numeric or trailing Roman numeral sequence
  // (e.g. "Iron Man" vs "Iron Man 2", "Date A Live II" vs "Date A Live III") is distinct.
  const seqIn = extractSequelTokens(inputTitle);
  const seqEx = extractSequelTokens(existingTitle);
  if (!sameSequence(seqIn, seqEx)) {
    return null;
  }

  if (compIn === compEx) {
    return 'exact';
  }

  const minLen = Math.min(compIn.length, compEx.length);
  if (minLen < 4) {
    return null;
  }

  const threshold = minLen >= 5 ? 2 : 1;
  const dist = boundedLevenshtein(compIn, compEx, threshold);
  return dist <= threshold ? 'similar' : null;
}
