/**
 * The phone's own speech recogniser (Google on Android and Chrome, Siri on
 * iPhone). Free, with no server: audio never touches MyDukanBook.
 */
export function canListen(): boolean {
  return typeof window !== 'undefined' && !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
}

export type Listener = { stop: () => void };

/**
 * Listens until stop() or a long pause. onText gets the full text so far each
 * time it changes; onEnd runs once with the reason it ended.
 */
export function listen(lang: string, onText: (text: string, final: boolean) => void, onEnd: (error?: string) => void): Listener {
  const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  const rec = new SR();
  rec.lang = lang;
  rec.continuous = true;
  rec.interimResults = true;
  rec.maxAlternatives = 1;
  let done = '';
  let ended = false;
  rec.onresult = (e: any) => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) done = (done + ' ' + r[0].transcript).trim();
      else interim += r[0].transcript;
    }
    onText((done + ' ' + interim).trim(), !interim);
  };
  rec.onerror = (e: any) => { if (!ended) { ended = true; onEnd(e?.error || 'error'); } };
  rec.onend = () => { if (!ended) { ended = true; onEnd(); } };
  try { rec.start(); } catch { ended = true; onEnd('start'); }
  return { stop: () => { try { rec.stop(); } catch { /* already stopped */ } } };
}
