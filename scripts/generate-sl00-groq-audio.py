"""Create two synthetic Vietnamese WAV clips for SL00. No service calls."""
import argparse
import ctypes as c
import json
import sys
import wave
from pathlib import Path

SAMPLES = [
    "Tôi muốn tìm phòng ở Đà Lạt cho hai khách.",
    "Nhận phòng ngày mười lăm tháng sáu. Tôi cần phòng có bàn làm việc.",
]

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("--loader-dir", type=Path, required=True)
    args = parser.parse_args()
    sys.path.insert(0, str(args.loader_dir.resolve()))
    import espeakng_loader

    dll = c.CDLL(espeakng_loader.get_library_path())
    dll.espeak_Initialize.argtypes = [c.c_int, c.c_int, c.c_char_p, c.c_int]
    dll.espeak_SetVoiceByName.argtypes = [c.c_char_p]
    sample_rate = dll.espeak_Initialize(2, 0, str(Path(espeakng_loader.get_data_path()).parent).encode(), 0x8000)
    if sample_rate <= 0 or dll.espeak_SetVoiceByName(b"vi") != 0:
        raise SystemExit("Vietnamese speech synthesis unavailable")
    dll.espeak_SetParameter(1, 145, 0)

    callback_type = c.CFUNCTYPE(c.c_int, c.POINTER(c.c_short), c.c_int, c.c_void_p)
    dll.espeak_SetSynthCallback.argtypes = [callback_type]
    dll.espeak_Synth.argtypes = [
        c.c_void_p, c.c_size_t, c.c_uint, c.c_int, c.c_uint, c.c_uint,
        c.POINTER(c.c_uint), c.c_void_p,
    ]
    args.directory.mkdir(parents=True, exist_ok=True)
    for index, text in enumerate(SAMPLES, 1):
        chunks = []

        @callback_type
        def collect(samples, count, _events):
            if samples and count > 0:
                chunks.append(c.string_at(samples, count * 2))
            return 0

        dll.espeak_SetSynthCallback(collect)
        encoded = text.encode("utf-8") + b"\0"
        if dll.espeak_Synth(encoded, len(encoded), 0, 1, 0, 1, None, None) != 0 or not chunks:
            raise SystemExit("Synthetic audio generation failed")
        frames = b"".join(chunks)
        path = args.directory / f"vi-{index}.wav"
        with wave.open(str(path), "wb") as output:
            output.setparams((1, 2, sample_rate, 0, "NONE", "not compressed"))
            output.writeframes(frames)
        print(json.dumps({"file": path.name, "durationSeconds": round(len(frames) / 2 / sample_rate, 3)}))
    dll.espeak_Terminate()

if __name__ == "__main__":
    main()
