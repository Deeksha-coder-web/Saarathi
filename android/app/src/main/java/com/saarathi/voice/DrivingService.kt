package com.saarathi.voice

import android.app.ActivityOptions
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import java.util.Locale

/**
 * Driving mode: a foreground service that reads each ride offer aloud and listens
 * for "accept" or "beda". It runs while the driver has it switched on, shown by a
 * permanent notification, so Android allows it to use the microphone.
 */
class DrivingService : Service() {

    companion object {
        @Volatile var instance: DrivingService? = null
        const val ACTION_STOP = "com.saarathi.voice.STOP"
        private const val CHANNEL = "driving"
        private const val NOTIFICATION_ID = 41
        private const val OFFER_MS = 15_000L
        private const val LISTEN_MS = 6_000L
    }

    private val main = Handler(Looper.getMainLooper())
    private var tts: TextToSpeech? = null
    private var ttsReady = false
    private var speakKannada = false
    private var recognizer: SpeechRecognizer? = null
    private var listening = false
    private lateinit var audio: AudioManager
    private var focus: AudioFocusRequest? = null

    private var current: Offer? = null
    private val queue = ArrayDeque<Offer>()
    private var fails = 0
    private var offerToken = 0

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        audio = getSystemService(AUDIO_SERVICE) as AudioManager
        val nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(CHANNEL, "Driving mode", NotificationManager.IMPORTANCE_LOW))
        val stop = PendingIntent.getService(this, 1, Intent(this, DrivingService::class.java).setAction(ACTION_STOP),
            PendingIntent.FLAG_IMMUTABLE)
        val open = PendingIntent.getActivity(this, 2, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        val notification: Notification = NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_saarathi)
            .setContentTitle("Saarathi driving mode is on")
            .setContentText("Ride offers are read aloud. Say “accept” or “beda”.")
            .setOngoing(true)
            .setContentIntent(open)
            .addAction(0, "Stop", stop)
            .build()
        ServiceCompat.startForeground(this, NOTIFICATION_ID, notification,
            if (Build.VERSION.SDK_INT >= 30) ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE else 0)
        instance = this

        tts = TextToSpeech(this, TextToSpeech.OnInitListener { status ->
            if (status != TextToSpeech.SUCCESS) { EventLog.add("Text-to-speech is not available"); return@OnInitListener }
            val engine = tts ?: return@OnInitListener
            val kn = Locale("kn", "IN")
            speakKannada = Prefs.lang(this) == "kn" && engine.isLanguageAvailable(kn) >= TextToSpeech.LANG_AVAILABLE
            engine.language = if (speakKannada) kn else Locale("en", "IN")
            if (Prefs.lang(this) == "kn" && !speakKannada)
                EventLog.add("No Kannada voice installed: speaking English. Install it in Settings › Text-to-speech.")
            engine.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                override fun onStart(id: String?) {}
                override fun onDone(id: String?) { main.post { onSpoken(id) } }
                @Deprecated("Deprecated in Java")
                override fun onError(id: String?) { main.post { onSpoken(id) } }
            })
            ttsReady = true
            say(Phrases.ON, null)
        })
        EventLog.add("Driving mode on")
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) stopSelf()
        return START_STICKY
    }

    override fun onDestroy() {
        instance = null
        LiveState.update { LiveState.Snapshot() }
        main.removeCallbacksAndMessages(null)
        recognizer?.destroy()
        tts?.shutdown()
        abandonFocus()
        EventLog.add("Driving mode off")
        super.onDestroy()
    }

    // ---------- Offers ----------

    fun onOffer(offer: Offer) = main.post {
        if (current != null) {
            if (queue.size < 3) queue.addLast(offer)
            EventLog.add("Offer queued (${queue.size} waiting)")
        } else present(offer)
    }

    fun onOfferGone(key: String) = main.post {
        queue.removeAll { it.key == key }
        if (current?.key == key) {
            EventLog.add("Offer closed in the ride app")
            finishOffer()
        }
    }

    private fun present(offer: Offer) {
        current = offer
        fails = 0
        val f = OfferParser.facts("${offer.title} ${offer.text}")
        LiveState.update {
            it.copy(app = offer.appName, fare = f.fare, trip = offer.text.ifBlank { offer.title }, status = "New offer", heard = "")
        }
        val token = ++offerToken
        main.postDelayed({ if (token == offerToken && current != null) expire() }, OFFER_MS)
        ask()
    }

    private fun ask() {
        val o = current ?: return
        say(OfferParser.prompt(o.appName, o.title, o.text)) { listen() }
    }

    private fun expire() {
        stopListening()
        say(Phrases.MISSED, null)
        EventLog.add("No answer in time: offer missed (never auto-accepted)")
        finishOffer()
    }

    private fun finishOffer() {
        current = null
        LiveState.clear()
        offerToken++
        stopListening()
        queue.removeFirstOrNull()?.let { next -> main.postDelayed({ if (current == null) present(next) }, 1200) }
    }

    private fun handle(alternatives: List<String>) {
        val o = current ?: return
        EventLog.add("Heard: ${if (alternatives.isEmpty()) "(nothing)" else alternatives.joinToString(" / ")}")
        LiveState.update { it.copy(heard = alternatives.firstOrNull() ?: "nothing heard", status = "") }
        val r = Commands.match(alternatives, listOf(Commands.Intent.ACCEPT, Commands.Intent.REJECT, Commands.Intent.REPEAT))
        when {
            r.conflict -> say(Phrases.CONFLICT) { listen() }
            r.intent == Commands.Intent.ACCEPT -> accept(o)
            r.intent == Commands.Intent.REJECT -> reject(o)
            r.intent == Commands.Intent.REPEAT -> ask()
            else -> {
                fails++
                if (fails >= 2) {
                    say(Phrases.CHECK_SCREEN, null)
                    EventLog.add("Two failed answers: asked the driver to stop and check the screen")
                } else say(Phrases.NOT_CAUGHT) { ask() }
            }
        }
    }

    private fun accept(o: Offer) {
        val sent = o.accept?.let { sendIntent(it) } ?: false
        if (sent) {
            EventLog.add("Pressed the ride app's Accept button")
            say(Phrases.ACCEPTED, null)
        } else {
            // The app's notification has no Accept button we can press: open the app instead.
            val opened = o.open?.let { sendIntent(it) } ?: false
            EventLog.add(if (opened) "No Accept button in the notification: opened the app" else "Could not open the app")
            say(Phrases.OPENED, null)
        }
        finishOffer()
    }

    private fun reject(o: Offer) {
        if (o.reject?.let { sendIntent(it) } == true) EventLog.add("Pressed the ride app's Reject button")
        say(Phrases.REJECTED, null)
        finishOffer()
    }

    private fun sendIntent(pi: PendingIntent): Boolean = try {
        if (Build.VERSION.SDK_INT >= 34) {
            val opts = ActivityOptions.makeBasic()
                .setPendingIntentBackgroundActivityStartMode(ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED)
            pi.send(this, 0, null, null, null, null, opts.toBundle())
        } else pi.send()
        true
    } catch (e: Exception) {
        EventLog.add("Could not press the button: ${e.javaClass.simpleName}")
        false
    }

    // ---------- Speaking ----------

    private val afterSpeech = HashMap<String, (() -> Unit)?>()
    private var utterance = 0

    private fun say(phrase: Pair<String, String>, then: (() -> Unit)?) {
        stopListening()
        val engine = tts
        if (!ttsReady || engine == null) { then?.let { main.postDelayed(it, 300) }; return }
        val id = "u${++utterance}"
        afterSpeech.clear()
        afterSpeech[id] = then
        requestFocus()
        val params = Bundle().apply { putInt(TextToSpeech.Engine.KEY_PARAM_STREAM, AudioManager.STREAM_MUSIC) }
        val line = if (speakKannada) phrase.first else phrase.second
        LiveState.update { it.copy(said = line, status = if (current != null) "Speaking" else it.status) }
        engine.speak(line, TextToSpeech.QUEUE_FLUSH, params, id)
    }

    private fun onSpoken(id: String?) {
        if (id == null || !afterSpeech.containsKey(id)) return
        val then = afterSpeech.remove(id)
        abandonFocus()
        then?.invoke()
    }

    private fun requestFocus() {
        val req = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
            .setAudioAttributes(AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
            .build()
        focus = req
        audio.requestAudioFocus(req)
    }

    private fun abandonFocus() {
        focus?.let { audio.abandonAudioFocusRequest(it) }
        focus = null
    }

    // ---------- Listening ----------

    private fun listen() {
        if (current == null) return
        if (!SpeechRecognizer.isRecognitionAvailable(this)) {
            EventLog.add("Speech recognition is not available on this phone")
            return
        }
        stopListening()
        val rec = SpeechRecognizer.createSpeechRecognizer(this)
        recognizer = rec
        listening = true
        val lang = if (Prefs.lang(this) == "kn") "kn-IN" else "en-IN"
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang)
            putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3)
            putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false)
        }
        val token = offerToken
        rec.setRecognitionListener(object : RecognitionListener {
            override fun onResults(results: Bundle?) {
                listening = false
                val list = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION).orEmpty()
                if (token == offerToken) handle(list)
            }
            override fun onError(error: Int) {
                if (!listening) return
                listening = false
                if (error != SpeechRecognizer.ERROR_NO_MATCH && error != SpeechRecognizer.ERROR_SPEECH_TIMEOUT)
                    EventLog.add("Speech recognition error $error")
                if (token == offerToken) handle(emptyList())
            }
            override fun onReadyForSpeech(params: Bundle?) {}
            override fun onBeginningOfSpeech() {}
            override fun onRmsChanged(rmsdB: Float) {}
            override fun onBufferReceived(buffer: ByteArray?) {}
            override fun onEndOfSpeech() {}
            override fun onPartialResults(partialResults: Bundle?) {}
            override fun onEvent(eventType: Int, params: Bundle?) {}
        })
        LiveState.update { it.copy(status = "Listening") }
        rec.startListening(intent)
        main.postDelayed({ if (recognizer === rec && listening) rec.stopListening() }, LISTEN_MS)
    }

    private fun stopListening() {
        listening = false
        recognizer?.let { try { it.cancel(); it.destroy() } catch (_: Exception) { } }
        recognizer = null
    }
}
