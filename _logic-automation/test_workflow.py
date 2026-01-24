#!/usr/bin/env python3
"""
Test Logic Pro automation workflow:
1. Open Logic Pro
2. Open demo.logicx template
3. Set tempo
4. Find track area for MIDI drops

Run this script to test the full workflow.
"""

import sys
import time
from logic_automation import LogicProAutomator


def test_open_template():
    """Test opening a template file."""
    print("\n=== TEST: Open Template ===")

    lp = LogicProAutomator()

    template_path = "/Users/chrissyd/Music/Logic/demo-test.logicx"
    print(f"Opening template: {template_path}")

    lp.select_template_file(template_path)
    time.sleep(3)

    info = lp.get_window_info()
    if info:
        print(f"Window opened: {info['title']}")
        return True
    else:
        print("Failed to detect window")
        return False


def test_set_tempo():
    """Test setting tempo."""
    print("\n=== TEST: Set Tempo ===")

    lp = LogicProAutomator()

    if not lp.pid:
        print("Logic Pro not running!")
        return False

    print("Setting tempo to 120 BPM...")
    lp.set_tempo(120)
    print("Tempo command sent (verify visually)")
    return True


def test_explore_accessibility():
    """Explore what's accessible."""
    print("\n=== TEST: Explore Accessibility ===")

    lp = LogicProAutomator()

    if not lp.pid:
        print("Logic Pro not running!")
        return False

    # Get window info
    info = lp.get_window_info()
    if info:
        print(f"\nMain Window: {info['title']}")
        pos = info.get('position')
        size = info.get('size')
        if pos:
            print(f"  Position: ({pos.x}, {pos.y})")
        if size:
            print(f"  Size: {size.width} x {size.height}")

    # Try to find track area
    track_area = lp.get_track_area_bounds()
    if track_area:
        print(f"\nTrack Area Found:")
        print(f"  Identifier: {track_area.get('identifier')}")
        print(f"  Bounds: ({track_area['x']}, {track_area['y']}) - "
              f"{track_area['width']}x{track_area['height']}")
    else:
        print("\nTrack area not found via accessibility")
        print("You may need to use fixed coordinates based on window position")

    return True


def test_click_choose_button():
    """Test clicking a Choose button in a dialog."""
    print("\n=== TEST: Click Choose Button ===")

    lp = LogicProAutomator()

    if not lp.pid:
        print("Logic Pro not running!")
        return False

    print("Attempting to click 'Choose' button...")
    result = lp.click_button("Choose")
    print(f"Click result: {result}")
    return result


def test_select_track():
    """Test selecting the first track."""
    print("\n=== TEST: Select First Track ===")

    lp = LogicProAutomator()

    if not lp.pid:
        print("Logic Pro not running!")
        return False

    print("Selecting first track...")
    lp.select_first_track()
    print("Track selection command sent")
    return True


def main():
    """Run all tests."""
    print("=" * 60)
    print("Logic Pro Automation Workflow Tests")
    print("=" * 60)

    if len(sys.argv) > 1:
        test_name = sys.argv[1]
        tests = {
            "template": test_open_template,
            "tempo": test_set_tempo,
            "explore": test_explore_accessibility,
            "choose": test_click_choose_button,
            "track": test_select_track,
        }

        if test_name in tests:
            tests[test_name]()
        else:
            print(f"Unknown test: {test_name}")
            print(f"Available tests: {', '.join(tests.keys())}")
    else:
        print("\nUsage: python test_workflow.py <test_name>")
        print("\nAvailable tests:")
        print("  template  - Open demo-test.logicx template")
        print("  tempo     - Set tempo to 120 BPM")
        print("  explore   - Explore accessibility tree")
        print("  choose    - Click 'Choose' button")
        print("  track     - Select first track")
        print("\nOr run without args to see this help.")

        # Quick connectivity test
        print("\n--- Quick Check ---")
        lp = LogicProAutomator()
        if lp.pid:
            print(f"Logic Pro is running (PID: {lp.pid})")
        else:
            print("Logic Pro is NOT running")


if __name__ == "__main__":
    main()
