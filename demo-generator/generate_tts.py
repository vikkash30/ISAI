import asyncio
import json
import os
import subprocess
import edge_tts

VOICE = "en-US-AndrewNeural"
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
AUDIO_DIR = os.path.join(BASE_DIR, "audio")
SCENES_PATH = os.path.join(BASE_DIR, "scenes.json")
FFPROBE_PATH = os.path.join(BASE_DIR, "node_modules", "ffprobe-static", "bin", "win32", "x64", "ffprobe.exe")


def get_audio_duration(mp3_path: str) -> float:
    cmd = [
        FFPROBE_PATH,
        "-v", "error",
        "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1",
        mp3_path,
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, check=True)
    return float(res.stdout.strip())


async def main():
    os.makedirs(AUDIO_DIR, exist_ok=True)
    with open(SCENES_PATH, "r", encoding="utf-8") as f:
        scenes = json.load(f)

    total = 0.0
    for scene in scenes:
        out_path = os.path.join(AUDIO_DIR, f"scene_{scene['id']}.mp3")
        communicate = edge_tts.Communicate(scene["text"], VOICE, rate="+6%")
        await communicate.save(out_path)
        dur = get_audio_duration(out_path)
        scene["audio_file"] = out_path
        scene["duration"] = round(dur, 3)
        total += dur
        print(f"Scene {scene['id']} ({scene['name']}): {dur:.2f}s -> {out_path}")

    with open(SCENES_PATH, "w", encoding="utf-8") as f:
        json.dump(scenes, f, indent=2)
    print(f"Total narration audio duration: {total:.2f}s")


if __name__ == "__main__":
    asyncio.run(main())
