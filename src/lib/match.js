/** Lower-cases and strips accents, so "telech" matches "Téléchargements". */
export function normalize(text) {
    return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

/** Returns how well `query` matches `text`: 0 means no match. */
export function matchScore(query, text) {
    const needle = normalize(query);
    const haystack = normalize(text);

    if (!needle)
        return 0;
    if (haystack === needle)
        return 100;
    if (haystack.startsWith(needle))
        return 80;
    if (haystack.split(/[\s\-_.]+/).some(word => word.startsWith(needle)))
        return 60;
    return haystack.includes(needle) ? 40 : 0;
}

/**
 * Splits "open foo" into its argument. `keywords` is a "|" separated list.
 * Returns null when the query does not start with one of the keywords.
 */
export function stripKeyword(query, keywords) {
    const [, first, rest] = query.match(/^\s*(\S+)\s+(.*)$/s) ?? [];

    if (!first || !keywords.split('|').map(normalize).includes(normalize(first)))
        return null;
    return rest.trim();
}

/**
 * The untranslated name and keywords of a desktop file, so that English words
 * work whatever the language of the session.
 */
export function englishWords(info) {
    return {
        name: info.get_string?.('Name') ?? '',
        keywords: (info.get_string?.('Keywords') ?? '').split(';').filter(Boolean),
    };
}
