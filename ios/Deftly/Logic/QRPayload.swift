import Foundation

nonisolated enum WiFiSecurity: String, CaseIterable, Identifiable, Sendable {
    case wpa = "WPA"
    case wep = "WEP"
    case none = "nopass"

    var id: String { rawValue }

    var title: LocalizedStringResource {
        switch self {
        case .wpa: "WPA/WPA2/WPA3"
        case .wep: "WEP"
        case .none: "None"
        }
    }
}

nonisolated struct WiFiCredentials: Equatable, Sendable {
    var ssid: String
    var password: String
    var security: WiFiSecurity
    var hidden: Bool = false
}

/// Builds the text encoded in generated QR codes.
nonisolated enum QRPayloadBuilder {
    /// Escapes `\ ; , " :` with a backslash (ZXing Wi-Fi QR format).
    static func escapeWiFi(_ value: String) -> String {
        var out = ""
        for ch in value {
            if ch == "\\" || ch == ";" || ch == "," || ch == "\"" || ch == ":" {
                out.append("\\")
            }
            out.append(ch)
        }
        return out
    }

    /// `WIFI:T:WPA;S:My\;Net;P:secret;H:true;;`
    static func wifi(_ c: WiFiCredentials) -> String {
        var s = "WIFI:T:\(c.security.rawValue);S:\(escapeWiFi(c.ssid));"
        if c.security != .none {
            s += "P:\(escapeWiFi(c.password));"
        }
        if c.hidden {
            s += "H:true;"
        }
        return s + ";"
    }

    /// Adds `https://` when the user typed a bare domain.
    static func url(_ raw: String) -> String {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return "" }
        if trimmed.range(of: "^[a-zA-Z][a-zA-Z0-9+.-]*:", options: .regularExpression) != nil {
            return trimmed
        }
        return "https://" + trimmed
    }

    static func email(to address: String, subject: String = "", body: String = "") -> String {
        var components = URLComponents()
        components.scheme = "mailto"
        components.path = address.trimmingCharacters(in: .whitespacesAndNewlines)
        var items: [URLQueryItem] = []
        if !subject.isEmpty { items.append(URLQueryItem(name: "subject", value: subject)) }
        if !body.isEmpty { items.append(URLQueryItem(name: "body", value: body)) }
        if !items.isEmpty { components.queryItems = items }
        return components.string ?? "mailto:\(address)"
    }

    static func phone(_ number: String) -> String {
        let allowed = Set("+0123456789*#")
        return "tel:" + number.filter { allowed.contains($0) }
    }

    /// vCard 3.0 for a contact QR.
    static func vCard(name: String, phone: String = "", email: String = "", organization: String = "", url: String = "") -> String {
        func esc(_ v: String) -> String {
            v.replacingOccurrences(of: "\\", with: "\\\\")
                .replacingOccurrences(of: ",", with: "\\,")
                .replacingOccurrences(of: ";", with: "\\;")
                .replacingOccurrences(of: "\n", with: "\\n")
        }
        var lines = ["BEGIN:VCARD", "VERSION:3.0", "N:\(esc(name));;;;", "FN:\(esc(name))"]
        if !organization.isEmpty { lines.append("ORG:\(esc(organization))") }
        if !phone.isEmpty { lines.append("TEL;TYPE=CELL:\(esc(phone))") }
        if !email.isEmpty { lines.append("EMAIL:\(esc(email))") }
        if !url.isEmpty { lines.append("URL:\(esc(url))") }
        lines.append("END:VCARD")
        return lines.joined(separator: "\r\n")
    }
}

/// What a scanned code contains, so the result sheet can offer the right actions.
nonisolated enum ScannedPayload: Equatable, Sendable {
    case url(URL)
    case wifi(WiFiCredentials)
    case contact(vCard: String, name: String)
    case email(address: String, subject: String?, body: String?)
    case phone(String)
    case sms(number: String, body: String?)
    case product(code: String)
    case text(String)

    static func parse(_ raw: String) -> ScannedPayload {
        let text = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        let upper = text.uppercased()

        if upper.hasPrefix("WIFI:"), let wifi = parseWiFi(text) {
            return .wifi(wifi)
        }
        if upper.hasPrefix("BEGIN:VCARD") {
            return .contact(vCard: text, name: vCardName(text) ?? "")
        }
        if upper.hasPrefix("MECARD:") {
            let name = meCardField("N", in: text) ?? ""
            return .contact(vCard: meCardToVCard(text), name: name)
        }
        if upper.hasPrefix("MAILTO:") {
            let comps = URLComponents(string: text)
            let subject = comps?.queryItems?.first(where: { $0.name.lowercased() == "subject" })?.value
            let body = comps?.queryItems?.first(where: { $0.name.lowercased() == "body" })?.value
            let address = comps?.path ?? String(text.dropFirst(7))
            return .email(address: address, subject: subject, body: body)
        }
        if upper.hasPrefix("MATMSG:") {
            let to = meCardField("TO", in: text) ?? ""
            return .email(address: to, subject: meCardField("SUB", in: text), body: meCardField("BODY", in: text))
        }
        if upper.hasPrefix("TEL:") {
            return .phone(String(text.dropFirst(4)))
        }
        if upper.hasPrefix("SMSTO:") || upper.hasPrefix("SMS:") {
            let rest = upper.hasPrefix("SMSTO:") ? String(text.dropFirst(6)) : String(text.dropFirst(4))
            let parts = rest.split(separator: ":", maxSplits: 1).map(String.init)
            return .sms(number: parts.first ?? "", body: parts.count > 1 ? parts[1] : nil)
        }
        if text.allSatisfy(\.isNumber), [8, 12, 13, 14].contains(text.count), BarcodeValidator.isValidGTIN(text) {
            return .product(code: text)
        }
        if let url = URL(string: text), let scheme = url.scheme?.lowercased(),
           ["http", "https"].contains(scheme), url.host != nil {
            return .url(url)
        }
        if !text.contains(" "), text.contains("."), let url = URL(string: "https://" + text), url.host?.contains(".") == true,
           text.range(of: "^[A-Za-z0-9.-]+\\.[A-Za-z]{2,}(/.*)?$", options: .regularExpression) != nil {
            return .url(url)
        }
        return .text(text)
    }

    /// Parses `WIFI:T:WPA;S:name;P:pass;H:true;;` honouring backslash escapes.
    static func parseWiFi(_ raw: String) -> WiFiCredentials? {
        guard raw.uppercased().hasPrefix("WIFI:") else { return nil }
        let body = String(raw.dropFirst(5))
        var fields: [String] = []
        var current = ""
        var escaping = false
        for ch in body {
            if escaping {
                current.append("\\")
                current.append(ch)
                escaping = false
            } else if ch == "\\" {
                escaping = true
            } else if ch == ";" {
                fields.append(current)
                current = ""
            } else {
                current.append(ch)
            }
        }
        if !current.isEmpty { fields.append(current) }

        var ssid: String?
        var password = ""
        var security = WiFiSecurity.wpa
        var hidden = false
        var sawType = false
        for field in fields where !field.isEmpty {
            guard let colon = field.firstIndex(of: ":") else { continue }
            let key = field[..<colon].uppercased()
            let value = unescape(String(field[field.index(after: colon)...]))
            switch key {
            case "S": ssid = value
            case "P": password = value
            case "T":
                sawType = true
                let t = value.uppercased()
                if t == "WEP" { security = .wep }
                else if t == "NOPASS" || t.isEmpty { security = .none }
                else { security = .wpa }
            case "H": hidden = value.lowercased() == "true"
            default: break
            }
        }
        guard let ssid else { return nil }
        if !sawType && password.isEmpty { security = .none }
        return WiFiCredentials(ssid: ssid, password: password, security: security, hidden: hidden)
    }

    static func unescape(_ value: String) -> String {
        var out = ""
        var escaping = false
        for ch in value {
            if escaping {
                out.append(ch)
                escaping = false
            } else if ch == "\\" {
                escaping = true
            } else {
                out.append(ch)
            }
        }
        return out
    }

    static func vCardName(_ vcard: String) -> String? {
        for line in vcard.components(separatedBy: .newlines) {
            let upper = line.uppercased()
            if upper.hasPrefix("FN:") || upper.hasPrefix("FN;") {
                if let colon = line.firstIndex(of: ":") {
                    return unescape(String(line[line.index(after: colon)...])).trimmingCharacters(in: .whitespaces)
                }
            }
        }
        return nil
    }

    static func meCardField(_ key: String, in text: String) -> String? {
        let body = text.drop(while: { $0 != ":" }).dropFirst()
        for part in body.split(separator: ";") {
            let pieces = part.split(separator: ":", maxSplits: 1).map(String.init)
            if pieces.count == 2, pieces[0].uppercased() == key {
                return pieces[1]
            }
        }
        return nil
    }

    static func meCardToVCard(_ text: String) -> String {
        let rawName = meCardField("N", in: text) ?? ""
        // MECARD names are "Last,First".
        let nameParts = rawName.split(separator: ",").map(String.init)
        let name = nameParts.count == 2 ? "\(nameParts[1]) \(nameParts[0])" : rawName
        return QRPayloadBuilder.vCard(name: name,
                                      phone: meCardField("TEL", in: text) ?? "",
                                      email: meCardField("EMAIL", in: text) ?? "",
                                      organization: meCardField("ORG", in: text) ?? "",
                                      url: meCardField("URL", in: text) ?? "")
    }
}
