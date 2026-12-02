import SwiftUI
private let feedbackSessionID = UUID().uuidString

private struct Announcement: Decodable {
    let id: String, title: String, message: String, action: String, audience: String, expiresAt: String
    let platforms: [String]
    var current: Bool { platforms.contains("ios") && title.count <= 80 && message.count <= 500 && UUID(uuidString: id) != nil && ["none", "signin", "download", "privacy", "feedback"].contains(action) && ["all", "guest", "signedin"].contains(audience) && (ISO8601DateFormatter().date(from: expiresAt) ?? .distantPast) > Date() }
}
struct DhunMessagesView: View {
    @EnvironmentObject var account: CloudAccount
    @Environment(\.scenePhase) private var phase
    @AppStorage("announcementDismissed") private var dismissed = ""
    @AppStorage("feedbackAsked") private var asked = false
    @AppStorage("feedbackVisits") private var visits = 0
    @AppStorage("feedbackLastSession") private var lastSession = ""
    @State private var notice: Announcement?
    @State private var feedback = false
    @State private var profile = false
    @State private var fetched = Date.distantPast
    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if let n = notice, n.current, n.id != dismissed, n.audience == "all" || (n.audience == "signedin") == account.connected {
                VStack(alignment: .leading, spacing: 8) {
                    Text(n.title).font(.headline); Text(n.message)
                    HStack {
                        switch n.action {
                        case "signin": Button(account.connected ? "Your profile" : "Sign in") { profile = true }
                        case "feedback": Button("Send feedback") { asked = true; feedback = true }
                        case "download": Link("Downloads", destination: URL(string: "https://dhun-cloud.vercel.app/download")!)
                        case "privacy": Link("Privacy", destination: URL(string: "https://dhun-cloud.vercel.app/#privacy")!)
                        default: EmptyView()
                        }
                        Button("Dismiss") { dismissed = n.id }
                    }.font(.subheadline)
                }.padding().background(.white.opacity(0.08), in: RoundedRectangle(cornerRadius: 16))
            }
            Button("Help shape Dhun · Send feedback") { asked = true; feedback = true }.font(.subheadline)
        }
        .sheet(isPresented: $feedback) { FeedbackView() }
        .sheet(isPresented: $profile) { ProfileView() }
        .task {
            guard !ProcessInfo.processInfo.arguments.contains("--ui-testing") else { return }
            if lastSession != feedbackSessionID { visits = min(3, visits + 1); lastSession = feedbackSessionID }
            if visits >= 3 && !asked { asked = true; feedback = true }
            await load()
        }
        .onChange(of: phase) { _, value in if value == .active { Task { await load() } } }
    }
    private func load() async {
        guard Date().timeIntervalSince(fetched) >= 900 else { return }; fetched = Date()
        do {
            var request = URLRequest(url: URL(string: "https://dhun-cloud.vercel.app/api/announcements")!); request.timeoutInterval = 6
            let (data, response) = try await URLSession.shared.data(for: request)
            guard data.count <= 16384, (response as? HTTPURLResponse)?.statusCode == 200 else { notice = nil; return }
            struct Feed: Decodable { let announcement: Announcement? }
            notice = try JSONDecoder().decode(Feed.self, from: data).announcement
        } catch { notice = nil }
    }
}
private struct ReviewInbox: Decodable {
    struct Entry: Decodable { let review: String, reply: String }
    let replies: [Entry]
}
struct FeedbackView: View {
    private let receiptKey = "dhunReviewReceipts"
    private func checkReplies() async {
        busy = true; defer { busy = false }
        let receipts = UserDefaults.standard.stringArray(forKey: receiptKey) ?? []
        guard !receipts.isEmpty else { message = "No replies yet on this device."; return }
        do {
            var request = URLRequest(url: URL(string: "https://dhun-cloud.vercel.app/api/feedback/replies")!)
            request.httpMethod = "POST"; request.timeoutInterval = 10
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try JSONEncoder().encode(["receipts": receipts])
            let (data, response) = try await URLSession.shared.data(for: request)
            guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw URLError(.badServerResponse) }
            let rows = try JSONDecoder().decode(ReviewInbox.self, from: data).replies
            message = rows.isEmpty ? "No replies yet." : rows.map { $0.review + " — Dhun: " + $0.reply }.joined(separator: "\n\n")
        } catch { message = "Could not check replies. Please try again." }
    }
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var review = ""
    @State private var improvement = ""
    @State private var message = ""
    @State private var rating = 0
    @State private var busy = false
    var body: some View {
        NavigationStack {
            Form {
                Section { Text("No sign-in needed. Your name, rating and feedback go privately to the Dhun team with your platform, app version and submission date. Please leave out sensitive details.") }
                Button("Check private replies on this device") { Task { await checkReplies() } }.disabled(busy)
                Section("Your feedback") {
                    TextField("Name", text: $name).onChange(of: name) { _, value in name = String(value.prefix(60)) }
                    Picker("Rating", selection: $rating) { Text("Choose stars").tag(0); ForEach(1...5, id: \.self) { Text("\($0) stars").tag($0) } }
                    TextField("Your review", text: $review, axis: .vertical).lineLimit(3...6).onChange(of: review) { _, value in review = String(value.prefix(1500)) }
                    TextField("What could improve? (optional)", text: $improvement, axis: .vertical).lineLimit(2...5).onChange(of: improvement) { _, value in improvement = String(value.prefix(1500)) }
                }.disabled(busy)
                Section { Link("Privacy", destination: URL(string: "https://dhun-cloud.vercel.app/#privacy")!); Button(busy ? "Sending…" : "Agree & send feedback") { Task { await send() } }.disabled(busy || name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || rating == 0 || review.trimmingCharacters(in: .whitespacesAndNewlines).count < 3); Text(message).font(.caption) }
            }.navigationTitle("Help shape Dhun").toolbar { Button("Not now") { dismiss() }.disabled(busy) }
        }
    }
    private func send() async {
        busy = true; defer { busy = false }
        do {
            var request = URLRequest(url: URL(string: "https://dhun-cloud.vercel.app/api/feedback")!); request.httpMethod = "POST"; request.timeoutInterval = 10; request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try JSONSerialization.data(withJSONObject: ["name": name, "rating": rating, "review": review, "improvement": improvement, "platform": "ios", "version": Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "1", "agree": true])
            request.setValue("1", forHTTPHeaderField: "x-dhun-review-replies")
            let (data, response) = try await URLSession.shared.data(for: request)
            guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw URLError(.badServerResponse) }
            struct Receipt: Decodable { let receipt: String? }
            if let token = try JSONDecoder().decode(Receipt.self, from: data).receipt {
                let saved = UserDefaults.standard.stringArray(forKey: receiptKey) ?? []
                UserDefaults.standard.set(Array((saved + [token]).suffix(50)), forKey: receiptKey)
            }
            dismiss()
        } catch { message = "Could not send feedback. Your text is kept here; please try later." }
    }
}
