package com.saarathi.voice

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.provider.Settings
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

    private lateinit var accessStatus: TextView
    private lateinit var micStatus: TextView
    private lateinit var driveButton: Button
    private lateinit var logView: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        accessStatus = findViewById(R.id.accessStatus)
        micStatus = findViewById(R.id.micStatus)
        driveButton = findViewById(R.id.driveButton)
        logView = findViewById(R.id.log)

        findViewById<Button>(R.id.accessButton).setOnClickListener {
            startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
        }
        findViewById<Button>(R.id.micButton).setOnClickListener { requestPermissionsNeeded() }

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
            box.textSize = 18f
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
            if (!hasAccess()) Toast.makeText(this, "Allow notification access first (step 1)", Toast.LENGTH_LONG).show()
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
        refresh()
    }

    override fun onPause() {
        EventLog.listener = null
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

    private fun refresh() {
        accessStatus.text = if (hasAccess()) "✓ Notification access is on" else "✗ Notification access is off"
        micStatus.text = if (hasMic()) "✓ Microphone allowed" else "✗ Microphone not allowed"
        driveButton.text = if (DrivingService.instance != null) "Stop driving mode" else "Start driving mode"
        logView.text = EventLog.text()
    }
}
