#!/usr/bin/env python3
"""
Deep exploration of Logic Pro's track area accessibility elements.
"""

from ApplicationServices import (
    AXUIElementCreateApplication,
    AXUIElementCopyAttributeValue,
    AXUIElementCopyAttributeNames,
    AXUIElementCopyActionNames,
    kAXErrorSuccess,
)
from AppKit import NSWorkspace
import json


def get_logic_pro_pid():
    """Find Logic Pro's process ID."""
    workspace = NSWorkspace.sharedWorkspace()
    for app in workspace.runningApplications():
        bundle_id = app.bundleIdentifier()
        if bundle_id and "logic" in bundle_id.lower():
            return app.processIdentifier()
    return None


def get_attr(element, attr_name):
    """Safely get an attribute value."""
    try:
        err, value = AXUIElementCopyAttributeValue(element, attr_name, None)
        if err == kAXErrorSuccess:
            return value
    except:
        pass
    return None


def get_all_attrs(element):
    """Get all attribute names."""
    try:
        err, attrs = AXUIElementCopyAttributeNames(element, None)
        if err == kAXErrorSuccess:
            return list(attrs) if attrs else []
    except:
        pass
    return []


def get_actions(element):
    """Get all actions."""
    try:
        err, actions = AXUIElementCopyActionNames(element, None)
        if err == kAXErrorSuccess:
            return list(actions) if actions else []
    except:
        pass
    return []


def explore_element(element, path="", depth=0, max_depth=10):
    """Recursively explore an element and print interesting findings."""
    if depth > max_depth:
        return

    indent = "  " * depth
    role = get_attr(element, "AXRole")
    title = get_attr(element, "AXTitle")
    desc = get_attr(element, "AXDescription")
    identifier = get_attr(element, "AXIdentifier")
    value = get_attr(element, "AXValue")
    position = get_attr(element, "AXPosition")
    size = get_attr(element, "AXSize")
    actions = get_actions(element)

    # Build element info
    info_parts = []
    if role:
        info_parts.append(f"role={role}")
    if title:
        info_parts.append(f'title="{title}"')
    if desc:
        info_parts.append(f'desc="{desc}"')
    if identifier:
        info_parts.append(f'id="{identifier}"')
    if value is not None:
        val_str = str(value)[:50]
        info_parts.append(f'value="{val_str}"')

    info = ", ".join(info_parts)

    # Only print interesting elements
    interesting_roles = [
        "AXGroup", "AXSplitGroup", "AXScrollArea", "AXTable",
        "AXOutline", "AXRow", "AXCell", "AXTextField", "AXSlider",
        "AXButton", "AXStaticText", "AXImage"
    ]

    if role in interesting_roles or title or desc or identifier:
        print(f"{indent}{info}")
        if position:
            print(f"{indent}  pos: {position}")
        if size:
            print(f"{indent}  size: {size}")
        if actions:
            print(f"{indent}  actions: {actions}")

    # Recurse into children
    children = get_attr(element, "AXChildren")
    if children:
        for i, child in enumerate(children):
            explore_element(child, f"{path}/{i}", depth + 1, max_depth)


def find_tracks_group(element, depth=0, max_depth=6):
    """Find the 'Tracks' group."""
    if depth > max_depth:
        return None

    desc = get_attr(element, "AXDescription")
    role = get_attr(element, "AXRole")

    if desc == "Tracks" and role == "AXGroup":
        return element

    children = get_attr(element, "AXChildren")
    if children:
        for child in children:
            result = find_tracks_group(child, depth + 1, max_depth)
            if result:
                return result

    return None


def find_all_by_role(element, target_role, results=None, depth=0, max_depth=15):
    """Find all elements with a specific role."""
    if results is None:
        results = []
    if depth > max_depth:
        return results

    role = get_attr(element, "AXRole")
    if role == target_role:
        results.append(element)

    children = get_attr(element, "AXChildren")
    if children:
        for child in children:
            find_all_by_role(child, target_role, results, depth + 1, max_depth)

    return results


def main():
    print("=" * 70)
    print("Deep Track Area Exploration")
    print("=" * 70)

    pid = get_logic_pro_pid()
    if not pid:
        print("Logic Pro not running!")
        return

    print(f"Logic Pro PID: {pid}\n")

    app = AXUIElementCreateApplication(pid)

    # Find the Tracks group
    print("Searching for 'Tracks' group...")
    tracks_group = find_tracks_group(app)

    if tracks_group:
        print("Found 'Tracks' group! Exploring deeply...\n")
        print("=" * 70)
        explore_element(tracks_group, depth=0, max_depth=8)
    else:
        print("Could not find 'Tracks' group")

    # Also look for specific element types across the whole app
    print("\n" + "=" * 70)
    print("SCANNING FOR SPECIFIC ELEMENT TYPES")
    print("=" * 70)

    # Look for AXTable or AXOutline (track list)
    print("\n--- AXTable elements ---")
    tables = find_all_by_role(app, "AXTable")
    for t in tables:
        title = get_attr(t, "AXTitle")
        desc = get_attr(t, "AXDescription")
        pos = get_attr(t, "AXPosition")
        print(f"  Table: title={title}, desc={desc}, pos={pos}")

    print("\n--- AXOutline elements ---")
    outlines = find_all_by_role(app, "AXOutline")
    for o in outlines:
        title = get_attr(o, "AXTitle")
        desc = get_attr(o, "AXDescription")
        pos = get_attr(o, "AXPosition")
        print(f"  Outline: title={title}, desc={desc}, pos={pos}")

    print("\n--- AXScrollArea elements ---")
    scrolls = find_all_by_role(app, "AXScrollArea")
    for s in scrolls:
        title = get_attr(s, "AXTitle")
        desc = get_attr(s, "AXDescription")
        pos = get_attr(s, "AXPosition")
        size = get_attr(s, "AXSize")
        print(f"  ScrollArea: title={title}, desc={desc}")
        print(f"    pos={pos}, size={size}")

    # Look for text fields that might be tempo-related or track names
    print("\n--- All AXTextField elements ---")
    fields = find_all_by_role(app, "AXTextField")
    for f in fields:
        title = get_attr(f, "AXTitle")
        desc = get_attr(f, "AXDescription")
        value = get_attr(f, "AXValue")
        pos = get_attr(f, "AXPosition")
        actions = get_actions(f)
        print(f"  TextField: title={title}, desc={desc}, value={value}")
        print(f"    pos={pos}, actions={actions}")

    # Look for sliders (tempo, volume, etc.)
    print("\n--- All AXSlider elements ---")
    sliders = find_all_by_role(app, "AXSlider")
    for s in sliders:
        title = get_attr(s, "AXTitle")
        desc = get_attr(s, "AXDescription")
        value = get_attr(s, "AXValue")
        pos = get_attr(s, "AXPosition")
        actions = get_actions(s)
        print(f"  Slider: title={title}, desc={desc}, value={value}")
        print(f"    pos={pos}, actions={actions}")


if __name__ == "__main__":
    main()
