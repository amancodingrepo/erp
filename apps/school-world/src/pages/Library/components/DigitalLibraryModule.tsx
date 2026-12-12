import { FormEvent, useState } from 'react';
import { BookOpenCheck, ExternalLink, FileText, Plus, Search, Users, X } from 'lucide-react';
import { DigitalFormat, DigitalResource, formatShortDate, TODAY_ISO } from '../types';
import { getPillToneClass, GuideButton } from './ModuleShared';
import styles from './LibraryStyles.module.css';

interface DigitalLibraryModuleProps {
  resources: DigitalResource[];
  onNotify?: (message: string) => void;
  onAccessResource: (id: number) => Promise<unknown>;
  onCloseResource?: (id: number) => Promise<unknown>;
  onAddResource: (res: Omit<DigitalResource, 'id' | 'code'>) => void;
}

export function DigitalLibraryModule({
  resources,
  onNotify,
  onAccessResource,
  onCloseResource,
  onAddResource,
}: DigitalLibraryModuleProps) {
  const [search, setSearch] = useState('');
  const [formatFilter, setFormatFilter] = useState<'All' | DigitalFormat>('All');
  const [previewTarget, setPreviewTarget] = useState<DigitalResource | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  const [accessUrl, setAccessUrl] = useState('');
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [category, setCategory] = useState('');
  const [format, setFormat] = useState<DigitalFormat>('PDF E-Book');
  const [fileSize, setFileSize] = useState('');
  const [seats, setSeats] = useState('');

  const filtered = resources.filter((r) => {
    if (formatFilter !== 'All' && r.format !== formatFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      r.title.toLowerCase().includes(q) ||
      r.author.toLowerCase().includes(q) ||
      r.code.toLowerCase().includes(q) ||
      r.category.toLowerCase().includes(q)
    );
  });

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    try {
    if (!title.trim()) return;
    await onAddResource({
      title: title.trim(),
      author: author.trim(),
      category: category.trim(),
      format,
      fileSize: fileSize.trim(),
      licenseSeats: Number(seats),
      activeUsers: 0,
      downloads: 0,
      addedDate: TODAY_ISO,
      accessUrl: accessUrl.trim(),
    });
    setShowAdd(false);
    setTitle('');
    setAuthor('');
    } catch { /* The controller displays the server error; retain this form. */ }
  };

  return (
    <div className={styles.modulePage}>
      <div className={styles.topHeaderRow}>
        <div className={styles.pageHeadingGroup}>
          <h1 className={styles.pageTitle}>Digital E-Library &amp; Institutional Repository</h1>
          <p className={styles.pageSub}>
            E-books, research papers, video lectures, declared licenses, and recorded reads
          </p>
        </div>
        <div className={styles.actionsWrap}>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnPrimary}`}
            onClick={() => setShowAdd(true)}
          >
            <Plus size={15} />
            <span>Upload E-Resource</span>
          </button>
        </div>
      </div>

      <div className={styles.filterRoot}>
        <div className={styles.filterCard}>
          <div className={styles.searchWrap}>
            <Search className={styles.searchIcon} />
            <input
              className={styles.searchInput}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search e-books, papers, authors..."
            />
          </div>
          <select
            className={styles.filterSelect}
            value={formatFilter}
            onChange={(e) => setFormatFilter(e.target.value as 'All' | DigitalFormat)}
          >
            <option value="All">All Formats</option>
            <option value="PDF E-Book">PDF E-Book</option>
            <option value="EPUB">EPUB</option>
            <option value="Research Paper">Research Paper</option>
            <option value="Video Course">Video Course</option>
            <option value="Audiobook">Audiobook</option>
          </select>
        </div>
        <GuideButton
          title="Digital Repository Guide"
          steps={[
            'View declared license allowances and recorded reads per title.',
            'Click Open Reader to record access and open the saved resource URL.',
          ]}
        />
      </div>

      <div className={styles.summaryBar}>
        <span className={styles.summaryStrong}>{filtered.length} digital resources</span>
        <span className={styles.divider}>|</span>
        <span>
          Total Views:{' '}
          <span className={styles.summaryNavy}>
            {filtered.reduce((s, r) => s + r.downloads, 0)}
          </span>
        </span>
        <span>
          Declared Licensed Seats:{' '}
          <span className={styles.summaryGreen}>
            {filtered.reduce((s, r) => s + r.licenseSeats, 0)}
          </span>
        </span>
      </div>

      <div className="row g-2">
        {filtered.map((res) => {
          const totalDeclaredSeats = filtered.reduce((sum, resource) => sum + resource.licenseSeats, 0);
          const seatPct = totalDeclaredSeats > 0 ? Math.round(res.licenseSeats / totalDeclaredSeats * 100) : 0;
          return (
            <div key={res.id} className="col-12 col-md-6">
              <div className={styles.cardBox} style={{ height: '100%' }}>
                <div className={styles.cardBoxBody}>
                  <div className="d-flex justify-content-between align-items-start gap-2 mb-2">
                    <div>
                      <div className={styles.cellSub}>
                        {res.code} · {res.category} · {res.fileSize}
                      </div>
                      <h3 style={{ margin: '2px 0', fontSize: 14, fontWeight: 600 }}>
                        {res.title}
                      </h3>
                      <div className={styles.cellSub}>{res.author}</div>
                    </div>
                    <span className={getPillToneClass('indigo')}>{res.format}</span>
                  </div>

                  <div className="mb-2">
                    <div className="d-flex justify-content-between mb-1" style={{ fontSize: 11 }}>
                      <span className={styles.cellSub}>
                        <Users size={11} style={{ verticalAlign: '-1px', marginRight: 4 }} />
                        Declared Seats: {res.licenseSeats}
                      </span>
                      <span className={styles.cellSub}>{seatPct}% of declared seats</span>
                    </div>
                    <div style={{ height: 5, borderRadius: 9999, backgroundColor: '#f1f5f9', overflow: 'hidden' }}>
                      <div
                        style={{
                          width: `${seatPct}%`,
                          height: '100%',
                          backgroundColor: seatPct > 85 ? '#f59e0b' : '#4f46e5',
                          borderRadius: 9999,
                        }}
                      />
                    </div>
                  </div>

                  <div
                    className="d-flex flex-wrap justify-content-between align-items-center pt-2"
                    style={{ borderTop: '1px solid #f1f5f9' }}
                  >
                    <div className={styles.cellSub}>
                      <FileText size={12} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                      {res.downloads} views · Added {formatShortDate(res.addedDate)}
                    </div>
                    <button
                      type="button"
                      className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                      onClick={async () => {
                        const reader = window.open('about:blank', '_blank');
                        if (!reader) { onNotify?.('Reader popup was blocked. Allow popups for this site and retry.'); return; }
                        reader.opener = null;
                        try {
                          const result = await onAccessResource(res.id) as { accessUrl?: string } | undefined;
                          const access = new URL(result?.accessUrl || res.accessUrl);
                          if (access.protocol !== 'https:' || access.username || access.password) {
                            reader.close();
                            onNotify?.('The saved resource URL is not a secure HTTPS address.');
                            return;
                          }
                          reader.location.replace(access.href);
                          setPreviewTarget(res);
                        } catch { reader.close(); /* Controller reports access errors. */ }
                      }}
                    >
                      <ExternalLink size={12} />
                      <span>Open Reader</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {previewTarget && (
        <div className={styles.backdrop} role="dialog" aria-modal="true">
          <div className={`${styles.modal} ${styles.modalWide}`}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>
                <BookOpenCheck size={16} style={{ verticalAlign: '-2px', marginRight: 6 }} />
                {previewTarget.title}
              </h3>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={async () => { try { await onCloseResource?.(previewTarget.id); setPreviewTarget(null); } catch { /* Controller reports errors. */ } }}
              >
                <X size={16} />
              </button>
            </div>
            <div className={styles.modalBody}>
              <div className="d-flex flex-wrap justify-content-between gap-2">
                <div className={styles.cellSub}>
                  {previewTarget.code} · {previewTarget.author} · {previewTarget.category}
                </div>
                <span className={getPillToneClass('indigo')}>{previewTarget.format}</span>
              </div>
              <div
                style={{
                  border: '1px solid #e2e8f0',
                  borderRadius: 8,
                  padding: 16,
                  backgroundColor: '#f8fafc',
                }}
              >
                <div className={styles.cellPrimary} style={{ marginBottom: 6 }}>
                  Repository Document Viewer Session
                </div>
                <p style={{ margin: '0 0 8px', fontSize: 12.5, color: '#475569', lineHeight: 1.6 }}>
                  Database resource access recorded for <strong>{previewTarget.title}</strong>.
                  File format: {previewTarget.format} ({previewTarget.fileSize}). License allowance is shown from database settings.
                </p>
                <div className={styles.cellSub}>
                  Access URL: {previewTarget.accessUrl} · Total cumulative views:{' '}
                  {resources.find(resource => resource.id === previewTarget.id)?.downloads ?? previewTarget.downloads}
                </div>
              </div>
            </div>
            <div className={styles.modalFooter}>
              <span className={styles.cellSub}>Resource access recorded</span>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnPrimary}`}
                onClick={async () => { try { await onCloseResource?.(previewTarget.id); setPreviewTarget(null); } catch { /* Controller reports errors. */ } }}
              >
                Close Reader
              </button>
            </div>
          </div>
        </div>
      )}

      {showAdd && (
        <div className={styles.backdrop} role="dialog" aria-modal="true">
          <form className={styles.modal} onSubmit={handleSave}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>Add Digital Resource</h3>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={() => setShowAdd(false)}
              >
                <X size={16} />
              </button>
            </div>
            <div className={styles.modalBody}>
              <div className="row g-2">
                <div className="col-12">
                  <label className={styles.fieldLabel}>Title *</label>
                  <input
                    className={styles.input}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    required
                  />
                </div>
                <div className="col-12">
                  <label className={styles.fieldLabel}>Resource URL *</label>
                  <input type="url" className={styles.input} value={accessUrl} onChange={e => setAccessUrl(e.target.value)} required />
                </div>
                <div className="col-6">
                  <label className={styles.fieldLabel}>Author / Faculty</label>
                  <input
                    className={styles.input}
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                  />
                </div>
                <div className="col-6">
                  <label className={styles.fieldLabel}>Format</label>
                  <select
                    className={styles.select}
                    value={format}
                    onChange={(e) => setFormat(e.target.value as DigitalFormat)}
                  >
                    <option value="PDF E-Book">PDF E-Book</option>
                    <option value="EPUB">EPUB</option>
                    <option value="Research Paper">Research Paper</option>
                    <option value="Video Course">Video Course</option>
                    <option value="Audiobook">Audiobook</option>
                  </select>
                </div>
                <div className="col-4">
                  <label className={styles.fieldLabel}>Category</label>
                  <input
                    className={styles.input}
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                  />
                </div>
                <div className="col-4">
                  <label className={styles.fieldLabel}>File Size</label>
                  <input
                    className={styles.input}
                    value={fileSize}
                    onChange={(e) => setFileSize(e.target.value)}
                  />
                </div>
                <div className="col-4">
                  <label className={styles.fieldLabel}>License Seats</label>
                  <input
                    type="number"
                    className={styles.input}
                    value={seats}
                    min={1}
                    step={1}
                    required
                    onChange={(e) => setSeats(e.target.value)}
                  />
                </div>
              </div>
            </div>
            <div className={styles.modalFooter}>
              <span />
              <div className="d-flex gap-2">
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnOutline}`}
                  onClick={() => setShowAdd(false)}
                >
                  Cancel
                </button>
                <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`}>
                  Publish E-Resource
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
