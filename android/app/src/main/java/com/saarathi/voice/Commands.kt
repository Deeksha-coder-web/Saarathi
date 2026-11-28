package com.saarathi.voice

import java.text.Normalizer

/**
 * Understands what the driver said, in Kannada, Hindi or English, in any script.
 * Same rules as the web prototype: check every recogniser guess, exact words first,
 * then small spelling slips; "ok beda" is a conflict, never a guess.
 */
object Commands {

    enum class Intent { ACCEPT, REJECT, REPEAT }

    data class Result(val intent: Intent?, val conflict: Boolean = false, val heard: String = "")

    private val VOCAB: Map<Intent, List<String>> = mapOf(
        Intent.ACCEPT to listOf(
            "accept", "except", "aksept", "acceptu", "accepted", "ok", "okay", "haan", "han", "hoon",
            "sari", "ಸರಿ", "ಅಕ್ಸೆಪ್ಟ್", "ಅಕ್ಸೆಪ್ಟ", "ಓಕೆ", "ಹಾಂ", "ಹೂಂ", "हाँ", "हां", "ठीक है", "theek hai"
        ),
        Intent.REJECT to listOf(
            "beda", "bedaa", "bheda", "veda", "bayda", "ಬೇಡ", "ಬೇಡಾ", "no", "ನೋ", "nahi", "nahin",
            "ನಹೀ", "ನಹಿ", "नहीं", "skip", "ಸ್ಕಿಪ್", "reject"
        ),
        Intent.REPEAT to listOf("repeat", "ರಿಪೀಟ್", "again", "matte", "ಮತ್ತೆ", "phir se", "फिर से")
    )

    private val KNOWN_WORDS: Set<String> =
        VOCAB.values.flatten().map { normalize(it) }.filter { it.isNotEmpty() && !it.contains(' ') }.toSet()

    fun normalize(text: String): String {
        val digits = StringBuilder()
        for (ch in text) {
            when (ch) {
                in '೦'..'೯' -> digits.append(('0'.code + (ch - '೦')).toChar())
                in '०'..'९' -> digits.append(('0'.code + (ch - '०')).toChar())
                '‌', '‍' -> Unit
                else -> digits.append(ch)
            }
        }
        val nfc = Normalizer.normalize(digits.toString(), Normalizer.Form.NFC).lowercase()
        return nfc.replace(Regex("[^\\p{L}\\p{M}\\p{N}\\s]"), " ").replace(Regex("\\s+"), " ").trim()
    }

    fun levenshtein(a: String, b: String): Int {
        val dp = Array(a.length + 1) { IntArray(b.length + 1) }
        for (i in 0..a.length) dp[i][0] = i
        for (j in 0..b.length) dp[0][j] = j
        for (i in 1..a.length) for (j in 1..b.length) {
            dp[i][j] = minOf(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + if (a[i - 1] == b[j - 1]) 0 else 1)
        }
        return dp[a.length][b.length]
    }

    private fun isLatin(s: String) = s.isNotEmpty() && s.all { it in 'a'..'z' }

    private fun contains(text: String, term: String, fuzzy: Boolean): Boolean {
        val t = normalize(term)
        if (t.isEmpty()) return false
        if (t.contains(' ')) return " $text ".contains(" $t ")
        for (tok in text.split(' ')) {
            if (tok == t) return true
            if (!fuzzy || tok in KNOWN_WORDS) continue
            if (isLatin(t) && isLatin(tok) && t.length >= 5 && tok.length >= 4 && levenshtein(tok, t) <= 2) return true
        }
        return false
    }

    fun has(text: String, intent: Intent, fuzzy: Boolean = false): Boolean {
        val n = normalize(text)
        return VOCAB.getValue(intent).any { contains(n, it, fuzzy) }
    }

    fun match(alternatives: List<String>, allowed: List<Intent>): Result {
        val alts = alternatives.filter { normalize(it).isNotEmpty() }
        if (alts.isEmpty()) return Result(null)
        for (text in alts) {
            if (Intent.ACCEPT in allowed && Intent.REJECT in allowed &&
                has(text, Intent.ACCEPT) && has(text, Intent.REJECT)) return Result(null, conflict = true, heard = text)
            for (intent in allowed) if (has(text, intent)) return Result(intent, heard = text)
        }
        for (text in alts) for (intent in allowed) if (has(text, intent, fuzzy = true)) return Result(intent, heard = text)
        return Result(null, heard = alts.first())
    }
}
