#!/usr/bin/env python3
"""
Logic Pro Automation Script

Provides functions to automate Logic Pro via accessibility APIs and keyboard/mouse simulation.

Requirements:
    pip install pyobjc-framework-Quartz pyobjc-framework-ApplicationServices pyobjc-framework-Cocoa

Usage:
    from logic_automation import LogicProAutomator
    lp = LogicProAutomator()
    lp.open_logic_pro()
    lp.set_tempo(120)
"""

import subprocess
import time
from ApplicationServices import (
    AXUIElementCreateApplication,
    AXUIElementCopyAttributeValue,
    AXUIElementPerformAction,
    AXUIElementSetAttributeValue,
    kAXErrorSuccess,
    kAXPressAction,
)
from AppKit import NSWorkspace, NSRunningApplication
from Quartz import (
    CGEventCreateMouseEvent,
    CGEventCreateKeyboardEvent,
    CGEventPost,
    CGEventSourceCreate,
    kCGEventLeftMouseDown,
    kCGEventLeftMouseUp,
    kCGEventMouseMoved,
    kCGHIDEventTap,
    kCGEventSourceStateHIDSystemState,
    kCGEventKeyDown,
    kCGEventKeyUp,
)


class LogicProAutomator:
    """Automate Logic Pro via accessibility and event simulation."""

    BUNDLE_ID = "com.apple.logicpro"

    def __init__(self):
        self.pid = None
        self.app_element = None
        self.event_source = CGEventSourceCreate(kCGEventSourceStateHIDSystemState)
        self._connect()

    def _connect(self):
        """Connect to running Logic Pro instance."""
        workspace = NSWorkspace.sharedWorkspace()
        for app in workspace.runningApplications():
            if app.bundleIdentifier() == self.BUNDLE_ID:
                self.pid = app.processIdentifier()
                self.app_element = AXUIElementCreateApplication(self.pid)
                print(f"Connected to Logic Pro (PID: {self.pid})")
                return True
        print("Logic Pro not running")
        return False

    def _get_attr(self, element, attr):
        """Safely get accessibility attribute."""
        try:
            err, val = AXUIElementCopyAttributeValue(element, attr, None)
            if err == kAXErrorSuccess:
                return val
        except:
            pass
        return None

    def _find_element(self, root, role=None, title=None, identifier=None, depth=0, max_depth=10):
        """Find element by criteria."""
        if depth > max_depth:
            return None

        el_role = self._get_attr(root, "AXRole")
        el_title = self._get_attr(root, "AXTitle")
        el_id = self._get_attr(root, "AXIdentifier")

        matches = True
        if role and el_role != role:
            matches = False
        if title and (not el_title or title.lower() not in el_title.lower()):
            matches = False
        if identifier and (not el_id or identifier.lower() not in el_id.lower()):
            matches = False

        if matches and (role or title or identifier):
            return root

        children = self._get_attr(root, "AXChildren")
        if children:
            for child in children:
                result = self._find_element(child, role, title, identifier, depth + 1, max_depth)
                if result:
                    return result
        return None

    def _click(self, x, y):
        """Simulate mouse click at coordinates."""
        # Move to position
        move_event = CGEventCreateMouseEvent(
            self.event_source, kCGEventMouseMoved, (x, y), 0
        )
        CGEventPost(kCGHIDEventTap, move_event)
        time.sleep(0.05)

        # Click down
        down_event = CGEventCreateMouseEvent(
            self.event_source, kCGEventLeftMouseDown, (x, y), 0
        )
        CGEventPost(kCGHIDEventTap, down_event)
        time.sleep(0.05)

        # Click up
        up_event = CGEventCreateMouseEvent(
            self.event_source, kCGEventLeftMouseUp, (x, y), 0
        )
        CGEventPost(kCGHIDEventTap, up_event)
        time.sleep(0.1)

    def _type_text(self, text):
        """Type text using keyboard events via AppleScript."""
        # Using AppleScript is more reliable for typing
        script = f'''
        tell application "System Events"
            keystroke "{text}"
        end tell
        '''
        subprocess.run(["osascript", "-e", script], capture_output=True)

    def _press_key(self, key_code, modifiers=None):
        """Press a key with optional modifiers."""
        # Common key codes:
        # Return: 36, Tab: 48, Space: 49, Delete: 51, Escape: 53
        # Arrow keys: Left=123, Right=124, Down=125, Up=126

        # Key down
        down_event = CGEventCreateKeyboardEvent(self.event_source, key_code, True)
        CGEventPost(kCGHIDEventTap, down_event)
        time.sleep(0.05)

        # Key up
        up_event = CGEventCreateKeyboardEvent(self.event_source, key_code, False)
        CGEventPost(kCGHIDEventTap, up_event)
        time.sleep(0.1)

    def _run_applescript(self, script):
        """Run AppleScript and return output."""
        result = subprocess.run(
            ["osascript", "-e", script],
            capture_output=True,
            text=True
        )
        return result.stdout.strip(), result.stderr.strip()

    # ========== PUBLIC API ==========

    def open_logic_pro(self):
        """Launch Logic Pro if not running."""
        if self.pid:
            # Already running, just activate
            self._run_applescript('tell application "Logic Pro" to activate')
            return True

        # Launch Logic Pro
        workspace = NSWorkspace.sharedWorkspace()
        workspace.launchApplication_("Logic Pro")

        # Wait for it to start
        for _ in range(30):
            time.sleep(1)
            if self._connect():
                return True

        return False

    def activate(self):
        """Bring Logic Pro to foreground."""
        self._run_applescript('tell application "Logic Pro" to activate')
        time.sleep(0.3)

    def open_template_chooser(self):
        """Open the new project / template chooser."""
        self.activate()
        # Cmd+N for new project
        self._run_applescript('''
            tell application "System Events"
                tell process "Logic Pro"
                    keystroke "n" using command down
                end tell
            end tell
        ''')
        time.sleep(1)

    def select_template_file(self, template_path):
        """
        Select a specific template file.

        Args:
            template_path: Full path to .logicx template file
        """
        # Use "Open" instead of "New from Template"
        self._run_applescript(f'''
            tell application "Logic Pro"
                activate
                open POSIX file "{template_path}"
            end tell
        ''')
        time.sleep(2)

    def click_button(self, button_title):
        """Click a button by its title."""
        if not self.app_element:
            return False

        button = self._find_element(self.app_element, role="AXButton", title=button_title)
        if button:
            AXUIElementPerformAction(button, kAXPressAction)
            time.sleep(0.3)
            return True

        # Fallback: try via System Events
        self._run_applescript(f'''
            tell application "System Events"
                tell process "Logic Pro"
                    click button "{button_title}" of window 1
                end tell
            end tell
        ''')
        return True

    def set_tempo(self, bpm):
        """
        Set the project tempo.

        This uses keyboard shortcuts since tempo field may not be directly accessible.
        """
        self.activate()

        # Option 1: Try clicking the tempo display and typing
        # The tempo display is usually in the LCD/transport area

        # Option 2: Use keyboard shortcut to open tempo editor
        # Shift+Cmd+T opens tempo operations in some versions

        # Option 3: Double-click tempo display, type value, press Enter
        # This requires knowing the exact position

        # For now, use AppleScript to type directly after selecting tempo field
        script = f'''
            tell application "System Events"
                tell process "Logic Pro"
                    -- Try to find and click tempo field
                    -- This is version-specific and may need adjustment
                    keystroke "t" using {{option down, command down}}
                    delay 0.5
                    keystroke "{bpm}"
                    key code 36  -- Return
                end tell
            end tell
        '''
        self._run_applescript(script)
        print(f"Attempted to set tempo to {bpm} BPM")

    def get_window_info(self):
        """Get information about Logic Pro's main window."""
        if not self.app_element:
            return None

        windows = self._get_attr(self.app_element, "AXWindows")
        if windows and len(windows) > 0:
            main_window = windows[0]
            return {
                "title": self._get_attr(main_window, "AXTitle"),
                "position": self._get_attr(main_window, "AXPosition"),
                "size": self._get_attr(main_window, "AXSize"),
            }
        return None

    def get_track_area_bounds(self):
        """
        Attempt to find the track/arrange area bounds for MIDI dropping.

        Returns dict with x, y, width, height or None if not found.
        """
        if not self.app_element:
            return None

        # Try to find scroll areas or groups that might be the arrange area
        def search(element, depth=0):
            if depth > 8:
                return None

            role = self._get_attr(element, "AXRole")
            identifier = self._get_attr(element, "AXIdentifier")

            # Look for arrange-related identifiers
            if identifier:
                id_lower = identifier.lower()
                if any(kw in id_lower for kw in ["arrange", "track", "timeline", "region"]):
                    pos = self._get_attr(element, "AXPosition")
                    size = self._get_attr(element, "AXSize")
                    if pos and size:
                        return {
                            "x": pos.x,
                            "y": pos.y,
                            "width": size.width,
                            "height": size.height,
                            "identifier": identifier
                        }

            children = self._get_attr(element, "AXChildren")
            if children:
                for child in children:
                    result = search(child, depth + 1)
                    if result:
                        return result
            return None

        return search(self.app_element)

    def select_first_track(self):
        """Select the first track in the track list."""
        self.activate()

        # Use keyboard: Up arrow to go to first track, or Cmd+A to select all
        # Then Down to deselect all except first
        script = '''
            tell application "System Events"
                tell process "Logic Pro"
                    -- Click in track area first
                    key code 126 using command down  -- Cmd+Up to go to first track
                    delay 0.2
                end tell
            end tell
        '''
        self._run_applescript(script)

    def import_midi_file(self, midi_path):
        """
        Import a MIDI file into the current project.

        This uses File > Import > MIDI File menu.
        """
        self.activate()

        script = f'''
            tell application "System Events"
                tell process "Logic Pro"
                    -- Open Import menu
                    click menu item "MIDI File..." of menu "Import" of menu item "Import" of menu "File" of menu bar 1
                    delay 1
                end tell
            end tell

            -- Type the file path in the dialog
            tell application "System Events"
                keystroke "g" using {{command down, shift down}}  -- Go to folder
                delay 0.5
                keystroke "{midi_path}"
                delay 0.3
                key code 36  -- Return
                delay 0.5
                key code 36  -- Return again to select file
            end tell
        '''
        self._run_applescript(script)

    def play(self):
        """Start playback."""
        self._run_applescript('''
            tell application "System Events"
                tell process "Logic Pro"
                    key code 49  -- Space bar
                end tell
            end tell
        ''')

    def stop(self):
        """Stop playback."""
        self._run_applescript('''
            tell application "System Events"
                tell process "Logic Pro"
                    key code 49  -- Space bar (toggles play/stop)
                end tell
            end tell
        ''')


def main():
    """Test the automator."""
    print("Logic Pro Automator Test")
    print("=" * 40)

    lp = LogicProAutomator()

    if not lp.pid:
        print("\nLogic Pro is not running. Launching...")
        lp.open_logic_pro()

    # Get window info
    info = lp.get_window_info()
    if info:
        print(f"\nMain Window: {info['title']}")
        if info['position']:
            print(f"  Position: ({info['position'].x}, {info['position'].y})")
        if info['size']:
            print(f"  Size: {info['size'].width} x {info['size'].height}")

    # Try to find track area
    track_area = lp.get_track_area_bounds()
    if track_area:
        print(f"\nTrack Area Found:")
        print(f"  Identifier: {track_area.get('identifier')}")
        print(f"  Position: ({track_area['x']}, {track_area['y']})")
        print(f"  Size: {track_area['width']} x {track_area['height']}")
    else:
        print("\nTrack area not found via accessibility")

    print("\nDone!")


if __name__ == "__main__":
    main()
