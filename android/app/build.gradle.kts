plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.lostjungle.game"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.lostjungle.game"
        minSdk = 24
        targetSdk = 36
        versionCode = 1
        versionName = "0.1"
    }

    // Release signing with a fixed keystore (passed as Gradle properties from
    // GitHub repo secrets). A fixed key makes every release build carry the
    // same signature, so Google Play accepts the AAB/APK as an update to the
    // same app and users keep their data — no uninstall needed between
    // versions. When the properties are absent (e.g. a local debug build)
    // the release build simply stays unsigned.
    //
    // CI contract: the workflow decodes the release keystore to
    // android/release.keystore and passes the keystore credentials as
    // Gradle properties (-PRELEASE_STORE_PASSWORD, -PRELEASE_KEY_ALIAS,
    // -PRELEASE_KEY_PASSWORD). If RELEASE_STORE_FILE is not passed, fall back
    // to that decoded keystore so the release build is signed whenever the
    // keystore is present. Without a signing config, AGP still exits 0 but
    // writes app-release-unsigned.apk instead of app-release.apk, and the
    // upload/publish steps (which expect app-release.apk) fail.
    val releaseStoreFile = (project.findProperty("RELEASE_STORE_FILE") as? String)
        ?: if (file("../release.keystore").exists()) "../release.keystore" else null
    if (releaseStoreFile != null) {
        signingConfigs {
            create("release") {
                storeFile = file(releaseStoreFile)
                storePassword = project.findProperty("RELEASE_STORE_PASSWORD") as? String
                keyAlias = project.findProperty("RELEASE_KEY_ALIAS") as? String
                keyPassword = project.findProperty("RELEASE_KEY_PASSWORD") as? String
            }
        }
    }

    buildTypes {
        release {
            // R8 on: strips unused code/resources so the APK is smaller and
            // installs faster (proven on the Morph APK app: classes.dex
            // 5.6 MB -> 642 KB, APK 2.77 MB -> 962 KB).
            isMinifyEnabled = true
            isShrinkResources = true
            if (releaseStoreFile != null) {
                signingConfig = signingConfigs.getByName("release")
            }
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.activity:activity-ktx:1.9.2")
}
