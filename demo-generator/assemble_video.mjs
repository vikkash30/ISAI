import fs from "fs";
import path from "path";
import { execFileSync } from "child_process";
import { fileURLToPath } from "url";

const ffmpegPath = "C:\\KMPlayer\\ffmpeg.exe";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TIMESTAMPS_PATH = path.join(__dirname, "timestamps.json");
const SRT_PATH = path.join(__dirname, "subtitles.srt");
const OUTPUT_MP4 = path.join(__dirname, "hackathon-demo.mp4");

function msToSrtTime(ms) {
  const totalSec = Math.floor(ms / 1000);
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const millis = Math.floor(ms % 1000);
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(
    2,
    "0"
  )},${String(millis).padStart(3, "0")}`;
}

function buildSrt(scenes) {
  return scenes
    .map((s, idx) => {
      const start = msToSrtTime(s.start_ms);
      const end = msToSrtTime(s.start_ms + Math.round((s.duration || 5) * 1000) + 250);
      return `${idx + 1}\n${start} --> ${end}\n${s.text}\n`;
    })
    .join("\n");
}

function main() {
  const data = JSON.parse(fs.readFileSync(TIMESTAMPS_PATH, "utf-8"));
  const scenes = data.scenes;
  const rawVideo = data.raw_video;

  fs.writeFileSync(SRT_PATH, buildSrt(scenes), "utf-8");

  const args = ["-y", "-i", rawVideo];
  scenes.forEach((s) => {
    args.push("-i", s.audio_file);
  });

  // Build adelay + amix filtergraph
  const delayFilters = scenes.map((s, idx) => {
    const inputIdx = idx + 1;
    const delayMs = Math.max(0, Math.round(s.start_ms));
    return `[${inputIdx}:a]adelay=${delayMs}|${delayMs}[a${idx}]`;
  });

  const mixInputs = scenes.map((_, idx) => `[a${idx}]`).join("");
  const amixFilter = `${mixInputs}amix=inputs=${scenes.length}:duration=longest:dropout_transition=0,volume=${scenes.length}[aout]`;

  // Escape SRT path for FFmpeg subtitles filter on Windows
  const escapedSrt = SRT_PATH.replace(/\\/g, "/").replace(/:/g, "\\:");
  const videoFilter = `[0:v]subtitles='${escapedSrt}':force_style='FontName=Arial,FontSize=20,PrimaryColour=&H00FFFFFF,OutlineColour=&H001E293B,BackColour=&H80000000,BorderStyle=3,Outline=1,Shadow=0,MarginV=36,Alignment=2'[vout]`;

  const filterComplex = [...delayFilters, amixFilter, videoFilter].join(";");

  args.push(
    "-filter_complex",
    filterComplex,
    "-map",
    "[vout]",
    "-map",
    "[aout]",
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-preset",
    "medium",
    "-crf",
    "20",
    "-c:a",
    "aac",
    "-strict",
    "-2",
    "-b:a",
    "192k",
    "-shortest",
    OUTPUT_MP4
  );

  console.log("Running FFmpeg assembly...");
  execFileSync(ffmpegPath, args, { stdio: "inherit" });
  console.log(`Successfully created ${OUTPUT_MP4}`);
}

main();
