import { FormEvent, useEffect, useRef, useState } from 'react';
import { Camera, QrCode, X } from 'lucide-react';
import styles from './LibraryStyles.module.css';

interface CameraScannerModalProps {
  title?: string;
  placeholder?: string;
  onDetected: (code: string) => void;
  onClose: () => void;
}

interface DetectedBarcode {
  rawValue?: string;
}

interface BarcodeDetectorLike {
  detect: (source: HTMLVideoElement) => Promise<DetectedBarcode[]>;
}

export function CameraScannerModal({
  title = 'Scan Barcode / QR Code',
  placeholder = 'Enter a saved barcode, accession number or ISBN',
  onDetected,
  onClose,
}: CameraScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const detectedRef=useRef(onDetected);
  detectedRef.current=onDetected;
  const completedRef=useRef(false);
  const [manualCode, setManualCode] = useState('');
  const [camStatus, setCamStatus] = useState<'starting' | 'active' | 'unsupported'>('starting');
  const [camMsg, setCamMsg] = useState('Initializing webcam/phone camera scanner...');

  useEffect(() => {
    let cancelled = false;
    let stream: MediaStream | null = null;
    let rafId: number | null = null;
    completedRef.current=false;

    async function startCamera() {
      const DetectorCtor = (window as unknown as {
        BarcodeDetector?: new (opts: { formats: string[] }) => BarcodeDetectorLike;
      }).BarcodeDetector;

      if (!navigator.mediaDevices?.getUserMedia) {
        if (!cancelled) {
          setCamStatus('unsupported');
          setCamMsg('Camera API unavailable here. Use USB scanner or enter code below.');
        }
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        if (!DetectorCtor) {
          setCamStatus('unsupported');
          setCamMsg('Camera preview ready, but live BarcodeDetector is unsupported in this browser. Type or use USB scanner below.');
          return;
        }

        setCamStatus('active');
        setCamMsg('Point barcode or QR code inside the camera frame...');
        const detector = new DetectorCtor({
          formats: ['code_128', 'code_39', 'ean_13', 'ean_8', 'qr_code'],
        });

        const tick = async () => {
          if (cancelled || !videoRef.current) return;
          try {
            if (videoRef.current.readyState >= 2) {
              const found = await detector.detect(videoRef.current);
              const val = found[0]?.rawValue?.trim();
              if (val && !completedRef.current && !cancelled) {
                completedRef.current=true;
                stream?.getTracks().forEach(track=>track.stop());
                detectedRef.current(val);
                return;
              }
            }
          } catch {
            // ignore transient frame read errors
          }
          rafId = window.requestAnimationFrame(tick);
        };
        rafId = window.requestAnimationFrame(tick);
      } catch (error:any) {
        if (!cancelled) {
          setCamStatus('unsupported');
          setCamMsg(error?.name==='NotAllowedError' ? 'Camera permission denied. Enter code or use USB scanner below.' : 'Camera scanning unavailable. Enter code or use USB scanner below.');
        }
      }
    }

    startCamera();

    return () => {
      cancelled = true;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const handleManualSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim() || completedRef.current) return;
    completedRef.current=true;
    detectedRef.current(manualCode.trim());
  };

  return (
    <div className={styles.backdrop} role="dialog" aria-modal="true" aria-label={title}>
      <div className={styles.modal} style={{ maxWidth: 460 }}>
        <div className={styles.modalHeader}>
          <h3 className={styles.modalTitle}>
            <Camera size={15} style={{ marginRight: 6, verticalAlign: '-2px' }} />
            {title}
          </h3>
          <button type="button" className={styles.modalCloseBtn} onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>
        <div className={styles.modalBody} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div
            style={{
              borderRadius: 10,
              overflow: 'hidden',
              backgroundColor: '#0f172a',
              border: '1px solid #cbd5e1',
              position: 'relative',
              minHeight: 190,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <video
              ref={videoRef}
              muted
              playsInline
              style={{ width: '100%', maxHeight: 230, objectFit: 'cover', display: 'block' }}
            />
            {camStatus === 'active' && (
              <div
                style={{
                  position: 'absolute',
                  inset: '22% 14%',
                  border: '2px dashed #38bdf8',
                  borderRadius: 8,
                  pointerEvents: 'none',
                }}
              />
            )}
          </div>
          <div style={{ fontSize: 12, color: '#475569' }}>{camMsg}</div>
          <form onSubmit={handleManualSubmit} style={{ display: 'flex', gap: 8 }}>
            <input
              autoFocus
              className={styles.input}
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder={placeholder}
            />
            <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`}>
              <QrCode size={14} />
              <span>Use Code</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
