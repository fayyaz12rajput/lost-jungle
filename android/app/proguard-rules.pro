# Magic Zoo ProGuard / R8 rules (release build has minification on).
# The app is a single-Activity WebView app; keep the entry point and the
# WebView callbacks so R8 never strips them.

-keep class com.magiczoo.puzzle.MainActivity { *; }
-keepclassmembers class com.magiczoo.puzzle.MainActivity { *; }

# WebView callbacks are handed to the framework; keep them intact.
-keep class * extends android.webkit.WebViewClient { *; }
-keep class * extends android.webkit.WebChromeClient { *; }
