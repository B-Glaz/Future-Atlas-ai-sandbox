// Runs frontend (:3000) and backend (:4000) dev servers together. Ctrl+C stops both.
import { spawn } from "node:child_process";

const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const children = ["backend", "frontend"].map((name) =>
  spawn(npm, ["run", "dev", "-w", name], { stdio: "inherit", shell: process.platform === "win32" }),
);
const stop = () => children.forEach((child) => child.kill());
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
children.forEach((child) => child.on("exit", (code) => { stop(); process.exitCode = code ?? 0; }));
