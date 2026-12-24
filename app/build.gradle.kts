plugins { id("com.android.application") }

android {
    namespace = "com.hieloeterno.bogota"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.hieloeterno.bogota"
        minSdk = 26
        targetSdk = 34
        versionCode = 105
        versionName = "1.2.1"
    }

    // La firma sale de los secretos de GitHub: así cada versión se instala encima de la anterior.
    val ks = file("bogota.keystore")
    val clave = System.getenv("KEYSTORE_PASSWORD")
    if (ks.exists() && !clave.isNullOrEmpty()) {
        signingConfigs { create("bogota") { storeFile = ks; storePassword = clave; keyAlias = "bogota"; keyPassword = clave } }
        buildTypes.getByName("release").signingConfig = signingConfigs.getByName("bogota")
    }
    buildTypes { release { isMinifyEnabled = false } }

    androidResources { noCompress += listOf("bin", "webp") }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    lint { checkReleaseBuilds = false }
}
