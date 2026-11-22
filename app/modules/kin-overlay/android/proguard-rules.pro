# Vosk talks to its native library through JNA, which looks things up by name.
-keep class com.sun.jna.** { *; }
-keep class * implements com.sun.jna.** { *; }
-keep class org.vosk.** { *; }
# JNA has desktop-only bits that reference AWT. Android never calls them.
-dontwarn java.awt.**
