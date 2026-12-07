"""RMS amplitude from PCM, for deterministic jaw animation; not phoneme alignment."""
import wave
import numpy as np

def envelope(path, fps=60):
    with wave.open(str(path), "rb") as w:
        if w.getsampwidth() != 2:
            raise ValueError("PCM 16-bit obrigatório")
        rate, channels = w.getframerate(), w.getnchannels()
        x = np.frombuffer(w.readframes(w.getnframes()), dtype="<i2").astype(np.float32).reshape(-1, channels).mean(axis=1) / 32768
    n = (len(x) * fps + rate - 1) // rate
    return [round(float(min(1, 4 * np.sqrt(np.mean(x[i*rate//fps:min(len(x),(i+1)*rate//fps)]**2)))), 4) for i in range(n)]
