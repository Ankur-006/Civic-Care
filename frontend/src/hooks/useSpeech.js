import { useState, useRef, useCallback } from 'react';

export function useSpeech(language = 'en') {
  const [listening, setListening] = useState(false);
  const [speechError, setSpeechError] = useState(null);
  const recognitionRef = useRef(null);

  const langMap = { en: 'en-IN', hi: 'hi-IN', bn: 'bn-IN' };

  const startListening = useCallback(
    (onTranscript) => {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRecognition) {
        setSpeechError('Voice-to-text is not supported in this browser.');
        return;
      }
      setSpeechError(null);
      const rec = new SpeechRecognition();
      rec.lang = langMap[language] || 'en-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;

      rec.onresult = (event) => {
        const text = event.results?.[0]?.[0]?.transcript || '';
        if (text && onTranscript) onTranscript(text);
      };
      rec.onerror = (e) => {
        setSpeechError(`Speech recognition error: ${e.error}`);
        setListening(false);
      };
      rec.onend = () => setListening(false);

      recognitionRef.current = rec;
      rec.start();
      setListening(true);
    },
    [language]
  );

  const stopListening = useCallback(() => {
    recognitionRef.current?.stop();
    setListening(false);
  }, []);

  return { listening, speechError, startListening, stopListening };
}

