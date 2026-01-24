-- Logic Pro AppleScript Automation Tests
-- Run individual sections in Script Editor to test

-- ============================================
-- TEST 1: Check if Logic Pro is running
-- ============================================
tell application "System Events"
	set isRunning to (name of processes) contains "Logic Pro"
	if isRunning then
		display dialog "Logic Pro is running"
	else
		display dialog "Logic Pro is NOT running"
	end if
end tell


-- ============================================
-- TEST 2: Get all UI elements of main window
-- ============================================
(*
tell application "System Events"
	tell process "Logic Pro"
		set frontWindow to window 1
		set windowName to name of frontWindow

		-- Get all UI element types
		set allElements to every UI element of frontWindow
		set elementList to {}

		repeat with elem in allElements
			set elemRole to role of elem
			set elemName to name of elem
			set end of elementList to (elemRole & ": " & elemName)
		end repeat

		return elementList
	end tell
end tell
*)


-- ============================================
-- TEST 3: List all buttons in Logic Pro
-- ============================================
(*
tell application "System Events"
	tell process "Logic Pro"
		set allButtons to every button of window 1
		set buttonNames to {}

		repeat with btn in allButtons
			try
				set btnName to name of btn
				if btnName is not missing value then
					set end of buttonNames to btnName
				end if
			end try
		end repeat

		return buttonNames
	end tell
end tell
*)


-- ============================================
-- TEST 4: List all text fields in Logic Pro
-- ============================================
(*
tell application "System Events"
	tell process "Logic Pro"
		set allFields to every text field of window 1
		set fieldInfo to {}

		repeat with fld in allFields
			try
				set fldValue to value of fld
				set fldName to description of fld
				set end of fieldInfo to (fldName & ": " & fldValue)
			end try
		end repeat

		return fieldInfo
	end tell
end tell
*)


-- ============================================
-- TEST 5: Open a template/project file
-- ============================================
(*
tell application "Logic Pro"
	activate
	open POSIX file "/Users/chrissyd/Music/Logic/demo-test.logicx"
end tell
*)


-- ============================================
-- TEST 6: Click "Choose" button in dialog
-- ============================================
(*
tell application "System Events"
	tell process "Logic Pro"
		-- Wait for dialog
		delay 1

		-- Try to find and click Choose button
		try
			click button "Choose" of window 1
		on error errMsg
			display dialog "Error: " & errMsg
		end try
	end tell
end tell
*)


-- ============================================
-- TEST 7: Set tempo via keyboard navigation
-- ============================================
(*
tell application "Logic Pro"
	activate
end tell

delay 0.5

tell application "System Events"
	tell process "Logic Pro"
		-- Try Option+Cmd+T (tempo operations in some versions)
		keystroke "t" using {option down, command down}
		delay 0.5

		-- Type tempo value
		keystroke "120"

		-- Press Return
		key code 36
	end tell
end tell
*)


-- ============================================
-- TEST 8: Navigate to first track
-- ============================================
(*
tell application "Logic Pro"
	activate
end tell

delay 0.3

tell application "System Events"
	tell process "Logic Pro"
		-- Cmd+Up to go to first track
		key code 126 using command down
		delay 0.2
	end tell
end tell
*)


-- ============================================
-- TEST 9: Import MIDI file via menu
-- ============================================
(*
tell application "System Events"
	tell process "Logic Pro"
		-- Navigate: File > Import > MIDI File...
		click menu item "MIDI File..." of menu "Import" of menu item "Import" of menu "File" of menu bar 1
	end tell
end tell
*)


-- ============================================
-- TEST 10: Get window bounds/position
-- ============================================
(*
tell application "System Events"
	tell process "Logic Pro"
		set frontWindow to window 1
		set windowPos to position of frontWindow
		set windowSize to size of frontWindow

		set posX to item 1 of windowPos
		set posY to item 2 of windowPos
		set sizeW to item 1 of windowSize
		set sizeH to item 2 of windowSize

		return "Position: " & posX & "," & posY & " Size: " & sizeW & "x" & sizeH
	end tell
end tell
*)


-- ============================================
-- TEST 11: Deep UI hierarchy exploration
-- ============================================
(*
tell application "System Events"
	tell process "Logic Pro"
		set mainWindow to window 1

		-- Get groups (often contain toolbar, track area, etc.)
		set allGroups to every group of mainWindow
		set groupInfo to {}

		repeat with grp in allGroups
			try
				set grpRole to role of grp
				set grpDesc to description of grp
				set grpPos to position of grp
				set grpSize to size of grp

				set end of groupInfo to {role:grpRole, desc:grpDesc, pos:grpPos, size:grpSize}
			end try
		end repeat

		return groupInfo
	end tell
end tell
*)


-- ============================================
-- USAGE NOTES
-- ============================================
(*
To run these tests:
1. Open Script Editor
2. Paste this file content
3. Uncomment the test section you want to run (remove the (* and *) around it)
4. Click the Run button

IMPORTANT:
- Grant Script Editor accessibility permissions first
- System Settings > Privacy & Security > Accessibility > Script Editor
*)
