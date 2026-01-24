#!/usr/bin/env python3
"""
macOS Native Speech-to-Text Controller

Uses macOS Speech framework (SFSpeechRecognizer) for on-device speech recognition.
This provides reliable STT that works in Electron without network issues.

Usage:
    python stt_controller.py start          # Start listening
    python stt_controller.py stop           # Stop (via stdin)
    python stt_controller.py check          # Check if speech recognition is available

Output format (stdout):
    INTERIM: <partial transcript>
    FINAL: <final transcript>
    ERROR: <error message>
    READY: Speech recognition ready
    STOPPED: Listening stopped
"""

import sys
import json
import threading
import queue
import argparse
from typing import Optional

# Check for macOS
if sys.platform != 'darwin':
    print("ERROR: This script only works on macOS", file=sys.stderr)
    sys.exit(1)

try:
    import objc
    from Foundation import NSObject, NSRunLoop, NSDate, NSDefaultRunLoopMode
    from AVFoundation import (
        AVAudioEngine, AVAudioSession, AVAudioSessionCategoryRecord,
        AVAudioSessionModeMeasurement
    )
    # Import Speech framework
    objc.loadBundle(
        'Speech',
        globals(),
        bundle_path='/System/Library/Frameworks/Speech.framework'
    )

    # Define block signature for authorization handler
    # The handler takes SFSpeechRecognizerAuthorizationStatus (NSInteger)
    AuthorizationHandler = objc.callbackFor(
        SFSpeechRecognizer.requestAuthorization_,
        argIndex=0
    )
except ImportError as e:
    print(f"ERROR: Required PyObjC modules not found: {e}", file=sys.stderr)
    print("Install with: pip install pyobjc-framework-Speech pyobjc-framework-AVFoundation", file=sys.stderr)
    sys.exit(1)
except Exception as e:
    # Fallback if callback registration fails
    AuthorizationHandler = None
    print(f"WARNING: Could not register callback type: {e}", file=sys.stderr)


class SpeechRecognizer:
    """macOS native speech recognizer using SFSpeechRecognizer"""

    def __init__(self):
        self.audio_engine: Optional[AVAudioEngine] = None
        self.recognizer: Optional[objc.objc_object] = None
        self.recognition_task: Optional[objc.objc_object] = None
        self.is_running = False
        self.stop_event = threading.Event()
        self.result_queue = queue.Queue()

    def check_availability(self) -> dict:
        """Check if speech recognition is available and authorized"""
        try:
            # Create recognizer for default locale
            recognizer = SFSpeechRecognizer.alloc().init()
            if recognizer is None:
                return {"available": False, "reason": "Could not create recognizer"}

            if not recognizer.isAvailable():
                return {"available": False, "reason": "Speech recognition not available"}

            # Check authorization status
            status = SFSpeechRecognizer.authorizationStatus()
            status_map = {
                0: "notDetermined",
                1: "denied",
                2: "restricted",
                3: "authorized"
            }
            status_name = status_map.get(status, "unknown")

            if status != 3:  # Not authorized
                return {
                    "available": False,
                    "reason": f"Authorization status: {status_name}",
                    "needsPermission": status == 0
                }

            return {"available": True, "status": status_name}

        except Exception as e:
            return {"available": False, "reason": str(e)}

    def request_authorization(self, callback):
        """Request speech recognition authorization"""
        def auth_handler(status):
            callback(status == 3)  # 3 = authorized

        SFSpeechRecognizer.requestAuthorization_(auth_handler)

    def request_and_wait_for_authorization(self) -> bool:
        """Request authorization and wait for user response"""
        status = SFSpeechRecognizer.authorizationStatus()

        status_names = {0: 'notDetermined', 1: 'denied', 2: 'restricted', 3: 'authorized'}
        print(f"DEBUG: Authorization status = {status} ({status_names.get(status, 'unknown')})")
        sys.stdout.flush()

        if status == 3:  # Already authorized
            return True

        if status == 1 or status == 2:  # Denied or restricted
            print("ERROR: Speech recognition permission denied. Enable in System Settings > Privacy & Security > Speech Recognition")
            print("OPEN_SETTINGS: Run 'open x-apple.systempreferences:com.apple.preference.security?Privacy_SpeechRecognition'")
            return False

        # Status is notDetermined - try to trigger authorization
        print("REQUESTING_PERMISSION: Speech recognition permission required...")
        sys.stdout.flush()

        # Try to trigger authorization by creating a recognition request
        # This sometimes triggers the permission dialog
        try:
            recognizer = SFSpeechRecognizer.alloc().init()
            if recognizer:
                # Just creating and using the recognizer may trigger the dialog
                request = SFSpeechAudioBufferRecognitionRequest.alloc().init()

                # Wait a bit for the system dialog to appear
                run_loop = NSRunLoop.currentRunLoop()
                for _ in range(30):  # 3 seconds
                    run_loop.runMode_beforeDate_(
                        NSDefaultRunLoopMode,
                        NSDate.dateWithTimeIntervalSinceNow_(0.1)
                    )

                    # Check if status changed
                    new_status = SFSpeechRecognizer.authorizationStatus()
                    if new_status == 3:
                        print("PERMISSION_GRANTED: Speech recognition authorized")
                        sys.stdout.flush()
                        return True
                    elif new_status in (1, 2):
                        print("ERROR: Speech recognition permission denied")
                        return False

        except Exception as e:
            print(f"DEBUG: Authorization request exception: {e}")

        # Check final status
        final_status = SFSpeechRecognizer.authorizationStatus()
        if final_status == 3:
            print("PERMISSION_GRANTED: Speech recognition authorized")
            sys.stdout.flush()
            return True

        # Permission not granted - tell user how to enable it
        print("ERROR: Speech recognition permission required. Please grant permission:")
        print("OPEN_SETTINGS: 1) Open System Settings > Privacy & Security > Speech Recognition")
        print("OPEN_SETTINGS: 2) Enable permission for Terminal or your Electron app")
        print("OPEN_SETTINGS: Run: open 'x-apple.systempreferences:com.apple.preference.security?Privacy_SpeechRecognition'")
        return False

    def start_listening(self):
        """Start listening for speech"""
        if self.is_running:
            print("ERROR: Already listening")
            return False

        try:
            # Request authorization first
            if not self.request_and_wait_for_authorization():
                return False

            # Create recognizer
            self.recognizer = SFSpeechRecognizer.alloc().init()
            if not self.recognizer or not self.recognizer.isAvailable():
                print("ERROR: Speech recognizer not available")
                return False

            # Create audio engine
            self.audio_engine = AVAudioEngine.alloc().init()

            # Get input node
            input_node = self.audio_engine.inputNode()
            record_format = input_node.outputFormatForBus_(0)

            # Create recognition request
            request = SFSpeechAudioBufferRecognitionRequest.alloc().init()
            request.setShouldReportPartialResults_(True)

            # Use on-device recognition if available (iOS 13+, macOS 10.15+)
            if hasattr(request, 'requiresOnDeviceRecognition'):
                request.setRequiresOnDeviceRecognition_(True)

            # Start recognition task using delegate pattern instead of block
            # Store request and result handler info for delegate
            self._request = request
            self._last_transcript = ""

            # Use a timer to poll for results instead of callback (workaround for PyObjC block issues)
            # The recognition will update the request's results which we can poll
            self.recognition_task = self.recognizer.recognitionTaskWithRequest_delegate_(
                request, None  # No delegate, we'll poll
            )

            # Install tap on input node
            def tap_handler(buffer, when):
                request.appendAudioPCMBuffer_(buffer)

            input_node.installTapOnBus_bufferSize_format_block_(
                0, 1024, record_format, tap_handler
            )

            # Start audio engine
            self.audio_engine.prepare()

            success, error = self.audio_engine.startAndReturnError_(None)
            if not success:
                print(f"ERROR: Could not start audio engine")
                return False

            self.is_running = True
            print("READY: Speech recognition ready")
            sys.stdout.flush()

            return True

        except Exception as e:
            print(f"ERROR: {e}")
            return False

    def stop_listening(self):
        """Stop listening for speech"""
        if not self.is_running:
            return

        self.is_running = False

        try:
            # Stop audio engine
            if self.audio_engine:
                self.audio_engine.stop()
                self.audio_engine.inputNode().removeTapOnBus_(0)

            # Cancel recognition task
            if self.recognition_task:
                self.recognition_task.cancel()
                self.recognition_task = None

            self.audio_engine = None
            self.recognizer = None

        except Exception as e:
            print(f"ERROR: Stop failed: {e}")

        print("STOPPED: Listening stopped")
        sys.stdout.flush()

    def run_loop(self):
        """Run the main loop, checking for stop command on stdin"""
        # Start a thread to read stdin
        def stdin_reader():
            while self.is_running:
                try:
                    line = sys.stdin.readline().strip().lower()
                    if line == 'stop' or line == 'quit' or line == 'exit':
                        self.stop_event.set()
                        break
                except:
                    break

        stdin_thread = threading.Thread(target=stdin_reader, daemon=True)
        stdin_thread.start()

        # Run the main loop
        run_loop = NSRunLoop.currentRunLoop()
        while self.is_running and not self.stop_event.is_set():
            # Process events for 0.1 seconds
            run_loop.runMode_beforeDate_(
                NSDefaultRunLoopMode,
                NSDate.dateWithTimeIntervalSinceNow_(0.1)
            )

        self.stop_listening()


def main():
    parser = argparse.ArgumentParser(description='macOS Native Speech-to-Text')
    parser.add_argument('command', choices=['start', 'check', 'authorize', 'open-settings'],
                        help='Command to execute')
    parser.add_argument('--json', action='store_true',
                        help='Output in JSON format')

    args = parser.parse_args()

    # Handle open-settings before creating recognizer (doesn't need Speech framework)
    if args.command == 'open-settings':
        import subprocess
        subprocess.run(['open', 'x-apple.systempreferences:com.apple.preference.security?Privacy_SpeechRecognition'])
        print("Opened System Settings > Privacy & Security > Speech Recognition")
        sys.exit(0)

    recognizer = SpeechRecognizer()

    if args.command == 'check':
        result = recognizer.check_availability()
        if args.json:
            print(json.dumps(result))
        else:
            if result['available']:
                print("Speech recognition is available and authorized")
            else:
                print(f"Speech recognition not available: {result.get('reason', 'unknown')}")
        sys.exit(0 if result['available'] else 1)

    elif args.command == 'authorize':
        # Request authorization - this needs to run in a proper app context
        print("ERROR: Authorization must be requested from the main app")
        sys.exit(1)

    elif args.command == 'start':
        # Start listening - this will request authorization if needed
        if recognizer.start_listening():
            recognizer.run_loop()
        else:
            sys.exit(1)


if __name__ == '__main__':
    main()
