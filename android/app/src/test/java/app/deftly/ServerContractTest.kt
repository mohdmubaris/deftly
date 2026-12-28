package app.deftly

import app.deftly.core.billing.playAccountId
import app.deftly.core.network.AiTasksRequest
import app.deftly.core.network.AiTasksResponse
import app.deftly.core.network.CollectEvent
import app.deftly.core.network.CollectRequest
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** The same values are checked in web/test/unit/app-contract.test.ts and ios/DeftlyTests. */
class ServerContractTest {
    private val json = Json { ignoreUnknownKeys = true; explicitNulls = false; encodeDefaults = true }

    @Test fun playAccountIdMatchesServer() = assertEquals("aabb3757-de12-5e61-95e9-486c232feaf8", playAccountId("user_123"))

    @Test fun usageEventUsesServerFields() = assertEquals(
        """{"sid":"abcdefgh","events":[{"type":"tool_open","tool":"notes","newSession":true}],"platform":"android","appVersion":"1.0.0"}""",
        json.encodeToString(CollectRequest("abcdefgh", listOf(CollectEvent("tool_open", tool = "notes", newSession = true)), appVersion = "1.0.0")),
    )

    @Test fun tasksUseServerFields() {
        assertTrue(json.encodeToString(AiTasksRequest("Call Sam", "Asia/Dubai", "2026-12-29T08:00:00Z")).contains("\"timeZone\":\"Asia/Dubai\""))
        val r = json.decodeFromString<AiTasksResponse>("""{"tasks":[{"title":"Call Sam","due":"2026-12-29T20:00:00.000Z","allDay":true,"priority":"high"}],"summary":{"title":"Calls","text":"One call"}}""")
        assertEquals("Call Sam", r.tasks.single().title)
        assertTrue(r.tasks.single().allDay)
        assertEquals("One call", r.summary.text)
    }
}
