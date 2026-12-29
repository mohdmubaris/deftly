import Foundation

/// HTTP client for the Snapdeft API (docs/API.md).
/// - Base URL from Info.plist `SnapdeftAPIBaseURL` (default https://snapdeft.web.app).
/// - Bearer token from Firebase `getIDToken()` for endpoints.
/// - Non-2xx responses are decoded from the error envelope into `SnapdeftAPIError`.
final class APIClient {
    static let shared = APIClient()

    let baseURL: URL

    private init() {
        let raw = (Bundle.main.object(forInfoDictionaryKey: "SnapdeftAPIBaseURL") as? String)?
            .trimmingCharacters(in: .whitespacesAndNewlines)
        if let raw, !raw.isEmpty, let url = URL(string: raw) {
            baseURL = url
        } else {
            baseURL = URL(string: "https://snapdeft.web.app")!
        }
    }

    /// Web pages (privacy, terms, account deletion) live on the same host.
    func webURL(_ path: String) -> URL {
        baseURL.appending(path: path)
    }

    // MARK: Requests

    func makeRequest(_ method: String,
                     _ path: String,
                     query: [URLQueryItem] = [],
                     auth: Bool,
                     body: Data? = nil,
                     contentType: String = "application/json",
                     timeout: TimeInterval = 60) async throws -> URLRequest {
        var url = baseURL.appending(path: path)
        if !query.isEmpty {
            var components = URLComponents(url: url, resolvingAgainstBaseURL: false)
            components?.queryItems = query
            if let withQuery = components?.url { url = withQuery }
        }
        var request = URLRequest(url: url)
        request.httpMethod = method
        request.timeoutInterval = timeout
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.setValue(Self.languageCode, forHTTPHeaderField: "Accept-Language")
        if let body {
            request.httpBody = body
            request.setValue(contentType, forHTTPHeaderField: "Content-Type")
        }
        if auth {
            guard let token = try await AuthService.shared.idToken() else {
                throw SnapdeftAPIError.signInRequired
            }
            request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        }
        return request
    }

    /// Sends a request and returns the body of a 2xx response.
    func send(_ request: URLRequest) async throws -> Data {
        let result: (Data, URLResponse)
        do {
            result = try await URLSession.shared.data(for: request)
        } catch {
            throw Self.mapTransportError(error)
        }
        let (data, response) = result
        guard let http = response as? HTTPURLResponse else {
            throw SnapdeftAPIError(status: 0, code: "bad_response", message: "Unexpected server response.")
        }
        guard (200..<300).contains(http.statusCode) else {
            throw SnapdeftAPIError.decode(status: http.statusCode, data: data,
                                        retryAfterHeader: http.value(forHTTPHeaderField: "Retry-After"))
        }
        // Counted once per finished request: "summarize", "ocr", "remove-background"...
        if let path = request.url?.path(), let range = path.range(of: "/api/v1/ai/") {
            Analytics.shared.track(.aiUse, feature: String(path[range.upperBound...]))
        }
        return data
    }

    func get<T: Decodable>(_ type: T.Type, _ path: String, query: [URLQueryItem] = [], auth: Bool) async throws -> T {
        let request = try await makeRequest("GET", path, query: query, auth: auth)
        return try Self.decode(type, from: try await send(request))
    }

    func post<T: Decodable, B: Encodable>(_ type: T.Type, _ path: String, body: B, auth: Bool = true,
                                          timeout: TimeInterval = 90) async throws -> T {
        let data = try JSONEncoder().encode(body)
        let request = try await makeRequest("POST", path, auth: auth, body: data, timeout: timeout)
        return try Self.decode(type, from: try await send(request))
    }

    func delete<T: Decodable>(_ type: T.Type, _ path: String, jsonBody: Data? = nil, auth: Bool = true) async throws -> T {
        let request = try await makeRequest("DELETE", path, auth: auth, body: jsonBody)
        return try Self.decode(type, from: try await send(request))
    }

    func postMultipart<T: Decodable>(_ type: T.Type, _ path: String, form: MultipartForm,
                                     timeout: TimeInterval = 300) async throws -> T {
        let request = try await makeRequest("POST", path, auth: true, body: form.finalized(),
                                            contentType: form.contentType, timeout: timeout)
        return try Self.decode(type, from: try await send(request))
    }

    /// Multipart upload that returns the raw response body (e.g. a PNG from remove-background).
    func postMultipartData(_ path: String, form: MultipartForm, timeout: TimeInterval = 180) async throws -> Data {
        let request = try await makeRequest("POST", path, auth: true, body: form.finalized(),
                                            contentType: form.contentType, timeout: timeout)
        return try await send(request)
    }

    /// Streams a `text/plain` chunked answer (pdf-chat). The request must already carry auth.
    nonisolated static func streamText(_ request: URLRequest) -> AsyncThrowingStream<String, Error> {
        AsyncThrowingStream { continuation in
            let task = Task {
                do {
                    let (bytes, response) = try await URLSession.shared.bytes(for: request)
                    guard let http = response as? HTTPURLResponse else {
                        throw SnapdeftAPIError(status: 0, code: "bad_response", message: "Unexpected server response.")
                    }
                    if !(200..<300).contains(http.statusCode) {
                        var body = Data()
                        for try await byte in bytes {
                            body.append(byte)
                            if body.count > 64_000 { break }
                        }
                        throw SnapdeftAPIError.decode(status: http.statusCode, data: body,
                                                    retryAfterHeader: http.value(forHTTPHeaderField: "Retry-After"))
                    }
                    var pending: [UInt8] = []
                    for try await byte in bytes {
                        pending.append(byte)
                        if let text = String(bytes: pending, encoding: .utf8) {
                            continuation.yield(text)
                            pending.removeAll(keepingCapacity: true)
                        } else if pending.count > 8 {
                            pending.removeAll(keepingCapacity: true)
                        }
                    }
                    continuation.finish()
                } catch {
                    continuation.finish(throwing: mapTransportError(error))
                }
            }
            continuation.onTermination = { _ in task.cancel() }
        }
    }

    // MARK: Helpers

    nonisolated static func decode<T: Decodable>(_ type: T.Type, from data: Data) throws -> T {
        do {
            return try JSONDecoder().decode(type, from: data)
        } catch {
            throw SnapdeftAPIError(status: 200, code: "bad_response", message: "The server sent something Snapdeft didn't understand.")
        }
    }

    nonisolated static func mapTransportError(_ error: Error) -> Error {
        if error is SnapdeftAPIError || error is CancellationError { return error }
        if let urlError = error as? URLError {
            switch urlError.code {
            case .notConnectedToInternet, .networkConnectionLost, .cannotConnectToHost,
                 .cannotFindHost, .timedOut, .dataNotAllowed, .internationalRoamingOff:
                return SnapdeftAPIError.offline
            case .cancelled:
                return CancellationError()
            default:
                return error
            }
        }
        return error
    }

    nonisolated static var languageCode: String {
        Locale.preferredLanguages.first.map { String($0.prefix(2)) } ?? "en"
    }

    nonisolated static var appVersion: String {
        Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "1.0.0"
    }
}
