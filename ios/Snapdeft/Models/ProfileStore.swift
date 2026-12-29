import Foundation

/// The local "My details" profile used by PDF form auto-fill. Lives only on this device and is
/// sent only for an explicit `/ai/form-fill` call.
nonisolated struct MyDetails: Codable, Equatable, Sendable {
    var fullName = ""
    var email = ""
    var phone = ""
    var address = ""
    var city = ""
    var country = ""
    var nationality = ""
    var dateOfBirth = ""

    var isEmpty: Bool { asDictionary.isEmpty }

    /// Non-empty fields only.
    var asDictionary: [String: String] {
        let all: [String: String] = [
            "fullName": fullName, "email": email, "phone": phone, "address": address,
            "city": city, "country": country, "nationality": nationality, "dateOfBirth": dateOfBirth,
        ]
        return all.filter { !$0.value.trimmingCharacters(in: .whitespaces).isEmpty }
    }
}

@Observable
final class ProfileStore {
    static let shared = ProfileStore()
    private static let key = "myDetails"

    private(set) var details: MyDetails

    private init() {
        if let data = UserDefaults.standard.data(forKey: Self.key),
           let decoded = try? JSONDecoder().decode(MyDetails.self, from: data) {
            details = decoded
        } else {
            details = MyDetails()
        }
    }

    func update(_ newValue: MyDetails) {
        details = newValue
        persist()
    }

    func clear() { update(MyDetails()) }

    private func persist() {
        if let data = try? JSONEncoder().encode(details) {
            UserDefaults.standard.set(data, forKey: Self.key)
        }
    }
}
