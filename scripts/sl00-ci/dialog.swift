import Foundation
import Vision

// Never emit recognized text. Only synthetic UI categories leave this process.
let request = VNRecognizeTextRequest()
request.recognitionLevel = .accurate
request.usesLanguageCorrection = false
let image = URL(fileURLWithPath: CommandLine.arguments[1])
do {
    try VNImageRequestHandler(url: image, options: [:]).perform([request])
    let text = (request.results ?? []).compactMap { $0.topCandidates(1).first?.string }
        .joined(separator: " ").lowercased()
    let rules = [
        ("OPEN_URL_CONFIRMATION", ["open", "cancel", "ie307"]),
        ("LOCAL_NETWORK_PROMPT", ["local network", "allow"]),
        ("DEVELOPER_PROMPT", ["developer", "allow"]),
        ("PERMISSION_PROMPT", ["would like", "allow"]),
        ("EXPO_LAUNCHER", ["development servers"]),
        ("EXPO_CONNECTION_ERROR", ["could not connect"]),
        ("SIGN_IN_PROMPT", ["sign in", "apple"]),
        ("NATIVE_CRASH_ALERT", ["quit unexpectedly"]),
        ("DEV_MENU", ["developer menu"]),
        ("JS_ERROR", ["uncaught error"]),
        ("SL00_SCREEN", ["ie307", "sl00"])
    ]
    let labels = rules.filter { rule in rule.1.allSatisfy { text.contains($0) } }.map { $0.0 }
    print(labels.isEmpty ? "UNCLASSIFIED" : labels.joined(separator: ","))
} catch {
    print("OCR_FAILED")
}
