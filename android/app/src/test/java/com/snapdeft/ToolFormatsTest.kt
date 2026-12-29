package com.snapdeft

import com.snapdeft.features.compressor.CompressorEngine
import com.snapdeft.features.compressor.VideoInfo
import com.snapdeft.features.compressor.VideoPreset
import com.snapdeft.features.converter.bmpHeader
import com.snapdeft.features.converter.icoContainer
import com.snapdeft.features.qr.CodeParser
import com.snapdeft.features.qr.CodeType
import com.snapdeft.features.qr.QrBuild
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.nio.ByteBuffer
import java.nio.ByteOrder

class ToolFormatsTest {
    private fun le(b: ByteArray) = ByteBuffer.wrap(b).order(ByteOrder.LITTLE_ENDIAN)

    @Test fun icoPointsAtEachImage() {
        val ico = icoContainer(listOf(16 to byteArrayOf(1, 2, 3), 256 to byteArrayOf(9, 8)))
        val b = le(ico)
        assertEquals(1, b.getShort(2).toInt())
        assertEquals(2, b.getShort(4).toInt())
        assertEquals(16, ico[6].toInt())
        assertEquals("256 is stored as 0", 0, ico[22].toInt())
        assertEquals(38, b.getInt(18))
        assertEquals(41, b.getInt(34))
        assertEquals(9, ico[41].toInt())
        assertEquals(43, ico.size)
    }

    @Test fun bmpHeaderPadsRows() {
        val h = le(bmpHeader(3, 2))
        assertEquals(54 + 24, h.getInt(2)) // 9 bytes a row, padded to 12
        assertEquals(3, h.getInt(18))
        assertEquals(24, h.getShort(28).toInt())
    }

    @Test fun contactRoundTripsSpecialCharacters() {
        val raw = QrBuild.contact("Al;i, B:c", "+971 50", "a@b.test", "X\\Y")
        assertEquals(CodeType.Contact, CodeParser.classify(raw, "QR_CODE"))
        val c = CodeParser.contact(raw)
        assertEquals("X\\Y", c.org)
        assertEquals("a@b.test", c.emails.single())
        assertTrue(c.name!!.contains("Al;i"))
    }

    @Test fun emailRoundTrips() {
        val e = CodeParser.email(QrBuild.email("a@b.test", "Hi & bye", "1+1=2"))
        assertEquals("Hi & bye", e.subject)
        assertEquals("1+1=2", e.body)
    }

    @Test fun fit16StaysUnderTheLimitOrRefuses() {
        val short = CompressorEngine.plan(VideoInfo(60_000, 12_000_000, 1920, 1080), VideoPreset.Fit16, null, false)
        assertNotNull(short)
        assertTrue(short!!.estimatedBytes <= 16_000_000)
        assertNull(CompressorEngine.plan(VideoInfo(3_600_000, 12_000_000, 1920, 1080), VideoPreset.Fit16, null, false))
    }
}
