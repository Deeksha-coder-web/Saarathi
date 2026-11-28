package com.saarathi.voice

/**
 * Pulls the useful facts out of a ride-offer notification's text and builds what Saarathi says.
 * Pure Kotlin (no Android types) so it can be unit-tested.
 */
object OfferParser {

    /** Ride apps Saarathi listens to, by Android package name. */
    val RIDE_APPS: Map<String, String> = linkedMapOf(
        "in.juspay.nammayatripartner" to "Namma Yatri",
        "com.rapido.rider" to "Rapido",
        "com.ubercab.driver" to "Uber"
    )

    data class Facts(val fare: Int?, val km: Double?, val pickupMeters: Int?)

    private val FARE = Regex("(?:₹|rs\\.?|inr)\\s*(\\d{2,5})", RegexOption.IGNORE_CASE)
    private val FARE_AFTER = Regex("(\\d{2,5})\\s*(?:rupees|ರೂಪಾಯಿ|रुपये)", RegexOption.IGNORE_CASE)
    private val KM = Regex("(\\d{1,3}(?:\\.\\d{1,2})?)\\s*(?:km|kms|kilomet(?:er|re)s?|ಕಿ\\.?ಮೀ)", RegexOption.IGNORE_CASE)
    private val METERS = Regex("(\\d{2,4})\\s*(?:m|mtr|metres|meters|ಮೀ)(?![a-z])", RegexOption.IGNORE_CASE)
    private val OFFER_WORDS = Regex(
        "ride|request|booking|trip|pickup|pick-up|drop|customer|order|ಸವಾರಿ|ರೈಡ್|ಪಿಕಪ್|सवारी|राइड",
        RegexOption.IGNORE_CASE
    )
    private val ACCEPT_ACTION = Regex("accept|\\bok\\b|\\byes\\b|confirm|ಸ್ವೀಕರಿಸ|ಒಪ್ಪು|ಅಕ್ಸೆಪ್ಟ್|स्वीकार", RegexOption.IGNORE_CASE)
    private val REJECT_ACTION = Regex("reject|decline|ignore|skip|cancel|ತಿರಸ್ಕರಿಸ|ಬೇಡ|अस्वीकार|नहीं", RegexOption.IGNORE_CASE)

    fun facts(text: String): Facts {
        val fare = FARE.find(text)?.groupValues?.get(1)?.toIntOrNull()
            ?: FARE_AFTER.find(text)?.groupValues?.get(1)?.toIntOrNull()
        val km = KM.find(text)?.groupValues?.get(1)?.toDoubleOrNull()
        val meters = METERS.find(text)?.groupValues?.get(1)?.toIntOrNull()
        return Facts(fare, km, meters)
    }

    /** A notification looks like a ride offer if it names a fare or uses ride words. */
    fun looksLikeOffer(text: String): Boolean = facts(text).fare != null || OFFER_WORDS.containsMatchIn(text)

    /** Index of the notification button that accepts (or rejects) the ride, or -1. Reject is checked first. */
    fun acceptActionIndex(titles: List<String>): Int =
        titles.indexOfFirst { ACCEPT_ACTION.containsMatchIn(it) && !REJECT_ACTION.containsMatchIn(it) }

    fun rejectActionIndex(titles: List<String>): Int = titles.indexOfFirst { REJECT_ACTION.containsMatchIn(it) }

    private fun num(d: Double): String = if (d % 1.0 == 0.0) d.toInt().toString() else d.toString()

    /** What Saarathi says for an offer: (Kannada, English). Falls back to reading the notification text. */
    fun prompt(appName: String, title: String, text: String): Pair<String, String> {
        val f = facts("$title $text")
        if (f.fare != null) {
            val kn = StringBuilder("$appName. ")
            val en = StringBuilder("$appName. ")
            if (f.pickupMeters != null) { kn.append("ಪಿಕಪ್ ${f.pickupMeters} ಮೀಟರ್. "); en.append("Pickup ${f.pickupMeters} metres. ") }
            if (f.km != null) { kn.append("${num(f.km)} ಕಿಲೋಮೀಟರ್, "); en.append("${num(f.km)} kilometres, ") }
            kn.append("${f.fare} ರೂಪಾಯಿ. ಅಕ್ಸೆಪ್ಟಾ, ಬೇಡ್ವಾ?")
            en.append("${f.fare} rupees. Accept or no?")
            return kn.toString() to en.toString()
        }
        val body = listOf(title, text).filter { it.isNotBlank() }.joinToString(". ").take(160)
        return "$appName. $body. ಅಕ್ಸೆಪ್ಟಾ, ಬೇಡ್ವಾ?" to "$appName. $body. Accept or no?"
    }
}
