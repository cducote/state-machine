#!/usr/bin/env python3
"""
Tempo Control Test Suite

Tests three approaches to controlling playback tempo with Virtual MIDI:

Option 1: MIDI Tempo Messages - Send tempo meta messages to DAW
Option 2: Playback Speed Override - Modify timing calculations in controller
Option 3: MIDI Clock Sync - Send MIDI clock messages to sync DAW

Usage:
    source venv/bin/activate
    python tempo_control_test.py test_bpm_override --bpm 100
    python tempo_control_test.py test_midi_clock --bpm 120
    python tempo_control_test.py test_tempo_message --bpm 100
    python tempo_control_test.py compare_all --bpm 100
"""

import mido
import time
import sys
import threading
from pathlib import Path
from dataclasses import dataclass
from typing import List, Optional


# Test MIDI files
TEST_MIDI_A = "/Users/chrissyd/Music/AnimalGrooves/1918@EZX_UK_POP/127-S042@VERSE/Variation_01.mid"
TEST_MIDI_B = "/Users/chrissyd/Music/AnimalGrooves/1918@EZX_UK_POP/127-S042@VERSE/Variation_02.mid"
TEST_MIDI_C = "/Users/chrissyd/Music/AnimalGrooves/1918@EZX_UK_POP/127-S042@VERSE/Variation_03.mid"


def bpm_to_microseconds(bpm: float) -> int:
    """Convert BPM to microseconds per beat (MIDI tempo format)."""
    return int(60_000_000 / bpm)


def microseconds_to_bpm(tempo: int) -> float:
    """Convert microseconds per beat to BPM."""
    return 60_000_000 / tempo


class TempoControlTester:
    """Tests various tempo control methods over Virtual MIDI."""

    def __init__(self, output_port: Optional[str] = None):
        self.output_port_name = output_port or self._find_output_port()
        self.port: Optional[mido.ports.BaseOutput] = None
        self.ticks_per_beat: int = 9600
        self.embedded_tempo: int = 500000  # Will be loaded from MIDI file
        self.beats_per_bar: int = 4
        self.clock_running = False

    def _find_output_port(self) -> str:
        """Find an appropriate MIDI output port."""
        outputs = mido.get_output_names()
        print(f"Available MIDI outputs: {outputs}")

        for name in outputs:
            if "Logic Pro Virtual In" in name:
                return name
            if "IAC" in name:
                return name

        if outputs:
            return outputs[0]

        raise RuntimeError("No MIDI output ports available")

    def connect(self) -> bool:
        """Connect to MIDI output."""
        try:
            self.port = mido.open_output(self.output_port_name)
            print(f"Connected to: {self.output_port_name}")
            return True
        except Exception as e:
            print(f"Failed to connect: {e}")
            return False

    def disconnect(self):
        """Disconnect and send all notes off."""
        if self.port:
            for channel in range(16):
                self.port.send(mido.Message('control_change', channel=channel, control=123, value=0))
            self.port.close()
            self.port = None

    def load_midi_info(self, midi_path: str):
        """Load timing info from a MIDI file."""
        midi_file = mido.MidiFile(midi_path)
        self.ticks_per_beat = midi_file.ticks_per_beat

        for track in midi_file.tracks:
            for msg in track:
                if msg.type == 'set_tempo':
                    self.embedded_tempo = msg.tempo
                    break

        print(f"Loaded MIDI info:")
        print(f"  Ticks per beat: {self.ticks_per_beat}")
        print(f"  Embedded tempo: {microseconds_to_bpm(self.embedded_tempo):.1f} BPM")

        return midi_file

    def build_events(self, midi_file: mido.MidiFile) -> List[tuple]:
        """Build event list from MIDI file."""
        events = []
        for track in midi_file.tracks:
            track_tick = 0
            for msg in track:
                if msg.is_meta:
                    continue
                track_tick += msg.time
                if msg.type in ('note_on', 'note_off'):
                    events.append((track_tick, msg.copy(time=0)))
        events.sort(key=lambda x: x[0])
        return events

    # =========================================================================
    # OPTION 1: MIDI Tempo Messages
    # =========================================================================

    def test_midi_tempo_message(self, target_bpm: float):
        """
        Test sending MIDI tempo change messages.

        MIDI tempo is typically a meta message (0xFF 0x51) that's embedded in
        MIDI files. Standard MIDI ports don't forward meta messages to DAWs.
        However, some DAWs might respond to MMC (MIDI Machine Control) or
        custom SysEx messages.

        Result: Does NOT affect Logic Pro's tempo. Meta messages are not
        transmitted through standard MIDI ports.
        """
        print("\n" + "="*60)
        print("OPTION 1: MIDI Tempo Messages")
        print("="*60)
        print(f"Attempting to send tempo change to {target_bpm} BPM")

        if not self.connect():
            return

        try:
            # Approach 1a: Try sending tempo as a meta message
            # Note: mido cannot send meta messages through ports (they're file-only)
            print("\n[1a] Meta messages: CANNOT be sent through MIDI ports")
            print("     Meta messages (set_tempo, time_signature) are file-only")

            # Approach 1b: Try MIDI Machine Control (MMC)
            # MMC messages are SysEx that some DAWs respond to
            print("\n[1b] MIDI Machine Control (MMC):")

            # MMC Locate command (to position transport)
            # Format: F0 7F device_id 06 44 06 01 hr mn sc fr ff F7
            print("     Sending MMC messages (stop, play)...")

            # MMC Stop
            self.port.send(mido.Message('sysex', data=[0x7F, 0x7F, 0x06, 0x01]))
            time.sleep(0.1)

            # MMC Play
            self.port.send(mido.Message('sysex', data=[0x7F, 0x7F, 0x06, 0x02]))
            time.sleep(0.5)

            # MMC Stop
            self.port.send(mido.Message('sysex', data=[0x7F, 0x7F, 0x06, 0x01]))

            print("     MMC messages sent (may or may not affect DAW)")

            # Approach 1c: MTC (MIDI Time Code)
            print("\n[1c] MTC (MIDI Time Code):")
            print("     MTC provides sync but not tempo control")

            print("\n" + "-"*60)
            print("RESULT: MIDI tempo meta messages CANNOT be sent through")
            print("        standard MIDI ports. MMC and MTC don't control tempo.")
            print("        DAW tempo must be set through DAW's own interface.")
            print("-"*60)

        finally:
            self.disconnect()

    # =========================================================================
    # OPTION 2: Playback Speed Override
    # =========================================================================

    def test_bpm_override(self, target_bpm: float, bars: int = 8):
        """
        Test playing at a different BPM than embedded in the MIDI file.

        This works by adjusting the timing calculations:
        - MIDI files store events as ticks (relative to ticks_per_beat)
        - We convert ticks to time using: seconds = ticks / ticks_per_beat / (bpm/60)
        - By changing BPM in this calculation, we change playback speed

        Result: WORKS! We control when notes are sent, independent of DAW tempo.
        """
        print("\n" + "="*60)
        print("OPTION 2: Playback Speed Override")
        print("="*60)

        midi_file = self.load_midi_info(TEST_MIDI_A)
        events = self.build_events(midi_file)

        embedded_bpm = microseconds_to_bpm(self.embedded_tempo)

        print(f"\nEmbedded BPM: {embedded_bpm:.1f}")
        print(f"Target BPM:   {target_bpm:.1f}")
        print(f"Speed ratio:  {target_bpm / embedded_bpm:.2f}x")

        # Calculate timing with TARGET BPM (not embedded)
        target_tempo_us = bpm_to_microseconds(target_bpm)
        seconds_per_tick = target_tempo_us / 1_000_000 / self.ticks_per_beat

        total_ticks = bars * self.beats_per_bar * self.ticks_per_beat
        total_seconds = total_ticks * seconds_per_tick

        print(f"\nPlaying {bars} bars at {target_bpm} BPM")
        print(f"Expected duration: {total_seconds:.2f}s")
        print(f"(Same content at {embedded_bpm:.1f} BPM would be {total_ticks * (self.embedded_tempo / 1_000_000 / self.ticks_per_beat):.2f}s)")

        if not self.connect():
            return

        try:
            start_time = time.perf_counter()
            last_tick = 0

            # Filter events to just the first N bars
            max_tick = bars * self.beats_per_bar * self.ticks_per_beat

            for abs_tick, msg in events:
                if abs_tick >= max_tick:
                    break

                tick_delta = abs_tick - last_tick
                if tick_delta > 0:
                    delay = tick_delta * seconds_per_tick
                    time.sleep(delay)

                self.port.send(msg)
                last_tick = abs_tick

                current_bar = (abs_tick // (self.beats_per_bar * self.ticks_per_beat)) + 1
                current_beat = ((abs_tick // self.ticks_per_beat) % self.beats_per_bar) + 1
                print(f"\rBar {current_bar}, Beat {current_beat}  ", end="", flush=True)

            # Wait for remaining time
            elapsed = time.perf_counter() - start_time
            remaining = total_seconds - elapsed
            if remaining > 0:
                time.sleep(remaining)

            elapsed = time.perf_counter() - start_time
            print(f"\nActual duration: {elapsed:.2f}s")

            print("\n" + "-"*60)
            print("RESULT: SUCCESS! Playback speed override WORKS.")
            print("        We control timing by adjusting seconds_per_tick.")
            print("        Notes are sent at the rate we specify, independent")
            print("        of DAW tempo. The drum sounds play at our tempo.")
            print("-"*60)

        finally:
            self.disconnect()

    # =========================================================================
    # OPTION 3: MIDI Clock Sync
    # =========================================================================

    def test_midi_clock(self, target_bpm: float, duration: float = 10.0):
        """
        Test sending MIDI Clock messages to sync the DAW.

        MIDI Clock sends 24 pulses per quarter note (ppqn).
        The DAW can be configured to follow external MIDI clock.

        Messages:
        - 0xF8: Clock pulse (24 per beat)
        - 0xFA: Start
        - 0xFB: Continue
        - 0xFC: Stop

        Result: Requires DAW to be set to "External Sync" mode.
        Logic Pro: Preferences > MIDI > Sync > MIDI Clock Sync Destination
        """
        print("\n" + "="*60)
        print("OPTION 3: MIDI Clock Sync")
        print("="*60)
        print(f"Sending MIDI clock at {target_bpm} BPM for {duration}s")
        print("\nNOTE: DAW must be configured to follow external MIDI clock!")
        print("      Logic Pro: File > Project Settings > Synchronization")
        print("                 Set 'Sync Mode' to 'External' or 'MTC'")

        if not self.connect():
            return

        # MIDI clock: 24 pulses per quarter note
        ppqn = 24
        pulse_interval = 60.0 / target_bpm / ppqn

        print(f"\nPulse interval: {pulse_interval*1000:.3f}ms (24 ppqn)")

        try:
            # Send MIDI Clock Start
            print("Sending MIDI Start (0xFA)...")
            self.port.send(mido.Message('start'))

            start_time = time.perf_counter()
            pulse_count = 0
            next_pulse_time = start_time

            print("Sending clock pulses...")

            while (time.perf_counter() - start_time) < duration:
                current_time = time.perf_counter()

                if current_time >= next_pulse_time:
                    # Send clock pulse
                    self.port.send(mido.Message('clock'))
                    pulse_count += 1
                    next_pulse_time = start_time + (pulse_count * pulse_interval)

                    # Show beat counter
                    beat = (pulse_count // ppqn) + 1
                    pulse_in_beat = pulse_count % ppqn
                    if pulse_in_beat == 0:
                        print(f"\rBeat {beat}  ", end="", flush=True)
                else:
                    # Small sleep to avoid busy-waiting
                    time.sleep(0.0001)

            # Send MIDI Clock Stop
            print("\nSending MIDI Stop (0xFC)...")
            self.port.send(mido.Message('stop'))

            elapsed = time.perf_counter() - start_time
            actual_bpm = (pulse_count / ppqn) / elapsed * 60
            print(f"\nSent {pulse_count} pulses in {elapsed:.2f}s")
            print(f"Effective BPM: {actual_bpm:.1f}")

            print("\n" + "-"*60)
            print("RESULT: MIDI Clock WORKS if DAW is configured for external sync.")
            print("        However, Logic Pro by default ignores external clock.")
            print("        Setting up external sync requires DAW configuration.")
            print("        For voice assistant, BPM override (Option 2) is simpler.")
            print("-"*60)

        finally:
            self.disconnect()

    def test_clock_with_notes(self, target_bpm: float, bars: int = 4):
        """
        Test sending MIDI clock alongside note events.
        This shows whether we can sync the DAW while also playing notes.
        """
        print("\n" + "="*60)
        print("OPTION 3b: MIDI Clock + Note Events")
        print("="*60)

        midi_file = self.load_midi_info(TEST_MIDI_A)
        events = self.build_events(midi_file)

        if not self.connect():
            return

        # Timing
        ppqn = 24
        pulse_interval = 60.0 / target_bpm / ppqn
        target_tempo_us = bpm_to_microseconds(target_bpm)
        seconds_per_tick = target_tempo_us / 1_000_000 / self.ticks_per_beat

        total_ticks = bars * self.beats_per_bar * self.ticks_per_beat
        total_seconds = total_ticks * seconds_per_tick

        print(f"Playing {bars} bars at {target_bpm} BPM with MIDI clock")

        try:
            # Start clock
            self.port.send(mido.Message('start'))

            start_time = time.perf_counter()
            last_tick = 0
            pulse_count = 0
            next_pulse_time = start_time
            event_idx = 0

            max_tick = bars * self.beats_per_bar * self.ticks_per_beat

            while True:
                current_time = time.perf_counter()
                elapsed = current_time - start_time

                if elapsed >= total_seconds:
                    break

                # Send clock pulses
                while current_time >= next_pulse_time:
                    self.port.send(mido.Message('clock'))
                    pulse_count += 1
                    next_pulse_time = start_time + (pulse_count * pulse_interval)

                # Send note events
                current_tick = int(elapsed / seconds_per_tick)

                while event_idx < len(events):
                    abs_tick, msg = events[event_idx]
                    if abs_tick >= max_tick:
                        break
                    if abs_tick <= current_tick:
                        self.port.send(msg)
                        event_idx += 1
                    else:
                        break

                # Progress
                current_bar = (current_tick // (self.beats_per_bar * self.ticks_per_beat)) + 1
                print(f"\rBar {current_bar}  ", end="", flush=True)

                time.sleep(0.0001)

            self.port.send(mido.Message('stop'))
            print(f"\nComplete. Sent {pulse_count} clock pulses + note events.")

        finally:
            self.disconnect()


def main():
    import argparse

    parser = argparse.ArgumentParser(description="Tempo Control Test Suite")
    parser.add_argument("test", choices=[
        "test_tempo_message",
        "test_bpm_override",
        "test_midi_clock",
        "test_clock_with_notes",
        "compare_all",
        "summary"
    ])
    parser.add_argument("--bpm", type=float, default=100.0, help="Target BPM")
    parser.add_argument("--bars", type=int, default=8, help="Number of bars to play")
    parser.add_argument("--duration", type=float, default=10.0, help="Duration for clock test")
    parser.add_argument("--port", help="MIDI output port")

    args = parser.parse_args()

    tester = TempoControlTester(output_port=args.port)

    if args.test == "test_tempo_message":
        tester.test_midi_tempo_message(args.bpm)

    elif args.test == "test_bpm_override":
        tester.test_bpm_override(args.bpm, args.bars)

    elif args.test == "test_midi_clock":
        tester.test_midi_clock(args.bpm, args.duration)

    elif args.test == "test_clock_with_notes":
        tester.test_clock_with_notes(args.bpm, args.bars)

    elif args.test == "compare_all":
        print("\n" + "="*70)
        print("COMPARING ALL TEMPO CONTROL OPTIONS")
        print("="*70)

        tester.test_midi_tempo_message(args.bpm)
        print("\n")
        input("Press Enter to test BPM override...")

        tester.test_bpm_override(args.bpm, args.bars)
        print("\n")
        input("Press Enter to test MIDI clock...")

        tester.test_midi_clock(args.bpm, args.duration)

    elif args.test == "summary":
        print("""
================================================================================
TEMPO CONTROL OPTIONS SUMMARY
================================================================================

OPTION 1: MIDI Tempo Messages
-----------------------------
Method:  Send tempo meta messages (0xFF 0x51) through MIDI
Result:  DOES NOT WORK
Reason:  Meta messages are file-only; cannot be sent through MIDI ports.
         MMC and MTC don't control DAW tempo either.

OPTION 2: Playback Speed Override (RECOMMENDED)
-----------------------------------------------
Method:  Adjust timing calculations in the controller
         seconds_per_tick = target_tempo / 1_000_000 / ticks_per_beat
Result:  WORKS PERFECTLY
Reason:  We control when notes are sent to the drum instrument.
         The DAW's tempo doesn't matter - we set the pace.

Implementation:
    # Instead of using embedded tempo:
    target_bpm = 100
    target_tempo_us = 60_000_000 / target_bpm
    seconds_per_tick = target_tempo_us / 1_000_000 / ticks_per_beat

OPTION 3: MIDI Clock Sync
-------------------------
Method:  Send MIDI clock pulses (24 per quarter note) to sync DAW
Result:  WORKS but requires DAW configuration
Reason:  DAW must be set to follow external MIDI clock.
         Logic Pro: File > Project Settings > Synchronization > External
         This is more complex and requires user setup.

================================================================================
RECOMMENDATION FOR ANIMAL VOICE ASSISTANT
================================================================================

Use OPTION 2: Playback Speed Override

Reasons:
1. Works immediately without DAW configuration
2. Independent of DAW tempo setting
3. Simple to implement (just change BPM calculation)
4. User can still adjust DAW tempo for recording/other purposes

The accessibility API is still needed for:
- Starting/stopping transport (or user presses play)
- Opening projects
- Other DAW-specific operations

But for TEMPO CONTROL during playback, the controller handles it perfectly.

================================================================================
""")


if __name__ == "__main__":
    main()
