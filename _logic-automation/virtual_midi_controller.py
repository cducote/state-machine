#!/usr/bin/env python3
"""
Virtual MIDI Controller for Animal Voice Assistant

Chains multiple MIDI files into a single 24-bar sequence and sends
through any DAW's Virtual In port. DAW-agnostic - works with Logic Pro,
Pro Tools, Ableton, or any program that exposes a virtual MIDI input.

Architecture:
  Your DAW: Loop bars 1-25 (beat 1) on repeat, armed drum track
              ↑
         [DAW] Virtual In (e.g., "Logic Pro Virtual In")
              ↑
  This Controller:
    - Bars 1-8:   Groove A
    - Bars 9-16:  Groove B
    - Bars 17-24: Groove C
    - All chained into one seamless 24-bar sequence

Works with any MIDI instrument: EZdrummer, Superior Drummer, Logic Drummer,
Addictive Drums, built-in presets, synths - whatever receives MIDI.
"""

import mido
import time
import sys
import threading
from pathlib import Path
from dataclasses import dataclass
from typing import List, Optional, Callable


@dataclass
class ChainedGroove:
    """A MIDI groove positioned at a specific bar offset."""
    name: str
    midi_file: mido.MidiFile
    bar_offset: int  # Which bar this groove starts at (1-indexed)
    tick_offset: int  # Calculated tick offset


class VirtualMidiController:
    """
    Chains MIDI files and plays them through a virtual MIDI port.
    Supports note remapping between different MIDI mappings (IOF, EZdrummer, GM).
    """

    def __init__(self, output_port: Optional[str] = None, override_bpm: Optional[float] = None,
                 note_remap: Optional[dict] = None):
        """
        Initialize the controller.

        Args:
            output_port: MIDI output port name. Auto-detects if None.
            override_bpm: If set, play at this BPM instead of embedded tempo.
            note_remap: Optional dict mapping source notes to target notes.
                        e.g., {24: 36, 26: 38} remaps IOF kick/snare to EZdrummer.
        """
        self.output_port_name = output_port or self._find_output_port()
        self.port: Optional[mido.ports.BaseOutput] = None
        self.grooves: List[ChainedGroove] = []
        self.ticks_per_beat: int = 9600  # Will be set from first MIDI file
        self.tempo: int = 500000  # Microseconds per beat (120 BPM default)
        self.override_bpm: Optional[float] = override_bpm  # BPM override
        self.bars_per_groove: int = 8
        self.beats_per_bar: int = 4
        self.note_remap: dict = note_remap or {}  # Note remapping table

        # Playback state
        self._is_playing: bool = False
        self._stop_requested: bool = False
        self._playback_thread: Optional[threading.Thread] = None
        self._current_bar: int = 0
        self._current_beat: int = 0
        self._on_bar_change: Optional[Callable[[int, int], None]] = None  # callback(bar, beat)

    def _find_output_port(self) -> str:
        """Find an appropriate MIDI output port."""
        outputs = mido.get_output_names()
        print(f"Available MIDI outputs: {outputs}")

        # Prefer Logic Pro Virtual In, then IAC Driver
        for name in outputs:
            if "Logic Pro Virtual In" in name:
                return name
            if "IAC" in name:
                return name

        if outputs:
            return outputs[0]

        raise RuntimeError("No MIDI output ports available. Enable IAC Driver in Audio MIDI Setup.")

    def connect(self) -> bool:
        """Connect to the MIDI output port."""
        try:
            self.port = mido.open_output(self.output_port_name)
            print(f"Connected to: {self.output_port_name}")
            return True
        except Exception as e:
            print(f"Failed to connect to {self.output_port_name}: {e}")
            return False

    def disconnect(self):
        """Disconnect from the MIDI output port."""
        if self.port:
            # Send all notes off
            for channel in range(16):
                self.port.send(mido.Message('control_change', channel=channel, control=123, value=0))
            self.port.close()
            self.port = None
            print("Disconnected from MIDI output")

    def load_groove(self, midi_path: str, bar_offset: int, name: Optional[str] = None) -> bool:
        """
        Load a MIDI file and position it at a specific bar.

        Args:
            midi_path: Path to .mid file
            bar_offset: Which bar this groove starts at (1-indexed)
            name: Optional name for the groove
        """
        path = Path(midi_path)
        if not path.exists():
            print(f"MIDI file not found: {midi_path}")
            return False

        try:
            midi_file = mido.MidiFile(midi_path)

            # Use ticks_per_beat from first file
            if not self.grooves:
                self.ticks_per_beat = midi_file.ticks_per_beat
                # Extract tempo from first file
                for track in midi_file.tracks:
                    for msg in track:
                        if msg.type == 'set_tempo':
                            self.tempo = msg.tempo
                            break

            # Calculate tick offset: (bar - 1) * beats_per_bar * ticks_per_beat
            tick_offset = (bar_offset - 1) * self.beats_per_bar * self.ticks_per_beat

            groove = ChainedGroove(
                name=name or path.stem,
                midi_file=midi_file,
                bar_offset=bar_offset,
                tick_offset=tick_offset
            )
            self.grooves.append(groove)

            bpm = 60_000_000 / self.tempo
            print(f"Loaded '{groove.name}' at bar {bar_offset} (tick {tick_offset}), BPM: {bpm:.1f}")
            return True

        except Exception as e:
            print(f"Failed to load {midi_path}: {e}")
            return False

    def load_three_grooves(self, path_a: str, path_b: str, path_c: str) -> bool:
        """
        Load three grooves at bars 1, 9, and 17.

        Args:
            path_a: MIDI file for bars 1-8
            path_b: MIDI file for bars 9-16
            path_c: MIDI file for bars 17-24
        """
        self.grooves = []  # Clear existing

        success = (
            self.load_groove(path_a, bar_offset=1, name="Groove_A") and
            self.load_groove(path_b, bar_offset=9, name="Groove_B") and
            self.load_groove(path_c, bar_offset=17, name="Groove_C")
        )

        if success:
            print(f"\nLoaded 3 grooves into 24-bar chain")
            print(f"  Ticks per beat: {self.ticks_per_beat}")
            print(f"  Total ticks: {24 * self.beats_per_bar * self.ticks_per_beat}")

        return success

    def set_note_remap(self, remap: dict):
        """
        Set the note remapping table.

        Args:
            remap: Dict mapping source notes to target notes.
                   e.g., {24: 36, 26: 38} remaps IOF kick/snare to EZdrummer.
        """
        self.note_remap = remap
        if remap:
            print(f"Note remap enabled: {len(remap)} mappings")
            for src, dst in remap.items():
                print(f"  {src} → {dst}")

    def _remap_note(self, note: int) -> int:
        """Remap a note if a mapping exists, otherwise return unchanged."""
        return self.note_remap.get(note, note)

    def _build_chained_sequence(self) -> List[tuple]:
        """
        Build a single chained sequence from all loaded grooves.
        Applies note remapping if configured.

        Returns:
            List of (absolute_tick, message) tuples, sorted by tick.
        """
        events = []
        remap_applied = 0

        for groove in self.grooves:
            current_tick = groove.tick_offset

            for track in groove.midi_file.tracks:
                track_tick = groove.tick_offset

                for msg in track:
                    if msg.is_meta:
                        continue  # Skip meta messages (tempo, time sig, etc.)

                    track_tick += msg.time

                    # Clone message without time (we'll handle timing ourselves)
                    if msg.type in ('note_on', 'note_off'):
                        # Apply note remapping if configured
                        if self.note_remap and msg.note in self.note_remap:
                            remapped_note = self.note_remap[msg.note]
                            remapped_msg = msg.copy(time=0, note=remapped_note)
                            events.append((track_tick, remapped_msg))
                            remap_applied += 1
                        else:
                            events.append((track_tick, msg.copy(time=0)))

        # Sort by absolute tick
        events.sort(key=lambda x: x[0])

        if remap_applied > 0:
            print(f"  Note remapping applied to {remap_applied} events")

        return events

    def play(self, loop: bool = False):
        """
        Play the chained sequence through the MIDI output.

        Args:
            loop: If True, loop the sequence until interrupted
        """
        if not self.port:
            if not self.connect():
                return

        if not self.grooves:
            print("No grooves loaded!")
            return

        events = self._build_chained_sequence()

        if not events:
            print("No MIDI events to play!")
            return

        # Calculate timing - use override_bpm if set, otherwise embedded tempo
        if self.override_bpm:
            # Convert BPM to microseconds per beat
            effective_tempo = int(60_000_000 / self.override_bpm)
            bpm = self.override_bpm
            embedded_bpm = 60_000_000 / self.tempo
            print(f"  BPM Override: {embedded_bpm:.1f} -> {bpm:.1f}")
        else:
            effective_tempo = self.tempo
            bpm = 60_000_000 / self.tempo

        seconds_per_tick = effective_tempo / 1_000_000 / self.ticks_per_beat
        total_ticks = 24 * self.beats_per_bar * self.ticks_per_beat
        total_seconds = total_ticks * seconds_per_tick

        print(f"\nPlaying chained sequence:")
        print(f"  BPM: {bpm:.1f}")
        print(f"  Duration: {total_seconds:.2f} seconds")
        print(f"  Events: {len(events)}")
        print(f"  Loop: {loop}")
        print("\nPress Ctrl+C to stop\n")

        try:
            while True:
                start_time = time.perf_counter()
                last_tick = 0

                for abs_tick, msg in events:
                    # Calculate delay from last event
                    tick_delta = abs_tick - last_tick
                    if tick_delta > 0:
                        delay = tick_delta * seconds_per_tick
                        time.sleep(delay)

                    # Send the message
                    self.port.send(msg)
                    last_tick = abs_tick

                    # Show progress
                    current_bar = (abs_tick // (self.beats_per_bar * self.ticks_per_beat)) + 1
                    current_beat = ((abs_tick // self.ticks_per_beat) % self.beats_per_bar) + 1
                    print(f"\rBar {current_bar}, Beat {current_beat}  ", end="", flush=True)

                # Wait for remaining time to complete 24 bars
                elapsed = time.perf_counter() - start_time
                remaining = total_seconds - elapsed
                if remaining > 0:
                    time.sleep(remaining)

                print(f"\rCompleted 24 bars in {elapsed:.2f}s")

                if not loop:
                    break

                print("Looping...")

        except KeyboardInterrupt:
            print("\n\nStopped by user")
        finally:
            self.disconnect()

    def send_test_note(self, note: int = 36, velocity: int = 100, duration: float = 0.5):
        """Send a single test note (useful for verifying connection)."""
        if not self.port:
            if not self.connect():
                return

        print(f"Sending test note {note} (velocity {velocity})")
        self.port.send(mido.Message('note_on', channel=0, note=note, velocity=velocity))
        time.sleep(duration)
        self.port.send(mido.Message('note_off', channel=0, note=note, velocity=0))
        print("Done")

    # =========================================================================
    # Non-blocking playback control (for XState actor integration)
    # =========================================================================

    @property
    def is_playing(self) -> bool:
        """Check if playback is currently active."""
        return self._is_playing

    @property
    def current_position(self) -> tuple:
        """Get current playback position as (bar, beat)."""
        return (self._current_bar, self._current_beat)

    def set_bpm(self, bpm: float):
        """Change playback BPM (takes effect on next note)."""
        self.override_bpm = bpm
        print(f"BPM set to: {bpm}")

    def start(self, loop: bool = True, on_bar_change: Optional[Callable[[int, int], None]] = None):
        """
        Start playback in a background thread.

        Args:
            loop: If True, loop the sequence until stop() is called
            on_bar_change: Optional callback called on each bar change: callback(bar, beat)
        """
        if self._is_playing:
            print("Already playing!")
            return

        self._stop_requested = False
        self._on_bar_change = on_bar_change
        self._playback_thread = threading.Thread(target=self._play_thread, args=(loop,), daemon=True)
        self._playback_thread.start()
        print("Playback started (background)")

    def stop(self):
        """Stop playback and send all-notes-off."""
        if not self._is_playing:
            print("Not currently playing")
            return

        print("Stopping playback...")
        self._stop_requested = True

        # Wait for thread to finish (with timeout)
        if self._playback_thread and self._playback_thread.is_alive():
            self._playback_thread.join(timeout=2.0)

        # Send all notes off immediately
        if self.port:
            for channel in range(16):
                self.port.send(mido.Message('control_change', channel=channel, control=123, value=0))

        self._is_playing = False
        print("Playback stopped")

    def _play_thread(self, loop: bool):
        """Internal threaded playback loop."""
        if not self.port:
            if not self.connect():
                return

        if not self.grooves:
            print("No grooves loaded!")
            return

        events = self._build_chained_sequence()
        if not events:
            print("No MIDI events to play!")
            return

        self._is_playing = True

        # Calculate timing
        if self.override_bpm:
            effective_tempo = int(60_000_000 / self.override_bpm)
        else:
            effective_tempo = self.tempo

        seconds_per_tick = effective_tempo / 1_000_000 / self.ticks_per_beat
        total_ticks = 24 * self.beats_per_bar * self.ticks_per_beat

        try:
            while not self._stop_requested:
                last_tick = 0

                for abs_tick, msg in events:
                    if self._stop_requested:
                        break

                    # Calculate delay from last event
                    tick_delta = abs_tick - last_tick
                    if tick_delta > 0:
                        delay = tick_delta * seconds_per_tick
                        # Sleep in small chunks so we can respond to stop quickly
                        sleep_chunk = 0.01  # 10ms chunks
                        while delay > 0 and not self._stop_requested:
                            time.sleep(min(delay, sleep_chunk))
                            delay -= sleep_chunk

                    if self._stop_requested:
                        break

                    # Send the message
                    self.port.send(msg)
                    last_tick = abs_tick

                    # Update position
                    self._current_bar = (abs_tick // (self.beats_per_bar * self.ticks_per_beat)) + 1
                    self._current_beat = ((abs_tick // self.ticks_per_beat) % self.beats_per_bar) + 1

                    # Call bar change callback if set
                    if self._on_bar_change:
                        self._on_bar_change(self._current_bar, self._current_beat)

                if not loop or self._stop_requested:
                    break

        finally:
            self._is_playing = False


def main():
    """CLI interface for the virtual MIDI controller."""
    import argparse
    import json as json_lib

    # Predefined note remapping tables
    # IOF Native → EZdrummer mapping
    IOF_TO_EZDRUMMER = {
        24: 36,  # kick
        26: 38,  # snare
        25: 37,  # snare_rim
        27: 40,  # snare_ghost
        33: 42,  # hihat_closed
        34: 46,  # hihat_open
        32: 44,  # hihat_pedal
        35: 51,  # ride
        36: 53,  # ride_bell
        37: 49,  # crash1
        38: 57,  # crash2
        43: 48,  # tom_high
        42: 47,  # tom_mid
        41: 45,  # tom_low
        40: 43,  # tom_floor
    }

    # EZdrummer → IOF Native mapping (reverse)
    EZDRUMMER_TO_IOF = {v: k for k, v in IOF_TO_EZDRUMMER.items()}

    REMAP_PRESETS = {
        'iof_to_ez': IOF_TO_EZDRUMMER,
        'ez_to_iof': EZDRUMMER_TO_IOF,
    }

    parser = argparse.ArgumentParser(description="Virtual MIDI Controller for Animal")
    parser.add_argument("command", choices=["play", "start", "test", "list_ports", "status", "list_mappings"],
                        help="Command to execute (start=background with stop support)")
    parser.add_argument("--midi-a", help="MIDI file for groove A (bars 1-8)")
    parser.add_argument("--midi-b", help="MIDI file for groove B (bars 9-16)")
    parser.add_argument("--midi-c", help="MIDI file for groove C (bars 17-24)")
    parser.add_argument("--port", help="MIDI output port name")
    parser.add_argument("--bpm", type=float, help="Override playback BPM (ignores embedded tempo)")
    parser.add_argument("--loop", action="store_true", help="Loop playback")
    parser.add_argument("--json", action="store_true", help="Output in JSON format")
    parser.add_argument("--note", type=int, default=36, help="MIDI note number for test (default: 36 = C3)")
    parser.add_argument("--remap", choices=list(REMAP_PRESETS.keys()),
                        help="Apply note remapping preset (e.g., iof_to_ez)")
    parser.add_argument("--remap-json", help="Custom remap table as JSON: '{\"24\":36,\"26\":38}'")

    args = parser.parse_args()

    if args.command == "list_mappings":
        print("Available note remap presets:")
        print("  iof_to_ez  - IOF Native → EZdrummer (for IOF MIDI files with EZdrummer plugin)")
        print("  ez_to_iof  - EZdrummer → IOF Native (for EZdrummer files with IOF native mapping)")
        print("\nExample:")
        print("  python virtual_midi_controller.py play --remap iof_to_ez --midi-a groove.mid")
        return

    if args.command == "list_ports":
        outputs = mido.get_output_names()
        inputs = mido.get_input_names()

        if args.json:
            print(json_lib.dumps({
                "outputs": list(outputs),
                "inputs": list(inputs)
            }, indent=2))
        else:
            print("Available MIDI outputs (destinations):")
            for port in outputs:
                print(f"  - {port}")
            print("\nAvailable MIDI inputs (sources):")
            for port in inputs:
                print(f"  - {port}")
        return

    # Determine note remapping
    note_remap = None
    if args.remap:
        note_remap = REMAP_PRESETS.get(args.remap, {})
        print(f"Using remap preset: {args.remap}")
    elif args.remap_json:
        try:
            raw_remap = json_lib.loads(args.remap_json)
            # Convert string keys to int
            note_remap = {int(k): int(v) for k, v in raw_remap.items()}
            print(f"Using custom remap: {note_remap}")
        except (json_lib.JSONDecodeError, ValueError) as e:
            print(f"Error parsing --remap-json: {e}")
            return

    controller = VirtualMidiController(
        output_port=args.port,
        override_bpm=getattr(args, 'bpm', None),
        note_remap=note_remap
    )

    if args.command == "test":
        controller.connect()
        controller.send_test_note(note=args.note)
        controller.disconnect()
        return

    if args.command == "play":
        # Use default test files if not specified
        midi_a = args.midi_a or "/Users/chrissyd/Music/AnimalGrooves/1918@EZX_UK_POP/127-S042@VERSE/Variation_01.mid"
        midi_b = args.midi_b or "/Users/chrissyd/Music/AnimalGrooves/1918@EZX_UK_POP/127-S042@VERSE/Variation_02.mid"
        midi_c = args.midi_c or "/Users/chrissyd/Music/AnimalGrooves/1918@EZX_UK_POP/127-S042@VERSE/Variation_03.mid"

        if controller.load_three_grooves(midi_a, midi_b, midi_c):
            controller.play(loop=args.loop)

    if args.command == "start":
        # Non-blocking start with interactive stop
        midi_a = args.midi_a or "/Users/chrissyd/Music/AnimalGrooves/1918@EZX_UK_POP/127-S042@VERSE/Variation_01.mid"
        midi_b = args.midi_b or "/Users/chrissyd/Music/AnimalGrooves/1918@EZX_UK_POP/127-S042@VERSE/Variation_02.mid"
        midi_c = args.midi_c or "/Users/chrissyd/Music/AnimalGrooves/1918@EZX_UK_POP/127-S042@VERSE/Variation_03.mid"

        if controller.load_three_grooves(midi_a, midi_b, midi_c):
            def on_bar(bar, beat):
                print(f"\rBar {bar}, Beat {beat}  ", end="", flush=True)

            controller.start(loop=args.loop, on_bar_change=on_bar)
            print("\nPlayback running. Commands: [s]top, [p]ause, [b]pm <value>, [q]uit")

            try:
                while controller.is_playing:
                    cmd = input().strip().lower()
                    if cmd in ('s', 'stop', 'q', 'quit'):
                        controller.stop()
                        break
                    elif cmd.startswith('b ') or cmd.startswith('bpm '):
                        try:
                            new_bpm = float(cmd.split()[-1])
                            controller.set_bpm(new_bpm)
                        except ValueError:
                            print("Usage: bpm <value>")
                    elif cmd == '':
                        pass  # Just pressed enter
                    else:
                        print("Commands: [s]top, [b]pm <value>, [q]uit")
            except (KeyboardInterrupt, EOFError):
                controller.stop()

            print("\nDone.")

    if args.command == "status":
        print(f"Playing: {controller.is_playing}")
        print(f"Position: Bar {controller.current_position[0]}, Beat {controller.current_position[1]}")


if __name__ == "__main__":
    main()
