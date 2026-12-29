# Snapdeft R8 rules
# kotlinx.serialization
-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.AnnotationsKt
-keepclassmembers class com.snapdeft.** {
    *** Companion;
}
-keepclasseswithmembers class com.snapdeft.** {
    kotlinx.serialization.KSerializer serializer(...);
}
# PdfBox-Android optional JPX/JBIG2 decoders
-dontwarn com.gemalto.jp2.**
-dontwarn org.bouncycastle.**
# OkHttp platform probing
-dontwarn org.conscrypt.**
-dontwarn org.openjsse.**
