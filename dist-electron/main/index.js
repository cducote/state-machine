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
  console.log("[Main] midi:spawn called with:", args);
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
  console.log("[Main] Spawning:", args.pythonPath, cmdArgs.join(" "));
  try {
    midiProcess = spawn(args.pythonPath, cmdArgs, {
      stdio: ["pipe", "pipe", "pipe"]
    });
    midiProcess.stdout?.on("data", (data) => {
      const output = data.toString();
      console.log("[Main] MIDI stdout:", output.trim());
      const match = output.match(/Bar\s+(\d+),\s*Beat\s+(\d+)/i);
      if (match) {
        const bar = parseInt(match[1], 10);
        const beat = parseInt(match[2], 10);
        event.sender.send("midi:bar-change", { bar, beat });
      }
      if (output.includes("Completed 24 bars") || output.includes("Completed")) {
        console.log("[Main] Detected playback complete");
        event.sender.send("midi:playback-complete", {});
      }
    });
    midiProcess.stderr?.on("data", (data) => {
      console.error("[Main] MIDI stderr:", data.toString());
      event.sender.send("midi:error", { error: data.toString() });
    });
    midiProcess.on("close", (code) => {
      console.log(`[Main] MIDI process exited with code ${code}`);
      event.sender.send("midi:closed", { code });
      midiProcess = null;
    });
    midiProcess.on("error", (err) => {
      console.error("[Main] MIDI process error:", err);
      event.sender.send("midi:error", { error: err.message });
      midiProcess = null;
    });
    return { success: true };
  } catch (err) {
    const error = err instanceof Error ? err.message : "Unknown error";
    console.error("[Main] Failed to spawn MIDI process:", error);
    return { success: false, error };
  }
});
ipcMain.handle("midi:stop", async () => {
  console.log("[Main] midi:stop called");
  if (!midiProcess) {
    console.log("[Main] No MIDI process to stop");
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
    console.error("[Main] Failed to stop MIDI process:", error);
    if (midiProcess) {
      midiProcess.kill("SIGKILL");
      midiProcess = null;
    }
    return { success: false, error };
  }
});
ipcMain.handle("midi:command", async (_, command) => {
  console.log("[Main] midi:command:", command);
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
  console.log("[Main] midi:list-ports called");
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
    console.log("[Main] Starting warm STT process...");
    const cmdArgs = [args.controllerPath, "start"];
    sttProcess = spawn(args.pythonPath, cmdArgs, {
      stdio: ["pipe", "pipe", "pipe"]
    });
    sttProcess.stdout?.on("data", (data) => {
      const output = data.toString().trim();
      console.log("[Main] STT stdout:", output);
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
      const output = data.toString();
      if (output.includes("DEBUG:")) {
        console.log("[Main] STT debug:", output.trim());
      } else {
        console.error("[Main] STT stderr:", output);
      }
    });
    sttProcess.on("close", (code) => {
      console.log(`[Main] STT process exited with code ${code}`);
      sttProcess = null;
      sttReady = false;
      sttEventSender?.send("stt:stopped", {});
    });
    sttProcess.on("error", (err) => {
      console.error("[Main] STT process error:", err);
      sttProcess = null;
      sttReady = false;
      resolve(false);
    });
    setTimeout(() => {
      if (!sttReady) {
        console.error("[Main] STT warm-up timeout");
        resolve(false);
      }
    }, 15e3);
  });
}
ipcMain.handle("stt:check", async (_, args) => {
  console.log("[Main] stt:check called");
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
  console.log("[Main] stt:start called");
  const isWarm = await ensureSTTWarm(event, args);
  if (!isWarm) {
    return { success: false, error: "Failed to warm up STT process" };
  }
  if (sttProcess && sttProcess.stdin) {
    console.log("[Main] Sending record command");
    sttProcess.stdin.write("record\n");
    return { success: true };
  }
  return { success: false, error: "STT process not available" };
});
ipcMain.handle("stt:stop", async () => {
  console.log("[Main] stt:stop called");
  if (!sttProcess || sttProcess.killed) {
    console.log("[Main] No STT process running");
    return { success: true };
  }
  if (sttProcess.stdin) {
    console.log("[Main] Sending stop command");
    sttProcess.stdin.write("stop\n");
    return { success: true };
  }
  return { success: false, error: "STT process stdin not available" };
});
ipcMain.handle("stt:is-running", async () => {
  return { running: sttProcess !== null && !sttProcess.killed };
});
ipcMain.handle("stt:prewarm", async (event, args) => {
  console.log("[Main] stt:prewarm called");
  const isWarm = await ensureSTTWarm(event, args);
  if (isWarm) {
    console.log("[Main] STT pre-warmed successfully");
    return { success: true };
  }
  return { success: false, error: "Failed to pre-warm STT process" };
});
ipcMain.handle("stt:open-settings", async (_, args) => {
  console.log("[Main] Opening Speech Recognition settings");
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
