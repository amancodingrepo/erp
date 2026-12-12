import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Info } from 'lucide-react';
import styles from './LibraryStyles.module.css';

export function exportCsvFile(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | undefined>>
) {
  const csv = [headers, ...rows]
    .map((row) =>
      row.map((cell) => { const value = String(cell ?? ''); const safe = /^[\s]*[=+@-]/.test(value) ? "'" + value : value; return `"${safe.replace(/"/g, '""')}"`; }).join(',')
    )
    .join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

interface GuideButtonProps {
  title: string;
  steps: string[];
}

export function GuideButton({ title, steps }: GuideButtonProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  return (
    <div className={styles.guideWrap} ref={wrapRef}>
      <button
        type="button"
        className={styles.guideBtn}
        title={title}
        aria-label="Guide"
        aria-expanded={open}
        onClick={() => setOpen((p) => !p)}
      >
        <Info size={15} />
        <span className={styles.guideLabel}>Guide</span>
        <ChevronDown size={14} className={styles.guideChevron} />
      </button>
      {open && (
        <div className={styles.guidePopover}>
          <h4 className={styles.guideTitle}>{title}</h4>
          <ol className={styles.guideList}>
            {steps.map((s, idx) => (
              <li key={idx}>{s}</li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

export function getPillToneClass(tone: 'amber' | 'indigo' | 'green' | 'slate' | 'red'): string {
  switch (tone) {
    case 'amber':
      return `${styles.pill} ${styles.pillAmber}`;
    case 'indigo':
      return `${styles.pill} ${styles.pillIndigo}`;
    case 'green':
      return `${styles.pill} ${styles.pillGreen}`;
    case 'red':
      return `${styles.pill} ${styles.pillRed}`;
    default:
      return `${styles.pill} ${styles.pillSlate}`;
  }
}

interface PaginationProps {
  page: number;
  pageSize: number;
  totalCount: number;
  itemLabel: string;
  onPageChange: (nextPage: number) => void;
}

export function ModulePagination({
  page,
  pageSize,
  totalCount,
  itemLabel,
  onPageChange,
}: PaginationProps) {
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const safePage = Math.min(page, totalPages);
  const start = totalCount === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const end = Math.min(safePage * pageSize, totalCount);

  return (
    <div className={styles.paginationFooter}>
      <div className={styles.paginationSummary}>
        {totalCount === 0 ? (
          `Showing 0 ${itemLabel}`
        ) : (
          <>
            Showing <strong>{start}</strong> to <strong>{end}</strong> of{' '}
            <strong>{totalCount}</strong> {itemLabel}
          </>
        )}
      </div>
      <div className={styles.paginationControls}>
        <button
          type="button"
          className={styles.pageBtn}
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
        >
          Previous
        </button>
        {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
          <button
            key={p}
            type="button"
            className={`${styles.pageBtn} ${p === safePage ? styles.pageBtnActive : ''}`}
            onClick={() => onPageChange(p)}
          >
            {p}
          </button>
        ))}
        <button
          type="button"
          className={styles.pageBtn}
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(safePage + 1)}
        >
          Next
        </button>
      </div>
    </div>
  );
}

// Print a detached copy of the requested document body, excluding navigation/actions.
export function printLibraryDocument(trigger: HTMLElement) {
  const dialog = trigger.closest('[role="dialog"]');
  const scope = dialog || trigger.closest('[class*="modulePage"]');
  if (!scope) return;
  const body = scope.querySelector('[data-library-print]') || (dialog ? scope.querySelector('[class*="modalBody"]') || scope : scope);
  const frame = document.createElement('iframe');
  frame.title = 'Library print document';
  frame.style.cssText = 'position:fixed;width:1px;height:1px;left:-10000px;border:0';
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  if (!doc) { frame.remove(); return; }
  doc.open(); doc.write('<!doctype html><html><head><title>Library document</title></head><body></body></html>'); doc.close();
  const clone = body.cloneNode(true) as HTMLElement;
  const sources = [body, ...Array.from(body.querySelectorAll('*'))];
  const copies = [clone, ...Array.from(clone.querySelectorAll('*'))];
  sources.forEach((source, i) => {
    const target = copies[i] as HTMLElement;
    const style = getComputedStyle(source);
    for (const property of Array.from(style)) target.style.setProperty(property, style.getPropertyValue(property));
  });
  clone.querySelectorAll('button,input,select,textarea,[class*="backdrop"],[class*="guide"]').forEach(el => el.remove());
  clone.style.cssText += ';position:static;overflow:visible;max-height:none;width:100%;height:auto;';
  doc.body.appendChild(clone);
  const sheet = doc.createElement('style');
  sheet.textContent = '@page{margin:12mm} body{font:12px sans-serif;margin:0} *{box-shadow:none!important;overflow:visible!important} table{width:100%!important}';
  doc.head.appendChild(sheet);
  frame.contentWindow?.addEventListener('afterprint', () => frame.remove(), { once: true });
  requestAnimationFrame(() => { frame.contentWindow?.focus(); frame.contentWindow?.print(); });
}
