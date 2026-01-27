/**
 * Electron Main Process
 *
 * This is the main entry point for the Electron app.
 * It handles:
 * - Creating the browser window
 * - App lifecycle events
 * - IPC communication with renderer for Python subprocess
 */

import { app, BrowserWindow, ipcMain } from 'electron'
import { spawn, ChildProcess } from 'child_process'
import path from 'path'

// Track active Python processes
let midiProcess: ChildProcess | null = null
let sttProcess: ChildProcess | null = null

// Development vs production paths
const isDev = process.env.NODE_ENV === 'development'

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.mjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false, // Required for preload to access Node APIs
    },
  })

  // Load the app
  if (isDev && process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
    mainWindow.webContents.openDevTools()
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'))
  }
}

// App lifecycle
app.whenReady().then(() => {
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  // Clean up Python processes
  if (midiProcess) {
    midiProcess.kill()
    midiProcess = null
  }
  if (sttProcess) {
    sttProcess.kill()
    sttProcess = null
  }

  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// ============================================================================
// IPC HANDLERS FOR VIRTUAL MIDI
// ============================================================================

/**
 * Spawn the Python MIDI controller
 */
ipcMain.handle('midi:spawn', async (event, args: {
  pythonPath: string
  controllerPath: string
  midiPaths: [string, string, string]
  bpm?: number
  loop?: boolean
  port?: string
  remap?: string  // Note remap preset: 'iof_to_ez', 'ez_to_iof', etc.
}) => {
  // Kill existing process if any
  if (midiProcess) {
    midiProcess.kill()
    midiProcess = null
  }

  const cmdArgs = [
    args.controllerPath,
    'start',
    '--midi-a', args.midiPaths[0],
    '--midi-b', args.midiPaths[1],
    '--midi-c', args.midiPaths[2],
  ]

  if (args.bpm) {
    cmdArgs.push('--bpm', String(args.bpm))
  }

  if (args.loop) {
    cmdArgs.push('--loop')
  }

  if (args.port) {
    cmdArgs.push('--port', args.port)
  }

  if (args.remap) {
    cmdArgs.push('--remap', args.remap)
  }

  try {
    midiProcess = spawn(args.pythonPath, cmdArgs, {
      stdio: ['pipe', 'pipe', 'pipe'],
    })

    // Forward stdout to renderer for bar/beat tracking
    midiProcess.stdout?.on('data', (data: Buffer) => {
      const output = data.toString()

      // Parse "Bar X, Beat Y" pattern
      const match = output.match(/Bar\s+(\d+),\s*Beat\s+(\d+)/i)
      if (match) {
        const bar = parseInt(match[1], 10)
        const beat = parseInt(match[2], 10)
        event.sender.send('midi:bar-change', { bar, beat })
      }

      // Detect "Completed 24 bars" message
      if (output.includes('Completed 24 bars') || output.includes('Completed')) {
        event.sender.send('midi:playback-complete', {})
      }
    })

    midiProcess.stderr?.on('data', (data: Buffer) => {
      const msg = data.toString().trim()
      if (msg) console.error('[MIDI]', msg)
      event.sender.send('midi:error', { error: data.toString() })
    })

    midiProcess.on('close', (code) => {
      event.sender.send('midi:closed', { code })
      midiProcess = null
    })

    midiProcess.on('error', (err) => {
      console.error('[MIDI] Process error:', err.message)
      event.sender.send('midi:error', { error: err.message })
      midiProcess = null
    })

    return { success: true }
  } catch (err) {
    const error = err instanceof Error ? err.message : 'Unknown error'
    console.error('[MIDI] Failed to spawn:', error)
    return { success: false, error }
  }
})

/**
 * Stop the Python MIDI controller
 */
ipcMain.handle('midi:stop', async () => {
  if (!midiProcess) {
    return { success: true }
  }

  try {
    // Send 'stop' command via stdin
    midiProcess.stdin?.write('stop\n')

    // Give it a moment to clean up
    await new Promise(resolve => setTimeout(resolve, 300))

    // Force kill if still running
    if (midiProcess && !midiProcess.killed) {
      midiProcess.kill('SIGTERM')
    }

    midiProcess = null
    return { success: true }
  } catch (err) {
    const error = err instanceof Error ? err.message : 'Unknown error'
    console.error('[MIDI] Failed to stop:', error)

    // Force kill
    if (midiProcess) {
      midiProcess.kill('SIGKILL')
      midiProcess = null
    }

    return { success: false, error }
  }
})

/**
 * Send a command to the running MIDI process (e.g., BPM change)
 */
ipcMain.handle('midi:command', async (_, command: string) => {
  if (!midiProcess) {
    return { success: false, error: 'No MIDI process running' }
  }

  try {
    midiProcess.stdin?.write(command + '\n')
    return { success: true }
  } catch (err) {
    const error = err instanceof Error ? err.message : 'Unknown error'
    return { success: false, error }
  }
})

/**
 * List available MIDI ports
 */
ipcMain.handle('midi:list-ports', async (_, args: {
  pythonPath: string
  controllerPath: string
}) => {
  return new Promise((resolve) => {
    const proc = spawn(args.pythonPath, [
      args.controllerPath,
      'list_ports',
      '--json',
    ])

    let stdout = ''
    let stderr = ''

    proc.stdout?.on('data', (data: Buffer) => {
      stdout += data.toString()
    })

    proc.stderr?.on('data', (data: Buffer) => {
      stderr += data.toString()
    })

    proc.on('close', (code) => {
      if (code === 0) {
        try {
          const result = JSON.parse(stdout)
          resolve({ success: true, data: result })
        } catch {
          resolve({ success: true, data: { outputs: [], inputs: [] } })
        }
      } else {
        resolve({ success: false, error: stderr || `Exit code ${code}` })
      }
    })

    proc.on('error', (err) => {
      resolve({ success: false, error: err.message })
    })
  })
})

/**
 * Check if MIDI process is running
 */
ipcMain.handle('midi:is-running', async () => {
  return { running: midiProcess !== null && !midiProcess.killed }
})

/**
 * Send a test note to verify MIDI connection
 * @param args.note - MIDI note number (default 36 = C3, use 26 for D1)
 */
ipcMain.handle('midi:test-note', async (_, args: {
  pythonPath: string
  controllerPath: string
  note?: number
}) => {
  return new Promise((resolve) => {
    const cmdArgs = [args.controllerPath, 'test']
    if (args.note !== undefined) {
      cmdArgs.push('--note', String(args.note))
    }
    const proc = spawn(args.pythonPath, cmdArgs)

    let stderr = ''

    proc.stderr?.on('data', (data: Buffer) => {
      stderr += data.toString()
    })

    proc.on('close', (code) => {
      if (code === 0) {
        resolve({ success: true })
      } else {
        resolve({ success: false, error: stderr || `Exit code ${code}` })
      }
    })

    proc.on('error', (err) => {
      resolve({ success: false, error: err.message })
    })
  })
})

// ============================================================================
// IPC HANDLERS FOR NATIVE SPEECH-TO-TEXT (WARM MODE)
// ============================================================================

// STT process is kept warm - spawned once, reused for multiple recordings
let sttReady = false
let sttEventSender: Electron.WebContents | null = null

/**
 * Ensure STT process is running and warm
 */
async function ensureSTTWarm(event: Electron.IpcMainInvokeEvent, args: {
  pythonPath: string
  controllerPath: string
}): Promise<boolean> {
  // If already running and ready, just update the event sender
  if (sttProcess && !sttProcess.killed && sttReady) {
    sttEventSender = event.sender
    return true
  }

  // Kill any existing process
  if (sttProcess) {
    sttProcess.kill()
    sttProcess = null
    sttReady = false
  }

  sttEventSender = event.sender

  return new Promise((resolve) => {
    const cmdArgs = [args.controllerPath, 'start']

    sttProcess = spawn(args.pythonPath, cmdArgs, {
      stdio: ['pipe', 'pipe', 'pipe'],
    })

    // Handle stdout - parse protocol messages
    sttProcess.stdout?.on('data', (data: Buffer) => {
      const output = data.toString().trim()

      for (const line of output.split('\n')) {
        if (line.startsWith('READY:')) {
          sttReady = true
          sttEventSender?.send('stt:ready', {})
          resolve(true)
        } else if (line.startsWith('RECORDING:')) {
          sttEventSender?.send('stt:recording', {})
        } else if (line.startsWith('FINAL: ')) {
          const transcript = line.substring(7)
          sttEventSender?.send('stt:final', { transcript })
        } else if (line.startsWith('STOPPED:')) {
          sttEventSender?.send('stt:stopped', {})
        } else if (line.startsWith('ERROR:')) {
          const error = line.substring(7).trim()
          sttEventSender?.send('stt:error', { error })
        }
      }
    })

    // Handle stderr (only log errors, not debug messages)
    sttProcess.stderr?.on('data', (data: Buffer) => {
      const output = data.toString().trim()
      // Skip debug messages and model loading info
      if (!output.includes('DEBUG:') && !output.includes('UserWarning') && output.length > 0) {
        console.error('[STT]', output)
      }
    })

    sttProcess.on('close', (code) => {
      if (code !== 0 && code !== null) {
        console.error('[STT] Process exited with code', code)
      }
      sttProcess = null
      sttReady = false
      sttEventSender?.send('stt:stopped', {})
    })

    sttProcess.on('error', (err) => {
      console.error('[STT] Process error:', err.message)
      sttProcess = null
      sttReady = false
      resolve(false)
    })

    // Timeout if READY not received
    setTimeout(() => {
      if (!sttReady) {
        console.error('[STT] Warm-up timeout')
        resolve(false)
      }
    }, 15000)
  })
}

/**
 * Check if native STT is available
 */
ipcMain.handle('stt:check', async (_, args: {
  pythonPath: string
  controllerPath: string
}) => {
  return new Promise((resolve) => {
    const cmdArgs = [args.controllerPath, 'check']
    const proc = spawn(args.pythonPath, cmdArgs)

    let stdout = ''
    let stderr = ''

    proc.stdout?.on('data', (data: Buffer) => {
      stdout += data.toString()
    })

    proc.stderr?.on('data', (data: Buffer) => {
      stderr += data.toString()
    })

    proc.on('close', (code) => {
      if (code === 0) {
        resolve({ success: true, available: true })
      } else {
        resolve({ success: false, available: false, error: stderr || `Exit code ${code}` })
      }
    })

    proc.on('error', (err) => {
      resolve({ success: false, available: false, error: err.message })
    })
  })
})

/**
 * Start recording (warm mode - sends 'record' command)
 */
ipcMain.handle('stt:start', async (event, args: {
  pythonPath: string
  controllerPath: string
}) => {
  // Ensure STT process is warm
  const isWarm = await ensureSTTWarm(event, args)
  if (!isWarm) {
    return { success: false, error: 'Failed to warm up STT process' }
  }

  // Send record command
  if (sttProcess && sttProcess.stdin) {
    sttProcess.stdin.write('record\n')
    return { success: true }
  }

  return { success: false, error: 'STT process not available' }
})

/**
 * Stop recording (warm mode - sends 'stop' command, process stays alive)
 */
ipcMain.handle('stt:stop', async () => {
  if (!sttProcess || sttProcess.killed) {
    return { success: true }
  }

  // Send stop command (process stays warm, just stops recording and transcribes)
  if (sttProcess.stdin) {
    sttProcess.stdin.write('stop\n')
    return { success: true }
  }

  return { success: false, error: 'STT process stdin not available' }
})

/**
 * Check if STT process is running
 */
ipcMain.handle('stt:is-running', async () => {
  return { running: sttProcess !== null && !sttProcess.killed }
})

/**
 * Pre-warm STT (load model without starting recording)
 * Called on app mount for faster first response
 */
ipcMain.handle('stt:prewarm', async (event, args: {
  pythonPath: string
  controllerPath: string
}) => {
  // Just warm up the process without recording
  const isWarm = await ensureSTTWarm(event, args)
  return { success: isWarm, error: isWarm ? undefined : 'Failed to pre-warm STT process' }
})

/**
 * Open System Settings for Speech Recognition permission
 */
ipcMain.handle('stt:open-settings', async (_, args: {
  pythonPath: string
  controllerPath: string
}) => {

  return new Promise((resolve) => {
    // Support both Swift binary and Python
    const isSwiftBinary = args.pythonPath.endsWith('stt_controller')
    const cmdArgs = isSwiftBinary ? ['open-settings'] : [args.controllerPath, 'open-settings']
    const proc = spawn(args.pythonPath, cmdArgs)

    proc.on('close', (code) => {
      resolve({ success: code === 0 })
    })

    proc.on('error', (err) => {
      resolve({ success: false, error: err.message })
    })
  })
})
