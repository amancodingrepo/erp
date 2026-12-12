import {apiPost} from '../../../api.js';
import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { CheckCircle2, ExternalLink, Link2, QrCode, Smartphone, X } from 'lucide-react';
import { formatINR, UpiPaymentConfig } from '../types';
import styles from './LibraryStyles.module.css';

interface UpiQrModalProps {
  open: boolean;
  onClose: () => void;
  amount: number;
  memberName: string;
  referenceLabel: string;
  upiConfig?: UpiPaymentConfig;
  fineId?: number;
  activeSchoolId?: string;
  existingPaymentLinkUrl?: string;
  onMarkPaidViaUpi?: () => Promise<unknown>;
  onStateUpdated?: (state: unknown) => void;
  onNotify?: (msg: string) => void;
}

export function buildUpiDeepLink(
  vpa: string,
  payeeName: string,
  amount: number,
  note: string
): string {
  const safeVpa = vpa.trim();
  if(!safeVpa || !payeeName.trim() || !Number.isFinite(amount) || amount<=0)return '';
  const safeName = payeeName.trim();
  const safeAmt = amount.toFixed(2);
  const params = new URLSearchParams({
    pa: safeVpa,
    pn: safeName,
    am: safeAmt,
    cu: 'INR',
    tn: note.slice(0, 60),
  });
  return `upi://pay?${params.toString()}`;
}

export function UpiQrModal({
  open,
  onClose,
  amount,
  memberName,
  referenceLabel,
  upiConfig,
  fineId,
  activeSchoolId,
  existingPaymentLinkUrl,
  onMarkPaidViaUpi,
  onStateUpdated,
  onNotify,
}: UpiQrModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [linkUrl, setLinkUrl] = useState<string>(existingPaymentLinkUrl || '');
  const [linkBusy, setLinkBusy] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [paymentError,setPaymentError]=useState('');
  const paymentSaving=useRef(false);
  const latestFine=useRef(fineId);latestFine.current=fineId;

  const vpa = upiConfig?.upiVpa?.trim() || '';
  const payee = upiConfig?.payeeName?.trim() || '';
  const gatewayUrl = linkUrl.trim() || upiConfig?.paymentGatewayUrl?.trim();

  const upiUri = buildUpiDeepLink(vpa, payee, amount, `Library Fine ${referenceLabel} (${memberName})`);

  useEffect(() => {
    setLinkUrl(existingPaymentLinkUrl || '');setPaymentError('');
  }, [existingPaymentLinkUrl, fineId, open]);

  useEffect(() => {
    setQrDataUrl('');
    if (!open || !upiUri || !upiConfig?.enabled) return;
    let active = true;
    QRCode.toDataURL(upiUri, { width: 220, margin: 2, color: { dark: '#0f172a', light: '#ffffff' } })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [open, upiUri, upiConfig?.enabled]);

  if (!open) return null;

  const isSafeGatewayUrl =
    gatewayUrl && gatewayUrl.startsWith('https://');

  const handleGeneratePaymentLink = async () => {
    if (!fineId || paymentSaving.current) return;
    paymentSaving.current=true;setLinkBusy(true);setPaymentError('');
    const id=fineId;
    try {
      const data=await apiPost('/library/payments/create-link',{fineId:id});
      if(latestFine.current!==id)return;
      if(data.paymentLinkUrl)setLinkUrl(data.paymentLinkUrl);
      await onStateUpdated?.(data.state);
      onNotify?.(data.note || 'Payment link created');
    } catch(error:any){setPaymentError(error.message || 'Could not create payment link.');onNotify?.(error.message);}
    finally{paymentSaving.current=false;setLinkBusy(false);}
  };

  const handleVerifyPayment = async () => {
    if (!fineId || paymentSaving.current) return;
    paymentSaving.current=true;setVerifyBusy(true);setPaymentError('');
    const id=fineId;
    try {
      const data=await apiPost('/library/payments/verify-link',{fineId:id});
      if(latestFine.current!==id)return;
      await onStateUpdated?.(data.state);
      onNotify?.(data.statusText || (data.paid ? 'Payment verified' : 'Pending payment'));
      if(data.paid)onClose();
    } catch(error:any){setPaymentError(error.message || 'Payment verification failed.');onNotify?.(error.message);}
    finally{paymentSaving.current=false;setVerifyBusy(false);}
  };

  return (
    <div className={styles.backdrop} role="dialog" aria-modal="true" aria-label="UPI Fine Payment QR">
      <div className={styles.modal} style={{ maxWidth: 460 }}>
        <div className={styles.modalHeader}>
          <h3 className={styles.modalTitle}>
            <QrCode size={16} style={{ marginRight: 6, verticalAlign: '-2px', color: '#4f46e5' }} />
            Scan &amp; Pay Fine via UPI
          </h3>
          <button type="button" className={styles.modalCloseBtn} onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className={styles.modalBody} style={{ textAlign: 'center' }}>
          <div className="p-3 rounded border bg-light mb-3">
            <div style={{ fontSize: 12, color: '#64748b' }}>Payable Fine Amount</div>
            <div style={{ fontSize: 24, fontWeight: 800, color: '#0f172a' }}>{formatINR(amount)}</div>
            <div style={{ fontSize: 12.5, fontWeight: 600, color: '#334155', marginTop: 2 }}>
              {memberName} · {referenceLabel}
            </div>
          </div>

          {paymentError && <div className={styles.errorText} role="alert">{paymentError}</div>}
          {!upiUri || !upiConfig?.enabled ? <div className={styles.errorText}>Save the school UPI payment configuration before generating a payment QR.</div> : qrDataUrl ? (
            <div className="d-inline-block p-2 rounded border bg-white shadow-sm mb-2">
              <img src={qrDataUrl} alt="Scannable UPI Payment QR" style={{ width: 200, height: 200 }} />
            </div>
          ) : (
            <div className={styles.cellSub}>Generating UPI QR...</div>
          )}

          <div className={styles.cellSub} style={{ marginTop: 6 }}>
            UPI ID: <strong>{vpa}</strong> · Payee: <strong>{payee}</strong>
          </div>
          <div className={styles.cellSub}>
            Scan using GPay, PhonePe, Paytm, or BHIM. Amount &amp; reference pre-filled automatically.
          </div>

          <div className="d-flex flex-wrap justify-content-center gap-2 mt-3">
            {upiUri && upiConfig?.enabled && <a
              href={upiUri}
              className={`${styles.btn} ${styles.btnTintBlue} ${styles.btnSm}`}
              style={{ textDecoration: 'none' }}
            >
              <Smartphone size={13} />
              <span>Open UPI App</span>
            </a>}
            {fineId && (
              <button
                type="button"
                className={`${styles.btn} ${styles.btnTintViolet} ${styles.btnSm}`}
                disabled={linkBusy}
                onClick={handleGeneratePaymentLink}
              >
                <Link2 size={13} />
                <span>{linkBusy ? 'Creating Link...' : 'Generate Online Payment Link'}</span>
              </button>
            )}
            {isSafeGatewayUrl && (
              <a
                href={gatewayUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`${styles.btn} ${styles.btnTintCyan} ${styles.btnSm}`}
                style={{ textDecoration: 'none' }}
              >
                <ExternalLink size={13} />
                <span>Open Payment Link</span>
              </a>
            )}
            {fineId && linkUrl.startsWith('https://') && (
              <button
                type="button"
                className={`${styles.btn} ${styles.btnTintEmerald} ${styles.btnSm}`}
                disabled={verifyBusy}
                onClick={handleVerifyPayment}
              >
                <CheckCircle2 size={13} />
                <span>{verifyBusy ? 'Checking...' : 'Verify Gateway Paid'}</span>
              </button>
            )}
          </div>
        </div>

        <div className={styles.modalFooter}>
          <button type="button" className={`${styles.btn} ${styles.btnOutline}`} onClick={onClose}>
            Close
          </button>
          {onMarkPaidViaUpi && (
            <button
              type="button"
              className={`${styles.btn} ${styles.btnSuccess}`}
              disabled={linkBusy || verifyBusy}
              onClick={async () => {
                if(paymentSaving.current)return;paymentSaving.current=true;setVerifyBusy(true);setPaymentError('');
                try{await onMarkPaidViaUpi();onClose();}
                catch(error:any){setPaymentError(error.message || 'Unable to confirm payment.');}
                finally{paymentSaving.current=false;setVerifyBusy(false);}
              }}
            >
              Confirm UPI Received
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
