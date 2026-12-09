import { chromium } from "playwright";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCENES_PATH = path.join(__dirname, "scenes.json");
const TIMESTAMPS_PATH = path.join(__dirname, "timestamps.json");
const VIDEO_DIR = path.join(__dirname, "videos");
const RAW_VIDEO_PATH = path.join(__dirname, "raw_demo.webm");
const APP_URL = "http://localhost:5173";

const CURSOR_INIT_SCRIPT = () => {
  const injectCursor = () => {
    if (document.getElementById("demo-cursor-dot")) return;
    const style = document.createElement("style");
    style.textContent = `
      #demo-cursor-dot {
        position: fixed;
        top: 0;
        left: 0;
        width: 18px;
        height: 18px;
        border-radius: 9999px;
        background: rgba(37, 99, 235, 0.85);
        border: 2.5px solid #ffffff;
        box-shadow: 0 2px 10px rgba(0, 0, 0, 0.28);
        pointer-events: none;
        z-index: 999999;
        transform: translate(-50%, -50%);
        transition: transform 0.08s ease-out;
      }
      .demo-click-ripple {
        position: fixed;
        width: 16px;
        height: 16px;
        border-radius: 9999px;
        border: 3px solid rgba(234, 88, 12, 0.9);
        background: rgba(234, 88, 12, 0.25);
        pointer-events: none;
        z-index: 999998;
        transform: translate(-50%, -50%) scale(1);
        animation: demo-ripple-anim 0.55s ease-out forwards;
      }
      @keyframes demo-ripple-anim {
        0% { transform: translate(-50%, -50%) scale(0.8); opacity: 1; }
        100% { transform: translate(-50%, -50%) scale(2.8); opacity: 0; }
      }
    `;
    document.head.appendChild(style);

    const dot = document.createElement("div");
    dot.id = "demo-cursor-dot";
    dot.style.left = "960px";
    dot.style.top = "540px";
    document.body.appendChild(dot);

    window.addEventListener("mousemove", (e) => {
      dot.style.left = `${e.clientX}px`;
      dot.style.top = `${e.clientY}px`;
    });

    window.addEventListener("mousedown", (e) => {
      dot.style.transform = "translate(-50%, -50%) scale(0.82)";
      const ripple = document.createElement("div");
      ripple.className = "demo-click-ripple";
      ripple.style.left = `${e.clientX}px`;
      ripple.style.top = `${e.clientY}px`;
      document.body.appendChild(ripple);
      setTimeout(() => ripple.remove(), 600);
    });

    window.addEventListener("mouseup", () => {
      dot.style.transform = "translate(-50%, -50%) scale(1)";
    });
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", injectCursor);
  } else {
    injectCursor();
  }
};

async function smoothClick(page, selector, timeout = 10000) {
  const loc = page.locator(selector).first();
  await loc.waitFor({ state: "visible", timeout });
  await loc.scrollIntoViewIfNeeded();
  const box = await loc.boundingBox();
  if (!box) throw new Error(`No bounding box for ${selector}`);
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y, { steps: 25 });
  await page.waitForTimeout(140);
  await page.mouse.click(x, y);
}

async function smoothType(page, selector, text) {
  await smoothClick(page, selector);
  await page.locator(selector).first().fill("");
  await page.keyboard.type(text, { delay: 45 });
}

async function runScene(page, scene, recordingStartMs, actions) {
  const startWall = Date.now();
  const startMs = startWall - recordingStartMs;
  console.log(`Starting Scene ${scene.id} (${scene.name}) at ${(startMs / 1000).toFixed(2)}s`);

  await actions();

  const elapsedSec = (Date.now() - startWall) / 1000;
  const targetSec = (scene.duration || 6.0) + 0.5;
  if (elapsedSec < targetSec) {
    const waitMs = Math.ceil((targetSec - elapsedSec) * 1000);
    await page.waitForTimeout(waitMs);
  }
  const endMs = Date.now() - recordingStartMs;
  return {
    id: scene.id,
    name: scene.name,
    text: scene.text,
    audio_file: scene.audio_file,
    duration: scene.duration,
    start_ms: startMs,
    end_ms: endMs,
  };
}

async function main() {
  fs.mkdirSync(VIDEO_DIR, { recursive: true });
  const scenes = JSON.parse(fs.readFileSync(SCENES_PATH, "utf-8"));

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    recordVideo: { dir: VIDEO_DIR, size: { width: 1920, height: 1080 } },
  });

  await context.addInitScript(CURSOR_INIT_SCRIPT);
  const page = await context.newPage();

  await page.goto(APP_URL, { waitUntil: "networkidle" });
  await page.waitForTimeout(400);

  const recordingStartMs = Date.now();
  const timestamps = [];

  // Scene 1: Intro & Super Admin Login
  timestamps.push(
    await runScene(page, scenes[0], recordingStartMs, async () => {
      await page.mouse.move(500, 320, { steps: 25 });
      await smoothClick(page, 'button:has-text("Super Admin")');
      await page.waitForTimeout(300);
      await smoothClick(page, 'button:has-text("Sign In to MY CONNECT")');
      await page.waitForSelector('button:has-text("Central Telephony")');
    })
  );

  // Scene 2: Central Telephony & Performance Reports
  timestamps.push(
    await runScene(page, scenes[1], recordingStartMs, async () => {
      await smoothClick(page, 'button:has-text("Central Telephony")');
      await page.waitForTimeout(1200);
      await smoothClick(page, 'button:has-text("Performance Reports")');
      await page.waitForTimeout(900);
      await page.mouse.wheel(0, 320);
      await page.waitForTimeout(600);
    })
  );

  // Scene 3: Branch Isolation & Authorized Recording
  timestamps.push(
    await runScene(page, scenes[2], recordingStartMs, async () => {
      await smoothClick(page, 'button:has-text("Logout")');
      await smoothClick(page, 'button:has-text("Branch Admin (CBE)")');
      await smoothClick(page, 'button:has-text("Sign In to MY CONNECT")');
      await smoothClick(page, 'button:has-text("Leads & CRM")');
      await page.waitForSelector("tbody tr:first-child td:first-child button");
      await smoothClick(page, "tbody tr:first-child td:first-child button");
      await page.waitForSelector('text="Customer Interaction History"');
      await page.waitForTimeout(1000);
      await smoothClick(page, 'button[aria-label="Close drawer"]');
    })
  );

  // Scene 4: Employee Outbound Call Simulation
  timestamps.push(
    await runScene(page, scenes[3], recordingStartMs, async () => {
      await smoothClick(page, 'button:has-text("Logout")');
      await smoothClick(page, 'button:has-text("Employee (EXT-101)")');
      await smoothClick(page, 'button:has-text("Sign In to MY CONNECT")');
      await smoothClick(page, 'button:has-text("Leads & CRM")');
      await page.waitForSelector('tbody tr:first-child button:has-text("Call")');
      await smoothClick(page, 'tbody tr:first-child button:has-text("Call")');
      await page.waitForTimeout(2400); // Let Initiating -> Ringing -> Connected tick
    })
  );

  // Scene 5: Mandatory Post-Call Disposition
  timestamps.push(
    await runScene(page, scenes[4], recordingStartMs, async () => {
      await smoothClick(page, 'button:has-text("End Call")');
      await page.waitForSelector('text="Mandatory Post-Call Disposition"');
      await smoothType(
        page,
        'textarea[placeholder="Key discussion points..."]',
        "Confirmed enterprise pricing interest"
      );
      await page.waitForTimeout(400);
      await smoothClick(page, 'button:has-text("Save Disposition & Update CRM")');
      await page.waitForTimeout(500);
    })
  );

  // Scene 6: Inbound Call Simulation & Follow-Ups
  timestamps.push(
    await runScene(page, scenes[5], recordingStartMs, async () => {
      await smoothClick(page, 'button:has-text("Simulate Incoming Call")');
      await page.waitForSelector('button:has-text("Answer")');
      await smoothClick(page, 'button:has-text("Answer")');
      await page.waitForTimeout(1200);
      await smoothClick(page, 'button:has-text("End Call")');
      await page.waitForSelector('button:has-text("Save Disposition & Update CRM")');
      await smoothClick(page, 'button:has-text("Save Disposition & Update CRM")');
      await smoothClick(page, 'button:has-text("Follow-Ups")');
      await page.waitForTimeout(500);
    })
  );

  // Scene 7: Outro
  timestamps.push(
    await runScene(page, scenes[6], recordingStartMs, async () => {
      await smoothClick(page, 'button:has-text("Performance Reports")');
      await page.waitForTimeout(1000);
    })
  );

  const video = page.video();
  await context.close();
  const savedVideoPath = await video.path();
  await browser.close();

  fs.copyFileSync(savedVideoPath, RAW_VIDEO_PATH);
  fs.writeFileSync(
    TIMESTAMPS_PATH,
    JSON.stringify({ raw_video: RAW_VIDEO_PATH, scenes: timestamps }, null, 2)
  );
  console.log(`Saved raw video to ${RAW_VIDEO_PATH}`);
  console.log(`Saved timestamps to ${TIMESTAMPS_PATH}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
