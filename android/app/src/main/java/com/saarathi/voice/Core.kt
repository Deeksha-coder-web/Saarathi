package com.saarathi.voice

import android.content.Context
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** What Saarathi says, in Kannada and English. */
object Phrases {
    val ON = "ಸಾರಥಿ ಆನ್. ರೈಡ್ ಬಂದ್ರೆ ಹೇಳ್ತೀನಿ." to "Saarathi is on. I will read ride offers aloud."
    val ACCEPTED = "ಅಕ್ಸೆಪ್ಟ್ ಆಯ್ತು." to "Accepted."
    val OPENED = "ಆ್ಯಪ್ ತೆರೆದಿದೆ. ಸುರಕ್ಷಿತವಾಗಿ ನಿಲ್ಲಿಸಿ, ಅಕ್ಸೆಪ್ಟ್ ಒತ್ತಿ." to "The app is open. Stop safely and press Accept."
    val REJECTED = "ಸರಿ, ಬಿಟ್ಟೆ." to "Okay, skipped."
    val MISSED = "ರೈಡ್ ಹೋಯ್ತು." to "Ride missed."
    val NOT_CAUGHT = "ಕೇಳಿಸ್ಲಿಲ್ಲ, ಮತ್ತೆ ಹೇಳಿ." to "Didn't catch that, please say it again."
    val CHECK_SCREEN = "ಗಾಡಿ ನಿಲ್ಲಿಸಿ ಸ್ಕ್ರೀನ್ ನೋಡಿ." to "Please stop and check the screen."
    val CONFLICT = "ಅಕ್ಸೆಪ್ಟಾ ಬೇಡ್ವಾ? ಒಂದೇ ಪದ ಹೇಳಿ." to "Accept or no? Just one word."
}

/** Settings kept on the phone. */
object Prefs {
    private const val FILE = "saarathi"
    fun lang(ctx: Context): String = ctx.getSharedPreferences(FILE, 0).getString("lang", "kn") ?: "kn"
    fun setLang(ctx: Context, lang: String) = ctx.getSharedPreferences(FILE, 0).edit().putString("lang", lang).apply()
    fun watched(ctx: Context): Set<String> =
        ctx.getSharedPreferences(FILE, 0).getStringSet("watched", OfferParser.RIDE_APPS.keys) ?: OfferParser.RIDE_APPS.keys
    fun setWatched(ctx: Context, pkgs: Set<String>) =
        ctx.getSharedPreferences(FILE, 0).edit().putStringSet("watched", HashSet(pkgs)).apply()
}

/** A short in-memory event log shown on the main screen. */
object EventLog {
    private val lines = ArrayDeque<String>()
    private val fmt = SimpleDateFormat("HH:mm:ss", Locale.US)
    var listener: (() -> Unit)? = null

    @Synchronized
    fun add(msg: String) {
        lines.addFirst("${fmt.format(Date())}  $msg")
        while (lines.size > 60) lines.removeLast()
        listener?.invoke()
    }

    @Synchronized
    fun text(): String = lines.joinToString("\n")
}

/** What driving mode is doing right now, shown live on the main screen. */
object LiveState {
    data class Snapshot(
        val app: String = "",
        val fare: Int? = null,
        val trip: String = "",
        val status: String = "",
        val said: String = "",
        val heard: String = ""
    )

    @Volatile var now = Snapshot()
        private set
    var listener: (() -> Unit)? = null

    fun update(change: (Snapshot) -> Snapshot) {
        now = change(now)
        listener?.invoke()
    }

    fun clear() = update { Snapshot(said = it.said, heard = it.heard) }
}
