#!/usr/bin/env swift
/**
 * macOS Native Speech-to-Text Controller (Swift)
 *
 * Uses macOS Speech framework (SFSpeechRecognizer) for on-device speech recognition.
 * This provides reliable STT that works in Electron without network issues.
 *
 * Usage:
 *     swift stt_controller.swift start      # Start listening
 *     swift stt_controller.swift check      # Check availability
 *
 * Output format (stdout):
 *     INTERIM: <partial transcript>
 *     FINAL: <final transcript>
 *     ERROR: <error message>
 *     READY: Speech recognition ready
 *     STOPPED: Listening stopped
 */

import Foundation
import Speech
import AVFoundation
import AppKit
import CoreAudio

// Flush stdout immediately
setbuf(stdout, nil)

class SpeechController {
    private let audioEngine = AVAudioEngine()
    private var recognizer: SFSpeechRecognizer?
    private var recognitionRequest: SFSpeechAudioBufferRecognitionRequest?
    private var recognitionTask: SFSpeechRecognitionTask?
    private var isRunning = false

    func checkAvailability() -> Bool {
        recognizer = SFSpeechRecognizer(locale: Locale(identifier: "en-US"))

        guard let recognizer = recognizer else {
            print("ERROR: Could not create recognizer")
            return false
        }

        if !recognizer.isAvailable {
            print("ERROR: Speech recognizer not available")
            return false
        }

        let status = SFSpeechRecognizer.authorizationStatus()
        switch status {
        case .authorized:
            print("STATUS: authorized")
            return true
        case .denied:
            print("ERROR: Speech recognition denied")
            return false
        case .restricted:
            print("ERROR: Speech recognition restricted")
            return false
        case .notDetermined:
            print("STATUS: notDetermined")
            return false
        @unknown default:
            print("ERROR: Unknown authorization status")
            return false
        }
    }

    func requestAuthorization(completion: @escaping (Bool) -> Void) {
        SFSpeechRecognizer.requestAuthorization { status in
            DispatchQueue.main.async {
                completion(status == .authorized)
            }
        }
    }

    func checkMicrophonePermission() -> Bool {
        switch AVCaptureDevice.authorizationStatus(for: .audio) {
        case .authorized:
            return true
        case .notDetermined:
            print("DEBUG: Requesting microphone permission...")
            fflush(stdout)
            let semaphore = DispatchSemaphore(value: 0)
            var granted = false
            AVCaptureDevice.requestAccess(for: .audio) { result in
                granted = result
                semaphore.signal()
            }
            _ = semaphore.wait(timeout: .now() + 30)
            if granted {
                print("DEBUG: Microphone permission granted")
            } else {
                print("ERROR: Microphone permission denied")
            }
            fflush(stdout)
            return granted
        case .denied, .restricted:
            print("ERROR: Microphone permission denied. Enable in System Settings > Privacy & Security > Microphone")
            fflush(stdout)
            return false
        @unknown default:
            return false
        }
    }

    func startListening() {
        guard !isRunning else {
            print("ERROR: Already listening")
            return
        }

        // Check microphone permission first
        guard checkMicrophonePermission() else {
            return
        }

        // Check speech authorization
        let status = SFSpeechRecognizer.authorizationStatus()
        if status != .authorized {
            print("ERROR: Speech not authorized (status: \(status.rawValue))")
            return
        }

        recognizer = SFSpeechRecognizer(locale: Locale(identifier: "en-US"))

        guard let recognizer = recognizer, recognizer.isAvailable else {
            print("ERROR: Recognizer not available")
            return
        }

        print("DEBUG: Creating recognition request...")
        fflush(stdout)

        // Create recognition request
        recognitionRequest = SFSpeechAudioBufferRecognitionRequest()

        guard let recognitionRequest = recognitionRequest else {
            print("ERROR: Could not create recognition request")
            return
        }

        recognitionRequest.shouldReportPartialResults = true

        // Force server-based recognition for reliability
        if #available(macOS 10.15, *) {
            print("DEBUG: Using server-based recognition for reliability")
            recognitionRequest.requiresOnDeviceRecognition = false
            fflush(stdout)
        }

        // Add task context with hints
        if #available(macOS 10.15, *) {
            recognitionRequest.taskHint = .dictation
        }

        // Get audio input
        let inputNode = audioEngine.inputNode
        let bus: AVAudioNodeBus = 0

        // Get the native hardware format
        let hardwareFormat = inputNode.inputFormat(forBus: bus)
        print("DEBUG: Hardware format - rate: \(hardwareFormat.sampleRate), ch: \(hardwareFormat.channelCount)")
        fflush(stdout)

        // Use the output format of the input node for the tap
        let recordingFormat = inputNode.outputFormat(forBus: bus)
        print("DEBUG: Recording format - rate: \(recordingFormat.sampleRate), ch: \(recordingFormat.channelCount)")
        fflush(stdout)

        // Verify format is valid
        guard recordingFormat.sampleRate > 0 && recordingFormat.channelCount > 0 else {
            print("ERROR: Invalid audio format")
            fflush(stdout)
            return
        }

        // Track buffer count for debugging
        var bufferCount = 0

        // Install tap on input - use nil format to let the system choose
        inputNode.installTap(onBus: bus, bufferSize: 1024, format: recordingFormat) { [weak self] buffer, _ in
            guard let self = self else { return }

            bufferCount += 1
            if bufferCount == 1 {
                print("DEBUG: First buffer - frames: \(buffer.frameLength)")
                fflush(stdout)
            } else if bufferCount % 50 == 0 {
                let state = self.recognitionTask?.state.rawValue ?? -1
                print("DEBUG: Buffers: \(bufferCount), state: \(state)")
                fflush(stdout)
            }

            // Append buffer to recognition request
            self.recognitionRequest?.append(buffer)
        }

        // Start audio engine
        audioEngine.prepare()

        do {
            try audioEngine.start()
            print("DEBUG: Audio engine started")
            fflush(stdout)
        } catch {
            print("ERROR: Could not start audio engine: \(error.localizedDescription)")
            return
        }

        print("DEBUG: Starting recognition task...")
        fflush(stdout)

        // Keep track of callback count
        var callbackCount = 0

        // Start recognition task
        recognitionTask = recognizer.recognitionTask(with: recognitionRequest) { [weak self] result, error in
            callbackCount += 1

            guard let self = self else {
                print("DEBUG: Callback #\(callbackCount) - self is nil")
                fflush(stdout)
                return
            }

            print("DEBUG: Callback #\(callbackCount) - result: \(result != nil), error: \(error != nil)")
            fflush(stdout)

            if let error = error {
                let nsError = error as NSError
                print("DEBUG: Recognition error - domain: \(nsError.domain), code: \(nsError.code), desc: \(nsError.localizedDescription)")
                fflush(stdout)

                // Don't report error if we're stopping
                if self.isRunning {
                    // Ignore "canceled" errors
                    if nsError.code == 216 || nsError.code == 301 {
                        return
                    }
                    print("ERROR: \(error.localizedDescription)")
                    fflush(stdout)
                }
                return
            }

            if let result = result {
                let transcript = result.bestTranscription.formattedString
                print("DEBUG: Transcript - isFinal: \(result.isFinal), segments: \(result.bestTranscription.segments.count)")
                fflush(stdout)

                if !transcript.isEmpty {
                    if result.isFinal {
                        print("FINAL: \(transcript)")
                    } else {
                        print("INTERIM: \(transcript)")
                    }
                    fflush(stdout)
                }
            }
        }

        // Check task state
        if let task = recognitionTask {
            print("DEBUG: Task state: \(task.state.rawValue) (0=starting, 1=running, 2=finishing, 3=canceling, 4=completed)")
        }
        fflush(stdout)

        isRunning = true
        print("READY: Speech recognition ready")
        fflush(stdout)
    }

    func stopListening() {
        isRunning = false

        audioEngine.stop()
        audioEngine.inputNode.removeTap(onBus: 0)

        recognitionRequest?.endAudio()
        recognitionTask?.cancel()

        recognitionRequest = nil
        recognitionTask = nil

        print("STOPPED: Listening stopped")
        fflush(stdout)
    }

    func runLoop() {
        // Read from stdin for stop command
        let stdinSource = DispatchSource.makeReadSource(fileDescriptor: STDIN_FILENO, queue: .main)

        stdinSource.setEventHandler { [weak self] in
            guard let self = self else { return }

            if let line = readLine()?.lowercased().trimmingCharacters(in: .whitespacesAndNewlines) {
                if line == "stop" || line == "quit" || line == "exit" {
                    self.stopListening()
                    exit(0)
                }
            }
        }

        stdinSource.resume()

        // Run the main loop
        RunLoop.main.run()
    }
}

// MARK: - Main

let args = CommandLine.arguments

guard args.count >= 2 else {
    print("Usage: stt_controller.swift <command>")
    print("Commands: start, check, open-settings")
    exit(1)
}

let command = args[1].lowercased()
let controller = SpeechController()

switch command {
case "check":
    let available = controller.checkAvailability()
    exit(available ? 0 : 1)

case "start":
    // Check and request authorization if needed
    let status = SFSpeechRecognizer.authorizationStatus()

    if status == .notDetermined {
        print("REQUESTING_PERMISSION: Waiting for authorization...")
        fflush(stdout)

        let semaphore = DispatchSemaphore(value: 0)
        var authorized = false

        controller.requestAuthorization { granted in
            authorized = granted
            semaphore.signal()
        }

        // Wait for authorization (up to 60 seconds)
        _ = semaphore.wait(timeout: .now() + 60)

        if !authorized {
            print("ERROR: Authorization denied")
            exit(1)
        }
        print("PERMISSION_GRANTED: Authorized")
        fflush(stdout)
    } else if status != .authorized {
        print("ERROR: Not authorized (status: \(status.rawValue)). Please enable in System Settings > Privacy & Security > Speech Recognition")
        exit(1)
    }

    controller.startListening()
    controller.runLoop()

case "open-settings":
    if let url = URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_SpeechRecognition") {
        NSWorkspace.shared.open(url)
        print("Opened System Settings")
    }
    exit(0)

default:
    print("ERROR: Unknown command: \(command)")
    exit(1)
}
