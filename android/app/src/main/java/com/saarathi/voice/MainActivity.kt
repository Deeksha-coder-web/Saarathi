package com.saarathi.voice

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.View
import android.widget.Button
import android.widget.CheckBox
import android.widget.LinearLayout
import android.widget.RadioButton
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat

/** Setup screen: permissions, language, which ride apps to listen to, and the driving-mode switch. */
class MainActivity : AppCompatActivity() {

    private lateinit var accessStep: TextView
    private lateinit var micStep: TextView
    private lateinit var dutyPill: TextView
    private lateinit var driveButton: Button
    private lateinit var logView: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        accessStep = findViewById(R.id.accessStep)
        micStep = findViewById(R.id.micStep)
        dutyPill = findViewById(R.id.dutyPill)
        driveButton = findViewById(R.id.driveButton)
        logView = findViewById(R.id.log)

        accessStep.setOnClickListener { startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)) }
        micStep.setOnClickListener { requestPermissionsNeeded() }
        val logToggle = findViewById<TextView>(R.id.logToggle)
        logToggle.setOnClickListener {
            val show = logView.visibility != View.VISIBLE
            logView.visibility = if (show) View.VISIBLE else View.GONE
            logToggle.text = if (show) "Hide activity" else "Show activity"
        }

        val kannada = findViewById<RadioButton>(R.id.langKn)
        val english = findViewById<RadioButton>(R.id.langEn)
        if (Prefs.lang(this) == "kn") kannada.isChecked = true else english.isChecked = true
        kannada.setOnCheckedChangeListener { _, on -> if (on) Prefs.setLang(this, "kn") }
        english.setOnCheckedChangeListener { _, on -> if (on) Prefs.setLang(this, "en") }

        val apps = findViewById<LinearLayout>(R.id.apps)
        val watched = Prefs.watched(this).toMutableSet()
        for ((pkg, name) in OfferParser.RIDE_APPS) {
            val box = CheckBox(this)
            box.text = name
            box.textSize = 17f
            box.setTextColor(getColor(R.color.tarmac))
            box.buttonTintList = android.content.res.ColorStateList.valueOf(getColor(R.color.green))
            box.isChecked = pkg in watched
            box.setOnCheckedChangeListener { _, on ->
                if (on) watched.add(pkg) else watched.remove(pkg)
                Prefs.setWatched(this, watched)
            }
            apps.addView(box)
        }

        driveButton.setOnClickListener {
            if (DrivingService.instance != null) {
                stopService(Intent(this, DrivingService::class.java))
                driveButton.postDelayed({ refresh() }, 300)
                return@setOnClickListener
            }
            if (!hasMic()) { requestPermissionsNeeded(); return@setOnClickListener }
            if (!hasAccess()) Toast.makeText(this, "Saarathi can’t see ride offers yet: finish step 1", Toast.LENGTH_LONG).show()
            ContextCompat.startForegroundService(this, Intent(this, DrivingService::class.java))
            driveButton.postDelayed({ refresh() }, 300)
        }

        findViewById<Button>(R.id.testButton).setOnClickListener {
            if (Build.VERSION.SDK_INT >= 33 &&
                checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                requestPermissionsNeeded(); return@setOnClickListener
            }
            TestOffers.post(this)
        }
    }

    override fun onResume() {
        super.onResume()
        EventLog.listener = { runOnUiThread { logView.text = EventLog.text() } }
        LiveState.listener = { runOnUiThread { showLive() } }
        refresh()
    }

    override fun onPause() {
        EventLog.listener = null
        LiveState.listener = null
        super.onPause()
    }

    private fun hasAccess() = NotificationManagerCompat.getEnabledListenerPackages(this).contains(packageName)
    private fun hasMic() = checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED

    private fun requestPermissionsNeeded() {
        val wanted = mutableListOf(Manifest.permission.RECORD_AUDIO)
        if (Build.VERSION.SDK_INT >= 33) wanted.add(Manifest.permission.POST_NOTIFICATIONS)
        requestPermissions(wanted.toTypedArray(), 5)
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        refresh()
    }

    private fun step(view: TextView, done: Boolean, todo: String, ok: String) {
        view.text = if (done) ok else todo
        view.setBackgroundResource(if (done) R.drawable.bg_step_done else R.drawable.bg_step_todo)
    }

    private fun refresh() {
        step(accessStep, hasAccess(), "1. Let Saarathi see ride offers. Tap, then switch Saarathi on.", "1. Saarathi can see ride offers")
        step(micStep, hasMic(), "2. Allow the microphone. Tap to allow.", "2. Microphone allowed")
        val onDuty = DrivingService.instance != null
        dutyPill.text = if (onDuty) "On duty" else "Off duty"
        dutyPill.setBackgroundResource(if (onDuty) R.drawable.bg_pill_on else R.drawable.bg_pill_off)
        dutyPill.setTextColor(getColor(if (onDuty) android.R.color.white else R.color.tarmac))
        driveButton.text = if (onDuty) "Go off duty" else "Go on duty"
        driveButton.setBackgroundResource(if (onDuty) R.drawable.bg_stop else R.drawable.bg_go)
        logView.text = EventLog.text()
        showLive()
    }

    private fun showLive() {
        val s = LiveState.now
        val onDuty = DrivingService.instance != null
        val hasOffer = s.app.isNotBlank()
        findViewById<TextView>(R.id.liveApp).text = when {
            hasOffer -> "${s.app} offer"
            onDuty -> "Waiting for ride offers"
            else -> "No offer right now"
        }
        findViewById<TextView>(R.id.liveStatus).text = s.status
        findViewById<View>(R.id.liveOffer).visibility = if (hasOffer) View.VISIBLE else View.GONE
        findViewById<TextView>(R.id.liveFare).text = s.fare?.let { "₹$it" } ?: "₹ –"
        findViewById<TextView>(R.id.liveTrip).text = s.trip
        findViewById<TextView>(R.id.liveSaid).text =
            s.said.ifBlank { if (onDuty) "Listening for ride offers." else "Go on duty and Saarathi will read each ride offer aloud." }
        findViewById<TextView>(R.id.liveHeard).text = if (s.heard.isBlank()) "" else "You said: ${s.heard}"
    }
}
