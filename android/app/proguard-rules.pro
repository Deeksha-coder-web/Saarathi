# Saarathi ProGuard / R8 Rules

# Preserve all Android framework components declared in AndroidManifest
-keep public class * extends android.app.Activity
-keep public class * extends android.app.Application
-keep public class * extends android.app.Service
-keep public class * extends android.content.BroadcastReceiver
-keep public class * extends android.content.ContentProvider
-keep public class * extends android.service.notification.NotificationListenerService

# Keep Saarathi classes, services, objects, and data classes
-keep class com.saarathi.voice.** { *; }
-keepclassmembers class com.saarathi.voice.** { *; }

# Keep attributes required for reflection and debugging line numbers
-keepattributes SourceFile,LineNumberTable
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod

# Keep Kotlin metadata
-keep class kotlin.Metadata { *; }
