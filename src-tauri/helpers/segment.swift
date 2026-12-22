import AVFoundation
import CoreImage
import Foundation
import Vision

func fail(_ message: String) -> Never {
    FileHandle.standardError.write(Data((message + "\n").utf8))
    exit(1)
}

guard CommandLine.arguments.count >= 3 else {
    fail("Usage: paroom-segment <input-video> <output-mask.mp4>")
}

let input = URL(fileURLWithPath: CommandLine.arguments[1])
let output = URL(fileURLWithPath: CommandLine.arguments[2])
guard FileManager.default.fileExists(atPath: input.path) else {
    fail("The video file is missing.")
}

let asset = AVURLAsset(url: input)
guard let track = asset.tracks(withMediaType: .video).first else {
    fail("That file does not contain a video track.")
}

let size = track.naturalSize.applying(track.preferredTransform)
let width = Int(abs(size.width).rounded())
let height = Int(abs(size.height).rounded())
guard width >= 16, height >= 16 else {
    fail("That video is too small to cut out.")
}

try? FileManager.default.removeItem(at: output)

guard let reader = try? AVAssetReader(asset: asset) else {
    fail("Could not read the video.")
}
let readerOutput = AVAssetReaderTrackOutput(
    track: track,
    outputSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]
)
readerOutput.alwaysCopiesSampleData = false
guard reader.canAdd(readerOutput) else {
    fail("Could not decode the video.")
}
reader.add(readerOutput)

guard let writer = try? AVAssetWriter(outputURL: output, fileType: .mp4) else {
    fail("Could not create the mask video.")
}
let writerInput = AVAssetWriterInput(
    mediaType: .video,
    outputSettings: [
        AVVideoCodecKey: AVVideoCodecType.h264,
        AVVideoWidthKey: width,
        AVVideoHeightKey: height,
    ]
)
writerInput.expectsMediaDataInRealTime = false
let adaptor = AVAssetWriterInputPixelBufferAdaptor(
    assetWriterInput: writerInput,
    sourcePixelBufferAttributes: [
        kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
        kCVPixelBufferWidthKey as String: width,
        kCVPixelBufferHeightKey as String: height,
    ]
)
guard writer.canAdd(writerInput) else {
    fail("Could not write the mask video.")
}
writer.add(writerInput)

guard reader.startReading() else {
    fail(reader.error?.localizedDescription ?? "Could not start reading the video.")
}
guard writer.startWriting() else {
    fail(writer.error?.localizedDescription ?? "Could not start writing the mask.")
}
writer.startSession(atSourceTime: .zero)

let request = VNGeneratePersonSegmentationRequest()
request.qualityLevel = .balanced
request.outputPixelFormat = kCVPixelFormatType_OneComponent8
let context = CIContext(options: [.useSoftwareRenderer: false])
var frameIndex: Int64 = 0
let fps = max(track.nominalFrameRate, 1)
let frameDuration = CMTime(value: 1, timescale: CMTimeScale(fps.rounded()))

while reader.status == .reading {
    guard let sample = readerOutput.copyNextSampleBuffer(),
          let source = CMSampleBufferGetImageBuffer(sample)
    else {
        break
    }
    let handler = VNImageRequestHandler(cvPixelBuffer: source, options: [:])
    do {
        try handler.perform([request])
    } catch {
        fail("Person segmentation failed.")
    }
    guard let mask = request.results?.first?.pixelBuffer else {
        fail("Person segmentation did not return a mask.")
    }

    var scaled: CVPixelBuffer?
    CVPixelBufferCreate(
        kCFAllocatorDefault,
        width,
        height,
        kCVPixelFormatType_32BGRA,
        nil,
        &scaled
    )
    guard let destination = scaled else {
        fail("Could not allocate a mask frame.")
    }

    let maskImage = CIImage(cvPixelBuffer: mask)
        .transformed(
            by: CGAffineTransform(
                scaleX: CGFloat(width) / CGFloat(CVPixelBufferGetWidth(mask)),
                y: CGFloat(height) / CGFloat(CVPixelBufferGetHeight(mask))
            )
        )
    let gray = maskImage.applyingFilter(
        "CIColorMatrix",
        parameters: [
            "inputRVector": CIVector(x: 1, y: 0, z: 0, w: 0),
            "inputGVector": CIVector(x: 1, y: 0, z: 0, w: 0),
            "inputBVector": CIVector(x: 1, y: 0, z: 0, w: 0),
            "inputAVector": CIVector(x: 0, y: 0, z: 0, w: 1),
        ]
    )
    context.render(gray, to: destination)

    while !writerInput.isReadyForMoreMediaData {
        Thread.sleep(forTimeInterval: 0.01)
    }
    let time = CMTimeMultiply(frameDuration, multiplier: Int32(frameIndex))
    if !adaptor.append(destination, withPresentationTime: time) {
        fail(writer.error?.localizedDescription ?? "Could not append a mask frame.")
    }
    frameIndex += 1
}

writerInput.markAsFinished()
let finished = DispatchSemaphore(value: 0)
writer.finishWriting {
    finished.signal()
}
finished.wait()

if writer.status != .completed {
    fail(writer.error?.localizedDescription ?? "Could not finish the mask video.")
}
if frameIndex == 0 {
    fail("No frames were available for subject cutout.")
}
