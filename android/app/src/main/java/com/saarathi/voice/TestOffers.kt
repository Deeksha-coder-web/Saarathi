package com.saarathi.voice

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.app.NotificationCompat

/**
 * Posts a ride-offer notification that looks like a ride app's, with Accept and Reject
 * buttons, so the whole voice flow can be tried without a real ride app.
 */
object TestOffers {
    const val EXTRA_TEST = "saarathi_test_offer"
    private const val CHANNEL = "test_offers"
    private const val ID = 77
    private const val ACTION_ACCEPT = "com.saarathi.voice.TEST_ACCEPT"
    private const val ACTION_REJECT = "com.saarathi.voice.TEST_REJECT"

    private val SAMPLES = listOf(
        "New ride request" to "Pickup 600 m · Jayanagar → BTM · 3 km · ₹78",
        "New ride request" to "Pickup 300 m · Basavanagudi → Banashankari · 4 km · ₹95",
        "New ride request" to "Pickup 900 m · Koramangala → HSR Layout · 5 km · ₹120"
    )
    private var next = 0

    fun post(ctx: Context) {
        val nm = ctx.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(CHANNEL, "Test ride offers", NotificationManager.IMPORTANCE_HIGH))
        val (title, text) = SAMPLES[next++ % SAMPLES.size]
        fun action(a: String, code: Int) = PendingIntent.getBroadcast(ctx, code,
            Intent(ctx, TestActionReceiver::class.java).setAction(a), PendingIntent.FLAG_IMMUTABLE)
        val n = NotificationCompat.Builder(ctx, CHANNEL)
            .setSmallIcon(R.drawable.ic_saarathi)
            .setContentTitle(title)
            .setContentText(text)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .addExtras(android.os.Bundle().apply { putBoolean(EXTRA_TEST, true) })
            .addAction(0, "Accept", action(ACTION_ACCEPT, 10))
            .addAction(0, "Reject", action(ACTION_REJECT, 11))
            .setAutoCancel(true)
            .build()
        nm.notify(ID, n)
        EventLog.add("Test offer posted: $text")
    }

    fun handled(ctx: Context, accepted: Boolean) {
        ctx.getSystemService(NotificationManager::class.java).cancel(ID)
        EventLog.add(if (accepted) "Test ride app: ride ACCEPTED" else "Test ride app: ride rejected")
    }
}

class TestActionReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        TestOffers.handled(context, intent.action?.endsWith("ACCEPT") == true)
    }
}
