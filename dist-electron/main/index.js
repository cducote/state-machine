import { app, BrowserWindow, ipcMain } from "electron";
import { spawn } from "child_process";
import path from "path";
import __cjs_mod__ from "node:module";
const __filename = import.meta.filename;
const __dirname = import.meta.dirname;
const require2 = __cjs_mod__.createRequire(import.meta.url);
let midiProcess = null;
let sttProcess = null;
const isDev = process.env.NODE_ENV === "development";
function createWindow() {
  const mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    webPreferences: {
      preload: path.join(__dirname, "../preload/index.mjs"),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false
      // Required for preload to access Node APIs
    }
  });
  if (isDev && process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, "../renderer/index.html"));
  }
}
app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});
app.on("window-all-closed", () => {
  if (midiProcess) {
    midiProcess.kill();
    midiProcess = null;
  }
  if (sttProcess) {
    sttProcess.kill();
    sttProcess = null;
  }
  if (process.platform !== "darwin") {
    app.quit();
  }
});
ipcMain.handle("midi:spawn", async (event, args) => {
  if (midiProcess) {
    midiProcess.kill();
    midiProcess = null;
  }
  const cmdArgs = [
    args.controllerPath,
    "start",
    "--midi-a",
    args.midiPaths[0],
    "--midi-b",
    args.midiPaths[1],
    "--midi-c",
    args.midiPaths[2]
  ];
  if (args.bpm) {
    cmdArgs.push("--bpm", String(args.bpm));
  }
  if (args.loop) {
    cmdArgs.push("--loop");
  }
  if (args.port) {
    cmdArgs.push("--port", args.port);
  }
  if (args.remap) {
    cmdArgs.push("--remap", args.remap);
  }
  try {
    midiProcess = spawn(args.pythonPath, cmdArgs, {
      stdio: ["pipe", "pipe", "pipe"]
    });
    midiProcess.stdout?.on("data", (data) => {
      const output = data.toString();
      const match = output.match(/Bar\s+(\d+),\s*Beat\s+(\d+)/i);
      if (match) {
        const bar = parseInt(match[1], 10);
        const beat = parseInt(match[2], 10);
        event.sender.send("midi:bar-change", { bar, beat });
      }
      if (output.includes("Completed 24 bars") || output.includes("Completed")) {
        event.sender.send("midi:playback-complete", {});
      }
    });
    midiProcess.stderr?.on("data", (data) => {
      const msg = data.toString().trim();
      if (msg) console.error("[MIDI]", msg);
      event.sender.send("midi:error", { error: data.toString() });
    });
    midiProcess.on("close", (code) => {
      event.sender.send("midi:closed", { code });
      midiProcess = null;
    });
    midiProcess.on("error", (err) => {
      console.error("[MIDI] Process error:", err.message);
      event.sender.send("midi:error", { error: err.message });
      midiProcess = null;
    });
    return { success: true };
  } catch (err) {
    const error = err instanceof Error ? err.message : "Unknown error";
    console.error("[MIDI] Failed to spawn:", error);
    return { success: false, error };
  }
});
ipcMain.handle("midi:stop", async () => {
  if (!midiProcess) {
    return { success: true };
  }
  try {
    midiProcess.stdin?.write("stop\n");
    await new Promise((resolve) => setTimeout(resolve, 300));
    if (midiProcess && !midiProcess.killed) {
      midiProcess.kill("SIGTERM");
    }
    midiProcess = null;
    return { success: true };
  } catch (err) {
    const error = err instanceof Error ? err.message : "Unknown error";
    console.error("[MIDI] Failed to stop:", error);
    if (midiProcess) {
      midiProcess.kill("SIGKILL");
      midiProcess = null;
    }
    return { success: false, error };
  }
});
ipcMain.handle("midi:command", async (_, command) => {
  if (!midiProcess) {
    return { success: false, error: "No MIDI process running" };
  }
  try {
    midiProcess.stdin?.write(command + "\n");
    return { success: true };
  } catch (err) {
    const error = err instanceof Error ? err.message : "Unknown error";
    return { success: false, error };
  }
});
ipcMain.handle("midi:list-ports", async (_, args) => {
  return new Promise((resolve) => {
    const proc = spawn(args.pythonPath, [
      args.controllerPath,
      "list_ports",
      "--json"
    ]);
    let stdout = "";
    let stderr = "";
    proc.stdout?.on("data", (data) => {
      stdout += data.toString();
    });
    proc.stderr?.on("data", (data) => {
      stderr += data.toString();
    });
    proc.on("close", (code) => {
      if (code === 0) {
        try {
          const result = JSON.parse(stdout);
          resolve({ success: true, data: result });
        } catch {
          resolve({ success: true, data: { outputs: [], inputs: [] } });
        }
      } else {
        resolve({ success: false, error: stderr || `Exit code ${code}` });
      }
    });
    proc.on("error", (err) => {
      resolve({ success: false, error: err.message });
    });
  });
});
ipcMain.handle("midi:is-running", async () => {
  return { running: midiProcess !== null && !midiProcess.killed };
});
ipcMain.handle("midi:test-note", async (_, args) => {
  return new Promise((resolve) => {
    const cmdArgs = [args.controllerPath, "test"];
    if (args.note !== void 0) {
      cmdArgs.push("--note", String(args.note));
    }
    const proc = spawn(args.pythonPath, cmdArgs);
    let stderr = "";
    proc.stderr?.on("data", (data) => {
      stderr += data.toString();
    });
    proc.on("close", (code) => {
      if (code === 0) {
        resolve({ success: true });
      } else {
        resolve({ success: false, error: stderr || `Exit code ${code}` });
      }
    });
    proc.on("error", (err) => {
      resolve({ success: false, error: err.message });
    });
  });
});
let sttReady = false;
let sttEventSender = null;
async function ensureSTTWarm(event, args) {
  if (sttProcess && !sttProcess.killed && sttReady) {
    sttEventSender = event.sender;
    return true;
  }
  if (sttProcess) {
    sttProcess.kill();
    sttProcess = null;
    sttReady = false;
  }
  sttEventSender = event.sender;
  return new Promise((resolve) => {
    const cmdArgs = [args.controllerPath, "start"];
    sttProcess = spawn(args.pythonPath, cmdArgs, {
      stdio: ["pipe", "pipe", "pipe"]
    });
    sttProcess.stdout?.on("data", (data) => {
      const output = data.toString().trim();
      for (const line of output.split("\n")) {
        if (line.startsWith("READY:")) {
          sttReady = true;
          sttEventSender?.send("stt:ready", {});
          resolve(true);
        } else if (line.startsWith("RECORDING:")) {
          sttEventSender?.send("stt:recording", {});
        } else if (line.startsWith("FINAL: ")) {
          const transcript = line.substring(7);
          sttEventSender?.send("stt:final", { transcript });
        } else if (line.startsWith("STOPPED:")) {
          sttEventSender?.send("stt:stopped", {});
        } else if (line.startsWith("ERROR:")) {
          const error = line.substring(7).trim();
          sttEventSender?.send("stt:error", { error });
        }
      }
    });
    sttProcess.stderr?.on("data", (data) => {
      const output = data.toString().trim();
      if (!output.includes("DEBUG:") && !output.includes("UserWarning") && output.length > 0) {
        console.error("[STT]", output);
      }
    });
    sttProcess.on("close", (code) => {
      if (code !== 0 && code !== null) {
        console.error("[STT] Process exited with code", code);
      }
      sttProcess = null;
      sttReady = false;
      sttEventSender?.send("stt:stopped", {});
    });
    sttProcess.on("error", (err) => {
      console.error("[STT] Process error:", err.message);
      sttProcess = null;
      sttReady = false;
      resolve(false);
    });
    setTimeout(() => {
      if (!sttReady) {
        console.error("[STT] Warm-up timeout");
        resolve(false);
      }
    }, 15e3);
  });
}
ipcMain.handle("stt:check", async (_, args) => {
  return new Promise((resolve) => {
    const cmdArgs = [args.controllerPath, "check"];
    const proc = spawn(args.pythonPath, cmdArgs);
    let stdout = "";
    let stderr = "";
    proc.stdout?.on("data", (data) => {
      stdout += data.toString();
    });
    proc.stderr?.on("data", (data) => {
      stderr += data.toString();
    });
    proc.on("close", (code) => {
      if (code === 0) {
        resolve({ success: true, available: true });
      } else {
        resolve({ success: false, available: false, error: stderr || `Exit code ${code}` });
      }
    });
    proc.on("error", (err) => {
      resolve({ success: false, available: false, error: err.message });
    });
  });
});
ipcMain.handle("stt:start", async (event, args) => {
  const isWarm = await ensureSTTWarm(event, args);
  if (!isWarm) {
    return { success: false, error: "Failed to warm up STT process" };
  }
  if (sttProcess && sttProcess.stdin) {
    sttProcess.stdin.write("record\n");
    return { success: true };
  }
  return { success: false, error: "STT process not available" };
});
ipcMain.handle("stt:stop", async () => {
  if (!sttProcess || sttProcess.killed) {
    return { success: true };
  }
  if (sttProcess.stdin) {
    sttProcess.stdin.write("stop\n");
    return { success: true };
  }
  return { success: false, error: "STT process stdin not available" };
});
ipcMain.handle("stt:is-running", async () => {
  return { running: sttProcess !== null && !sttProcess.killed };
});
ipcMain.handle("stt:prewarm", async (event, args) => {
  const isWarm = await ensureSTTWarm(event, args);
  return { success: isWarm, error: isWarm ? void 0 : "Failed to pre-warm STT process" };
});
ipcMain.handle("stt:open-settings", async (_, args) => {
  return new Promise((resolve) => {
    const isSwiftBinary = args.pythonPath.endsWith("stt_controller");
    const cmdArgs = isSwiftBinary ? ["open-settings"] : [args.controllerPath, "open-settings"];
    const proc = spawn(args.pythonPath, cmdArgs);
    proc.on("close", (code) => {
      resolve({ success: code === 0 });
    });
    proc.on("error", (err) => {
      resolve({ success: false, error: err.message });
    });
  });
});
