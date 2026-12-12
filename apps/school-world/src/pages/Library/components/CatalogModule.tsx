import {catalogMetadataValues, totalBookValuation} from '../libraryValues';
import {apiGet} from '../../../api.js';
import { LibraryBarcode } from './LibraryBarcode';
import { printLibraryDocument } from './ModuleShared';
import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Barcode,
  BookOpen,
  Camera,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  FileText,
  FolderTree,
  Globe,
  Layers,
  Plus,
  Printer,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  Book,
  BookCopy,
  CirculationRecord,
  formatINR,
  formatShortDate,
  LibraryRack,
  LibrarySettings,
  LibraryShelf,
  Member,
  TODAY_ISO,
} from '../types';
import {
  buildAccessionRegisterRows,
  exportAccessionRegisterCsv,
  exportAccessionRegisterPdf,
} from './AccessionRegisterPdf';
import { exportBarcodeLabelsPdf } from './BarcodeLabelsPdf';
import { CameraScannerModal } from './CameraScannerModal';
import {
  exportBooksToIso2709,
  exportBooksToMarcXml,
  parseIso2709Bytes,
  parseMarcXml,
  ParsedMarcRecord,
} from './Marc21Utils';
import {
  exportCsvFile,
  getPillToneClass,
  GuideButton,
  ModulePagination,
} from './ModuleShared';
import styles from './LibraryStyles.module.css';

interface SruSearchHit {
  source: string;
  isbn: string;
  title: string;
  subtitle: string;
  author: string;
  publisher: string;
  publishYear: number;
  edition: string;
  callNumber: string;
  category: string;
  pages: number;
  language: string;
}

interface CatalogModuleProps {
  books: Book[];
  circulations: CirculationRecord[];
  members: Member[];
  racks?: LibraryRack[];
  shelves?: LibraryShelf[];
  settings?: LibrarySettings;
  canDeleteBook?: boolean;
  initialRackFilter?: string;
  initialBookDraft?: Partial<Book>;
  onBookDraftConsumed?: () => void;
  onClearInitialRackFilter?: () => void;
  onCreateShelf?: (payload: {
    rackId: number;
    shelfLabel: string;
    levelNumber: number;
    capacity: number;
    subjectFocus: string;
  }) => string | void;
  onNavigateToRacks?: () => void;
  onAddBook: (book: Omit<Book, 'id'>) => void;
  onBulkAddBooks?: (payload: BulkPayload, previewRevision: number) => Promise<unknown>;
  onPreviewBulkBooks?: (payload: BulkPayload) => Promise<any>;
  onPreviewCatalogRecords: (payload:{records:any[],defaultShelf:string}) => Promise<any>;
  onImportCatalogRecords: (payload:{records:any[],defaultShelf:string},revision?:number) => Promise<any>;
  onUpdateBook: (book: Book) => void;
  onDeleteBook: (bookId: number) => void;
  onAddCopy: (bookId: number, copy: BookCopy) => void;
  onIssueBook: (bookId: number, accessionNo?: string) => void;
  onReserveBook: (bookId: number) => void;
  onNotify: (msg: string) => void;
}

interface BulkPayload { csv: string; defaultShelf: string; duplicateMode: 'skip' | 'add-copies'; }

interface ParsedCsvBookRow {
  rowNum: number;
  title: string;
  isbn: string;
  author: string;
  publisher: string;
  category: string;
  callNumber: string;
  rackShelf: string;
  edition: string;
  publishYear: number;
  pages: number;
  price: number | null;
  copies: number;
  language: string;
  isReferenceOnly: boolean;
  description?: string;
  error?: string;
  duplicateBook?: Book;
}

const BULK_CSV_HEADERS = 'title,isbn,author,publisher,category,callNumber,rackShelf,edition,publishYear,pages,price,copies,language,isReferenceOnly,description';

export function CatalogModule({
  books,
  circulations,
  members,
  racks = [],
  shelves = [],
  settings,
  initialRackFilter,
  initialBookDraft,
  onBookDraftConsumed,
  onClearInitialRackFilter,
  onCreateShelf,
  onNavigateToRacks,
  canDeleteBook = false,
  onAddBook,
  onBulkAddBooks,
  onPreviewBulkBooks,
  onPreviewCatalogRecords,
  onImportCatalogRecords,
  onUpdateBook,
  onDeleteBook,
  onAddCopy,
  onIssueBook,
  onReserveBook,
  onNotify,
}: CatalogModuleProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [rackFilter, setRackFilter] = useState('All');
  const [shelfFilter, setShelfFilter] = useState('All');
  const [availFilter, setAvailFilter] = useState<'All' | 'Available' | 'Out'>('All');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [viewMode, setViewMode] = useState<'titles' | 'copies'>('titles');
  const [page, setPage] = useState(1);

  const [detailBookId, setDetailBookId] = useState<number | null>(null);
  const [showBarcodeSheet, setShowBarcodeSheet] = useState<boolean>(false);
  const [showCameraScan, setShowCameraScan] = useState<boolean>(false);
  const [showBookForm, setShowBookForm] = useState<boolean>(false);
  const [editingBook, setEditingBook] = useState<Book | null>(null);
  const [showAddCopyModal, setShowAddCopyModal] = useState<number | null>(null);

  // Quick Create Shelf Modal State (right inside Catalog)
  const [showQuickShelfModal, setShowQuickShelfModal] = useState(false);
  const [qsRackId, setQsRackId] = useState<number>(racks[0]?.id ?? 0);
  const [qsLabel, setQsLabel] = useState('');
  const [qsLevel, setQsLevel] = useState('');
  const [qsCap, setQsCap] = useState('');
  const [qsSubject, setQsSubject] = useState('');
  const [qsErr, setQsErr] = useState<string | null>(null);

  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkCsvText, setBulkCsvText] = useState('');
  const [bulkFileName, setBulkFileName] = useState<string | null>(null);
  const [bulkDefaultShelf, setBulkDefaultShelf] = useState('');
  const [bulkDupMode, setBulkDupMode] = useState<'skip' | 'add-copies'>('skip');
  const [bulkPreview, setBulkPreview] = useState<any>(null);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [bulkPreviewError, setBulkPreviewError] = useState<string | null>(null);
  const [bulkChecking, setBulkChecking] = useState(false);
  const [bulkSaving, setBulkSaving] = useState(false);
  const bulkFileInputRef = useRef<HTMLInputElement>(null);
  const bulkReadVersion = useRef(0);
  const bulkPayload: BulkPayload = useMemo(() => ({csv: bulkCsvText, defaultShelf: bulkDefaultShelf, duplicateMode: bulkDupMode}), [bulkCsvText, bulkDefaultShelf, bulkDupMode]);
  const bulkKey = JSON.stringify(bulkPayload);
  const parsedBulkRows: ParsedCsvBookRow[] = bulkPreview?.key === bulkKey ? bulkPreview.rows : [];
  const bulkSummary = bulkPreview?.key === bulkKey ? bulkPreview.summary : {validNew:0,copyUpdates:0,skippedDup:0,invalid:0,totalCopies:0};

  useEffect(() => {
    let cancelled = false;
    setBulkPreview(null); setBulkPreviewError(null);
    if (!showBulkModal || !bulkCsvText.trim() || !onPreviewBulkBooks) {setBulkChecking(false);return;}
    setBulkChecking(true);
    const timer = window.setTimeout(async () => {
      try {
        const next = await onPreviewBulkBooks(bulkPayload);
        if (!cancelled) setBulkPreview({...next,key:bulkKey});
      } catch (error:any) {if (!cancelled) setBulkPreviewError(error.message || 'Unable to validate CSV.');}
      finally {if (!cancelled) setBulkChecking(false);}
    }, 400);
    return () => {cancelled=true;window.clearTimeout(timer);};
  }, [showBulkModal,bulkKey,books]);

  const openBulkUploadModal = () => {
    bulkReadVersion.current += 1;
    setBulkCsvText('');setBulkFileName(null);setBulkDefaultShelf('');setBulkDupMode('skip');setBulkError(null);setShowBulkModal(true);
  };
  const handleBulkFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]; event.target.value=''; if (!file) return;
    const readVersion = ++bulkReadVersion.current;
    setBulkCsvText('');setBulkPreview(null);setBulkError(null);
    if(file.size>1024*1024){setBulkError('CSV must be 1 MB or smaller.');return;}
    try { const text = await file.text(); if(readVersion===bulkReadVersion.current){setBulkFileName(file.name);setBulkCsvText(text);} }
    catch {if(readVersion===bulkReadVersion.current)setBulkError('Unable to read this CSV file.');}
  };
  const handleDownloadCsvTemplate = () => {
    exportCsvFile('library-bulk-books-template.csv',BULK_CSV_HEADERS.split(','),[]);
    onNotify('Downloaded blank bulk import CSV template');
  };
  const handleConfirmBulkImport = async (event: FormEvent) => {
    event.preventDefault();
    if(!onBulkAddBooks || !bulkPreview || bulkPreview.key!==bulkKey || bulkChecking || bulkSaving || bulkSummary.invalid || bulkSummary.validNew+bulkSummary.copyUpdates===0)return;
    setBulkSaving(true);setBulkError(null);
    try {await onBulkAddBooks(bulkPayload,bulkPreview.revision);setShowBulkModal(false);}
    catch(error:any){setBulkError(error.message || 'Import failed. No records were saved.');}
    finally{setBulkSaving(false);}
  };


  // Module 2: Official Hardbound Accession Register Modal State
  const [showAccessionModal, setShowAccessionModal] = useState(false);
  const [accFromDate, setAccFromDate] = useState('');
  const [accToDate, setAccToDate] = useState('');
  const [accRackFilter, setAccRackFilter] = useState('All');
  const [accStatusFilter, setAccStatusFilter] = useState('All');

  // Module 3: MARC21 (.mrc/.xml) & Z39.50 / SRU Modal State
  const [showMarcModal, setShowMarcModal] = useState(false);
  const [marcTab, setMarcTab] = useState<'sru' | 'import' | 'export'>('sru');
  const [sruQuery, setSruQuery] = useState('');
  const [sruMode, setSruMode] = useState<'title' | 'isbn' | 'author'>('title');
  const [sruLoading, setSruLoading] = useState(false);
  const [sruHits, setSruHits] = useState<SruSearchHit[]>([]);
  const [sruErr, setSruErr] = useState<string | null>(null);
  const [marcParsedRecords, setMarcParsedRecords] = useState<ParsedMarcRecord[]>([]);
  const [marcFileName, setMarcFileName] = useState<string | null>(null);
  const marcFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!initialRackFilter) return;
    const matchedShelf = shelves.find(
      (s) => s.shelfCode.toLowerCase() === initialRackFilter.toLowerCase()
    );
    if (matchedShelf) {
      const parentRack = racks.find((r) => r.id === matchedShelf.rackId);
      setRackFilter(parentRack?.rackCode ?? 'All');
      setShelfFilter(matchedShelf.shelfCode);
    } else {
      setRackFilter(initialRackFilter);
      setShelfFilter('All');
    }
    setPage(1);
  }, [initialRackFilter, shelves, racks]);

  const categories = useMemo(() => {
    const set = new Set<string>(books.map((b) => b.category));
    return ['All', ...Array.from(set).sort()];
  }, [books]);

  const visibleShelves = useMemo(() => {
    if (rackFilter === 'All') return shelves;
    const rk = racks.find((r) => r.rackCode === rackFilter);
    if (!rk) return shelves;
    return shelves.filter((s) => s.rackId === rk.id);
  }, [rackFilter, racks, shelves]);

  const filteredBooks = useMemo(() => {
    const q = search.trim().toLowerCase();
    const qNorm = q.replace(/[\s/]+/g, '');
    return books.filter((b) => {
      if (categoryFilter !== 'All' && b.category !== categoryFilter) return false;
      if (rackFilter !== 'All') {
        const targetRack = rackFilter.toLowerCase();
        const bNorm = b.rackShelf.toLowerCase();
        const inBookRack =
          bNorm === targetRack ||
          bNorm.startsWith(`${targetRack} `) ||
          bNorm.startsWith(`${targetRack}/`);
        const inCopyRack = b.copies.some((c) => {
          const cNorm = c.rackLocation.toLowerCase();
          return (
            cNorm === targetRack ||
            cNorm.startsWith(`${targetRack} `) ||
            cNorm.startsWith(`${targetRack}/`)
          );
        });
        if (!inBookRack && !inCopyRack) return false;
      }
      if (shelfFilter !== 'All') {
        const targetShelf = shelfFilter.toLowerCase();
        const targetShelfNorm = targetShelf.replace(/[\s/]+/g, '');
        const bMatch =
          b.rackShelf.toLowerCase() === targetShelf ||
          b.rackShelf.toLowerCase().replace(/[\s/]+/g, '') === targetShelfNorm;
        const cMatch = b.copies.some(
          (c) =>
            c.rackLocation.toLowerCase() === targetShelf ||
            c.rackLocation.toLowerCase().replace(/[\s/]+/g, '') === targetShelfNorm
        );
        if (!bMatch && !cMatch) return false;
      }
      const avail = b.copies.filter((c) => c.status === 'Available').length;
      if (availFilter === 'Available' && avail === 0) return false;
      if (availFilter === 'Out' && avail > 0) return false;
      if (lowStockOnly && avail > 1) return false;
      if (q) {
        const matchingRackCodes = racks
          .filter(
            (r) =>
              r.rackCode.toLowerCase().includes(q) ||
              r.rackName.toLowerCase().includes(q) ||
              r.wingFloor.toLowerCase().includes(q)
          )
          .map((r) => r.rackCode.toLowerCase());
        const hitRackMeta = matchingRackCodes.some((rc) =>
          b.rackShelf.toLowerCase().startsWith(rc)
        );
        const matchingShelfCodes = shelves
          .filter(
            (s) =>
              s.shelfCode.toLowerCase().includes(q) ||
              s.shelfLabel.toLowerCase().includes(q) ||
              s.subjectFocus.toLowerCase().includes(q) ||
              s.shelfCode.toLowerCase().replace(/[\s/]+/g, '').includes(qNorm)
          )
          .map((s) => s.shelfCode.toLowerCase());
        const hitShelfMeta = matchingShelfCodes.some(
          (sc) => b.rackShelf.toLowerCase() === sc
        );
        const hit =
          b.title.toLowerCase().includes(q) ||
          b.author.toLowerCase().includes(q) ||
          b.isbn.toLowerCase().includes(q) ||
          b.callNumber.toLowerCase().includes(q) ||
          b.rackShelf.toLowerCase().includes(q) ||
          b.rackShelf.toLowerCase().replace(/[\s/]+/g, '').includes(qNorm) ||
          hitRackMeta ||
          hitShelfMeta ||
          b.copies.some(
            (c) =>
              c.accessionNo.toLowerCase().includes(q) ||
              c.barcode.toLowerCase().includes(q) ||
              c.rackLocation.toLowerCase().includes(q) ||
              c.rackLocation.toLowerCase().replace(/[\s/]+/g, '').includes(qNorm)
          );
        if (!hit) return false;
      }
      return true;
    });
  }, [books, racks, shelves, search, categoryFilter, rackFilter, shelfFilter, availFilter, lowStockOnly]);

  const flatCopies = useMemo(() => {
    const rows: Array<{ book: Book; copy: BookCopy }> = [];
    filteredBooks.forEach((b) => {
      b.copies.forEach((c) => rows.push({ book: b, copy: c }));
    });
    return rows;
  }, [filteredBooks]);

  const totals = useMemo(() => {
    let totalCopies = 0;
    let available = 0;
    let issued = 0;
    let repairOrLost = 0;
    const valuation = totalBookValuation(filteredBooks);
    filteredBooks.forEach((b) => {
      totalCopies += b.copies.length;
      b.copies.forEach((c) => {
        if (c.status === 'Available') available += 1;
        else if (c.status === 'Issued') issued += 1;
        else if (c.status === 'Repair' || c.status === 'Lost') repairOrLost += 1;
      });
    });
    return { totalCopies, available, issued, repairOrLost, valuation };
  }, [filteredBooks]);

  const pageSize = 8;
  const activeDetailBook = detailBookId
    ? books.find((b) => b.id === detailBookId) ?? null
    : null;

  // Book Form State
  const [cataloguingPO, setCataloguingPO] = useState(false);
  const [formTitle, setFormTitle] = useState('');
  const [formIsbn, setFormIsbn] = useState('');
  const [formAuthor, setFormAuthor] = useState('');
  const [formPublisher, setFormPublisher] = useState('');
  const [formYear, setFormYear] = useState('');
  const [formEdition, setFormEdition] = useState('');
  const [formCategory, setFormCategory] = useState('');
  const [formLanguage, setFormLanguage] = useState('');
  const [formCallNo, setFormCallNo] = useState('');
  const [formRack, setFormRack] = useState('');
  const [formPages, setFormPages] = useState('');
  const [formPrice, setFormPrice] = useState('');
  const [formCopyCount, setFormCopyCount] = useState('1');
  const [formRefOnly, setFormRefOnly] = useState<boolean | null>(false);
  const [formDesc, setFormDesc] = useState('');
  const [formErr, setFormErr] = useState<string | null>(null);
  const [isbnLookupLoading, setIsbnLookupLoading] = useState(false);
  const catalogRequest = useRef(0);
  const marcSaving = useRef(false);
  const marcReadVersion = useRef(0);
  const [isbnLookupInfo, setIsbnLookupInfo] = useState<string | null>(null);

  // Add Copy Modal State
  const [newAccNo, setNewAccNo] = useState('');
  const [newBarcode, setNewBarcode] = useState('');
  const [newRfidUid, setNewRfidUid] = useState('');
  const [newRackLoc, setNewRackLoc] = useState('');
  const [newCond, setNewCond] = useState<BookCopy['condition']>('Good');

  const openNewBookModal = () => {
    setEditingBook(null);
    setCataloguingPO(false);
    setFormTitle('');
    setFormIsbn('');
    setFormAuthor('');
    setFormPublisher('');
    setFormYear('');
    setFormEdition('');
    setFormCategory('');
    setFormLanguage('');
    setFormCallNo('');
    setFormRack(shelves[0]?.shelfCode || '');
    setFormPages('');
    setFormPrice('');
    setFormCopyCount('1');
    setFormRefOnly(false);
    setFormDesc('');
    setFormErr(null);
    setIsbnLookupInfo(null);
    catalogRequest.current++;
    setIsbnLookupLoading(false);
    setShowBookForm(true);
  };


  useEffect(() => {
    if (!initialBookDraft) return;
    openNewBookModal();
    setCataloguingPO(true);
    setFormCopyCount('0');
    setFormTitle(initialBookDraft.title || '');
    setFormAuthor(initialBookDraft.author || '');
    setFormIsbn(initialBookDraft.isbn || '');
    setFormCategory(initialBookDraft.category || '');
    setFormPrice(initialBookDraft.price == null ? '' : String(initialBookDraft.price));
    if (initialBookDraft.rackShelf !== undefined) setFormRack(initialBookDraft.rackShelf);
    onBookDraftConsumed?.();
  }, [initialBookDraft]);

  const handleFetchIsbnMetadata = async () => {
    const clean = formIsbn.replace(/[^0-9Xx]/g, '').trim();
    if (clean.length !== 10 && clean.length !== 13) {
      setFormErr('Enter a valid 10-digit or 13-digit ISBN before fetching.');
      return;
    }
    setFormErr(null);
    setIsbnLookupInfo(null);
    setIsbnLookupLoading(true);
    const request=++catalogRequest.current;
    try {
      const result = await apiGet(`/library/catalog/isbn-lookup?isbn=${encodeURIComponent(clean)}`);
      if(request!==catalogRequest.current)return;
      const data=result.metadata;
      if(!data)throw new Error('No catalog metadata returned.');
      const values=catalogMetadataValues(data);
      setFormTitle(values.title);setFormAuthor(values.author);setFormPublisher(values.publisher);
      setFormYear(values.year);setFormPages(values.pages);setFormPrice(values.price);
      setFormLanguage(values.language);setFormCategory(values.category);setFormDesc(values.description);
      setFormCallNo(values.callNumber);setFormEdition(values.edition);
      setIsbnLookupInfo(`Auto-filled from ${result.source || 'Catalog API'}`);
      onNotify(`Fetched ISBN ${clean} metadata from ${result.source || 'Catalog API'}`);
    } catch(error:any) {
      if(request===catalogRequest.current)setFormErr(error.message || 'Unable to fetch ISBN metadata.');
    } finally {
      if(request===catalogRequest.current)setIsbnLookupLoading(false);
    }
  };

  const openEditBookModal = (book: Book) => {
    setEditingBook(book);
    setFormTitle(book.title);
    setFormIsbn(book.isbn);
    setFormAuthor(book.author);
    setFormPublisher(book.publisher);
    setFormYear(book.publishYear == null ? '' : String(book.publishYear));
    setFormEdition(book.edition);
    setFormCategory(book.category);
    setFormLanguage(book.language);
    setFormCallNo(book.callNumber);
    setFormRack(book.rackShelf);
    setFormPages(book.pages == null ? '' : String(book.pages));
    setFormPrice(book.price == null ? '' : String(book.price));
    setFormRefOnly(book.isReferenceOnly);
    setFormDesc(book.description || '');
    setFormErr(null);
    setIsbnLookupInfo(null);
    catalogRequest.current++;
    setIsbnLookupLoading(false);
    setShowBookForm(true);
  };

  const handleSaveBook = async (e: FormEvent) => {
    e.preventDefault();
    try {
    if (!formTitle.trim() || !formAuthor.trim()) {
      setFormErr('Title and Author are required.');
      return;
    }

    if (editingBook) {
      await onUpdateBook({
        ...editingBook,
        title: formTitle.trim(),
        isbn: formIsbn.trim(),
        author: formAuthor.trim(),
        publisher: formPublisher.trim(),
        publishYear: formYear.trim() === '' ? null : Number(formYear),
        edition: formEdition.trim(),
        category: formCategory.trim(),
        language: formLanguage.trim(),
        callNumber: formCallNo.trim(),
        rackShelf: formRack.trim(),
        pages: formPages.trim() === '' ? null : Number(formPages),
        price: formPrice.trim() === '' ? null : Number(formPrice),
        isReferenceOnly: formRefOnly,
        description: formDesc.trim() || undefined,
      });
      catalogRequest.current++;setShowBookForm(false);
      return;
    }

    const numCopies = cataloguingPO ? 0 : Number(formCopyCount);
    if (!Number.isInteger(numCopies) || (!cataloguingPO && (numCopies < 1 || numCopies > 25))) { setFormErr('Enter 1–25 initial copies.'); return; }
    const copies: BookCopy[] = Array.from({ length: numCopies }, (_, i) => {
      return {
        accessionNo: '',
        barcode: '',
        status: 'Available',
        condition: 'Good',
        rackLocation: formRack.trim() || shelves[0]?.shelfCode || '',
        acquiredDate: TODAY_ISO,
      };
    });

    await onAddBook({
      isbn: formIsbn.trim(),
      title: formTitle.trim(),
      author: formAuthor.trim(),
      publisher: formPublisher.trim(),
      publishYear: formYear.trim() === '' ? null : Number(formYear),
      edition: formEdition.trim(),
      category: formCategory.trim(),
      language: formLanguage.trim(),
      callNumber: formCallNo.trim(),
      rackShelf: formRack.trim() || shelves[0]?.shelfCode || '',
      pages: formPages.trim() === '' ? null : Number(formPages),
      price: formPrice.trim() === '' ? null : Number(formPrice),
      isReferenceOnly: formRefOnly,
      addedDate: TODAY_ISO,
      description: formDesc.trim() || undefined,
      copies,
    });
    catalogRequest.current++;setShowBookForm(false);
    } catch { /* The controller displays the server error; retain this form. */ }
  };

  const openCopyModal = (book: Book) => {
    setNewAccNo('');
    setNewBarcode('');
    setNewRfidUid('');
    setNewRackLoc(book.rackShelf || shelves[0]?.shelfCode || '');
    setNewCond('Good');
    setShowAddCopyModal(book.id);
  };

  const handleSaveNewCopy = async (e: FormEvent) => {
    e.preventDefault();
    try {
    if (!showAddCopyModal || !newAccNo.trim()) return;
    await onAddCopy(showAddCopyModal, {
      accessionNo: newAccNo.trim().toUpperCase(),
      barcode: newBarcode.trim().toUpperCase() || newAccNo.trim().toUpperCase(),
      rfidUid: newRfidUid.trim().toUpperCase(),
      status: 'Available',
      condition: newCond,
      rackLocation: newRackLoc.trim() || shelves[0]?.shelfCode || '',
      acquiredDate: TODAY_ISO,
    });
    setShowAddCopyModal(null);
    } catch { /* The controller displays the server error; retain this form. */ }
  };

  // Detail Page View (MonitorHR LoanDetailPage pattern)
  if (activeDetailBook) {
    const avail = activeDetailBook.copies.filter((c) => c.status === 'Available').length;
    const issued = activeDetailBook.copies.filter((c) => c.status === 'Issued').length;
    const bookHistory = circulations.filter((c) => c.bookId === activeDetailBook.id);

    return (
      <div className={styles.modulePage}>
        <div className={styles.topHeaderRow}>
          <div className={styles.pageHeadingGroup}>
            <h1 className={styles.pageTitle}>Catalog Record</h1>
            <p className={styles.pageSub}>
              ISBN {activeDetailBook.isbn} · Call No. {activeDetailBook.callNumber}
            </p>
          </div>
          <div className={styles.actionsWrap}>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnOutline}`}
              onClick={() => openEditBookModal(activeDetailBook)}
            >
              <Edit3 size={14} />
              <span>Edit</span>
            </button>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnOutline}`}
              onClick={(e) => {
                onNotify(`Preparing catalog card print for ${activeDetailBook.title}`);
                printLibraryDocument(e.currentTarget);
              }}
            >
              <Printer size={14} />
              <span>Print</span>
            </button>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnDangerSolid}`}
              disabled={!canDeleteBook}
              title={!canDeleteBook ? 'Delete disabled for current ERP role' : 'Delete Book'}
              onClick={async () => { try {
                if (!canDeleteBook) {
                  onNotify('Current ERP role does not have permission to delete catalog titles');
                  return;
                }
                await onDeleteBook(activeDetailBook.id);
                setDetailBookId(null);
              } catch { /* Keep record visible on rejection. */ } }}
            >
              <Trash2 size={14} />
              <span>Delete</span>
            </button>
          </div>
        </div>

        <div className={styles.centerWrap}>
          <div className={styles.cardBox}>
            <div className={styles.cardBoxHeader}>
              <div>
                <div className="d-flex flex-wrap align-items-center gap-2">
                  <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                    {activeDetailBook.title}
                  </h2>
                  <span
                    className={getPillToneClass(
                      activeDetailBook.isReferenceOnly
                        ? 'amber'
                        : avail > 0
                          ? 'green'
                          : 'red'
                    )}
                  >
                    {activeDetailBook.isReferenceOnly
                      ? 'Reference Only'
                      : avail > 0
                        ? `${avail} Available`
                        : 'All Issued'}
                  </span>
                </div>
                <div className={styles.cellSub} style={{ marginTop: 2 }}>
                  {activeDetailBook.author} · {activeDetailBook.publisher} (
                  {activeDetailBook.publishYear}) · {activeDetailBook.edition}
                </div>
              </div>

              <div className="d-flex flex-wrap gap-2">
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                  onClick={() => onReserveBook(activeDetailBook.id)}
                >
                  Place Hold
                </button>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
                  disabled={avail === 0 || activeDetailBook.isReferenceOnly}
                  onClick={() => { void Promise.resolve(onIssueBook(activeDetailBook.id)).catch(() => {}); }}
                >
                  Issue Copy
                </button>
              </div>
            </div>

            <div
              className={`${styles.detailBanner} ${
                activeDetailBook.isReferenceOnly ? styles.detailBannerWarn : ''
              }`}
            >
              {activeDetailBook.isReferenceOnly
                ? 'Reference-only item — restricted to Reading Hall use. Home issue disabled.'
                : `Shelved at ${activeDetailBook.rackShelf} (${activeDetailBook.category}). Added on ${formatShortDate(activeDetailBook.addedDate)}.`}
            </div>

            <div style={{ padding: '10px 16px', borderBottom: '1px solid #f1f5f9' }}>
              <div className="row g-2">
                <div className="col-6 col-md-3">
                  <div className={styles.detailKpiBox}>
                    <div className={styles.kpiLabel}>Total Copies</div>
                    <div className={styles.cellPrimary} style={{ fontSize: 15 }}>
                      {activeDetailBook.copies.length}
                    </div>
                  </div>
                </div>
                <div className="col-6 col-md-3">
                  <div className={styles.detailKpiBox}>
                    <div className={styles.kpiLabel}>Available</div>
                    <div className={`${styles.cellPrimary} ${styles.summaryGreen}`} style={{ fontSize: 15 }}>
                      {avail}
                    </div>
                  </div>
                </div>
                <div className="col-6 col-md-3">
                  <div className={styles.detailKpiBox}>
                    <div className={styles.kpiLabel}>Issued Out</div>
                    <div className={`${styles.cellPrimary} ${styles.summaryNavy}`} style={{ fontSize: 15 }}>
                      {issued}
                    </div>
                  </div>
                </div>
                <div className="col-6 col-md-3">
                  <div className={styles.detailKpiBox}>
                    <div className={styles.kpiLabel}>Unit Price</div>
                    <div className={styles.cellPrimary} style={{ fontSize: 15 }}>
                      {formatINR(activeDetailBook.price)}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="row g-0">
              <div className={`col-12 col-md-5 ${styles.detailSplitCol}`}>
                <div className={styles.cardBoxTitle} style={{ marginBottom: 8 }}>
                  Bibliographic Details
                </div>
                <div className={styles.kvRow}>
                  <span className={styles.kvKey}>ISBN-13</span>
                  <span className={`${styles.kvVal} ${styles.tabNums}`}>{activeDetailBook.isbn}</span>
                </div>
                <div className={styles.kvRow}>
                  <span className={styles.kvKey}>Call Number</span>
                  <span className={styles.kvVal}>{activeDetailBook.callNumber}</span>
                </div>
                <div className={styles.kvRow}>
                  <span className={styles.kvKey}>Rack / Shelf</span>
                  <span className={styles.kvVal}>{activeDetailBook.rackShelf}</span>
                </div>
                <div className={styles.kvRow}>
                  <span className={styles.kvKey}>Subject Category</span>
                  <span className={styles.kvVal}>{activeDetailBook.category}</span>
                </div>
                <div className={styles.kvRow}>
                  <span className={styles.kvKey}>Language &amp; Pages</span>
                  <span className={styles.kvVal}>
                    {activeDetailBook.language} · {activeDetailBook.pages} pp.
                  </span>
                </div>
                {activeDetailBook.description && (
                  <p className={styles.cellSub} style={{ marginTop: 8, marginBottom: 0 }}>
                    {activeDetailBook.description}
                  </p>
                )}
              </div>

              <div className={`col-12 col-md-7 ${styles.detailSplitColLast}`}>
                <div className="d-flex align-items-center justify-content-between mb-2">
                  <span className={styles.cardBoxTitle}>Accession Copy Register</span>
                  <div className="d-flex gap-1">
                    <button
                      type="button"
                      className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                      onClick={() => setShowBarcodeSheet(true)}
                    >
                      <Barcode size={13} />
                      <span>Barcode Labels</span>
                    </button>
                    <button
                      type="button"
                      className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                      onClick={() => openCopyModal(activeDetailBook)}
                    >
                      <Plus size={13} />
                      <span>Add Copy</span>
                    </button>
                  </div>
                </div>
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Accession #</th>
                        <th>Barcode</th>
                        <th>RFID Tag</th>
                        <th>Condition</th>
                        <th>Status</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeDetailBook.copies.map((c) => {
                        const tone =
                          c.status === 'Available'
                            ? 'green'
                            : c.status === 'Issued'
                              ? 'indigo'
                              : c.status === 'Repair'
                                ? 'amber'
                                : 'red';
                        return (
                          <tr key={c.accessionNo}>
                            <td className={`${styles.cellPrimary} ${styles.tabNums}`}>
                              {c.accessionNo}
                            </td>
                            <td className={styles.tabNums}>{c.barcode}</td>
                            <td className={styles.tabNums}>
                              {c.rfidUid ? (
                                <code style={{ fontSize: 11, color: '#1e2978' }}>{c.rfidUid}</code>
                              ) : (
                                <span className={styles.cellSub}>—</span>
                              )}
                            </td>
                            <td>{c.condition}</td>
                            <td>
                              <span className={getPillToneClass(tone)}>{c.status}</span>
                            </td>
                            <td>
                              {c.status === 'Available' && !activeDetailBook.isReferenceOnly ? (
                                <button
                                  type="button"
                                  className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                                  onClick={() => { void Promise.resolve(onIssueBook(activeDetailBook.id, c.accessionNo)).catch(() => {}); }}
                                >
                                  Issue
                                </button>
                              ) : (
                                <span className={styles.cellSub}>{c.rackLocation}</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {bookHistory.length > 0 && (
              <div style={{ borderTop: '1px solid #f1f5f9', padding: '10px 16px' }}>
                <div className={styles.cardBoxTitle} style={{ marginBottom: 6 }}>
                  Circulation History ({bookHistory.length})
                </div>
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Loan #</th>
                        <th>Copy</th>
                        <th>Member</th>
                        <th>Issue / Return</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {bookHistory.map((h) => {
                        const m = members.find((mem) => mem.id === h.memberId);
                        return (
                          <tr key={h.id}>
                            <td className={styles.tabNums}>{h.loanNo}</td>
                            <td className={styles.tabNums}>{h.accessionNo}</td>
                            <td>{m?.name ?? '—'}</td>
                            <td className={styles.tabNums}>
                              {formatShortDate(h.issueDate)} →{' '}
                              {h.returnDate ? formatShortDate(h.returnDate) : `Due ${formatShortDate(h.dueDate)}`}
                            </td>
                            <td>
                              <span
                                className={getPillToneClass(
                                  h.status === 'Returned'
                                    ? 'slate'
                                    : h.status === 'Overdue'
                                      ? 'red'
                                      : 'indigo'
                                )}
                              >
                                {h.status}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            className={styles.backLink}
            onClick={() => setDetailBookId(null)}
          >
            ← Back to Catalog
          </button>
        </div>

        {showAddCopyModal && (
          <div className={styles.backdrop} role="dialog" aria-modal="true">
            <form className={styles.modal} onSubmit={handleSaveNewCopy}>
              <div className={styles.modalHeader}>
                <h3 className={styles.modalTitle}>Add Accession Copy</h3>
                <button
                  type="button"
                  className={styles.modalCloseBtn}
                  onClick={() => setShowAddCopyModal(null)}
                >
                  <X size={16} />
                </button>
              </div>
              <div className={styles.modalBody}>
                <div className="row g-2">
                  <div className="col-12 col-sm-6">
                    <label className={styles.fieldLabel}>Accession No.</label>
                    <input
                      className={styles.input}
                      value={newAccNo}
                      onChange={(e) => setNewAccNo(e.target.value)}
                      required
                    />
                  </div>
                  <div className="col-12 col-sm-6">
                    <label className={styles.fieldLabel}>Barcode</label>
                    <input
                      className={styles.input}
                      value={newBarcode}
                      onChange={(e) => setNewBarcode(e.target.value)}
                      required
                    />
                  </div>
                  <div className="col-12 col-sm-6">
                    <label className={styles.fieldLabel}>Rack / Shelf Location</label>
                    {shelves.length > 0 ? (
                      <select
                        className={styles.select}
                        value={newRackLoc}
                        onChange={(e) => setNewRackLoc(e.target.value)}
                      >
                        {!shelves.some((s) => s.shelfCode === newRackLoc) && newRackLoc && (
                          <option value={newRackLoc}>{newRackLoc}</option>
                        )}
                        <option value="">No default shelf</option>
                  {shelves.map((sh) => (
                          <option key={sh.id} value={sh.shelfCode}>
                            {sh.shelfCode} ({sh.subjectFocus})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        className={styles.input}
                        value={newRackLoc}
                        onChange={(e) => setNewRackLoc(e.target.value)}
                      />
                    )}
                  </div>
                  <div className="col-12 col-sm-6">
                    <label className={styles.fieldLabel}>Condition</label>
                    <select
                      className={styles.select}
                      value={newCond}
                      onChange={(e) => setNewCond(e.target.value as BookCopy['condition'])}
                    >
                      <option value="Good">Good</option>
                      <option value="Fair">Fair</option>
                      <option value="Repair">Repair</option>
                    </select>
                  </div>
                  <div className="col-12">
                    <label className={styles.fieldLabel}>RFID Tag UID (optional — HF/UHF sticker)</label>
                    <input
                      className={styles.input}
                      value={newRfidUid}
                      onChange={(e) => setNewRfidUid(e.target.value)}
                      placeholder="e.g. RF-BK-1050 (tap RFID reader or leave blank)"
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
                    onClick={() => setShowAddCopyModal(null)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`}>
                    Save Copy
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}

        {showBarcodeSheet && (
          <div className={styles.backdrop} role="dialog" aria-modal="true">
            <div className={`${styles.modal} ${styles.modalWide}`}>
              <div className={styles.modalHeader}>
                <h3 className={styles.modalTitle}>
                  Barcode Stickers — {activeDetailBook.title}
                </h3>
                <button
                  type="button"
                  className={styles.modalCloseBtn}
                  onClick={() => setShowBarcodeSheet(false)}
                >
                  <X size={16} />
                </button>
              </div>
              <div className={styles.modalBody}>
                <div className="row g-2">
                  {activeDetailBook.copies.map((c) => (
                    <div key={c.accessionNo} className="col-12 col-sm-6 col-md-4">
                      <div
                        style={{
                          border: '1px dashed #cbd5e1',
                          borderRadius: 8,
                          padding: 10,
                          textAlign: 'center',
                          backgroundColor: '#ffffff',
                        }}
                      >
                        <div className={styles.cellSub} style={{ fontWeight: 600 }}>
                          {activeDetailBook.callNumber} · {c.rackLocation}
                        </div>
                        <LibraryBarcode value={c.barcode} />
                        <div className={`${styles.cellPrimary} ${styles.tabNums}`} style={{ fontSize: 12 }}>
                          {c.barcode} / {c.accessionNo}
                        </div>
                        <div
                          className={styles.cellSub}
                          style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                        >
                          {activeDetailBook.title}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className={styles.modalFooter}>
                <span className={styles.cellSub}>
                  {activeDetailBook.copies.length} spine &amp; inner-cover sticker(s) ready
                </span>
                <div className="d-flex gap-2">
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnOutline}`}
                    onClick={() => setShowBarcodeSheet(false)}
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnPrimary}`}
                    onClick={(e) => {
                      onNotify(`Printing ${activeDetailBook.copies.length} barcode label(s)...`);
                      printLibraryDocument(e.currentTarget);
                    }}
                  >
                    <Printer size={14} />
                    <span>Print Labels</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {showBookForm && renderBookFormModal()}
        {showQuickShelfModal && renderQuickShelfModal()}
      </div>
    );
  }

  function renderBookFormModal() {
    return (
      <div className={styles.backdrop} role="dialog" aria-modal="true">
        <form className={`${styles.modal} ${styles.modalWide}`} onSubmit={handleSaveBook}>
          <div className={styles.modalHeader}>
            <h3 className={styles.modalTitle}>
              {editingBook ? `Edit Book — ${editingBook.title}` : 'Catalog New Book'}
            </h3>
            <button
              type="button"
              className={styles.modalCloseBtn}
              onClick={() => setShowBookForm(false)}
            >
              <X size={16} />
            </button>
          </div>
          <div className={styles.modalBody}>
            <div className="row g-2">
              <div className="col-12 col-md-5">
                <label className={styles.fieldLabel}>ISBN-10 / ISBN-13 (1-Click Auto-Fill)</label>
                <div className="d-flex gap-2">
                  <input
                    className={styles.input}
                    value={formIsbn}
                    onChange={(e) => setFormIsbn(e.target.value)}
                    placeholder="9780132350884"
                  />
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnInfo} ${styles.btnSm}`}
                    style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
                    disabled={isbnLookupLoading}
                    onClick={() => void handleFetchIsbnMetadata()}
                  >
                    <Sparkles size={13} />
                    <span>{isbnLookupLoading ? 'Fetching...' : 'Fetch ISBN'}</span>
                  </button>
                </div>
                {isbnLookupInfo && (
                  <div style={{ fontSize: 11, color: '#059669', marginTop: 4, fontWeight: 600 }}>
                    {isbnLookupInfo}
                  </div>
                )}
              </div>
              <div className="col-12 col-md-7">
                <label className={styles.fieldLabel}>Book Title *</label>
                <input
                  className={styles.input}
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="Enter full book title or fetch via ISBN"
                />
              </div>
              <div className="col-12 col-md-6">
                <label className={styles.fieldLabel}>Author(s) *</label>
                <input
                  className={styles.input}
                  value={formAuthor}
                  onChange={(e) => setFormAuthor(e.target.value)}
                  placeholder="Author name"
                />
              </div>
              <div className="col-12 col-md-6">
                <label className={styles.fieldLabel}>Publisher</label>
                <input
                  className={styles.input}
                  value={formPublisher}
                  onChange={(e) => setFormPublisher(e.target.value)}
                  placeholder="Publisher name"
                />
              </div>
              <div className="col-6 col-md-3">
                <label className={styles.fieldLabel}>Category</label>
                <input
                  className={styles.input}
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value)}
                />
              </div>
              <div className="col-6 col-md-3">
                <label className={styles.fieldLabel}>Call Number</label>
                <input
                  className={styles.input}
                  value={formCallNo}
                  onChange={(e) => setFormCallNo(e.target.value)}
                  placeholder="005.1 AUT"
                />
              </div>
              <div className="col-6 col-md-3">
                <div className="d-flex justify-content-between align-items-center">
                  <label className={styles.fieldLabel}>Rack / Shelf</label>
                  {onCreateShelf && racks.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const firstRack = racks[0];
                        const cnt = shelves.filter((s) => s.rackId === firstRack.id).length;
                        setQsRackId(firstRack.id);
                        setQsLabel(`Shelf ${cnt + 1}`);
                        setQsLevel(String(cnt + 1));
                        setQsCap('');
                        setQsSubject('');
                        setQsErr(null);
                        setShowQuickShelfModal(true);
                      }}
                      style={{
                        border: 'none',
                        background: 'transparent',
                        padding: 0,
                        marginBottom: 5,
                        color: '#1e2978',
                        fontSize: 11,
                        fontWeight: 600,
                        cursor: 'pointer',
                        textDecoration: 'underline',
                      }}
                    >
                      + New Shelf
                    </button>
                  )}
                </div>
                {shelves.length > 0 ? (
                  <select
                    className={styles.select}
                    value={formRack}
                    onChange={(e) => setFormRack(e.target.value)}
                  >
                    {!shelves.some((s) => s.shelfCode === formRack) && formRack && (
                      <option value={formRack}>{formRack}</option>
                    )}
                    <option value="">No default shelf</option>
                  {shelves.map((sh) => (
                      <option key={sh.id} value={sh.shelfCode}>
                        {sh.shelfCode}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    className={styles.input}
                    value={formRack}
                    onChange={(e) => setFormRack(e.target.value)}
                  />
                )}
              </div>
              <div className="col-6 col-md-3">
                <label className={styles.fieldLabel}>Edition</label>
                <input
                  className={styles.input}
                  value={formEdition}
                  onChange={(e) => setFormEdition(e.target.value)}
                />
              </div>
              <div className="col-4 col-md-3">
                <label className={styles.fieldLabel}>Year</label>
                <input
                  type="number"
                  className={styles.input}
                  value={formYear}
                  onChange={(e) => setFormYear(e.target.value)}
                />
              </div>
              <div className="col-4 col-md-3">
                <label className={styles.fieldLabel}>Pages</label>
                <input
                  type="number"
                  className={styles.input}
                  value={formPages}
                  onChange={(e) => setFormPages(e.target.value)}
                />
              </div>
              <div className="col-4 col-md-3">
                <label className={styles.fieldLabel}>Price (₹)</label>
                <input
                  type="number"
                    step="0.01"
                  className={styles.input}
                  value={formPrice}
                  onChange={(e) => setFormPrice(e.target.value)}
                />
              </div>
              {!editingBook && (
                <div className="col-12 col-md-3">
                  <label className={styles.fieldLabel}>Initial Copies</label>
                  <input
                    type="number"
                    min={cataloguingPO ? 0 : 1}
                    max={25}
                    className={styles.input}
                    required={!cataloguingPO}
                    value={formCopyCount}
                    onChange={(e) => setFormCopyCount(e.target.value)}
                  />
                </div>
              )}
              <div className="col-12">
                <label className="d-flex align-items-center gap-2" style={{ fontSize: 12.5, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={formRefOnly === true}
                    onChange={(e) => setFormRefOnly(e.target.checked)}
                  />
                  <span>Reference Only (In-library reading use only, cannot be issued out)</span>
                </label>
              </div>
              <div className="col-12">
                <label className={styles.fieldLabel}>Notes / Abstract</label>
                <textarea
                  className={styles.textarea}
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  placeholder="Optional catalog summary..."
                />
              </div>
            </div>
            {formErr && <div className={styles.errorText}>{formErr}</div>}
          </div>
          <div className={styles.modalFooter}>
            <span className={styles.cellSub}>
              {editingBook
                ? `Managing ${editingBook.copies.length} existing copies`
                : 'Auto-generates Accession No. & Barcode for every copy'}
            </span>
            <div className="d-flex gap-2">
              <button
                type="button"
                className={`${styles.btn} ${styles.btnOutline}`}
                onClick={() => setShowBookForm(false)}
              >
                Cancel
              </button>
              <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`}>
                {editingBook ? 'Save Changes' : 'Save Book'}
              </button>
            </div>
          </div>
        </form>
      </div>
    );
  }

  const activeListLength = viewMode === 'titles' ? filteredBooks.length : flatCopies.length;
  const safePage = Math.min(page, Math.max(1, Math.ceil(activeListLength / pageSize)));
  const pagedBooks = filteredBooks.slice((safePage - 1) * pageSize, safePage * pageSize);
  const pagedCopies = flatCopies.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className={styles.modulePage}>
      <div className={styles.topHeaderRow}>
        <div className={styles.pageHeadingGroup}>
          <h1 className={styles.pageTitle}>Catalog &amp; Book Register</h1>
          <p className={styles.pageSub}>
            MARC-ready book catalog, ISBN records, rack call numbers, and accession barcodes
          </p>
        </div>

        <div className={styles.actionsWrap}>
          {onNavigateToRacks && (
            <button
              type="button"
              className={`${styles.btn} ${styles.btnOutline}`}
              onClick={onNavigateToRacks}
            >
              <FolderTree size={14} />
              <span>Racks &amp; Shelves</span>
            </button>
          )}
          <button
            type="button"
            className={`${styles.btn} ${styles.btnTintEmerald}`}
            onClick={() => {
              exportCsvFile(
                'library-catalog.csv',
                ['ISBN', 'Title', 'Author', 'Category', 'Call No', 'Rack', 'Total Copies', 'Available', 'Price'],
                filteredBooks.map((b) => [
                  b.isbn,
                  b.title,
                  b.author,
                  b.category,
                  b.callNumber,
                  b.rackShelf,
                  b.copies.length,
                  b.copies.filter((c) => c.status === 'Available').length,
                  b.price,
                ])
              );
              onNotify('Exported Catalog CSV');
            }}
          >
            <Download size={14} />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnTintViolet}`}
            onClick={() => {
              if(!settings){onNotify('Reload the saved library settings before exporting.');return;}
              const count = exportBarcodeLabelsPdf(
                filteredBooks,
                settings!
              );
              onNotify(`Generated A4 Barcode & Spine Label PDF (${count} labels)`);
            }}
          >
            <Barcode size={14} />
            <span>Barcode Labels PDF</span>
          </button>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnTintIndigo}`}
            onClick={() => setShowAccessionModal(true)}
          >
            <FileText size={14} />
            <span>Accession Register PDF</span>
          </button>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnTintAmber}`}
            onClick={() => setShowMarcModal(true)}
          >
            <Globe size={14} />
            <span>MARC21 / Z39.50</span>
          </button>
          {onBulkAddBooks && (
            <button
              type="button"
              className={`${styles.btn} ${styles.btnTintBlue}`}
              onClick={openBulkUploadModal}
            >
              <Upload size={14} />
              <span>Bulk Import CSV</span>
            </button>
          )}
          <button
            type="button"
            className={`${styles.btn} ${styles.btnSuccess}`}
            onClick={openNewBookModal}
          >
            <Plus size={15} />
            <span>Add Book</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className={styles.filterRoot}>
        <div className={styles.filterCard}>
          <div className={styles.searchWrap} style={{ minWidth: 200 }}>
            <Search className={styles.searchIcon} />
            <input
              type="text"
              className={styles.searchInput}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search title, ISBN, ACC-, rack (R-A1), or shelf (Shelf 2)..."
            />
          </div>

          <select
            className={styles.filterSelect}
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by category"
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                {c === 'All' ? 'All Categories' : c}
              </option>
            ))}
          </select>

          <select
            className={styles.filterSelect}
            value={rackFilter}
            onChange={(e) => {
              setRackFilter(e.target.value);
              setShelfFilter('All');
              onClearInitialRackFilter?.();
              setPage(1);
            }}
            aria-label="Filter by rack"
          >
            <option value="All">All Racks</option>
            {racks.map((rk) => (
              <option key={rk.id} value={rk.rackCode}>
                {rk.rackCode} · {rk.rackName}
              </option>
            ))}
          </select>

          <select
            className={styles.filterSelect}
            value={shelfFilter}
            onChange={(e) => {
              setShelfFilter(e.target.value);
              onClearInitialRackFilter?.();
              setPage(1);
            }}
            aria-label="Filter by shelf"
          >
            <option value="All">All Shelves</option>
            {visibleShelves.map((sh) => (
              <option key={sh.id} value={sh.shelfCode}>
                {sh.shelfCode}
              </option>
            ))}
          </select>

          <select
            className={styles.filterSelect}
            value={availFilter}
            onChange={(e) => {
              setAvailFilter(e.target.value as 'All' | 'Available' | 'Out');
              setPage(1);
            }}
            aria-label="Filter by availability"
          >
            <option value="All">All Stock</option>
            <option value="Available">Available</option>
            <option value="Out">Out of Stock</option>
          </select>

          <button
            type="button"
            className={`${styles.warnToggleBtn} ${lowStockOnly ? styles.warnToggleActive : ''}`}
            onClick={() => {
              setLowStockOnly((p) => !p);
              setPage(1);
            }}
          >
            <AlertTriangle size={14} />
            <span>Low stock</span>
          </button>

          <button
            type="button"
            className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
            onClick={() => setShowCameraScan(true)}
          >
            <Camera size={14} />
            <span>Camera Scan</span>
          </button>
        </div>

        <GuideButton
          title="Catalog & Accession Guide"
          steps={[
            'Click any book title or eye icon to open its full Accession Copy Register.',
            'Use Bulk Import CSV to upload a spreadsheet of books with automatic barcodes & shelf placement.',
            'Switch between By Title and Accession Copies to inspect individual barcodes.',
          ]}
        />
      </div>

      {/* Summary Bar */}
      <div className={styles.summaryBar}>
        <span className={styles.summaryStrong}>{filteredBooks.length} titles</span>
        <span className={styles.divider}>|</span>
        <span>
          Total Copies: <span className={styles.summaryNavy}>{totals.totalCopies}</span>
        </span>
        <span>
          Available: <span className={styles.summaryGreen}>{totals.available}</span>
        </span>
        <span>
          Issued: <span className={styles.summaryNavy}>{totals.issued}</span>
        </span>
        <span>
          Repair/Lost: <span className={styles.summaryAmber}>{totals.repairOrLost}</span>
        </span>
        <span className={styles.divider}>|</span>
        <span>
          Stock Value: <span className={styles.summaryNavy}>{formatINR(totals.valuation)}</span>
        </span>
      </div>

      {/* Table Card */}
      <div className={styles.tableCard}>
        <div className={styles.viewToggleBar}>
          <div className={styles.segmented}>
            <button
              type="button"
              className={`${styles.tabBtn} ${viewMode === 'titles' ? styles.tabBtnActive : ''}`}
              onClick={() => {
                setViewMode('titles');
                setPage(1);
              }}
            >
              <BookOpen size={14} />
              <span>By Title ({filteredBooks.length})</span>
            </button>
            <button
              type="button"
              className={`${styles.tabBtn} ${viewMode === 'copies' ? styles.tabBtnActive : ''}`}
              onClick={() => {
                setViewMode('copies');
                setPage(1);
              }}
            >
              <Barcode size={14} />
              <span>Accession Copies ({flatCopies.length})</span>
            </button>
          </div>
          <p className={styles.hintText}>
            Click a title to inspect copy barcodes, shelf location, or issue directly.
          </p>
        </div>

        {viewMode === 'titles' ? (
          <>
            <div className={`${styles.tableWrap} d-none d-md-block`}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>ISBN &amp; Call No.</th>
                    <th>Book Title &amp; Author</th>
                    <th>Category &amp; Rack</th>
                    <th className={styles.numRight}>Copies</th>
                    <th className={styles.numRight}>Price</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedBooks.length === 0 ? (
                    <tr>
                      <td colSpan={7} className={styles.emptyRow}>
                        No books match your filters.
                      </td>
                    </tr>
                  ) : (
                    pagedBooks.map((book) => {
                      const avail = book.copies.filter((c) => c.status === 'Available').length;
                      const tone = book.isReferenceOnly
                        ? 'amber'
                        : avail > 0
                          ? 'green'
                          : 'red';
                      return (
                        <tr key={book.id}>
                          <td className={styles.tabNums}>
                            <div className={styles.cellPrimary}>{book.callNumber}</div>
                            <div className={styles.cellSub}>{book.isbn}</div>
                          </td>
                          <td>
                            <button
                              type="button"
                              className={styles.cellLink}
                              onClick={() => setDetailBookId(book.id)}
                            >
                              {book.title}
                            </button>
                            <div className={styles.cellSub}>
                              {book.author} · {book.publisher} ({book.publishYear})
                            </div>
                          </td>
                          <td>
                            <div>{book.category}</div>
                            <button
                              type="button"
                              className={styles.cellSub}
                              title="Click to filter catalog to this shelf"
                              onClick={() => {
                                setShelfFilter(book.rackShelf);
                                setPage(1);
                              }}
                              style={{
                                border: 'none',
                                background: 'transparent',
                                padding: 0,
                                color: '#1e2978',
                                fontWeight: 600,
                                cursor: 'pointer',
                                textDecoration: 'underline',
                              }}
                            >
                              {book.rackShelf}
                            </button>
                          </td>
                          <td className={`${styles.numRight} ${styles.tabNums}`}>
                            <div className={styles.cellPrimary}>
                              {avail} / {book.copies.length}
                            </div>
                            <div className={styles.cellSub}>avail / total</div>
                          </td>
                          <td className={`${styles.numRight} ${styles.tabNums}`}>
                            {formatINR(book.price)}
                          </td>
                          <td>
                            <span className={getPillToneClass(tone)}>
                              {book.isReferenceOnly
                                ? 'Reference'
                                : avail > 0
                                  ? 'Available'
                                  : 'All Issued'}
                            </span>
                          </td>
                          <td>
                            <div className={styles.actionGroup}>
                              <button
                                type="button"
                                className={styles.actionIconBtn}
                                title="View Catalog Record"
                                onClick={() => setDetailBookId(book.id)}
                              >
                                <Eye size={14} />
                              </button>
                              <span className={styles.actionSep} />
                              <button
                                type="button"
                                className={styles.actionIconBtn}
                                disabled={avail === 0 || book.isReferenceOnly}
                                onClick={() => { void Promise.resolve(onIssueBook(book.id)).catch(() => {}); }}
                              >
                                Issue
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className={`${styles.mobileList} d-block d-md-none`}>
              {pagedBooks.length === 0 ? (
                <div className={styles.emptyRow}>No books match your filters.</div>
              ) : (
                pagedBooks.map((book) => {
                  const avail = book.copies.filter((c) => c.status === 'Available').length;
                  const tone = book.isReferenceOnly ? 'amber' : avail > 0 ? 'green' : 'red';
                  return (
                    <div key={book.id} className={styles.mobileCard}>
                      <div className={styles.mobileCardHeader}>
                        <div>
                          <div className={styles.cellSub}>
                            {book.callNumber} · {book.category}
                          </div>
                          <button
                            type="button"
                            className={styles.cellLink}
                            onClick={() => setDetailBookId(book.id)}
                          >
                            {book.title}
                          </button>
                          <div className={styles.cellSub}>{book.author}</div>
                        </div>
                        <span className={getPillToneClass(tone)}>
                          {book.isReferenceOnly ? 'Ref' : avail > 0 ? 'Avail' : 'Out'}
                        </span>
                      </div>
                      <div className="row g-2">
                        <div className="col-6">
                          <div className={styles.mobileMetric}>
                            <span className={styles.mobileMetricLabel}>Copies</span>
                            <span className={styles.mobileMetricVal}>
                              {avail} / {book.copies.length}
                            </span>
                          </div>
                        </div>
                        <div className="col-6">
                          <div className={styles.mobileMetric}>
                            <span className={styles.mobileMetricLabel}>Rack</span>
                            <span className={styles.mobileMetricVal}>{book.rackShelf}</span>
                          </div>
                        </div>
                      </div>
                      <div className="d-flex justify-content-between align-items-center">
                        <span className={styles.cellSub}>ISBN {book.isbn}</span>
                        <div className={styles.actionGroup}>
                          <button
                            type="button"
                            className={styles.actionIconBtn}
                            onClick={() => setDetailBookId(book.id)}
                          >
                            <Eye size={14} />
                          </button>
                          <span className={styles.actionSep} />
                          <button
                            type="button"
                            className={styles.actionIconBtn}
                            disabled={avail === 0 || book.isReferenceOnly}
                            onClick={() => { void Promise.resolve(onIssueBook(book.id)).catch(() => {}); }}
                          >
                            Issue
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Accession #</th>
                  <th>Barcode</th>
                  <th>Book Title</th>
                  <th>Location</th>
                  <th>Condition</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {pagedCopies.map(({ book, copy }) => {
                  const tone =
                    copy.status === 'Available'
                      ? 'green'
                      : copy.status === 'Issued'
                        ? 'indigo'
                        : copy.status === 'Repair'
                          ? 'amber'
                          : 'red';
                  return (
                    <tr key={copy.accessionNo}>
                      <td className={`${styles.cellPrimary} ${styles.tabNums}`}>
                        {copy.accessionNo}
                      </td>
                      <td className={styles.tabNums}>{copy.barcode}</td>
                      <td>
                        <button
                          type="button"
                          className={styles.cellLink}
                          onClick={() => setDetailBookId(book.id)}
                        >
                          {book.title}
                        </button>
                        <div className={styles.cellSub}>{book.author}</div>
                      </td>
                      <td>{copy.rackLocation}</td>
                      <td>{copy.condition}</td>
                      <td>
                        <span className={getPillToneClass(tone)}>{copy.status}</span>
                      </td>
                      <td>
                        {copy.status === 'Available' && !book.isReferenceOnly ? (
                          <button
                            type="button"
                            className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                            onClick={() => { void Promise.resolve(onIssueBook(book.id, copy.accessionNo)).catch(() => {}); }}
                          >
                            Issue Copy
                          </button>
                        ) : (
                          <button
                            type="button"
                            className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                            onClick={() => setDetailBookId(book.id)}
                          >
                            Inspect
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <ModulePagination
          page={safePage}
          pageSize={pageSize}
          totalCount={activeListLength}
          itemLabel={viewMode === 'titles' ? 'titles' : 'copies'}
          onPageChange={setPage}
        />
      </div>

      {showBookForm && renderBookFormModal()}
      {showBulkModal && renderBulkUploadModal()}
      {showQuickShelfModal && renderQuickShelfModal()}
      {showAccessionModal && renderAccessionRegisterModal()}
      {showMarcModal && renderMarcAndSruModal()}
      {showCameraScan && (
        <CameraScannerModal
          title="Scan Book ISBN / Barcode"
          onDetected={(code) => {
            setSearch(code);
            setPage(1);
            setShowCameraScan(false);
            onNotify(`Scanned code: ${code}`);
          }}
          onClose={() => setShowCameraScan(false)}
        />
      )}
    </div>
  );

  async function importSingleCatalogRecord(record: ParsedMarcRecord | SruSearchHit) {
    if(marcSaving.current)return;
    if(!record.title?.trim() || !record.author?.trim()) {
      openNewBookModal();
      setFormTitle(record.title || '');setFormAuthor(record.author || '');setFormIsbn(record.isbn || '');
      setFormPublisher(record.publisher || '');setFormYear(record.publishYear == null ? '' : String(record.publishYear));
      setFormCategory(record.category || '');setFormLanguage(record.language || '');setFormCallNo(record.callNumber || '');
      setFormPages(record.pages == null ? '' : String(record.pages));setFormEdition(record.edition || '');
      if('price' in record)setFormPrice(record.price == null ? '' : String(record.price));
      setFormErr('Complete the missing required catalog fields before saving.');setShowMarcModal(false);return;
    }
    marcSaving.current=true;
    try {
      const payload={records:[record],defaultShelf:shelves[0]?.shelfCode || ''};
      const preview=await onPreviewCatalogRecords(payload);
      await onImportCatalogRecords({records:preview.records,defaultShelf:payload.defaultShelf},preview.revision);
    } catch(error:any){setSruErr(error.message || 'Unable to import this catalog record.');onNotify(error.message);}
    finally{marcSaving.current=false;}
  }

  function renderAccessionRegisterModal() {
    const regRows = buildAccessionRegisterRows(books, {
      fromDate: accFromDate || undefined,
      toDate: accToDate || undefined,
      rackFilter: accRackFilter,
      statusFilter: accStatusFilter,
    });
    const totalValuation = regRows.some(r=>r.cost==null) ? null : regRows.reduce((sum, r) => sum + Number(r.cost), 0);

    return (
      <div className={styles.backdrop} role="dialog" aria-modal="true" aria-label="Official Hardbound Accession Register">
        <div className={`${styles.modal} ${styles.modalWide}`}>
          <div className={styles.modalHeader}>
            <h3 className={styles.modalTitle}>
              <FileText size={16} style={{ marginRight: 6, verticalAlign: '-2px', color: '#4f46e5' }} />
              Official Hardbound Accession Register (CBSE / Govt Audit Format)
            </h3>
            <button
              type="button"
              className={styles.modalCloseBtn}
              onClick={() => setShowAccessionModal(false)}
            >
              <X size={16} />
            </button>
          </div>
          <div className={styles.modalBody}>
            <div className="row g-2 align-items-end mb-3">
              <div className="col-6 col-md-3">
                <label className={styles.fieldLabel}>From Date</label>
                <input
                  type="date"
                  className={styles.input}
                  value={accFromDate}
                  onChange={(e) => setAccFromDate(e.target.value)}
                />
              </div>
              <div className="col-6 col-md-3">
                <label className={styles.fieldLabel}>To Date</label>
                <input
                  type="date"
                  className={styles.input}
                  value={accToDate}
                  onChange={(e) => setAccToDate(e.target.value)}
                />
              </div>
              <div className="col-6 col-md-3">
                <label className={styles.fieldLabel}>Rack Filter</label>
                <select
                  className={styles.select}
                  value={accRackFilter}
                  onChange={(e) => setAccRackFilter(e.target.value)}
                >
                  <option value="All">All Racks</option>
                  {racks.map((rk) => (
                    <option key={rk.id} value={rk.rackCode}>
                      {rk.rackCode} · {rk.rackName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-6 col-md-3">
                <label className={styles.fieldLabel}>Copy Status</label>
                <select
                  className={styles.select}
                  value={accStatusFilter}
                  onChange={(e) => setAccStatusFilter(e.target.value)}
                >
                  <option value="All">All Statuses</option>
                  <option value="Available">Available</option>
                  <option value="Issued">Issued</option>
                  <option value="Reserved">Reserved</option>
                  <option value="Repair">Repair</option>
                  <option value="Lost">Lost</option>
                </select>
              </div>
            </div>

            <div className="d-flex flex-wrap justify-content-between align-items-center p-2 rounded border bg-light mb-3 gap-2">
              <div style={{ fontSize: 12.5 }}>
                Showing <strong>{regRows.length}</strong> accession entry(s) · Cumulative Stock Valuation:{' '}
                <strong>{formatINR(totalValuation)}</strong>
              </div>
              <div className="d-flex flex-wrap gap-2">
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnTintEmerald} ${styles.btnSm}`}
                  onClick={() => {
                    exportAccessionRegisterCsv(regRows);
                    onNotify(`Exported Accession Register CSV (${regRows.length} rows)`);
                  }}
                >
                  <Download size={13} />
                  <span>Export CSV</span>
                </button>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
                  onClick={() => {
                    if(!settings){onNotify('Reload the saved library settings before exporting.');return;}
                    const count = exportAccessionRegisterPdf(
                      books,
                      settings!,
                      {
                        fromDate: accFromDate || undefined,
                        toDate: accToDate || undefined,
                        rackFilter: accRackFilter,
                        statusFilter: accStatusFilter,
                      }
                    );
                    onNotify(`Downloaded Official A4 Hardbound Accession Register PDF (${count} entries)`);
                  }}
                >
                  <Printer size={13} />
                  <span>Download Audit PDF (A4 Landscape)</span>
                </button>
              </div>
            </div>

            <div className={styles.tableWrap} style={{ maxHeight: 340, overflowY: 'auto' }}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Sr.</th>
                    <th>Acquired</th>
                    <th>Acc. No.</th>
                    <th>Author &amp; Title</th>
                    <th>Call / Rack</th>
                    <th className={styles.numRight}>Cost</th>
                    <th>Status / Remarks</th>
                  </tr>
                </thead>
                <tbody>
                  {regRows.slice(0, 60).map((r) => (
                    <tr key={r.accessionNo}>
                      <td className={styles.tabNums}>{r.srNo}</td>
                      <td className={styles.tabNums}>{formatShortDate(r.acquiredDate)}</td>
                      <td className={`${styles.tabNums} ${styles.cellPrimary}`}>{r.accessionNo}</td>
                      <td>
                        <div className={styles.cellPrimary}>{r.authorTitle}</div>
                        <div className={styles.cellSub}>
                          {r.publisherYear} · {r.pages} pp. · {r.sourceBill}
                        </div>
                      </td>
                      <td className={styles.cellSub}>{r.callRack}</td>
                      <td className={`${styles.numRight} ${styles.tabNums}`}>{formatINR(r.cost)}</td>
                      <td className={styles.cellSub}>{r.statusRemark}</td>
                    </tr>
                  ))}
                  {regRows.length === 0 && (
                    <tr>
                      <td colSpan={7} className={styles.emptyRow}>
                        No accession records match your filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
          <div className={styles.modalFooter}>
            <span className={styles.cellSub}>Includes Librarian &amp; Principal / Audit Officer sign-off blocks</span>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnOutline}`}
              onClick={() => setShowAccessionModal(false)}
            >
              Close
            </button>
          </div>
        </div>
      </div>
    );
  }

  function renderMarcAndSruModal() {
    const runSruSearch = async (e: FormEvent) => {
      e.preventDefault();
      if (sruQuery.trim().length < 2) {
        setSruErr('Enter at least 2 characters to search Library of Congress / SRU.');
        return;
      }
      setSruErr(null);
      setSruLoading(true);
      try {
        const data = await apiGet(`/library/catalog/sru-lookup?query=${encodeURIComponent(sruQuery.trim())}&index=${sruMode}`);
        setSruHits(data.records ?? []);
        if (!data.records?.length) setSruErr('No MARC records matched this query.');
      } catch(error:any) {
        setSruHits([]);setSruErr(error.message || 'Unable to query the catalog gateway.');
      } finally {
        setSruLoading(false);
      }
    };

    const handleMarcFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
      const file=e.target.files?.[0];e.target.value='';if(!file)return;
      const version=++marcReadVersion.current;setMarcParsedRecords([]);setSruErr(null);setMarcFileName(file.name);
      try {
        if(file.size>1024*1024)throw new Error('MARC file must be 1 MB or smaller.');
        const records=file.name.toLowerCase().endsWith('.xml') ? parseMarcXml(await file.text(),'') : parseIso2709Bytes(new Uint8Array(await file.arrayBuffer()),'');
        const preview=await onPreviewCatalogRecords({records,defaultShelf:shelves[0]?.shelfCode || ''});
        if(version===marcReadVersion.current){setMarcParsedRecords(preview.records);onNotify(`Validated ${preview.records.length} catalog record(s) against the database`);}
      } catch(error:any){if(version===marcReadVersion.current){setSruErr(error.message);onNotify(error.message);}}
    };

    const handleImportParsedMarc = async () => {
      if(!marcParsedRecords.length || marcSaving.current)return;
      marcSaving.current=true;setSruErr(null);
      try {
        const payload={records:marcParsedRecords,defaultShelf:shelves[0]?.shelfCode || ''};
        const preview=await onPreviewCatalogRecords(payload);
        await onImportCatalogRecords({records:preview.records,defaultShelf:payload.defaultShelf},preview.revision);
        setShowMarcModal(false);
      } catch(error:any){setSruErr(error.message);onNotify(error.message);}
      finally{marcSaving.current=false;}
    };

    return (
      <div className={styles.backdrop} role="dialog" aria-modal="true" aria-label="MARC21 and Z39.50 Gateway">
        <div className={`${styles.modal} ${styles.modalWide}`}>
          <div className={styles.modalHeader}>
            <h3 className={styles.modalTitle}>
              <Globe size={16} style={{ marginRight: 6, verticalAlign: '-2px', color: '#d97706' }} />
              MARC21 (.mrc / MARCXML) &amp; Live Z39.50 / SRU Gateway
            </h3>
            <button
              type="button"
              className={styles.modalCloseBtn}
              onClick={() => setShowMarcModal(false)}
            >
              <X size={16} />
            </button>
          </div>
          <div className={styles.modalBody}>
            <div className={`${styles.segmented} mb-3`}>
              <button
                type="button"
                className={`${styles.tabBtn} ${marcTab === 'sru' ? styles.tabBtnActive : ''}`}
                onClick={() => setMarcTab('sru')}
              >
                Z39.50 / SRU Live Search
              </button>
              <button
                type="button"
                className={`${styles.tabBtn} ${marcTab === 'import' ? styles.tabBtnActive : ''}`}
                onClick={() => setMarcTab('import')}
              >
                Import .mrc / .xml
              </button>
              <button
                type="button"
                className={`${styles.tabBtn} ${marcTab === 'export' ? styles.tabBtnActive : ''}`}
                onClick={() => setMarcTab('export')}
              >
                Export Catalog (MARC21)
              </button>
            </div>

            {marcTab === 'sru' && (
              <div>
                <form onSubmit={runSruSearch} className="row g-2 align-items-end mb-3">
                  <div className="col-4 col-md-3">
                    <label className={styles.fieldLabel}>Index</label>
                    <select
                      className={styles.select}
                      value={sruMode}
                      onChange={(e) => setSruMode(e.target.value as 'title' | 'isbn' | 'author')}
                    >
                      <option value="title">Title (dc.title)</option>
                      <option value="isbn">ISBN (bath.isbn)</option>
                      <option value="author">Author (dc.creator)</option>
                    </select>
                  </div>
                  <div className="col-8 col-md-6">
                    <label className={styles.fieldLabel}>Query Library of Congress SRU</label>
                    <input
                      className={styles.input}
                      value={sruQuery}
                      onChange={(e) => setSruQuery(e.target.value)}
                      placeholder="e.g. Clean Code or 9780132350884"
                    />
                  </div>
                  <div className="col-12 col-md-3">
                    <button
                      type="submit"
                      className={`${styles.btn} ${styles.btnPrimary}`}
                      style={{ width: '100%', justifyContent: 'center' }}
                      disabled={sruLoading}
                    >
                      <Search size={14} />
                      <span>{sruLoading ? 'Querying...' : 'Search Z39.50'}</span>
                    </button>
                  </div>
                </form>

                {sruErr && <div className={styles.errorText}>{sruErr}</div>}

                <div className="d-flex flex-column gap-2" style={{ maxHeight: 310, overflowY: 'auto' }}>
                  {sruHits.map((hit, idx) => (
                    <div
                      key={`${hit.isbn}-${idx}`}
                      className="d-flex flex-wrap align-items-center justify-content-between gap-2 p-2 rounded border bg-light"
                    >
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className={styles.cellPrimary}>{hit.title}</div>
                        <div className={styles.cellSub}>
                          {hit.author} · {hit.publisher} ({hit.publishYear}) · ISBN: {hit.isbn} · Call:{' '}
                          {hit.callNumber}
                        </div>
                        <span className={`${styles.pill} ${styles.pillIndigo} mt-1`}>{hit.source}</span>
                      </div>
                      <button
                        type="button"
                        className={`${styles.btn} ${styles.btnSuccess} ${styles.btnSm}`}
                        onClick={() => importSingleCatalogRecord(hit)}
                      >
                        <Plus size={13} />
                        <span>1-Click Import Book</span>
                      </button>
                    </div>
                  ))}
                  {sruHits.length === 0 && !sruLoading && !sruErr && (
                    <div className={styles.emptyRow}>
                      Search any title, author, or ISBN to pull live MARC21 metadata from Library of Congress Z39.50 / SRU.
                    </div>
                  )}
                </div>
              </div>
            )}

            {marcTab !== 'sru' && sruErr && <div className={styles.errorText}>{sruErr}</div>}
            {marcTab === 'import' && (
              <div>
                <input
                  ref={marcFileInputRef}
                  type="file"
                  accept=".mrc,.marc,.xml,application/marc,application/xml,text/xml"
                  style={{ display: 'none' }}
                  onChange={handleMarcFileUpload}
                />
                <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
                    onClick={() => marcFileInputRef.current?.click()}
                  >
                    <Upload size={14} />
                    <span>{marcFileName ? `Selected: ${marcFileName}` : 'Choose .mrc or .xml File'}</span>
                  </button>
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnSuccess} ${styles.btnSm}`}
                    disabled={marcParsedRecords.length === 0}
                    onClick={handleImportParsedMarc}
                  >
                    <CheckCircle2 size={14} />
                    <span>Import {marcParsedRecords.length} MARC Record(s)</span>
                  </button>
                </div>

                {marcParsedRecords.length > 0 ? (
                  <div className={styles.tableWrap} style={{ maxHeight: 280, overflowY: 'auto' }}>
                    <table className={styles.table}>
                      <thead>
                        <tr>
                          <th>Title (245)</th>
                          <th>Author (100)</th>
                          <th>ISBN (020)</th>
                          <th>Call No (082)</th>
                          <th>Year (260$c)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {marcParsedRecords.map((r, i) => (
                          <tr key={`${r.isbn}-${i}`}>
                            <td className={styles.cellPrimary}>{r.title}</td>
                            <td>{r.author}</td>
                            <td className={styles.tabNums}>{r.isbn}</td>
                            <td>{r.callNumber}</td>
                            <td className={styles.tabNums}>{r.publishYear}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className={styles.emptyRow}>
                    Upload an ISO 2709 binary (.mrc) or MARCXML (.xml) file from Koha, DELNET, or WorldCat to preview and import titles.
                  </div>
                )}
              </div>
            )}

            {marcTab === 'export' && (
              <div className="row g-3">
                <div className="col-12 col-md-6">
                  <div className="p-3 rounded border bg-light h-100">
                    <div className={styles.cellPrimary} style={{ marginBottom: 4 }}>
                      ISO 2709 Binary MARC21 (.mrc)
                    </div>
                    <div className={styles.cellSub} style={{ marginBottom: 12 }}>
                      Standard interchange binary file compatible with Koha, Evergreen, SOUL, and LibSys ({books.length} titles).
                    </div>
                    <button
                      type="button"
                      className={`${styles.btn} ${styles.btnViolet}`}
                      onClick={() => {
                        const bytes = exportBooksToIso2709(books, settings?.libraryName);
                        const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/marc' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `school-world-catalog-${TODAY_ISO}.mrc`;
                        a.click();
                        URL.revokeObjectURL(url);
                        onNotify(`Exported ${books.length} title(s) as ISO 2709 MARC21 (.mrc)`);
                      }}
                    >
                      <Download size={14} />
                      <span>Download Catalog .mrc</span>
                    </button>
                  </div>
                </div>
                <div className="col-12 col-md-6">
                  <div className="p-3 rounded border bg-light h-100">
                    <div className={styles.cellPrimary} style={{ marginBottom: 4 }}>
                      MARCXML Slim Format (.xml)
                    </div>
                    <div className={styles.cellSub} style={{ marginBottom: 12 }}>
                      Human-readable LOC MARC21 XML including 020 ISBN, 082 Call No., 100 Author, 245 Title, 650 Subject &amp; 852 Shelf.
                    </div>
                    <button
                      type="button"
                      className={`${styles.btn} ${styles.btnTintEmerald}`}
                      onClick={() => {
                        const xml = exportBooksToMarcXml(books, settings?.libraryName);
                        const blob = new Blob([xml], { type: 'application/xml;charset=utf-8' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `school-world-catalog-${TODAY_ISO}.xml`;
                        a.click();
                        URL.revokeObjectURL(url);
                        onNotify(`Exported ${books.length} title(s) as MARCXML (.xml)`);
                      }}
                    >
                      <Download size={14} />
                      <span>Download Catalog .xml</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
          <div className={styles.modalFooter}>
            <span className={styles.cellSub}>Full MARC21 tag mapping (020, 082, 100, 245, 250, 260, 300, 520, 650, 852)</span>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnOutline}`}
              onClick={() => setShowMarcModal(false)}
            >
              Close
            </button>
          </div>
        </div>
      </div>
    );
  }

  function renderBulkUploadModal() {
    const canImport = bulkSummary.validNew + bulkSummary.copyUpdates > 0 && !bulkSummary.invalid && !bulkChecking && !bulkSaving && bulkPreview?.key === bulkKey;
    return (
      <div className={styles.backdrop} role="dialog" aria-modal="true">
        <form className={`${styles.modal} ${styles.modalWide}`} onSubmit={handleConfirmBulkImport}>
          <div className={styles.modalHeader}>
            <h3 className={styles.modalTitle}>
              <FileSpreadsheet size={15} style={{ verticalAlign: '-2px', marginRight: 6 }} />
              Bulk Upload Books via CSV
            </h3>
            <button
              type="button"
              className={styles.modalCloseBtn}
              disabled={bulkSaving} onClick={() => {bulkReadVersion.current+=1;setShowBulkModal(false);}}
            >
              <X size={16} />
            </button>
          </div>
          <div className={styles.modalBody}>
            <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
              <div className="d-flex flex-wrap align-items-center gap-2">
                <input
                  disabled={bulkSaving}
                  ref={bulkFileInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  style={{ display: 'none' }}
                  onChange={handleBulkFileChange}
                />
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
                  disabled={bulkSaving}
                  onClick={() => bulkFileInputRef.current?.click()}
                >
                  <Upload size={13} />
                  <span>{bulkFileName ? `Selected: ${bulkFileName}` : 'Choose .CSV File'}</span>
                </button>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                  onClick={handleDownloadCsvTemplate}
                >
                  <Download size={13} />
                  <span>Download Template CSV</span>
                </button>
              </div>
              {bulkCsvText && (
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                  disabled={bulkSaving}
                  onClick={() => {
                    bulkReadVersion.current+=1;setBulkCsvText('');
                    setBulkFileName(null);
                  }}
                >
                  Clear
                </button>
              )}
            </div>

            <div className="row g-2">
              <div className="col-12 col-sm-6">
                <label className={styles.fieldLabel}>Default Rack / Shelf (when blank in CSV)</label>
                {shelves.length > 0 ? (
                  <select
                    className={styles.select}
                    disabled={bulkSaving}
                  value={bulkDefaultShelf}
                    onChange={(e) => {setBulkError(null);setBulkDefaultShelf(e.target.value);}}
                  >
                    <option value="">No default shelf</option>
                  {shelves.map((sh) => (
                      <option key={sh.id} value={sh.shelfCode}>
                        {sh.shelfCode}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    className={styles.input}
                    disabled={bulkSaving}
                  value={bulkDefaultShelf}
                    onChange={(e) => {setBulkError(null);setBulkDefaultShelf(e.target.value);}}
                  />
                )}
              </div>
              <div className="col-12 col-sm-6">
                <label className={styles.fieldLabel}>If ISBN Already Exists in Catalog</label>
                <select
                  className={styles.select}
                  disabled={bulkSaving}
                  value={bulkDupMode}
                  onChange={(e) =>
                    (setBulkError(null),setBulkDupMode(e.target.value as 'skip' | 'add-copies'))
                  }
                >
                  <option value="skip">Skip Duplicate ISBNs</option>
                  <option value="add-copies">Add Copies to Existing Title</option>
                </select>
              </div>
            </div>

            <div>
              <label className={styles.fieldLabel}>
                Or Paste CSV Rows (Columns: title, isbn, author, publisher, category, callNumber, rackShelf, edition, publishYear, pages, price, copies)
              </label>
              <textarea
                className={styles.textarea}
                style={{ minHeight: 96, fontFamily: 'ui-monospace, monospace', fontSize: 12 }}
                disabled={bulkSaving}
                value={bulkCsvText}
                onChange={(e) => {bulkReadVersion.current+=1;setBulkError(null);setBulkFileName(null);setBulkCsvText(e.target.value);}}
                placeholder={BULK_CSV_HEADERS}
              />
            </div>

            {bulkChecking && <div className={styles.cellSub} role="status">Validating CSV against database…</div>}
            {(bulkError || bulkPreviewError) && <div className={styles.summaryCrimson} role="alert">{bulkError || bulkPreviewError}</div>}
            {parsedBulkRows.length > 0 && (
              <>
                <div className={styles.summaryBar}>
                  <span className={styles.summaryStrong}>{parsedBulkRows.length} rows parsed</span>
                  <span className={styles.divider}>|</span>
                  <span>
                    New Titles: <span className={styles.summaryGreen}>{bulkSummary.validNew}</span>
                  </span>
                  {bulkSummary.copyUpdates > 0 && (
                    <span>
                      Copy Additions: <span className={styles.summaryNavy}>{bulkSummary.copyUpdates}</span>
                    </span>
                  )}
                  <span>
                    Total Copies: <span className={styles.summaryNavy}>{bulkSummary.totalCopies}</span>
                  </span>
                  {bulkSummary.skippedDup > 0 && (
                    <span>
                      Duplicates Skipped:{' '}
                      <span className={styles.summaryAmber}>{bulkSummary.skippedDup}</span>
                    </span>
                  )}
                  {bulkSummary.invalid > 0 && (
                    <span>
                      Invalid: <span className={styles.summaryCrimson}>{bulkSummary.invalid}</span>
                    </span>
                  )}
                </div>

                <div className={styles.tableWrap} style={{ maxHeight: 220, border: '1px solid #e2e8f0', borderRadius: 8 }}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Row</th>
                        <th>Book Title &amp; Author</th>
                        <th>ISBN</th>
                        <th>Rack / Shelf</th>
                        <th className={styles.numRight}>Copies</th>
                        <th className={styles.numRight}>Price</th>
                        <th>Validation</th>
                      </tr>
                    </thead>
                    <tbody>
                      {parsedBulkRows.map((r) => {
                        let statusLabel = 'Ready';
                        let tone: 'green' | 'amber' | 'red' | 'indigo' = 'green';
                        if (r.error) {
                          statusLabel = r.error;
                          tone = 'red';
                        } else if (r.duplicateBook) {
                          if (bulkDupMode === 'skip') {
                            statusLabel = 'Skip (Dup ISBN)';
                            tone = 'amber';
                          } else if (bulkDupMode === 'add-copies') {
                            statusLabel = `+${r.copies} Copy to Existing`;
                            tone = 'indigo';
                          } else {
                            statusLabel = 'Ready (Dup ISBN)';
                          }
                        }
                        return (
                          <tr key={r.rowNum}>
                            <td className={styles.tabNums}>#{r.rowNum}</td>
                            <td>
                              <div className={styles.cellPrimary}>{r.title || '—'}</div>
                              <div className={styles.cellSub}>
                                {r.author || '—'} · {r.category}
                              </div>
                            </td>
                            <td className={styles.tabNums}>{r.isbn || '—'}</td>
                            <td>{r.rackShelf}</td>
                            <td className={`${styles.numRight} ${styles.tabNums}`}>{r.copies}</td>
                            <td className={`${styles.numRight} ${styles.tabNums}`}>
                              {r.price === null ? '—' : formatINR(r.price)}
                            </td>
                            <td>
                              <span className={getPillToneClass(tone)}>{statusLabel}</span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
          <div className={styles.modalFooter}>
            <span className={styles.cellSub}>
              Database generates unique Accession Nos. &amp; Barcodes for all imported copies
            </span>
            <div className="d-flex gap-2">
              <button
                type="button"
                className={`${styles.btn} ${styles.btnOutline}`}
                disabled={bulkSaving} onClick={() => {bulkReadVersion.current+=1;setShowBulkModal(false);}}
              >
                Cancel
              </button>
              <button
                type="submit"
                className={`${styles.btn} ${styles.btnPrimary}`}
                disabled={!canImport}
                style={!canImport ? { opacity: 0.55, cursor: 'not-allowed' } : undefined}
              >
                <CheckCircle2 size={14} />
                <span>
                  {bulkSaving ? 'Saving…' : <>Import {bulkSummary.validNew + bulkSummary.copyUpdates} Title(s) ({bulkSummary.totalCopies} Copies)</>}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    );
  }

  function renderQuickShelfModal() {
    if (!onCreateShelf) return null;
    return (
      <div className={styles.backdrop} role="dialog" aria-modal="true" style={{ zIndex: 75 }}>
        <form
          className={styles.modal}
          onSubmit={async (e: FormEvent) => {
            e.preventDefault();
            try {
            const parent = racks.find((r) => r.id === qsRackId);
            if (!parent) {
              setQsErr('Select a parent rack.');
              return;
            }
            if (!qsLabel.trim()) {
              setQsErr('Enter a shelf label (e.g. Shelf 5).');
              return;
            }
            if (!qsCap.trim() || Number(qsCap) < 5 || !qsLevel.trim() || Number(qsLevel) < 1) { setQsErr('Enter a shelf level and capacity of at least 5.'); return; }
            const candidate = `${parent.rackCode} / ${qsLabel.trim()}`;
            if (shelves.some((s) => s.shelfCode.toLowerCase() === candidate.toLowerCase())) {
              setQsErr(`Shelf "${candidate}" already exists.`);
              return;
            }
            await onCreateShelf({
              rackId: qsRackId,
              shelfLabel: qsLabel.trim(),
              levelNumber: Number(qsLevel),
              capacity: Number(qsCap),
              subjectFocus: qsSubject.trim() || parent.subjectSection,
            });
            setFormRack(candidate);
            setShowQuickShelfModal(false);
            } catch { /* Retain inputs until shelf creation succeeds. */ }
          }}
        >
          <div className={styles.modalHeader}>
            <h3 className={styles.modalTitle}>Create New Shelf</h3>
            <button
              type="button"
              className={styles.modalCloseBtn}
              onClick={() => setShowQuickShelfModal(false)}
            >
              <X size={16} />
            </button>
          </div>
          <div className={styles.modalBody}>
            <div>
              <label className={styles.fieldLabel}>Parent Rack *</label>
              <select
                className={styles.select}
                value={qsRackId}
                onChange={(e) => {
                  const id = Number(e.target.value);
                  setQsRackId(id);
                  const count = shelves.filter((s) => s.rackId === id).length;
                  setQsLabel(`Shelf ${count + 1}`);
                  setQsLevel(String(count + 1));
                }}
              >
                {racks.map((rk) => (
                  <option key={rk.id} value={rk.id}>
                    {rk.rackCode} · {rk.rackName}
                  </option>
                ))}
              </select>
            </div>
            <div className="row g-2">
              <div className="col-6">
                <label className={styles.fieldLabel}>Shelf Label *</label>
                <input
                  className={styles.input}
                  value={qsLabel}
                  onChange={(e) => setQsLabel(e.target.value)}
                  placeholder="e.g. Shelf 5"
                  required
                />
              </div>
              <div className="col-3">
                <label className={styles.fieldLabel}>Level #</label>
                <input
                  type="number"
                  min={1}
                  className={styles.input}
                  value={qsLevel}
                  onChange={(e) => setQsLevel(e.target.value)}
                />
              </div>
              <div className="col-3">
                <label className={styles.fieldLabel}>Capacity</label>
                <input
                  type="number"
                  min={5}
                  className={styles.input}
                  value={qsCap}
                  onChange={(e) => setQsCap(e.target.value)}
                />
              </div>
            </div>
            <div>
              <label className={styles.fieldLabel}>Subject Focus</label>
              <input
                className={styles.input}
                value={qsSubject}
                onChange={(e) => setQsSubject(e.target.value)}
                placeholder="Optional topic focus for this shelf"
              />
            </div>
            {qsErr && <div className={styles.errorText}>{qsErr}</div>}
          </div>
          <div className={styles.modalFooter}>
            {onNavigateToRacks ? (
              <button
                type="button"
                className={styles.backLink}
                onClick={() => {
                  setShowQuickShelfModal(false);
                  catalogRequest.current++;setShowBookForm(false);
                  onNavigateToRacks();
                }}
              >
                Open full Racks &amp; Shelves manager →
              </button>
            ) : (
              <span />
            )}
            <div className="d-flex gap-2">
              <button
                type="button"
                className={`${styles.btn} ${styles.btnOutline}`}
                onClick={() => setShowQuickShelfModal(false)}
              >
                Cancel
              </button>
              <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`}>
                Create Shelf
              </button>
            </div>
          </div>
        </form>
      </div>
    );
  }
}
