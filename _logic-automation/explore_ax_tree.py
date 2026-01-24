#!/usr/bin/env python3
"""
Logic Pro Accessibility Tree Explorer

This script traverses the accessibility tree of Logic Pro to map out
all UI elements we can interact with programmatically.

Requirements:
    pip install pyobjc-framework-Quartz pyobjc-framework-ApplicationServices pyobjc-framework-Cocoa

Usage:
    1. Open Logic Pro
    2. Run: python explore_ax_tree.py
    3. Output shows the full accessibility hierarchy
"""

import sys
from ApplicationServices import (
    AXUIElementCreateApplication,
    AXUIElementCopyAttributeValue,
    AXUIElementCopyAttributeNames,
    AXUIElementCopyActionNames,
    AXUIElementPerformAction,
    AXUIElementSetAttributeValue,
    kAXErrorSuccess,
)
from AppKit import NSWorkspace
from Quartz import CGWindowListCopyWindowInfo, kCGWindowListOptionOnScreenOnly, kCGNullWindowID
import json


def get_logic_pro_pid():
    """Find Logic Pro's process ID."""
    workspace = NSWorkspace.sharedWorkspace()
    running_apps = workspace.runningApplications()

    for app in running_apps:
        bundle_id = app.bundleIdentifier()
        if bundle_id and "logic" in bundle_id.lower():
            print(f"Found: {app.localizedName()} (bundle: {bundle_id}, pid: {app.processIdentifier()})")
            return app.processIdentifier()

    return None


def get_attribute_safe(element, attr_name):
    """Safely get an attribute value, returning None on error."""
    try:
        err, value = AXUIElementCopyAttributeValue(element, attr_name, None)
        if err == kAXErrorSuccess:
            return value
    except Exception as e:
        pass
    return None


def get_all_attributes(element):
    """Get all attribute names for an element."""
    try:
        err, attrs = AXUIElementCopyAttributeNames(element, None)
        if err == kAXErrorSuccess:
            return list(attrs) if attrs else []
    except:
        pass
    return []


def get_all_actions(element):
    """Get all available actions for an element."""
    try:
        err, actions = AXUIElementCopyActionNames(element, None)
        if err == kAXErrorSuccess:
            return list(actions) if actions else []
    except:
        pass
    return []


def element_to_dict(element, depth=0, max_depth=6, interesting_only=False):
    """Convert an accessibility element to a dictionary representation."""
    if depth > max_depth:
        return {"_truncated": True, "_reason": "max depth reached"}

    role = get_attribute_safe(element, "AXRole")
    title = get_attribute_safe(element, "AXTitle")
    value = get_attribute_safe(element, "AXValue")
    identifier = get_attribute_safe(element, "AXIdentifier")
    description = get_attribute_safe(element, "AXDescription")
    role_description = get_attribute_safe(element, "AXRoleDescription")
    position = get_attribute_safe(element, "AXPosition")
    size = get_attribute_safe(element, "AXSize")
    enabled = get_attribute_safe(element, "AXEnabled")
    focused = get_attribute_safe(element, "AXFocused")

    # Skip uninteresting elements if flag set
    if interesting_only:
        interesting_roles = [
            "AXButton", "AXTextField", "AXTextArea", "AXSlider",
            "AXPopUpButton", "AXMenuItem", "AXMenu", "AXTable",
            "AXOutline", "AXRow", "AXCell", "AXCheckBox",
            "AXRadioButton", "AXStaticText", "AXGroup", "AXWindow",
            "AXScrollArea", "AXList", "AXToolbar"
        ]
        if role not in interesting_roles and not title and not identifier:
            # Still need to check children
            pass

    result = {
        "role": role,
        "title": title,
        "value": str(value)[:100] if value else None,  # Truncate long values
        "identifier": identifier,
        "description": description,
        "roleDescription": role_description,
        "enabled": enabled,
        "focused": focused,
        "actions": get_all_actions(element),
    }

    # Add position/size for interactive elements
    if role in ["AXButton", "AXTextField", "AXSlider", "AXPopUpButton"]:
        if position:
            result["position"] = str(position)
        if size:
            result["size"] = str(size)

    # Remove None values for cleaner output
    result = {k: v for k, v in result.items() if v is not None}

    # Get children
    children = get_attribute_safe(element, "AXChildren")
    if children and len(children) > 0:
        result["children"] = []
        for child in children:
            child_dict = element_to_dict(child, depth + 1, max_depth, interesting_only)
            if child_dict:
                result["children"].append(child_dict)

        # Remove empty children list
        if not result["children"]:
            del result["children"]

    return result


def find_elements_by_role(element, target_role, results=None, depth=0, max_depth=10):
    """Find all elements with a specific role."""
    if results is None:
        results = []

    if depth > max_depth:
        return results

    role = get_attribute_safe(element, "AXRole")
    if role == target_role:
        title = get_attribute_safe(element, "AXTitle")
        identifier = get_attribute_safe(element, "AXIdentifier")
        position = get_attribute_safe(element, "AXPosition")
        size = get_attribute_safe(element, "AXSize")

        results.append({
            "element": element,
            "title": title,
            "identifier": identifier,
            "position": str(position) if position else None,
            "size": str(size) if size else None,
        })

    children = get_attribute_safe(element, "AXChildren")
    if children:
        for child in children:
            find_elements_by_role(child, target_role, results, depth + 1, max_depth)

    return results


def find_element_by_title(element, target_title, depth=0, max_depth=10):
    """Find an element by its title (case-insensitive partial match)."""
    if depth > max_depth:
        return None

    title = get_attribute_safe(element, "AXTitle")
    if title and target_title.lower() in title.lower():
        return element

    children = get_attribute_safe(element, "AXChildren")
    if children:
        for child in children:
            result = find_element_by_title(child, target_title, depth + 1, max_depth)
            if result:
                return result

    return None


def find_tempo_field(element, depth=0, max_depth=10):
    """Specifically search for tempo-related fields."""
    if depth > max_depth:
        return None

    role = get_attribute_safe(element, "AXRole")
    title = get_attribute_safe(element, "AXTitle")
    identifier = get_attribute_safe(element, "AXIdentifier")
    description = get_attribute_safe(element, "AXDescription")

    # Check for tempo keywords
    tempo_keywords = ["tempo", "bpm", "beats per minute"]
    searchable = f"{title or ''} {identifier or ''} {description or ''}".lower()

    for keyword in tempo_keywords:
        if keyword in searchable:
            position = get_attribute_safe(element, "AXPosition")
            size = get_attribute_safe(element, "AXSize")
            value = get_attribute_safe(element, "AXValue")
            print(f"\n*** TEMPO FIELD FOUND ***")
            print(f"  Role: {role}")
            print(f"  Title: {title}")
            print(f"  Identifier: {identifier}")
            print(f"  Description: {description}")
            print(f"  Value: {value}")
            print(f"  Position: {position}")
            print(f"  Size: {size}")
            print(f"  Actions: {get_all_actions(element)}")
            return element

    children = get_attribute_safe(element, "AXChildren")
    if children:
        for child in children:
            result = find_tempo_field(child, depth + 1, max_depth)
            if result:
                return result

    return None


def print_windows_summary(app_element):
    """Print summary of all windows."""
    windows = get_attribute_safe(app_element, "AXWindows")
    if windows:
        print(f"\n=== WINDOWS ({len(windows)}) ===")
        for i, window in enumerate(windows):
            title = get_attribute_safe(window, "AXTitle")
            position = get_attribute_safe(window, "AXPosition")
            size = get_attribute_safe(window, "AXSize")
            print(f"\nWindow {i}: {title}")
            if position:
                try:
                    print(f"  Position: {position}")
                except:
                    print(f"  Position: (unable to parse)")
            if size:
                try:
                    print(f"  Size: {size}")
                except:
                    print(f"  Size: (unable to parse)")


def print_buttons_summary(app_element):
    """Print all buttons found in the app."""
    buttons = find_elements_by_role(app_element, "AXButton")
    print(f"\n=== BUTTONS ({len(buttons)}) ===")
    for btn in buttons[:50]:  # Limit to first 50
        title = btn.get("title", "")
        pos = btn.get("position", "?")
        if title:  # Only show buttons with titles
            print(f"  '{title}' at {pos}")


def print_text_fields_summary(app_element):
    """Print all text fields found in the app."""
    fields = find_elements_by_role(app_element, "AXTextField")
    print(f"\n=== TEXT FIELDS ({len(fields)}) ===")
    for field in fields[:30]:
        title = field.get("title", "")
        identifier = field.get("identifier", "")
        pos = field.get("position", "?")
        print(f"  '{title or identifier or 'unnamed'}' at {pos}")


def main():
    print("=" * 60)
    print("Logic Pro Accessibility Tree Explorer")
    print("=" * 60)

    # Find Logic Pro
    pid = get_logic_pro_pid()
    if not pid:
        print("\nERROR: Logic Pro is not running!")
        print("Please open Logic Pro and try again.")
        sys.exit(1)

    print(f"\nConnecting to Logic Pro (PID: {pid})...")

    # Create accessibility element for the app
    app_element = AXUIElementCreateApplication(pid)

    # Get app role to verify connection
    app_role = get_attribute_safe(app_element, "AXRole")
    if not app_role:
        print("\nERROR: Cannot access Logic Pro's accessibility tree!")
        print("Make sure Terminal/Python has accessibility permissions:")
        print("  System Settings > Privacy & Security > Accessibility")
        sys.exit(1)

    print(f"Connected! App role: {app_role}")

    # Print summaries
    print_windows_summary(app_element)
    print_buttons_summary(app_element)
    print_text_fields_summary(app_element)

    # Search for tempo field
    print("\n=== SEARCHING FOR TEMPO FIELD ===")
    tempo = find_tempo_field(app_element)
    if not tempo:
        print("Tempo field not found in accessible elements")

    # Export full tree to JSON (limited depth)
    print("\n=== EXPORTING FULL TREE TO JSON ===")
    tree = element_to_dict(app_element, max_depth=4)

    output_file = "/Users/chrissyd/state-machine/_logic-automation/ax_tree.json"
    with open(output_file, "w") as f:
        json.dump(tree, f, indent=2, default=str)
    print(f"Full tree exported to: {output_file}")

    print("\n" + "=" * 60)
    print("Exploration complete!")
    print("=" * 60)


if __name__ == "__main__":
    main()
