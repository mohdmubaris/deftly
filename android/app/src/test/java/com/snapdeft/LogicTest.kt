package com.snapdeft

import com.snapdeft.core.designsystem.AccentChoice
import com.snapdeft.core.designsystem.AccentMapper
import com.snapdeft.core.designsystem.AccentPreset
import com.snapdeft.core.designsystem.BrandTokens
import com.snapdeft.core.designsystem.ColorMath
import com.snapdeft.core.files.FileSize
import com.snapdeft.core.nav.DeepLinks
import com.snapdeft.core.nav.Destination
import com.snapdeft.core.network.ApiErrorParser
import com.snapdeft.core.network.ApiException
import com.snapdeft.core.network.Credits
import com.snapdeft.core.network.Plan
import com.snapdeft.core.tools.ToolId
import com.snapdeft.features.compressor.Bitrate
import com.snapdeft.features.converter.ResizeMath
import com.snapdeft.features.qr.Gtin
import com.snapdeft.features.qr.WifiPayload
import com.snapdeft.features.scanner.PageMarkers
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Locale

class BitrateTest {
    @Test fun fitsUnder16Mb() {
        val target = FileSize.megabytes(16.0)
        val v = Bitrate.videoBitrateFor(target, 60_000)!!
        val est = Bitrate.estimatedBytes(v, Bitrate.DEFAULT_AUDIO_BPS, 60_000)
        assertTrue("estimate $est must be <= $target", est <= target)
        assertTrue(v > 1_500_000)
    }

    @Test fun tooLongReturnsNull() = assertNull(Bitrate.videoBitrateFor(FileSize.megabytes(1.0), 3_600_000))

    @Test fun presetNeverBelowMinimum() = assertEquals(Bitrate.MIN_VIDEO_BPS, Bitrate.presetBitrate(10_000, Bitrate.Quality.Small))
}

class WifiPayloadTest {
    @Test fun escapesSpecials() {
        val p = WifiPayload.build("My;Net", "p:a\"ss\\", WifiPayload.Security.WPA)
        assertEquals("WIFI:T:WPA;S:My\\;Net;P:p\\:a\\\"ss\\\\;;", p)
    }

    @Test fun openNetworkHasNoPassword() =
        assertEquals("WIFI:T:nopass;S:Cafe;;", WifiPayload.build("Cafe", "ignored", WifiPayload.Security.None))

    @Test fun roundTrip() {
        val p = WifiPayload.build("A,B", "x;y", WifiPayload.Security.WPA, hidden = true)
        val parsed = WifiPayload.parse(p)!!
        assertEquals("A,B", parsed.ssid)
        assertEquals("x;y", parsed.password)
        assertTrue(parsed.hidden)
    }
}

class GtinTest {
    @Test fun ean13() {
        assertTrue(Gtin.isValid("4006381333931"))
        assertFalse(Gtin.isValid("4006381333932"))
        assertEquals(1, Gtin.checkDigit("400638133393"))
    }

    @Test fun upcA() = assertTrue(Gtin.isValid("036000291452"))

    @Test fun ean8() = assertTrue(Gtin.isValid("73513537"))

    @Test fun rejectsLetters() = assertFalse(Gtin.isValid("40063813339A"))
}

class ResizeMathTest {
    @Test fun passport() = assertEquals(ResizeMath.Size(413, 531), ResizeMath.physical(35.0, 45.0, 300))

    @Test fun fitNoUpscale() = assertEquals(ResizeMath.Size(100, 50), ResizeMath.fitWithin(ResizeMath.Size(100, 50), 1000, 1000))

    @Test fun fitKeepsAspect() = assertEquals(ResizeMath.Size(1080, 810), ResizeMath.fitWithin(ResizeMath.Size(4000, 3000), 1080, 1080))

    @Test fun crop() {
        val r = ResizeMath.centerCrop(ResizeMath.Size(4000, 3000), 1, 1)
        assertEquals(listOf(500, 0, 3000, 3000), r.toList())
    }

    @Test fun sample() = assertEquals(4, ResizeMath.inSampleSize(ResizeMath.Size(4000, 3000), 1000, 700))
}

class FileSizeTest {
    @Test fun formats() {
        assertEquals("0 B", FileSize.format(0, Locale.US))
        assertEquals("1.2 kB", FileSize.format(1_234, Locale.US))
        assertEquals("15.9 MB", FileSize.format(15_900_000, Locale.US))
    }

    @Test fun saved() = assertEquals(75, FileSize.savedPercent(1000, 250))
}

class ErrorEnvelopeTest {
    @Test fun parsesEnvelope() {
        val e = ApiErrorParser.parse(429, """{"error":{"code":"rate_limited","message":"Slow down"}}""", "120")
        assertEquals(ApiException.CODE_RATE_LIMITED, e.code)
        assertEquals("Slow down", e.message)
        assertEquals(120L, e.retryAfterSeconds)
    }

    @Test fun htmlFallsBack() {
        val e = ApiErrorParser.parse(401, "<html>nope</html>")
        assertEquals(ApiException.CODE_UNAUTHORIZED, e.code)
        assertTrue(e.needsSignIn)
    }
}

class AccentTest {
    @Test fun brandRedGradientIsRedToDarkRed() {
        assertEquals(BrandTokens.RED_DEEP, AccentMapper.gradientDeep(BrandTokens.RED))
    }

    @Test fun customGradientIsHalfBlack() {
        val deep = AccentMapper.gradientDeep(0xFF0A84FF)
        assertEquals(ColorMath.blend(0xFF0A84FF, 0xFF000000, 0.5f), deep)
    }

    @Test fun onAccentContrast() {
        assertEquals(0xFFFFFFFF, AccentMapper.onAccent(AccentPreset.Crimson.hex) or 0xFF000000)
    }

    @Test fun unknownIdFallsBack() = assertEquals(AccentPreset.Default.id, AccentChoice.of("nope", null).id)

    @Test fun hsvRoundTrip() {
        val hsv = ColorMath.colorToHsv(0xFF5B4DFF)
        assertEquals("#5B4DFF", ColorMath.toHex(ColorMath.hsvToColor(hsv[0], hsv[1], hsv[2])))
    }

    @Test fun hexNormalises() = assertEquals("#E5243B", ColorMath.normalizeHex("e5243b"))
}

class PageMarkersTest {
    @Test fun joinsAndCites() {
        val text = PageMarkers.join(listOf("a", "b"))
        assertEquals("[Page 1]\na\n\n[Page 2]\nb", text)
        assertEquals(listOf(2, 1), PageMarkers.citedPages("See [Page 2] and [Page 1], [Page 2]"))
    }
}

class DeepLinkTest {
    @Test fun customScheme() =
        assertEquals(Destination.Tool(ToolId.Qr, "generate"), DeepLinks.parse("snapdeft://tool/qr?action=generate"))

    @Test fun webLink() = assertEquals(Destination.Tool(ToolId.Scanner, null), DeepLinks.parse("https://snapdeft.com/tools/pdf-scanner"))

    @Test fun foreignHostIgnored() = assertNull(DeepLinks.parse("https://evil.example/tools/qr-barcode"))
}

class CreditsTest {
    @Test fun remaining() {
        val c = Credits(plan = "free", period = "day", used = 3, limit = 5)
        assertEquals(2, c.remaining)
        assertEquals(0.6f, c.fraction!!, 0.001f)
        assertNull(Credits(unlimited = true).remaining)
    }

    @Test fun defaultPlansHaveStoreIds() =
        assertEquals(Plan.ProductIds.toSet(), Plan.Defaults.flatMap { it.productIds.values }.toSet())
}
