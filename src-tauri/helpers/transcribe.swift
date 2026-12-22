import AVFoundation
import Foundation
import Speech

struct CaptionCue: Codable {
    var text: String
    var startMs: Int
    var endMs: Int
}

func fail(_ message: String) -> Never {
    FileHandle.standardError.write(Data((message + "\n").utf8))
    exit(1)
}

guard CommandLine.arguments.count >= 2 else {
    fail("Usage: paroom-transcribe <audio-or-video-path>")
}

let input = URL(fileURLWithPath: CommandLine.arguments[1])
guard FileManager.default.fileExists(atPath: input.path) else {
    fail("The media file is missing.")
}

let auth = DispatchSemaphore(value: 0)
var authStatus = SFSpeechRecognizerAuthorizationStatus.notDetermined
SFSpeechRecognizer.requestAuthorization { status in
    authStatus = status
    auth.signal()
}
while auth.wait(timeout: .now()) == .timedOut {
    RunLoop.current.run(mode: .default, before: Date(timeIntervalSinceNow: 0.05))
}

guard authStatus == .authorized else {
    fail("Speech recognition is not allowed for Paroom on this Mac.")
}

guard let recognizer = SFSpeechRecognizer(), recognizer.isAvailable else {
    fail("On-device speech recognition is not available on this Mac.")
}

let request = SFSpeechURLRecognitionRequest(url: input)
request.shouldReportPartialResults = false
if recognizer.supportsOnDeviceRecognition {
    request.requiresOnDeviceRecognition = true
}

let done = DispatchSemaphore(value: 0)
var cues: [CaptionCue] = []
var failure: String?

recognizer.recognitionTask(with: request) { result, error in
    if let error {
        failure = error.localizedDescription
        done.signal()
        return
    }
    guard let result, result.isFinal else {
        return
    }
    var current = ""
    var start: TimeInterval = 0
    var end: TimeInterval = 0
    for (index, segment) in result.bestTranscription.segments.enumerated() {
        if current.isEmpty {
            start = segment.timestamp
        }
        if !current.isEmpty {
            current += " "
        }
        current += segment.substring
        end = segment.timestamp + segment.duration
        let nextWouldOverflow = current.count >= 42
        let last = index == result.bestTranscription.segments.count - 1
        if nextWouldOverflow || last {
            let text = current.trimmingCharacters(in: .whitespacesAndNewlines)
            if !text.isEmpty {
                cues.append(
                    CaptionCue(
                        text: text,
                        startMs: Int((start * 1000).rounded()),
                        endMs: Int((max(end, start + 0.4) * 1000).rounded())
                    )
                )
            }
            current = ""
        }
    }
    done.signal()
}

let deadline = Date(timeIntervalSinceNow: 180)
while done.wait(timeout: .now()) == .timedOut {
    if Date() > deadline {
        fail("Captioning took too long.")
    }
    RunLoop.current.run(mode: .default, before: Date(timeIntervalSinceNow: 0.05))
}
if let failure {
    fail(failure)
}

let encoder = JSONEncoder()
encoder.outputFormatting = [.sortedKeys]
guard let data = try? encoder.encode(cues) else {
    fail("Could not encode captions.")
}
FileHandle.standardOutput.write(data)
