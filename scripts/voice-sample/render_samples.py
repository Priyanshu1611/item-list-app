#!/usr/bin/env python3
"""Listening test for the udhaar calling agent (build-order step 1).

Renders the fixed Hindi reminder-call lines in a FREE, non-gated Hindi TTS
voice (Facebook MMS-TTS, facebook/mms-tts-hin), then stitches a ~40s mock
reminder call. Output goes to voice-out/ and is uploaded as a GitHub Actions
artifact for a go/no-go on voice quality.

MMS-TTS needs no HuggingFace token and no licence click, so this runs fully
unattended at zero cost. The higher-quality AI4Bharat Indic Parler-TTS voice
is gated (needs a free HF token); we switch to it only if this baseline voice
isn't good enough.

No customer data: every line is a fixed, reviewed script line with a sample
shop ("Sharma Traders"), sample name ("Ramesh ji") and sample amount
(Rs 1,357). Safe to run from the public repo.

Runs on CPU on a GitHub-hosted runner.
"""
import os
import subprocess
import sys
import time

import soundfile as sf
import torch
from transformers import AutoTokenizer, VitsModel

OUT = "voice-out"
os.makedirs(OUT, exist_ok=True)

MODEL_ID = "facebook/mms-tts-hin"
VOICE = "mms_hin"

# The fixed call script. ids are used in filenames and in the stitched call.
LINES = [
    ("01_greet",
     "नमस्ते रमेश जी, मैं शर्मा ट्रेडर्स की तरफ़ से एक ऑटोमैटिक रिमाइंडर बोल रही हूँ।"),
    ("02_amount",
     "आपके खाते में एक हज़ार तीन सौ सत्तावन रुपये अभी बाक़ी हैं।"),
    ("03_ask",
     "क्या आप बता सकते हैं कि आप कब तक भुगतान भेज पाएँगे?"),
    ("04_confirm_date",
     "ठीक है, कल तक। मैंने यूपीआई का लिंक आपके व्हाट्सऐप पर भेज दिया है।"),
    ("05_close",
     "आपके सहयोग के लिए धन्यवाद, आपका दिन शुभ हो।"),
    ("06_pay_today",
     "बहुत बढ़िया, धन्यवाद। जैसे ही भुगतान आएगा, दुकान पर दर्ज हो जाएगा।"),
    ("07_dispute",
     "कोई बात नहीं, मैं यह दुकान को बता देती हूँ। वे आपसे बात कर लेंगे।"),
    ("08_optout",
     "ठीक है, अब से आपको यह रिमाइंडर कॉल नहीं आएगी। धन्यवाद।"),
]

# The stitched mock call sequence. A short silence after the question stands
# in for the customer's reply ("kal de dunga").
CALL_SEQUENCE = ["01_greet", "02_amount", "03_ask", "__gap__", "04_confirm_date", "05_close"]


def main():
    print(f"torch {torch.__version__}, loading {MODEL_ID} ...", flush=True)
    t0 = time.time()
    model = VitsModel.from_pretrained(MODEL_ID)
    tokenizer = AutoTokenizer.from_pretrained(MODEL_ID)
    model.eval()
    sr = model.config.sampling_rate
    print(f"loaded in {time.time() - t0:.0f}s, sampling rate {sr}", flush=True)

    rendered = {}  # line_id -> wav path
    for line_id, text in LINES:
        t = time.time()
        inputs = tokenizer(text, return_tensors="pt")
        with torch.no_grad():
            out = model(**inputs).waveform
        audio = out.squeeze().cpu().numpy()
        wav = os.path.join(OUT, f"{VOICE}_{line_id}.wav")
        sf.write(wav, audio, sr)
        rendered[line_id] = wav
        print(f"  {line_id}: {time.time() - t:.1f}s -> {wav}", flush=True)

    # Convert each line to mp3 for easy listening.
    for line_id, _ in LINES:
        mp3 = os.path.join(OUT, f"{VOICE}_{line_id}.mp3")
        subprocess.run(["ffmpeg", "-y", "-i", rendered[line_id], "-ar", "44100", mp3],
                       check=True, capture_output=True)

    # Stitched demo call: concat the sequence with a longer gap for the reply.
    concat_inputs = []
    filter_parts = []
    idx = 0
    for step in CALL_SEQUENCE:
        if step == "__gap__":
            concat_inputs += ["-f", "lavfi", "-t", "1.6", "-i", "anullsrc=r=44100:cl=mono"]
        else:
            concat_inputs += ["-i", rendered[step]]
        filter_parts.append(f"[{idx}:a]")
        idx += 1
    filt = "".join(filter_parts) + f"concat=n={idx}:v=0:a=1[out]"
    call_mp3 = os.path.join(OUT, f"CALL_demo_{VOICE}.mp3")
    cmd = ["ffmpeg", "-y"] + concat_inputs + ["-filter_complex", filt,
           "-map", "[out]", "-ar", "44100", call_mp3]
    subprocess.run(cmd, check=True, capture_output=True)
    print(f"  stitched {call_mp3}", flush=True)

    # Drop the wavs so the artifact is small (keep mp3s + call demo).
    for f in os.listdir(OUT):
        if f.endswith(".wav"):
            os.remove(os.path.join(OUT, f))

    print("done. files:", sorted(os.listdir(OUT)), flush=True)


if __name__ == "__main__":
    try:
        main()
    except Exception as e:  # noqa: BLE001
        print(f"FAILED: {e}", file=sys.stderr, flush=True)
        raise

# trigger: render MMS samples and commit them back to the branch
