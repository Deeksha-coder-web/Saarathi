package com.saarathi.voice

import android.app.Notification
import android.app.PendingIntent
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

/** A ride offer taken from another app's notification. */
data class Offer(
    val key: String,
    val packageName: String,
    val appName: String,
    val title: String,
    val text: String,
    val accept: PendingIntent?,
    val reject: PendingIntent?,
    val open: PendingIntent?
)

/**
 * Reads notifications from the ride apps the driver chose (with the driver's permission,
 * granted in Android settings) and hands ride offers to the driving-mode voice loop.
 * Nothing is stored or sent anywhere.
 */
class OfferListenerService : NotificationListenerService() {

    private val recent = HashMap<String, Long>()

    override fun onNotificationPosted(sbn: StatusBarNotification) {
        val n = sbn.notification ?: return
        val extras = n.extras
        val isTest = sbn.packageName == packageName && extras.getBoolean(TestOffers.EXTRA_TEST, false)
        if (!isTest && sbn.packageName !in Prefs.watched(this)) return

        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty()
        val big = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString().orEmpty()
        val text = big.ifBlank { extras.getCharSequence(Notification.EXTRA_TEXT)?.toString().orEmpty() }
        val all = "$title $text"
        if (!isTest && !OfferParser.looksLikeOffer(all)) return

        // The same offer is often re-posted while it is ringing: read it once.
        val sig = sbn.key + "|" + all
        val now = System.currentTimeMillis()
        recent.entries.removeAll { now - it.value > 60_000 }
        if (recent.containsKey(sig)) return
        recent[sig] = now

        val actions = n.actions?.toList().orEmpty()
        val titles = actions.map { it.title?.toString().orEmpty() }
        val ai = OfferParser.acceptActionIndex(titles)
        val ri = OfferParser.rejectActionIndex(titles)
        val appName = if (isTest) "Test" else OfferParser.RIDE_APPS[sbn.packageName] ?: sbn.packageName

        val offer = Offer(
            key = sbn.key,
            packageName = sbn.packageName,
            appName = appName,
            title = title,
            text = text,
            accept = if (ai >= 0) actions[ai].actionIntent else null,
            reject = if (ri >= 0) actions[ri].actionIntent else null,
            open = n.contentIntent
        )
        EventLog.add("Offer from $appName: ${all.take(80)} (accept button: ${if (ai >= 0) "yes" else "no"})")
        val service = DrivingService.instance
        if (service == null) EventLog.add("Driving mode is off, so the offer was not read aloud")
        else service.onOffer(offer)
    }

    override fun onNotificationRemoved(sbn: StatusBarNotification) {
        DrivingService.instance?.onOfferGone(sbn.key)
    }

    override fun onListenerConnected() {
        EventLog.add("Notification access is on")
    }
}
