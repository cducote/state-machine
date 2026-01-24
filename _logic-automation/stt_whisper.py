#!/usr/bin/env python3
"""
Whisper-based Speech-to-Text Controller (Warm Mode)

Uses OpenAI's Whisper model for local, offline speech recognition.
Model stays loaded in memory for instant response.

Usage:
    python stt_whisper.py start      # Start in warm mode (waits for commands)
    python stt_whisper.py check      # Check if available

Commands (via stdin):
    record   - Start recording
    stop     - Stop recording and transcribe
    quit     - Exit

Output format (stdout):
    READY: Model loaded, waiting for commands
    RECORDING: Started recording
    FINAL: <transcribed text>
    STOPPED: Process exiting
"""

import sys
import argparse
import threading
import queue
import numpy as np

# Check dependencies
try:
    import sounddevice as sd
    import whisper
except ImportError as e:
    print(f"ERROR: Missing dependency: {e}", file=sys.stderr)
    print("Install: pip install sounddevice openai-whisper", file=sys.stderr)
    sys.exit(1)

# Audio settings
SAMPLE_RATE = 16000  # Whisper expects 16kHz
CHANNELS = 1
BLOCK_SIZE = 1024

# Whisper model (tiny is fastest, base is more accurate)
MODEL_NAME = "tiny.en"  # English-only tiny model for speed


class WhisperSTT:
    def __init__(self):
        self.model = None
        self.is_recording = False
        self.audio_queue = queue.Queue()
        self.audio_data = []
        self.stop_event = threading.Event()
        self.stream = None
        self.collect_thread = None

    def load_model(self):
        """Load Whisper model (lazy loading)"""
        if self.model is None:
            print("DEBUG: Loading Whisper model...", file=sys.stderr)
            sys.stderr.flush()
            self.model = whisper.load_model(MODEL_NAME)
            print("DEBUG: Model loaded", file=sys.stderr)
            sys.stderr.flush()
        return self.model

    def check_availability(self):
        """Check if audio input is available"""
        try:
            input_device = sd.query_devices(kind='input')
            print(f"DEBUG: Input device: {input_device['name']}", file=sys.stderr)
            return {"available": True, "device": input_device['name']}
        except Exception as e:
            return {"available": False, "reason": str(e)}

    def audio_callback(self, indata, frames, time, status):
        """Called for each audio block"""
        if status:
            print(f"DEBUG: Audio status: {status}", file=sys.stderr)
        if self.is_recording:
            self.audio_queue.put(indata.copy())

    def start_recording(self):
        """Start recording audio"""
        if self.is_recording:
            print("DEBUG: Already recording", file=sys.stderr)
            return

        self.is_recording = True
        self.audio_data = []
        self.stop_event.clear()

        # Clear any old audio from queue
        while not self.audio_queue.empty():
            try:
                self.audio_queue.get_nowait()
            except queue.Empty:
                break

        # Start audio stream
        self.stream = sd.InputStream(
            samplerate=SAMPLE_RATE,
            channels=CHANNELS,
            dtype='float32',
            blocksize=BLOCK_SIZE,
            callback=self.audio_callback
        )
        self.stream.start()

        # Collect audio in background
        def collect_audio():
            while not self.stop_event.is_set():
                try:
                    data = self.audio_queue.get(timeout=0.1)
                    self.audio_data.append(data)
                except queue.Empty:
                    continue

        self.collect_thread = threading.Thread(target=collect_audio)
        self.collect_thread.start()

        print("RECORDING: Started recording")
        sys.stdout.flush()

    def stop_and_transcribe(self):
        """Stop recording and transcribe"""
        if not self.is_recording:
            print("DEBUG: Not recording", file=sys.stderr)
            return ""

        self.is_recording = False
        self.stop_event.set()

        # Stop audio stream
        if self.stream:
            self.stream.stop()
            self.stream.close()
            self.stream = None

        # Wait for collection thread
        if self.collect_thread:
            self.collect_thread.join(timeout=1)
            self.collect_thread = None

        # Drain remaining audio
        while not self.audio_queue.empty():
            try:
                self.audio_data.append(self.audio_queue.get_nowait())
            except queue.Empty:
                break

        if not self.audio_data:
            print("DEBUG: No audio recorded", file=sys.stderr)
            return ""

        # Concatenate audio
        audio = np.concatenate(self.audio_data, axis=0).flatten()
        duration = len(audio) / SAMPLE_RATE

        print(f"DEBUG: Recorded {duration:.1f}s of audio", file=sys.stderr)
        sys.stderr.flush()

        # Skip very short recordings
        if duration < 0.3:
            print("DEBUG: Recording too short", file=sys.stderr)
            return ""

        # Transcribe with Whisper
        print("DEBUG: Transcribing...", file=sys.stderr)
        sys.stderr.flush()

        result = self.model.transcribe(
            audio,
            fp16=False,
            language="en",
            task="transcribe"
        )

        text = result["text"].strip()
        print(f"DEBUG: Transcribed: '{text}'", file=sys.stderr)
        sys.stderr.flush()

        return text

    def run_warm(self):
        """Run in warm mode - model stays loaded, accepts record/stop commands"""
        # Pre-load model
        self.load_model()

        print("READY: Whisper STT ready")
        sys.stdout.flush()

        # Command loop
        try:
            while True:
                line = sys.stdin.readline()
                if not line:  # EOF
                    break

                cmd = line.strip().lower()

                if cmd == 'record':
                    self.start_recording()
                elif cmd == 'stop':
                    text = self.stop_and_transcribe()
                    print(f"FINAL: {text}")
                    sys.stdout.flush()
                elif cmd in ('quit', 'exit'):
                    break
                elif cmd:
                    print(f"DEBUG: Unknown command: {cmd}", file=sys.stderr)

        except (EOFError, KeyboardInterrupt):
            pass

        # Cleanup
        if self.is_recording:
            self.is_recording = False
            self.stop_event.set()
            if self.stream:
                self.stream.stop()
                self.stream.close()

        print("STOPPED: Listening stopped")
        sys.stdout.flush()


def main():
    parser = argparse.ArgumentParser(description='Whisper Speech-to-Text')
    parser.add_argument('command', choices=['start', 'check'],
                        help='Command to execute')

    args = parser.parse_args()

    stt = WhisperSTT()

    if args.command == 'check':
        result = stt.check_availability()
        if result['available']:
            print(f"Available: {result['device']}")
            sys.exit(0)
        else:
            print(f"Not available: {result.get('reason', 'unknown')}")
            sys.exit(1)

    elif args.command == 'start':
        stt.run_warm()


if __name__ == '__main__':
    main()
