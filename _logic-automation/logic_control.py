#!/usr/bin/env python3
"""
Logic Pro Control Script

Direct control of Logic Pro via accessibility APIs.
Can set tempo, interact with tracks, and find drop targets.

Usage:
    python logic_control.py set_tempo 120
    python logic_control.py get_tempo
    python logic_control.py list_regions
    python logic_control.py get_drop_target
    python logic_control.py --json get_tempo
"""

# ============================================================================
# IMPORTS
# ============================================================================
import argparse
import json
import logging
import os
import re
import subprocess
import sys
import time
from typing import Any, Dict, List, Optional, Tuple, Union

from ApplicationServices import (
    AXUIElementCreateApplication,
    AXUIElementCopyAttributeValue,
    AXUIElementPerformAction,
    AXUIElementSetAttributeValue,
    kAXErrorSuccess,
)
from AppKit import NSWorkspace


# ============================================================================
# CONFIGURATION
# ============================================================================
CONFIG = {
    'DEFAULT_BAR_POSITIONS': [1, 9, 17],
    'TRACK_HEADER_OFFSET_X': 50,
    'TRACK_HEADER_OFFSET_Y': 20,
    'MAX_SEARCH_DEPTH': 15,
    'SUBPROCESS_TIMEOUT': 10,
    'BPM_MIN': 5,
    'BPM_MAX': 990,
    'BAR_MIN': 1,
    'SLEEP_SHORT': 0.2,
    'SLEEP_MEDIUM': 0.3,
    'SLEEP_LONG': 0.5,
    'SLEEP_DIALOG': 1.0,
    'VALID_MIDI_EXTENSIONS': ('.mid', '.midi'),
}


# ============================================================================
# LOGGING SETUP
# ============================================================================
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s',
    datefmt='%H:%M:%S'
)
logger = logging.getLogger(__name__)


# ============================================================================
# JSON OUTPUT HANDLER
# ============================================================================
class JSONOutputHandler:
    """Handles JSON output mode for CLI responses."""

    def __init__(self, enabled: bool = False):
        self.enabled = enabled

    def success(self, data: Any = None) -> Dict[str, Any]:
        """Return a success response."""
        response = {"success": True, "data": data, "error": None}
        if self.enabled:
            print(json.dumps(response, indent=2))
        return response

    def error(self, message: str, data: Any = None) -> Dict[str, Any]:
        """Return an error response."""
        response = {"success": False, "data": data, "error": message}
        if self.enabled:
            print(json.dumps(response, indent=2))
        return response


# Global JSON handler (set in main)
json_output: Optional[JSONOutputHandler] = None


# ============================================================================
# VALIDATION FUNCTIONS
# ============================================================================
class ValidationError(Exception):
    """Raised when input validation fails."""
    pass


def validate_bpm(bpm: Union[int, float]) -> float:
    """
    Validate BPM value is within Logic Pro's valid range.

    Args:
        bpm: Tempo value to validate

    Returns:
        Validated BPM as float

    Raises:
        ValidationError: If BPM is out of range
    """
    bpm = float(bpm)
    if not CONFIG['BPM_MIN'] <= bpm <= CONFIG['BPM_MAX']:
        raise ValidationError(
            f"BPM must be between {CONFIG['BPM_MIN']} and {CONFIG['BPM_MAX']}, got {bpm}"
        )
    return bpm


def validate_bar(bar: int) -> int:
    """
    Validate bar number is a positive integer.

    Args:
        bar: Bar number to validate

    Returns:
        Validated bar number

    Raises:
        ValidationError: If bar is invalid
    """
    bar = int(bar)
    if bar < CONFIG['BAR_MIN']:
        raise ValidationError(
            f"Bar number must be >= {CONFIG['BAR_MIN']}, got {bar}"
        )
    return bar


def validate_midi_path(path: str) -> str:
    """
    Validate MIDI file path exists and has correct extension.

    Args:
        path: File path to validate

    Returns:
        Validated absolute path

    Raises:
        ValidationError: If path is invalid
    """
    if not os.path.exists(path):
        raise ValidationError(f"MIDI file not found: {path}")

    ext = os.path.splitext(path)[1].lower()
    if ext not in CONFIG['VALID_MIDI_EXTENSIONS']:
        raise ValidationError(
            f"Invalid file extension '{ext}'. Expected: {CONFIG['VALID_MIDI_EXTENSIONS']}"
        )

    return os.path.abspath(path)


def validate_track_number(track_number: int) -> int:
    """
    Validate track number is a positive integer.

    Args:
        track_number: Track number to validate

    Returns:
        Validated track number

    Raises:
        ValidationError: If track number is invalid
    """
    track_number = int(track_number)
    if track_number < 1:
        raise ValidationError(f"Track number must be >= 1, got {track_number}")
    return track_number


# ============================================================================
# APPLESCRIPT ESCAPING
# ============================================================================
def escape_applescript_string(value: str) -> str:
    """
    Escape a string for safe inclusion in AppleScript.

    Handles special characters that could cause injection vulnerabilities.

    Args:
        value: String to escape

    Returns:
        Escaped string safe for AppleScript interpolation
    """
    # Escape backslashes first, then quotes
    escaped = value.replace('\\', '\\\\')
    escaped = escaped.replace('"', '\\"')
    return escaped


# ============================================================================
# SUBPROCESS WRAPPER
# ============================================================================
def run_applescript(
    script: str,
    timeout: Optional[int] = None,
    capture_output: bool = True
) -> Tuple[bool, str, str]:
    """
    Execute AppleScript with timeout and error handling.

    Args:
        script: AppleScript code to execute
        timeout: Timeout in seconds (defaults to CONFIG['SUBPROCESS_TIMEOUT'])
        capture_output: Whether to capture stdout/stderr

    Returns:
        Tuple of (success, stdout, stderr)
    """
    if timeout is None:
        timeout = CONFIG['SUBPROCESS_TIMEOUT']

    try:
        result = subprocess.run(
            ["osascript", "-e", script],
            capture_output=capture_output,
            text=True,
            timeout=timeout
        )
        return (
            result.returncode == 0,
            result.stdout if capture_output else "",
            result.stderr if capture_output else ""
        )
    except subprocess.TimeoutExpired:
        logger.error(f"AppleScript execution timed out after {timeout}s")
        return (False, "", f"Timeout after {timeout} seconds")
    except OSError as e:
        logger.error(f"Failed to execute AppleScript: {e}")
        return (False, "", str(e))


# ============================================================================
# ACCESSIBILITY HELPER FUNCTIONS
# ============================================================================
def get_logic_pid() -> Optional[int]:
    """Get Logic Pro's process ID."""
    workspace = NSWorkspace.sharedWorkspace()
    for app in workspace.runningApplications():
        bundle_id = app.bundleIdentifier()
        if bundle_id and "logic" in bundle_id.lower():
            return app.processIdentifier()
    return None


def get_attr(element: Any, attr: str) -> Optional[Any]:
    """
    Safely get attribute value from accessibility element.

    Args:
        element: AXUIElement to query
        attr: Attribute name to retrieve

    Returns:
        Attribute value or None if not found/error
    """
    try:
        err, val = AXUIElementCopyAttributeValue(element, attr, None)
        if err == kAXErrorSuccess:
            return val
    except (AttributeError, TypeError, OSError) as e:
        logger.debug(f"Failed to get attribute '{attr}': {e}")
    return None


def find_element(
    root: Any,
    role: Optional[str] = None,
    desc: Optional[str] = None,
    max_depth: int = CONFIG['MAX_SEARCH_DEPTH'],
    depth: int = 0
) -> Optional[Any]:
    """
    Find element by role and/or description.

    Args:
        root: Root element to search from
        role: AX role to match (e.g., "AXSlider")
        desc: Description substring to match
        max_depth: Maximum recursion depth
        depth: Current recursion depth

    Returns:
        Matching element or None
    """
    if depth > max_depth:
        return None

    el_role = get_attr(root, "AXRole")
    el_desc = get_attr(root, "AXDescription")

    match = True
    if role and el_role != role:
        match = False
    if desc and (not el_desc or desc.lower() not in el_desc.lower()):
        match = False

    if match and (role or desc):
        return root

    children = get_attr(root, "AXChildren")
    if children:
        for child in children:
            result = find_element(child, role, desc, max_depth, depth + 1)
            if result:
                return result

    return None


def find_all_elements(
    root: Any,
    role: Optional[str] = None,
    desc: Optional[str] = None,
    results: Optional[List[Any]] = None,
    max_depth: int = CONFIG['MAX_SEARCH_DEPTH'],
    depth: int = 0
) -> List[Any]:
    """
    Find all elements matching criteria.

    Args:
        root: Root element to search from
        role: AX role to match
        desc: Description substring to match
        results: Accumulator list (internal use)
        max_depth: Maximum recursion depth
        depth: Current recursion depth

    Returns:
        List of matching elements
    """
    if results is None:
        results = []
    if depth > max_depth:
        return results

    el_role = get_attr(root, "AXRole")
    el_desc = get_attr(root, "AXDescription")

    match = True
    if role and el_role != role:
        match = False
    if desc and (not el_desc or desc.lower() not in el_desc.lower()):
        match = False

    if match and (role or desc):
        results.append(root)

    children = get_attr(root, "AXChildren")
    if children:
        for child in children:
            find_all_elements(child, role, desc, results, max_depth, depth + 1)

    return results


# ============================================================================
# LOGIC CONTROL CLASS
# ============================================================================
class LogicControl:
    """Control Logic Pro via accessibility APIs."""

    def __init__(self, check_fullscreen: bool = True):
        """
        Initialize LogicControl and connect to Logic Pro.

        Args:
            check_fullscreen: Whether to verify Logic Pro is not in fullscreen

        Raises:
            RuntimeError: If Logic Pro is not running
        """
        self.pid: Optional[int] = get_logic_pid()
        if not self.pid:
            raise RuntimeError("Logic Pro is not running!")
        self.app = AXUIElementCreateApplication(self.pid)
        logger.info(f"Connected to Logic Pro (PID: {self.pid})")

        if check_fullscreen:
            self._ensure_not_fullscreen()

    def _ensure_not_fullscreen(self) -> None:
        """
        Check if Logic Pro is accessible (not in fullscreen).
        If in fullscreen, prompt user to exit fullscreen mode.
        """
        # Try to find a basic element (tempo slider) to verify accessibility
        test_element = self.get_tempo_slider()

        while test_element is None:
            logger.warning("Cannot detect Logic Pro elements.")
            logger.warning("Logic Pro may be in fullscreen mode.")

            # Show modal dialog to user
            script = '''
                tell application "System Events"
                    display dialog "Take Logic Pro out of FullScreen Mode

Press Okay when you're ready to try again" buttons {"Okay"} default button 1 with title "Logic Pro Accessibility"
                end tell
            '''
            run_applescript(script, timeout=60)  # Long timeout for user interaction

            # Re-check after user clicks OK
            # Refresh the app reference
            self.app = AXUIElementCreateApplication(self.pid)
            test_element = self.get_tempo_slider()

        logger.info("Logic Pro accessibility verified")

    def get_tempo_slider(self) -> Optional[Any]:
        """Find the tempo slider element."""
        return find_element(self.app, role="AXSlider", desc="Tempo")

    def get_tempo(self) -> Optional[float]:
        """
        Get current tempo value.

        Returns:
            Current tempo in BPM or None if not found
        """
        slider = self.get_tempo_slider()
        if slider:
            value = get_attr(slider, "AXValue")
            return float(value) if value else None
        return None

    def set_tempo(self, target_bpm: float) -> bool:
        """
        Set tempo to a specific BPM value by double-clicking and typing.

        Args:
            target_bpm: Target tempo in BPM (5-990)

        Returns:
            True if tempo was set successfully

        Raises:
            ValidationError: If BPM is out of valid range
        """
        # Validate input
        target_bpm = validate_bpm(target_bpm)

        slider = self.get_tempo_slider()
        if not slider:
            logger.error("Tempo slider not found!")
            return False

        current = self.get_tempo()
        logger.info(f"Current tempo: {current} BPM")
        logger.info(f"Target tempo: {target_bpm} BPM")

        if current is None:
            return False

        # Get slider position for double-click
        pos = get_attr(slider, "AXPosition")
        size = get_attr(slider, "AXSize")

        if not pos or not size:
            logger.error("Could not get slider position")
            return False

        # Parse position
        pos_str = str(pos)
        size_str = str(size)
        x_match = re.search(r'x:(\d+\.?\d*)', pos_str)
        y_match = re.search(r'y:(\d+\.?\d*)', pos_str)
        w_match = re.search(r'w:(\d+\.?\d*)', size_str)
        h_match = re.search(r'h:(\d+\.?\d*)', size_str)

        if not all([x_match, y_match, w_match, h_match]):
            logger.error("Could not parse slider position")
            return False

        # Calculate center of slider
        click_x = int(float(x_match.group(1)) + float(w_match.group(1)) / 2)
        click_y = int(float(y_match.group(1)) + float(h_match.group(1)) / 2)

        logger.debug(f"Double-clicking tempo at ({click_x}, {click_y})...")

        # Escape and validate the BPM value (integer only in AppleScript)
        safe_bpm = int(target_bpm)

        # Double-click to make editable, type value, press Enter
        script = f'''
            tell application "Logic Pro" to activate
            delay {CONFIG['SLEEP_SHORT']}

            tell application "System Events"
                -- Double-click at tempo position
                click at {{{click_x}, {click_y}}}
                delay 0.05
                click at {{{click_x}, {click_y}}}
                delay {CONFIG['SLEEP_MEDIUM']}

                -- Select all and type new value
                keystroke "a" using command down
                delay 0.1
                keystroke "{safe_bpm}"
                delay 0.1
                key code 36  -- Enter
            end tell
        '''

        success, stdout, stderr = run_applescript(script)
        if not success:
            logger.error(f"AppleScript error: {stderr}")
            return False

        time.sleep(CONFIG['SLEEP_SHORT'])
        new_tempo = self.get_tempo()
        logger.info(f"New tempo: {new_tempo} BPM")

        return new_tempo is not None and abs(new_tempo - target_bpm) < 1

    def get_track_contents_area(self) -> Optional[Any]:
        """Find the tracks content area (where regions are)."""
        return find_element(self.app, role="AXGroup", desc="Tracks contents")

    def get_track_area_bounds(self) -> Optional[Dict[str, Any]]:
        """Get the bounds of the track content area for MIDI dropping."""
        area = self.get_track_contents_area()
        if area:
            pos = get_attr(area, "AXPosition")
            size = get_attr(area, "AXSize")
            if pos and size:
                # Extract values from AXValue
                return {
                    "element": area,
                    "position": str(pos),
                    "size": str(size),
                }
        return None

    def list_regions(self) -> List[Dict[str, Any]]:
        """List all MIDI regions in the track area."""
        # Find all AXLayoutItem elements with descriptions (region names)
        regions = find_all_elements(self.app, role="AXLayoutItem")

        midi_regions: List[Dict[str, Any]] = []
        for region in regions:
            desc = get_attr(region, "AXDescription")
            pos = get_attr(region, "AXPosition")
            size = get_attr(region, "AXSize")

            # Filter out non-region items (like cycle region, track headers)
            if desc and "Track" not in desc and "cycle" not in desc.lower():
                if "border" not in desc.lower() and "Locator" not in desc:
                    midi_regions.append({
                        "name": desc,
                        "position": str(pos),
                        "size": str(size),
                        "element": region,
                    })

        return midi_regions

    def get_first_track_layout_area(self) -> Optional[Dict[str, Any]]:
        """Get the layout area of the first track (for MIDI drops)."""
        layout_areas = find_all_elements(self.app, role="AXLayoutArea")
        for area in layout_areas:
            desc = get_attr(area, "AXDescription")
            if desc and "Track" in desc and "ruler" not in desc.lower():
                pos = get_attr(area, "AXPosition")
                size = get_attr(area, "AXSize")
                return {
                    "name": desc,
                    "position": str(pos),
                    "size": str(size),
                    "element": area,
                }
        return None

    def click_region(self, region_name: str) -> bool:
        """
        Select a region by name.

        Args:
            region_name: Name or partial name of region to select

        Returns:
            True if region was selected successfully
        """
        regions = self.list_regions()
        for r in regions:
            if region_name.lower() in r["name"].lower():
                logger.info(f"Selecting region: {r['name']}")
                # Use AXSelected attribute instead of AXPress
                result = AXUIElementSetAttributeValue(r["element"], "AXSelected", True)
                if result == 0:
                    logger.info("Region selected successfully")
                    return True
                else:
                    logger.error(f"Failed to select (error: {result})")
                    return False
        logger.warning(f"Region '{region_name}' not found")
        return False

    def deselect_all_regions(self) -> None:
        """Deselect all regions."""
        regions = self.list_regions()
        for r in regions:
            AXUIElementSetAttributeValue(r["element"], "AXSelected", False)
        logger.info(f"Deselected {len(regions)} regions")

    def get_bar_slider(self) -> Optional[Any]:
        """Find the bar position slider."""
        return find_element(self.app, role="AXSlider", desc="bar")

    def get_beat_slider(self) -> Optional[Any]:
        """Find the beat position slider."""
        return find_element(self.app, role="AXSlider", desc="beat")

    def get_playhead_position(self) -> Dict[str, Optional[Any]]:
        """Get current bar and beat position."""
        bar_slider = self.get_bar_slider()
        beat_slider = self.get_beat_slider()

        bar = get_attr(bar_slider, "AXValue") if bar_slider else None
        beat = get_attr(beat_slider, "AXValue") if beat_slider else None

        return {"bar": bar, "beat": beat}

    def set_playhead_bar(self, target_bar: int) -> bool:
        """
        Set the playhead to a specific bar position using Go to Position dialog.

        Args:
            target_bar: Bar number to move to (1-based)

        Returns:
            True if successful

        Raises:
            ValidationError: If bar number is invalid
        """
        # Validate input
        target_bar = validate_bar(target_bar)

        current = self.get_playhead_position()
        logger.info(f"Current bar: {current['bar']}, Target bar: {target_bar}")

        # Use Navigate > Go To > Position... dialog (safer than slider manipulation)
        script = f'''
            tell application "Logic Pro" to activate
            delay {CONFIG['SLEEP_SHORT']}

            tell application "System Events"
                tell process "Logic Pro"
                    -- Open Go to Position dialog via menu
                    click menu item "Position..." of menu 1 of menu item "Go To" of menu 1 of menu bar item "Navigate" of menu bar 1
                end tell
            end tell

            delay {CONFIG['SLEEP_MEDIUM']}

            tell application "System Events"
                -- Type the bar position (format: bar beat division tick, e.g., "9 1 1 1")
                keystroke "{target_bar} 1 1 1"
                delay 0.1
                key code 36  -- Enter to go
            end tell
        '''

        success, stdout, stderr = run_applescript(script)
        if not success:
            logger.error(f"AppleScript error: {stderr}")
            return False

        time.sleep(CONFIG['SLEEP_SHORT'])
        new_pos = self.get_playhead_position()
        logger.info(f"New bar position: {new_pos['bar']}")

        if new_pos['bar'] is None:
            return False
        return abs(float(new_pos['bar']) - target_bar) < 1

    def get_zoom_controls(self) -> Dict[str, Optional[Any]]:
        """Get zoom slider elements."""
        v_zoom = find_element(self.app, role="AXSlider", desc="Vertical Zoom")
        h_zoom = find_element(self.app, role="AXSlider", desc="Horizontal Zoom")
        return {"vertical": v_zoom, "horizontal": h_zoom}

    def play(self) -> None:
        """Start playback using Space key."""
        script = '''
            tell application "Logic Pro" to activate
            delay 0.1
            tell application "System Events"
                key code 49  -- Space bar
            end tell
        '''
        run_applescript(script)
        logger.info("Play command sent")

    def stop(self) -> None:
        """Stop playback using Space key (toggles)."""
        self.play()  # Space toggles play/stop
        logger.info("Stop command sent")

    def go_to_start(self) -> None:
        """Go to beginning of project using Return key."""
        script = '''
            tell application "Logic Pro" to activate
            delay 0.1
            tell application "System Events"
                key code 36  -- Return key goes to start
            end tell
        '''
        run_applescript(script)
        logger.info("Go to start command sent")

    def play_from_start(self) -> None:
        """Go to start and begin playback."""
        self.go_to_start()
        time.sleep(CONFIG['SLEEP_SHORT'])
        self.play()

    def get_region_positions(self) -> List[Dict[str, Any]]:
        """
        Get region positions with numeric X/Y values and offsets from track start.

        Returns:
            List of dicts with name, x, y, offset_x (relative to track content area)
        """
        regions = self.list_regions()
        track_bounds = self.get_track_area_bounds()

        # Parse track X position
        track_x: Optional[float] = None
        if track_bounds:
            # Parse "x:737.000000" from the AXValue string
            pos_str = track_bounds.get("position", "")
            match = re.search(r'x:(\d+\.?\d*)', pos_str)
            if match:
                track_x = float(match.group(1))

        results: List[Dict[str, Any]] = []
        for r in regions:
            pos_str = r.get("position", "")
            size_str = r.get("size", "")

            # Parse X and Y from position string
            x_match = re.search(r'x:(\d+\.?\d*)', pos_str)
            y_match = re.search(r'y:(\d+\.?\d*)', pos_str)
            w_match = re.search(r'w:(\d+\.?\d*)', size_str)

            x = float(x_match.group(1)) if x_match else None
            y = float(y_match.group(1)) if y_match else None
            w = float(w_match.group(1)) if w_match else None

            # Calculate offset from track start
            offset_x = (x - track_x) if (x is not None and track_x is not None) else None

            results.append({
                "name": r["name"],
                "x": x,
                "y": y,
                "width": w,
                "offset_x": offset_x,
                "track_x": track_x,
            })

        return results

    def delete_selected_regions(self) -> None:
        """Delete currently selected regions using keyboard shortcut."""
        # Press Delete key to remove selected regions
        script = '''
            tell application "System Events"
                tell process "Logic Pro"
                    key code 51  -- Delete key
                end tell
            end tell
        '''
        run_applescript(script)
        logger.info("Delete command sent")

    def select_track(self, track_number: int = 1) -> bool:
        """
        Select a track by clicking on its track header.

        Args:
            track_number: Track number to select (1-based)

        Returns:
            True if successful

        Raises:
            ValidationError: If track number is invalid
        """
        # Validate input
        track_number = validate_track_number(track_number)

        # Find the track header element
        tracks = find_all_elements(self.app, role="AXLayoutItem")
        target_track = None

        for track in tracks:
            desc = get_attr(track, "AXDescription")
            if desc and f"Track {track_number}" in desc:
                target_track = track
                break

        if not target_track:
            logger.error(f"Track {track_number} not found")
            return False

        desc = get_attr(target_track, "AXDescription")
        pos = get_attr(target_track, "AXPosition")
        size = get_attr(target_track, "AXSize")

        logger.info(f"Selecting track: {desc}")

        # Parse position to click on track header
        pos_str = str(pos)
        size_str = str(size)
        x_match = re.search(r'x:(\d+\.?\d*)', pos_str)
        y_match = re.search(r'y:(\d+\.?\d*)', pos_str)

        if not all([x_match, y_match]):
            logger.error("Could not parse track position")
            return False

        # Click in center of track header
        click_x = int(float(x_match.group(1)) + CONFIG['TRACK_HEADER_OFFSET_X'])
        click_y = int(float(y_match.group(1)) + CONFIG['TRACK_HEADER_OFFSET_Y'])

        script = f'''
            tell application "Logic Pro" to activate
            delay {CONFIG['SLEEP_SHORT']}
            tell application "System Events"
                click at {{{click_x}, {click_y}}}
            end tell
        '''

        success, stdout, stderr = run_applescript(script)
        if not success:
            logger.error(f"AppleScript error: {stderr}")
            return False

        logger.info(f"Track {track_number} selected")
        return True

    def drop_midi_via_menu(self, midi_path: str) -> bool:
        """
        Import MIDI file via Logic Pro's File > Import > MIDI File menu.
        More reliable than drag-drop for single file imports.

        Args:
            midi_path: Absolute path to .mid file

        Returns:
            True if import was initiated successfully

        Raises:
            ValidationError: If MIDI path is invalid
        """
        # Validate input
        midi_path = validate_midi_path(midi_path)

        # Escape the path for AppleScript
        safe_path = escape_applescript_string(midi_path)

        # Navigate: File > Import > MIDI File...
        # Then use Go To Folder (Cmd+Shift+G) to navigate to the file path
        script = f'''
            tell application "Logic Pro" to activate
            delay {CONFIG['SLEEP_LONG']}

            tell application "System Events"
                tell process "Logic Pro"
                    -- Deselect anything first to avoid accidental deletions
                    keystroke "a" using {{command down, shift down}}
                    delay 0.1

                    -- Open Import MIDI dialog
                    click menu item "MIDI File..." of menu 1 of menu item "Import" of menu 1 of menu bar item "File" of menu bar 1
                end tell
            end tell

            delay {CONFIG['SLEEP_DIALOG']}

            -- Use Go To Folder dialog to navigate to the file
            tell application "System Events"
                keystroke "g" using {{command down, shift down}}
                delay {CONFIG['SLEEP_LONG']}
                keystroke "{safe_path}"
                delay {CONFIG['SLEEP_MEDIUM']}
                key code 36  -- Enter to go to path
                delay {CONFIG['SLEEP_LONG']}
                key code 36  -- Enter to select file / Open
            end tell
        '''

        success, stdout, stderr = run_applescript(script, timeout=30)
        if success:
            logger.info(f"MIDI import initiated for: {midi_path}")
        else:
            logger.error(f"AppleScript error: {stderr}")
        return success

    def import_midi_at_bar(
        self,
        midi_path: str,
        bar_position: int = 1,
        track_number: int = 1
    ) -> bool:
        """
        Import MIDI file at a specific bar position on a specific track.
        Imports via menu (creates new track), then moves region to target track.

        Args:
            midi_path: Absolute path to .mid file
            bar_position: Bar number to import at (1, 13, or 29 for slots A, B, C)
            track_number: Track number to import to (default: 1)

        Returns:
            True if successful

        Raises:
            ValidationError: If inputs are invalid
        """
        # Validate inputs
        midi_path = validate_midi_path(midi_path)
        bar_position = validate_bar(bar_position)
        track_number = validate_track_number(track_number)

        logger.info(f"Importing MIDI at bar {bar_position} on track {track_number}")
        logger.info(f"  File: {os.path.basename(midi_path)}")

        # 1. Move playhead to target bar first
        if not self.set_playhead_bar(bar_position):
            logger.error("Failed to set playhead position")
            return False

        # 2. Import MIDI via menu (this creates a new track)
        if not self.drop_midi_via_menu(midi_path):
            logger.error("Failed to import MIDI")
            return False

        time.sleep(CONFIG['SLEEP_LONG'])

        # 3. The imported region should be selected - cut it
        logger.debug("Cutting imported region...")
        script_cut = f'''
            tell application "Logic Pro" to activate
            delay {CONFIG['SLEEP_SHORT']}
            tell application "System Events"
                keystroke "x" using command down
            end tell
        '''
        run_applescript(script_cut)
        time.sleep(CONFIG['SLEEP_MEDIUM'])

        # 4. Select the target track
        if not self.select_track(track_number):
            logger.error("Failed to select target track")
            return False

        # 5. Paste at playhead position
        logger.debug("Pasting to target track...")
        script_paste = f'''
            tell application "Logic Pro" to activate
            delay {CONFIG['SLEEP_SHORT']}
            tell application "System Events"
                keystroke "v" using command down
            end tell
        '''
        run_applescript(script_paste)
        time.sleep(CONFIG['SLEEP_MEDIUM'])

        # 6. Delete the empty track that was created
        # (Skip for now - user can delete manually or we add this later)

        logger.info("MIDI imported and moved to target track")
        return True

    def load_three_grooves(
        self,
        midi_paths: List[str],
        bar_positions: Optional[List[int]] = None
    ) -> bool:
        """
        Load 3 MIDI files into Logic Pro at specified bar positions.
        This is the main method for Animal integration.

        Args:
            midi_paths: List of 3 absolute paths to .mid files [A, B, C]
            bar_positions: Optional list of 3 bar numbers. Defaults to [1, 9, 17]

        Returns:
            True if all 3 loaded successfully

        Raises:
            ValidationError: If inputs are invalid
        """
        if len(midi_paths) != 3:
            raise ValidationError(f"Expected 3 MIDI paths, got {len(midi_paths)}")

        # Validate all paths first
        validated_paths = [validate_midi_path(p) for p in midi_paths]

        # Bar positions for slots A, B, C
        # Default: 1, 9, 17 (8-bar spacing for 8-bar grooves)
        positions = bar_positions or CONFIG['DEFAULT_BAR_POSITIONS']

        if len(positions) != 3:
            raise ValidationError(f"Expected 3 bar positions, got {len(positions)}")

        validated_positions = [validate_bar(b) for b in positions]

        logger.info("=" * 50)
        logger.info("Loading 3 grooves into Logic Pro")
        logger.info("=" * 50)

        success_count = 0
        for i, (path, bar) in enumerate(zip(validated_paths, validated_positions)):
            slot_name = ["A", "B", "C"][i]
            logger.info(f"--- Slot {slot_name}: Bar {bar} ---")

            try:
                if self.import_midi_at_bar(path, bar):
                    success_count += 1
                    logger.info(f"  Slot {slot_name}: SUCCESS")
                else:
                    logger.warning(f"  Slot {slot_name}: FAILED")
            except ValidationError as e:
                logger.error(f"  Slot {slot_name}: Validation error - {e}")

            # Brief pause between imports
            time.sleep(CONFIG['SLEEP_LONG'])

        logger.info("=" * 50)
        logger.info(f"Loaded {success_count}/3 grooves successfully")
        logger.info("=" * 50)

        return success_count == 3


# ============================================================================
# CLI MAIN FUNCTION
# ============================================================================
def main() -> None:
    """Main CLI entry point."""
    global json_output

    parser = argparse.ArgumentParser(
        description="Logic Pro Control Script - Control Logic Pro via accessibility APIs",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Commands:
  Transport Controls:
    play                  Start playback (Space)
    stop                  Stop playback (Space)
    go_to_start           Go to bar 1 (Return)
    play_from_start       Go to start and play

  Position & Tempo:
    get_tempo             Get current tempo
    set_tempo <bpm>       Set tempo (5-990 BPM)
    get_position          Get playhead position
    set_bar <bar>         Set playhead to bar number

  Regions:
    list_regions          List all regions
    get_region_positions  Get region positions with coordinates
    click_region <name>   Select a region by name
    deselect_all          Deselect all regions
    delete_selected       Delete selected regions

  MIDI Import (Animal Integration):
    import_midi <path>              Import via File menu
    import_at_bar <path> <bar>      Import at specific bar
    load_grooves <a> <b> <c>        Load 3 MIDIs at bars 1,9,17

Note: Logic Pro must NOT be in fullscreen mode for accessibility to work.
        """
    )

    parser.add_argument('--json', action='store_true',
                        help='Output results as JSON')
    parser.add_argument('--debug', action='store_true',
                        help='Enable debug logging')
    parser.add_argument('command', nargs='?', help='Command to execute')
    parser.add_argument('args', nargs='*', help='Command arguments')

    args = parser.parse_args()

    # Configure logging level
    if args.debug:
        logging.getLogger().setLevel(logging.DEBUG)

    # Initialize JSON output handler
    json_output = JSONOutputHandler(enabled=args.json)

    if not args.command:
        parser.print_help()
        return

    try:
        lc = LogicControl()
    except RuntimeError as e:
        logger.error(f"ERROR: {e}")
        if json_output.enabled:
            json_output.error(str(e))
        return

    cmd = args.command
    cmd_args = args.args

    try:
        if cmd == "get_tempo":
            tempo = lc.get_tempo()
            if tempo:
                if json_output.enabled:
                    json_output.success({"tempo": tempo})
                else:
                    print(f"Current tempo: {tempo} BPM")
            else:
                if json_output.enabled:
                    json_output.error("Could not read tempo")
                else:
                    print("Could not read tempo")

        elif cmd == "set_tempo":
            if len(cmd_args) < 1:
                print("Usage: set_tempo <bpm>")
                return
            target = float(cmd_args[0])
            success = lc.set_tempo(target)
            if json_output.enabled:
                if success:
                    json_output.success({"tempo": target})
                else:
                    json_output.error("Failed to set tempo")
            else:
                if success:
                    print("Tempo set successfully!")
                else:
                    print("Failed to set tempo")

        elif cmd == "list_regions":
            regions = lc.list_regions()
            if json_output.enabled:
                json_output.success({
                    "count": len(regions),
                    "regions": [{"name": r["name"], "position": r["position"],
                                 "size": r["size"]} for r in regions]
                })
            else:
                print(f"\nFound {len(regions)} regions:")
                for r in regions:
                    print(f"  - {r['name']}")
                    print(f"    Position: {r['position']}")
                    print(f"    Size: {r['size']}")

        elif cmd == "get_drop_target":
            bounds = lc.get_track_area_bounds()
            track = lc.get_first_track_layout_area()

            if json_output.enabled:
                json_output.success({
                    "track_content_area": {
                        "position": bounds['position'] if bounds else None,
                        "size": bounds['size'] if bounds else None
                    } if bounds else None,
                    "first_track_layout": {
                        "name": track['name'],
                        "position": track['position'],
                        "size": track['size']
                    } if track else None
                })
            else:
                if bounds:
                    print("\nTrack Content Area (MIDI drop target):")
                    print(f"  Position: {bounds['position']}")
                    print(f"  Size: {bounds['size']}")
                else:
                    print("Could not find track content area")

                if track:
                    print(f"\nFirst Track Layout Area:")
                    print(f"  Name: {track['name']}")
                    print(f"  Position: {track['position']}")
                    print(f"  Size: {track['size']}")

        elif cmd == "click_region":
            if len(cmd_args) < 1:
                print("Usage: click_region <region_name>")
                return
            name = cmd_args[0]
            success = lc.click_region(name)
            if json_output.enabled:
                if success:
                    json_output.success({"region": name})
                else:
                    json_output.error(f"Region '{name}' not found or could not be selected")

        elif cmd == "deselect_all":
            lc.deselect_all_regions()
            if json_output.enabled:
                json_output.success()

        elif cmd == "get_position":
            pos = lc.get_playhead_position()
            if json_output.enabled:
                json_output.success({"bar": pos['bar'], "beat": pos['beat']})
            else:
                print(f"Playhead position: Bar {pos['bar']}, Beat {pos['beat']}")

        elif cmd == "set_bar":
            if len(cmd_args) < 1:
                print("Usage: set_bar <bar_number>")
                return
            bar_num = int(cmd_args[0])
            success = lc.set_playhead_bar(bar_num)
            if json_output.enabled:
                if success:
                    json_output.success({"bar": bar_num})
                else:
                    json_output.error("Failed to set bar position")

        elif cmd == "play":
            lc.play()
            if json_output.enabled:
                json_output.success({"action": "play"})

        elif cmd == "stop":
            lc.stop()
            if json_output.enabled:
                json_output.success({"action": "stop"})

        elif cmd == "go_to_start":
            lc.go_to_start()
            if json_output.enabled:
                json_output.success({"action": "go_to_start"})

        elif cmd == "play_from_start":
            lc.play_from_start()
            if json_output.enabled:
                json_output.success({"action": "play_from_start"})

        elif cmd == "get_region_positions":
            positions = lc.get_region_positions()
            if json_output.enabled:
                json_output.success({"positions": positions})
            else:
                print(f"\nRegion Positions (track_x reference included):")
                for p in positions:
                    print(f"  - {p['name']}")
                    print(f"    x={p['x']}, y={p['y']}, width={p['width']}")
                    print(f"    offset_x={p['offset_x']} (from track_x={p['track_x']})")

        elif cmd == "delete_selected":
            lc.delete_selected_regions()
            if json_output.enabled:
                json_output.success({"action": "delete_selected"})

        elif cmd == "select_track":
            if len(cmd_args) < 1:
                print("Usage: select_track <track_number>")
                return
            track_num = int(cmd_args[0])
            success = lc.select_track(track_num)
            if json_output.enabled:
                if success:
                    json_output.success({"track": track_num})
                else:
                    json_output.error(f"Failed to select track {track_num}")

        elif cmd == "import_midi":
            if len(cmd_args) < 1:
                print("Usage: import_midi <midi_file_path>")
                return
            midi_path = cmd_args[0]
            success = lc.drop_midi_via_menu(midi_path)
            if json_output.enabled:
                if success:
                    json_output.success({"path": midi_path})
                else:
                    json_output.error("Failed to import MIDI")

        elif cmd == "import_at_bar":
            if len(cmd_args) < 2:
                print("Usage: import_at_bar <midi_file_path> <bar_number>")
                print("  Moves playhead to bar, then imports MIDI via menu")
                return
            midi_path = cmd_args[0]
            bar_num = int(cmd_args[1])
            success = lc.import_midi_at_bar(midi_path, bar_num)
            if json_output.enabled:
                if success:
                    json_output.success({"path": midi_path, "bar": bar_num})
                else:
                    json_output.error("Failed to import MIDI at bar")

        elif cmd == "load_grooves":
            if len(cmd_args) < 3:
                print("Usage: load_grooves <midi_a> <midi_b> <midi_c>")
                print("  Loads 3 MIDI files at bars 1, 9, 17")
                return
            midi_paths = cmd_args[:3]
            success = lc.load_three_grooves(midi_paths)
            if json_output.enabled:
                if success:
                    json_output.success({"paths": midi_paths, "bars": CONFIG['DEFAULT_BAR_POSITIONS']})
                else:
                    json_output.error("Failed to load all grooves")

        else:
            print(f"Unknown command: {cmd}")
            if json_output.enabled:
                json_output.error(f"Unknown command: {cmd}")

    except ValidationError as e:
        logger.error(f"Validation error: {e}")
        if json_output.enabled:
            json_output.error(str(e))
    except ValueError as e:
        logger.error(f"Invalid value: {e}")
        if json_output.enabled:
            json_output.error(str(e))


if __name__ == "__main__":
    main()
