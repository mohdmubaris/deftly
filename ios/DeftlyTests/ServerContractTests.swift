import Foundation
import Testing

/// The same values are checked in web/test/unit/app-contract.test.ts and on Android.
struct ServerContractTests {
    @Test func storeAccountMatchesServer() {
        #expect(StoreAccount.token(for: "user_123").uuidString.lowercased() == "aabb3757-de12-5e61-95e9-486c232feaf8")
    }

    @Test func usageEventUsesServerFields() throws {
        let event = CollectRequest.Event(type: "tool_open", tool: "notes", newSession: true)
        let encoder = JSONEncoder()
        encoder.outputFormatting = .sortedKeys
        let text = String(decoding: try encoder.encode(CollectRequest(sid: "abcdefgh", events: [event], appVersion: "1.0.0")), as: UTF8.self)
        #expect(text == #"{"appVersion":"1.0.0","events":[{"newSession":true,"tool":"notes","type":"tool_open"}],"platform":"ios","sid":"abcdefgh"}"#)
    }

    @Test func readsSuggestedTasks() throws {
        let body = #"{"tasks":[{"title":"Call Sam","due":"2026-12-29T20:00:00.000Z","allDay":true,"priority":"high"}],"summary":{"title":"Calls","text":"One call"}}"#
        let reply = try JSONDecoder().decode(TasksResponse.self, from: Data(body.utf8))
        #expect(reply.summary.text == "One call")
        // Midnight on 30 December in Dubai, so the reminder is at 09:00 that day (05:00 UTC).
        let due = NotesLogic.dueDate(try #require(reply.tasks.first), timeZone: try #require(TimeZone(identifier: "Asia/Dubai")))
        #expect(due == ServerDate.parse("2026-12-30T05:00:00Z"))
    }

    @Test func readsServerDatesWithMilliseconds() {
        #expect(ServerDate.parse("2026-12-30T00:00:00.000Z") != nil)
        #expect(ServerDate.parse("2026-12-30T00:00:00Z") != nil)
        #expect(ServerDate.parse("tomorrow") == nil)
    }
}
