#!/usr/bin/env python3
"""Listening test for the udhaar calling agent (build-order step 1).

Renders the fixed Hindi reminder-call lines in the two free AI4Bharat
Indic Parler-TTS Hindi voices (Divya, female; Rohit, male), then stitches a
~40s mock reminder call for each voice. Output goes to voice-out/ and is
uploaded as a GitHub Actions artifact for a go/no-go on voice quality.

No customer data: every line is a fixed, reviewed script line with a sample
shop ("Sharma Traders"), sample name ("Ramesh ji") and sample amount
(Rs 1,357). Nothing here is personal, so it is safe to run from the public repo.

Runs on CPU on a GitHub-hosted runner. HuggingFace is reachable there.
"""
import os
import subprocess
import sys
import time

import soundfile as sf
import torch
from parler_tts import ParlerTTSForConditionalGeneration
from transformers import AutoTokenizer

OUT = "voice-out"
os.makedirs(OUT, exist_ok=True)

MODEL_ID = "ai4bharat/indic-parler-tts"
DEVICE = "cpu"

# A reminder call reads better slightly slow, warm and clear, like a helpful
# shop assistant on the phone. The speaker name in the description picks the voice.
STYLE = (
    "{name} speaks in a warm, polite and reassuring tone at a slightly slow, "
    "clear pace, like a friendly shop assistant making a courtesy phone call. "
    "The recording is very clean and high quality with no background noise."
)

VOICES = {
    "divya": STYLE.format(name="Divya"),   # female
    "rohit": STYLE.format(name="Rohit"),   # male
}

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
     "आपका सहयोग के लिए धन्यवाद, आपका दिन शुभ हो।"),
    # Extra lines for variety in the demo reel.
    ("06_pay_today",
     "बहुत बढ़िया, धन्यवाद। जैसे ही भुगतान आएगा, दुकान पर दर्ज हो जाएगा।"),
    ("07_dispute",
     "कोई बात नहीं, मैं यह दुकान को बता देती हूँ। वे आपसे बात कर लेंगे।"),
    ("08_optout",
     "ठीक है, अब से आपको यह रिमाइंडर कॉल नहीं आएगी। धन्यवाद।"),
]

# The lines that make up the stitched mock call, in order. A short silence
# after the question stands in for the customer's reply ("kal de dunga").
CALL_SEQUENCE = ["01_greet", "02_amount", "03_ask", "__gap__", "04_confirm_date", "05_close"]


def main():
    print(f"torch {torch.__version__}, loading {MODEL_ID} on {DEVICE} ...", flush=True)
    t0 = time.time()
    model = ParlerTTSForConditionalGeneration.from_pretrained(MODEL_ID).to(DEVICE)
    tokenizer = AutoTokenizer.from_pretrained(MODEL_ID)
    desc_tokenizer = AutoTokenizer.from_pretrained(model.config.text_encoder._name_or_path)
    sr = model.config.sampling_rate
    print(f"loaded in {time.time() - t0:.0f}s, sampling rate {sr}", flush=True)

    rendered = {}  # (voice, line_id) -> wav path
    for voice, description in VOICES.items():
        desc_ids = desc_tokenizer(description, return_tensors="pt")
        for line_id, text in LINES:
            t = time.time()
            prompt_ids = tokenizer(text, return_tensors="pt")
            with torch.no_grad():
                gen = model.generate(
                    input_ids=desc_ids.input_ids,
                    attention_mask=desc_ids.attention_mask,
                    prompt_input_ids=prompt_ids.input_ids,
                    prompt_attention_mask=prompt_ids.attention_mask,
                )
            audio = gen.cpu().numpy().squeeze()
            wav = os.path.join(OUT, f"{voice}_{line_id}.wav")
            sf.write(wav, audio, sr)
            rendered[(voice, line_id)] = wav
            print(f"  {voice} {line_id}: {time.time() - t:.0f}s -> {wav}", flush=True)

    # Convert each line to mp3 for easy listening, and build the stitched call.
    for voice in VOICES:
        parts = []
        for line_id, _ in LINES:
            wav = rendered[(voice, line_id)]
            mp3 = os.path.join(OUT, f"{voice}_{line_id}.mp3")
            subprocess.run(["ffmpeg", "-y", "-i", wav, "-ar", "44100", mp3],
                           check=True, capture_output=True)

        # Stitched demo call: concat the sequence with short gaps, plus a longer
        # gap where the customer would answer.
        concat_inputs = []
        filter_parts = []
        idx = 0
        for step in CALL_SEQUENCE:
            if step == "__gap__":
                # 1.6s silence for the customer's reply
                concat_inputs += ["-f", "lavfi", "-t", "1.6", "-i", "anullsrc=r=44100:cl=mono"]
            else:
                concat_inputs += ["-i", rendered[(voice, step)]]
            filter_parts.append(f"[{idx}:a]")
            idx += 1
        # add a 0.5s pad of silence between each spoken line for natural pacing
        # (handled by the model's trailing silence; keep it simple here)
        filt = "".join(filter_parts) + f"concat=n={idx}:v=0:a=1[out]"
        call_mp3 = os.path.join(OUT, f"CALL_demo_{voice}.mp3")
        cmd = ["ffmpeg", "-y"] + concat_inputs + ["-filter_complex", filt,
               "-map", "[out]", "-ar", "44100", call_mp3]
        subprocess.run(cmd, check=True, capture_output=True)
        print(f"  stitched {call_mp3}", flush=True)

    # Clean up the big wavs so the artifact is small (keep mp3s + call demos).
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
