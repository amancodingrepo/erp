import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { LibraryModuleId } from '../types';
import {
  buildWalkthroughPdfDoc,
  getGuidePreview,
  GuideLang,
  MODULE_GUIDES,
  ModuleGuideItem,
} from './walkthroughPdf';
import styles from './LibraryStyles.module.css';

interface WalkthroughModuleProps {
  data:any;
  onNavigate: (id: LibraryModuleId) => void;
  onNotify: (msg: string) => void;
}

// Visual Miniature UI Preview Card inside the React Walkthrough UI
function ScreenPreviewMockup({ guide, activeStep, data }: { guide: ModuleGuideItem; activeStep: number; data: any }) {
  const preview = getGuidePreview(data);
  const stepHighlight = activeStep % 4;
  return (
    <div
      style={{
        border: '1px solid #cbd5e1',
        borderRadius: 10,
        backgroundColor: '#f8fafc',
        overflow: 'hidden',
        boxShadow: '0 4px 14px rgba(15, 23, 42, 0.08)',
      }}
    >
      {/* Mini App Window Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '7px 12px',
          backgroundColor: '#ffffff',
          borderBottom: '1px solid #e2e8f0',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 8, height: 8, borderRadius: 99, backgroundColor: '#ef4444', display: 'inline-block' }} />
          <span style={{ width: 8, height: 8, borderRadius: 99, backgroundColor: '#f59e0b', display: 'inline-block' }} />
          <span style={{ width: 8, height: 8, borderRadius: 99, backgroundColor: '#16a34a', display: 'inline-block' }} />
          <span style={{ marginLeft: 6, fontSize: 11, fontWeight: 700, color: '#0f172a' }}>
            {preview.libraryName} · {guide.title}
          </span>
        </div>
        <span
          style={{
            fontSize: 10,
            fontWeight: 600,
            padding: '2px 7px',
            borderRadius: 99,
            backgroundColor: '#eef2ff',
            color: '#1e2978',
          }}
        >
          Module {guide.order}/{MODULE_GUIDES.length}
        </span>
      </div>

      {/* Mini App Body */}
      <div style={{ display: 'flex', minHeight: 220 }}>
        {/* Mini Sidebar */}
        <div
          style={{
            width: 82,
            backgroundColor: '#ffffff',
            borderRight: '1px solid #e2e8f0',
            padding: '8px 6px',
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            flexShrink: 0,
          }}
        >
          <div style={{ fontSize: 8.5, fontWeight: 700, color: '#64748b', marginBottom: 2 }}>MENU</div>
          {MODULE_GUIDES.slice(
            Math.max(0, Math.min(MODULE_GUIDES.length - 6, guide.order - 3)),
            Math.max(6, Math.min(MODULE_GUIDES.length, guide.order + 3))
          ).map((m) => {
            const isCurr = m.id === guide.id;
            return (
              <div
                key={m.id}
                style={{
                  fontSize: 8.5,
                  fontWeight: isCurr ? 700 : 500,
                  padding: '4px 5px',
                  borderRadius: 5,
                  backgroundColor: isCurr ? '#eef2ff' : 'transparent',
                  color: isCurr ? '#1e2978' : '#64748b',
                  borderLeft: isCurr ? `2.5px solid ${guide.accent}` : '2.5px solid transparent',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {m.order}. {m.title.split(' ')[0]}
              </div>
            );
          })}
        </div>

        {/* Mini Workspace Canvas */}
        <div style={{ flex: 1, padding: 10, display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
          {/* Mini Header + Action Buttons */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#0f172a' }}>{guide.title}</div>
              <div style={{ fontSize: 9.5, color: '#64748b' }}>{guide.section}</div>
            </div>
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              {guide.keyButtons.slice(0, 3).map((btn, idx) => (
                <span
                  key={btn}
                  style={{
                    fontSize: 9,
                    fontWeight: 600,
                    padding: '3px 7px',
                    borderRadius: 5,
                    backgroundColor: idx === 0 ? '#1e2978' : '#ffffff',
                    color: idx === 0 ? '#ffffff' : '#334155',
                    border: idx === 0 ? '1px solid #1e2978' : '1px solid #cbd5e1',
                    outline: stepHighlight === idx ? `2px solid ${guide.accent}` : 'none',
                    outlineOffset: 1,
                  }}
                >
                  {btn}
                </span>
              ))}
            </div>
          </div>

          {/* Screen-specific Visual Preview */}
          {guide.previewKind === 'dashboard' && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 5 }}>
                {preview.kpis.map((k) => (
                  <div key={k.l} style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 6, padding: '5px 7px' }}>
                    <div style={{ fontSize: 7.5, color: '#64748b', fontWeight: 600 }}>{k.l}</div>
                    <div style={{ fontSize: 13, fontWeight: 800, color: k.c }}>{k.v}</div>
                  </div>
                ))}
              </div>
              <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 6, padding: '6px 8px', fontSize: 9, color: '#334155' }}>
                <strong>Desk Alerts:</strong> Ready Holds: <span style={{ color: '#16a34a', fontWeight: 700 }}>{preview.readyHolds}</span> · Pending POs:{' '}
                <span style={{ color: '#4f46e5', fontWeight: 700 }}>{preview.pendingPOs}</span> · Expiring Journals:{' '}
                <span style={{ color: '#ea580c', fontWeight: 700 }}>{preview.expiringSerials}</span>
              </div>
            </>
          )}

          {guide.previewKind === 'racks' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 6 }}>
              {preview.racks.length === 0 && <span style={{ fontSize: 9, color: '#64748b' }}>No saved racks</span>}
              {preview.racks.slice(0, 4).map((r) => (
                <div key={r.code} style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 6, padding: 7 }}>
                  <div style={{ fontSize: 9.5, fontWeight: 700, color: '#0f172a' }}>{r.code}</div>
                  <div style={{ fontSize: 8.5, color: '#64748b', marginBottom: 4 }}>{r.books}</div>
                  <div style={{ height: 5, background: '#f1f5f9', borderRadius: 99, overflow: 'hidden' }}>
                    <div style={{ width: `${r.pct}%`, height: '100%', background: r.color }} />
                  </div>
                </div>
              ))}
            </div>
          )}

          {guide.previewKind === 'reading-room' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 5 }}>
              {preview.seats.length === 0 && <span style={{ fontSize: 9, color: '#64748b' }}>No saved seats</span>}
              {preview.seats.map((seat: any, idx: number) => {
                const occ = ['Occupied', 'Reserved'].includes(seat.status);
                const maint = seat.status === 'Maintenance';
                return (
                  <div
                    key={idx}
                    style={{
                      background: maint ? '#fef2f2' : occ ? '#eef2ff' : '#f0fdf4',
                      border: `1px solid ${maint ? '#fecaca' : occ ? '#c7d2fe' : '#bbf7d0'}`,
                      borderRadius: 6,
                      padding: '6px 5px',
                      textAlign: 'center',
                    }}
                  >
                    <div style={{ fontSize: 9.5, fontWeight: 700, color: '#0f172a' }}>{seat.seatCode}</div>
                    <div style={{ fontSize: 8, fontWeight: 600, color: maint ? '#dc2626' : occ ? '#4f46e5' : '#16a34a' }}>
                      {seat.status}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {guide.previewKind === 'reports' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: 6 }}>
              <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 6, padding: 8 }}>
                <div style={{ fontSize: 9, fontWeight: 700, color: '#0f172a', marginBottom: 6 }}>Monthly Circulation</div>
                <div style={{ display: 'flex', alignItems: 'flex-end', gap: 5, height: 68 }}>
                  {preview.months.length === 0 && <span style={{ fontSize: 9, color: '#64748b' }}>No circulation records</span>}
                  {preview.months.map((point, i) => (
                    <div
                      key={point.month}
                      title={`${point.month}: ${point.count} issues`}
                      style={{
                        flex: 1,
                        height: `${point.count / preview.maxMonth * 100}%`,
                        borderRadius: '3px 3px 0 0',
                        backgroundColor: i % 2 === 0 ? '#1e2978' : '#0ea5e9',
                      }}
                    />
                  ))}
                </div>
              </div>
              <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 6, padding: 8, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 4 }}>
                <div style={{ fontSize: 8.5, color: '#64748b' }}>Collection Value</div>
                <div style={{ fontSize: 13, fontWeight: 800, color: '#1e2978' }}>{preview.collectionValue}</div>
                <div style={{ fontSize: 8.5, color: '#64748b' }}>Fine Recovery</div>
                <div style={{ fontSize: 12, fontWeight: 800, color: '#16a34a' }}>{preview.recovery}</div>
              </div>
            </div>
          )}

          {!['dashboard', 'racks', 'reading-room', 'reports'].includes(guide.previewKind) && (
            <>
              {/* Filter Bar */}
              <div
                style={{
                  background: '#fff',
                  border: '1px solid #e2e8f0',
                  borderRadius: 6,
                  padding: '5px 8px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: 9,
                  color: '#64748b',
                }}
              >
                <span>Search records, ID, barcode...</span>
                <span style={{ padding: '2px 6px', borderRadius: 4, background: '#f1f5f9', color: '#334155', fontWeight: 600 }}>
                  Filter: All
                </span>
              </div>
              {/* Data Table Mockup */}
              <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 6, overflow: 'hidden' }}>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1.6fr 1fr 0.9fr',
                    padding: '5px 8px',
                    background: '#f8fafc',
                    borderBottom: '1px solid #e2e8f0',
                    fontSize: 8.5,
                    fontWeight: 700,
                    color: '#64748b',
                  }}
                >
                  <span>RECORD / TITLE</span>
                  <span>DETAILS</span>
                  <span style={{ textAlign: 'right' }}>STATUS</span>
                </div>
                {!(preview.rows[guide.id] || []).length && <div style={{ padding: '5px 8px', fontSize: 9, color: '#64748b' }}>No saved records</div>}
                {(preview.rows[guide.id] || []).slice(0, 3).map((record, row) => (
                  <div
                    key={row}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1.6fr 1fr 0.9fr',
                      padding: '5px 8px',
                      borderBottom: row < 2 ? '1px solid #f1f5f9' : 'none',
                      fontSize: 9,
                      alignItems: 'center',
                    }}
                  >
                    <span style={{ fontWeight: 600, color: '#0f172a' }}>
                      {record.title}
                    </span>
                    <span style={{ color: '#64748b' }}>
                      {record.detail}
                    </span>
                    <span style={{ textAlign: 'right' }}>
                      <span
                        style={{
                          fontSize: 8,
                          fontWeight: 700,
                          padding: '2px 6px',
                          borderRadius: 99,
                          backgroundColor: row === 0 ? '#dcfce7' : row === 1 ? '#dbeafe' : '#fef3c7',
                          color: row === 0 ? '#15803d' : row === 1 ? '#1d4ed8' : '#b45309',
                        }}
                      >
                        {record.status}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function WalkthroughModule({ data, onNavigate, onNotify }: WalkthroughModuleProps) {
  const [tab, setTab] = useState<'player' | 'manual'>('player');
  const [lang, setLang] = useState<GuideLang>('hinglish');
  const [currentIdx, setCurrentIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [intervalSec, setIntervalSec] = useState(15);
  const [progressPct, setProgressPct] = useState(0);
  const [activeStepTick, setActiveStepTick] = useState(0);
  const [exportingPdf, setExportingPdf] = useState(false);

  const currentGuide = MODULE_GUIDES[currentIdx];

  // Auto-play video-style slideshow timer
  useEffect(() => {
    if (tab !== 'player' || !isPlaying) return;
    const stepMs = 100;
    const totalMs = intervalSec * 1000;
    let elapsed = 0;
    setProgressPct(0);

    const timer = window.setInterval(() => {
      elapsed += stepMs;
      const pct = Math.min(100, (elapsed / totalMs) * 100);
      setProgressPct(pct);
      setActiveStepTick(Math.floor((elapsed / totalMs) * 4));
      if (elapsed >= totalMs) {
        elapsed = 0;
        setCurrentIdx((prev) => (prev + 1) % MODULE_GUIDES.length);
      }
    }, stepMs);

    return () => window.clearInterval(timer);
  }, [tab, isPlaying, intervalSec, currentIdx]);

  const lifecycleNodes = useMemo(
    () => [
      { id: 'acquisitions' as LibraryModuleId, label: '1. Purchase / CSV' },
      { id: 'catalog' as LibraryModuleId, label: '2. Catalog & Barcodes' },
      { id: 'racks' as LibraryModuleId, label: '3. Racks & Shelves' },
      { id: 'members' as LibraryModuleId, label: '4. Members & Cards' },
      { id: 'circulation' as LibraryModuleId, label: '5. Issue & Return' },
      { id: 'fines' as LibraryModuleId, label: '6. Fines & Receipts' },
      { id: 'audit' as LibraryModuleId, label: '7. Audit & Binding' },
      { id: 'reports' as LibraryModuleId, label: '8. Reports & Analytics' },
    ],
    []
  );

  const handleDownloadPdf = () => {
    setExportingPdf(true);
    try {
      const doc = buildWalkthroughPdfDoc(lang, data);
      const totalPages = 1 + Math.ceil(MODULE_GUIDES.length / 2);
      const fileName =
        lang === 'hindi'
          ? 'School-World-Walkthrough-Guide-Hindi.pdf'
          : lang === 'hinglish'
            ? 'School-World-Walkthrough-Guide-Hinglish.pdf'
            : 'School-World-Walkthrough-Guide-English.pdf';
      doc.save(fileName);
      onNotify(`Downloaded ${fileName} (${totalPages}-page illustrated PDF)`);
    } finally {
      setExportingPdf(false);
    }
  };

  const activeSummary =
    lang === 'hindi'
      ? currentGuide.summaryHindi
      : lang === 'hinglish'
        ? currentGuide.summaryHi
        : currentGuide.summaryEn;
  const activeSteps =
    lang === 'hindi'
      ? currentGuide.stepsHindi
      : lang === 'hinglish'
        ? currentGuide.stepsHi
        : currentGuide.stepsEn;

  const flowBtnClasses = [
    styles.btnTintBlue,
    styles.btnTintEmerald,
    styles.btnTintCyan,
    styles.btnTintViolet,
    styles.btnTintAmber,
    styles.btnTintBlue,
    styles.btnTintEmerald,
    styles.btnTintViolet,
  ];

  return (
    <div className={styles.modulePage}>
      {/* Top Header */}
      <div className={styles.topHeaderRow}>
        <div className={styles.pageHeadingGroup}>
          <h1 className={styles.pageTitle}>System Walkthrough &amp; PDF Guide</h1>
          <p className={styles.pageSub}>
            Interactive video-style tour of all {MODULE_GUIDES.length} library modules (Hinglish, English &amp; हिंदी) + 1-click PDF manual
          </p>
        </div>

        <div className={styles.actionsWrap} style={{ gap: 8, flexWrap: 'wrap' }}>
          <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnSm} ${lang === 'hinglish' ? styles.btnInfo : styles.btnTintBlue}`}
              onClick={() => setLang('hinglish')}
            >
              Hinglish Guide
            </button>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnSm} ${lang === 'english' ? styles.btnViolet : styles.btnTintViolet}`}
              onClick={() => setLang('english')}
            >
              English
            </button>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnSm} ${lang === 'hindi' ? styles.btnAmber : styles.btnTintAmber}`}
              onClick={() => setLang('hindi')}
            >
              हिंदी (Hindi)
            </button>
          </div>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnSuccess}`}
            disabled={exportingPdf}
            onClick={handleDownloadPdf}
          >
            <Download size={14} />
            <span>{exportingPdf ? 'Generating PDF...' : 'Download PDF with Previews'}</span>
          </button>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className={styles.filterRoot}>
        <div className={styles.filterCard}>
          <div style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnSm} ${tab === 'player' ? styles.btnPrimary : styles.btnTintBlue}`}
              onClick={() => setTab('player')}
            >
              Video-Style Guided Tour (Auto-Play)
            </button>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnSm} ${tab === 'manual' ? styles.btnViolet : styles.btnTintViolet}`}
              onClick={() => setTab('manual')}
            >
              All {MODULE_GUIDES.length} Modules Visual Manual
            </button>
          </div>
          <span className={styles.cellSub}>
            {lang === 'hindi'
              ? 'स्क्रीन प्रीव्यू और चरण-दर-चरण गाइड देखने के लिए नीचे किसी भी मॉड्यूल पर क्लिक करें'
              : 'Click any module below to preview its screen, workflow steps, or open it live'}
          </span>
        </div>
      </div>

      {/* End-to-End Workflow Bar */}
      <div className={styles.summaryBar} style={{ flexWrap: 'wrap', gap: 6 }}>
        <span className={styles.summaryStrong}>
          {lang === 'hindi' ? 'संपूर्ण कार्यप्रवाह:' : 'Full Flow:'}
        </span>
        {lifecycleNodes.map((n, idx) => (
          <span key={n.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <button
              type="button"
              className={`${styles.btn} ${flowBtnClasses[idx % flowBtnClasses.length]} ${styles.btnSm}`}
              style={{ height: 24, padding: '0 8px', fontSize: 11 }}
              onClick={() => onNavigate(n.id)}
            >
              <span>{n.label}</span>
            </button>
            {idx < lifecycleNodes.length - 1 && <ArrowRight size={11} style={{ color: '#94a3b8' }} />}
          </span>
        ))}
      </div>

      {tab === 'player' && (
        <div className={styles.cardBox}>
          {/* Video Player Controls Header */}
          <div className={styles.cardBoxHeader} style={{ flexWrap: 'wrap', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`${styles.btn} ${isPlaying ? styles.btnAmber : styles.btnSuccess} ${styles.btnSm}`}
                onClick={() => setIsPlaying((p) => !p)}
              >
                {isPlaying ? <Pause size={13} /> : <Play size={13} />}
                <span>{isPlaying ? 'Pause Tour' : 'Play Tour'}</span>
              </button>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnTintBlue} ${styles.btnSm}`}
                onClick={() => {
                  setProgressPct(0);
                  setCurrentIdx((p) => (p - 1 + MODULE_GUIDES.length) % MODULE_GUIDES.length);
                }}
              >
                <ChevronLeft size={14} />
                <span>Prev</span>
              </button>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnTintEmerald} ${styles.btnSm}`}
                onClick={() => {
                  setProgressPct(0);
                  setCurrentIdx((p) => (p + 1) % MODULE_GUIDES.length);
                }}
              >
                <span>Next</span>
                <ChevronRight size={14} />
              </button>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnTintAmber} ${styles.btnSm}`}
                onClick={() => {
                  setCurrentIdx(0);
                  setProgressPct(0);
                  setIsPlaying(true);
                }}
              >
                <RotateCcw size={12} />
                <span>Restart</span>
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className={styles.cellSub}>Slide Speed:</span>
              {[9, 15, 22].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  className={`${styles.btn} ${intervalSec === sec ? styles.btnViolet : styles.btnTintViolet} ${styles.btnSm}`}
                  onClick={() => setIntervalSec(sec)}
                >
                  {sec}s
                </button>
              ))}
              <button
                type="button"
                className={`${styles.btn} ${styles.btnTeal} ${styles.btnSm}`}
                onClick={() => onNavigate(currentGuide.id)}
              >
                <ExternalLink size={13} />
                <span>Open Live Module</span>
              </button>
            </div>
          </div>

          {/* Progress Bar */}
          <div style={{ height: 4, width: '100%', backgroundColor: '#e2e8f0' }}>
            <div
              style={{
                width: `${isPlaying ? progressPct : ((currentIdx + 1) / MODULE_GUIDES.length) * 100}%`,
                height: '100%',
                backgroundColor: currentGuide.accent,
                transition: 'width 0.1s linear',
              }}
            />
          </div>

          <div className={styles.cardBoxBody}>
            <div className="row g-3 align-items-stretch">
              {/* Left: Live Visual Screen Preview */}
              <div className="col-12 col-lg-6">
                <ScreenPreviewMockup guide={currentGuide} activeStep={activeStepTick} data={data} />
                <div style={{ marginTop: 10, display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                  <span className={styles.cellSub} style={{ fontWeight: 600 }}>
                    Key Actions:
                  </span>
                  {currentGuide.keyButtons.map((kb) => (
                    <span key={kb} className={`${styles.pill} ${styles.pillSlate}`}>
                      {kb}
                    </span>
                  ))}
                </div>
              </div>

              {/* Right: What It Does + Step-by-Step Guide */}
              <div className="col-12 col-lg-6 d-flex flex-column justify-content-between">
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                    <span
                      style={{
                        padding: '2px 8px',
                        borderRadius: 99,
                        fontSize: 11,
                        fontWeight: 700,
                        backgroundColor: '#eef2ff',
                        color: currentGuide.accent,
                      }}
                    >
                      Chapter {currentGuide.order} of {MODULE_GUIDES.length} · {currentGuide.section}
                    </span>
                  </div>

                  <h2 style={{ fontSize: 18, fontWeight: 700, color: '#0f172a', marginBottom: 6 }}>
                    {currentGuide.title}
                  </h2>

                  <p style={{ fontSize: 13, lineHeight: '20px', color: '#334155', marginBottom: 14 }}>
                    {activeSummary}
                  </p>

                  <div
                    style={{
                      fontSize: 11.5,
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.03em',
                      color: '#64748b',
                      marginBottom: 8,
                    }}
                  >
                    {lang === 'hindi'
                      ? 'कैसे उपयोग करें (चरण-दर-चरण):'
                      : lang === 'hinglish'
                        ? 'Kaise Use Karein (Step-by-Step):'
                        : 'How To Use (Step-by-Step):'}
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {activeSteps.map((st, idx) => {
                      const isHighlighted = isPlaying && activeStepTick % 4 === idx;
                      return (
                        <div
                          key={idx}
                          style={{
                            display: 'flex',
                            alignItems: 'flex-start',
                            gap: 8,
                            padding: '7px 10px',
                            borderRadius: 8,
                            backgroundColor: isHighlighted ? '#eef2ff' : '#f8fafc',
                            border: isHighlighted ? `1px solid ${currentGuide.accent}` : '1px solid #e2e8f0',
                            transition: 'all 0.2s ease',
                          }}
                        >
                          <span
                            style={{
                              width: 20,
                              height: 20,
                              borderRadius: 99,
                              backgroundColor: isHighlighted ? currentGuide.accent : '#1e2978',
                              color: '#ffffff',
                              fontSize: 11,
                              fontWeight: 700,
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                              marginTop: 1,
                            }}
                          >
                            {idx + 1}
                          </span>
                          <span style={{ fontSize: 12.5, lineHeight: '18px', color: '#0f172a' }}>{st}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Slide Footer Navigation */}
                <div
                  style={{
                    marginTop: 14,
                    paddingTop: 10,
                    borderTop: '1px solid #e2e8f0',
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnTintCyan} ${styles.btnSm}`}
                    onClick={() => {
                      const nextIdx = MODULE_GUIDES.findIndex((g) => g.id === currentGuide.nextStepId);
                      if (nextIdx >= 0) {
                        setCurrentIdx(nextIdx);
                        setProgressPct(0);
                      }
                    }}
                  >
                    <Layers size={13} />
                    <span>Next in Flow: {currentGuide.nextStepLabel}</span>
                  </button>
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnInfo} ${styles.btnSm}`}
                    onClick={() => onNavigate(currentGuide.id)}
                  >
                    <Sparkles size={13} />
                    <span>Try {currentGuide.title} Now</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Chapter Timeline Strip */}
            <div style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid #e2e8f0' }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', marginBottom: 8, textTransform: 'uppercase' }}>
                Chapters Timeline (Click any module to jump)
              </div>
              <div className="row g-1">
                {MODULE_GUIDES.map((g, idx) => {
                  const active = idx === currentIdx;
                  return (
                    <div key={g.id} className="col-6 col-sm-4 col-md-3 col-xl-2">
                      <button
                        type="button"
                        onClick={() => {
                          setCurrentIdx(idx);
                          setProgressPct(0);
                        }}
                        style={{
                          width: '100%',
                          textAlign: 'left',
                          padding: '6px 8px',
                          borderRadius: 7,
                          borderTop: active ? `1.5px solid ${g.accent}` : '1px solid #cbd5e1',
                          borderRight: active ? `1.5px solid ${g.accent}` : '1px solid #cbd5e1',
                          borderBottom: active ? `1.5px solid ${g.accent}` : '1px solid #cbd5e1',
                          borderLeft: `3.5px solid ${g.accent}`,
                          backgroundColor: active ? g.accent : '#f8fafc',
                          color: active ? '#ffffff' : '#1e293b',
                          fontSize: 11,
                          fontWeight: active ? 700 : 600,
                          cursor: 'pointer',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          transition: 'all 0.15s ease',
                        }}
                      >
                        {g.order}. {g.title}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'manual' && (
        <div className="row g-3">
          {MODULE_GUIDES.map((guide) => (
            <div key={guide.id} className="col-12 col-xl-6">
              <div className={styles.cardBox} style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
                <div className={styles.cardBoxHeader}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span
                      style={{
                        width: 22,
                        height: 22,
                        borderRadius: 6,
                        backgroundColor: guide.accent,
                        color: '#fff',
                        fontSize: 11,
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {guide.order}
                    </span>
                    <div>
                      <div className={styles.cardBoxTitle}>{guide.title}</div>
                      <div className={styles.cellSub}>{guide.section}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnTeal} ${styles.btnSm}`}
                    onClick={() => onNavigate(guide.id)}
                  >
                    <ExternalLink size={12} />
                    <span>Open Module</span>
                  </button>
                </div>

                <div className={styles.cardBoxBody} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <ScreenPreviewMockup guide={guide} activeStep={0} data={data} />
                  <p style={{ margin: 0, fontSize: 12.5, lineHeight: '18px', color: '#334155' }}>
                    {lang === 'hindi' ? guide.summaryHindi : lang === 'hinglish' ? guide.summaryHi : guide.summaryEn}
                  </p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    {(lang === 'hindi' ? guide.stepsHindi : lang === 'hinglish' ? guide.stepsHi : guide.stepsEn).map(
                      (st, idx) => (
                        <div key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: 6, fontSize: 12, color: '#0f172a' }}>
                          <CheckCircle2 size={13} style={{ color: guide.accent, flexShrink: 0, marginTop: 2 }} />
                          <span>{st}</span>
                        </div>
                      )
                    )}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 'auto', paddingTop: 6 }}>
                    {guide.keyButtons.map((kb) => (
                      <span key={kb} className={`${styles.pill} ${styles.pillSlate}`}>
                        <FileText size={10} style={{ marginRight: 3 }} />
                        {kb}
                      </span>
                    ))}
                    <span className={`${styles.pill} ${styles.pillIndigo}`}>
                      <BookOpen size={10} style={{ marginRight: 3 }} />
                      Next: {guide.nextStepLabel}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
