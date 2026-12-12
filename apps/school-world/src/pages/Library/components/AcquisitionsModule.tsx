import { FormEvent, useMemo, useState } from 'react';
import { Building2, Check, PackageCheck, Plus, Search, ShoppingCart, Truck, X } from 'lucide-react';
import {
  formatINR,
  formatShortDate,
  LibraryShelf,
  PurchaseOrder,
  PurchaseOrderStatus,
  TODAY_ISO,
  Vendor,
} from '../types';
import { getPillToneClass, GuideButton } from './ModuleShared';
import styles from './LibraryStyles.module.css';

interface AcquisitionsModuleProps {
  vendors: Vendor[];
  purchaseOrders: PurchaseOrder[];
  shelves?: LibraryShelf[];
  onAddPO: (po: Omit<PurchaseOrder, 'id' | 'poNumber'>) => void;
  onUpdatePOStatus: (poId: number, status: PurchaseOrderStatus) => void;
  onReceiveIntoCatalog: (po: PurchaseOrder, targetShelfCode?: string) => void;
  onAddVendor: (vendor: Omit<Vendor, 'id' | 'code'>) => void;
}

export function AcquisitionsModule({
  vendors,
  purchaseOrders,
  shelves = [],
  onAddPO,
  onUpdatePOStatus,
  onReceiveIntoCatalog,
  onAddVendor,
}: AcquisitionsModuleProps) {
  const [tab, setTab] = useState<'orders' | 'vendors'>('orders');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | PurchaseOrderStatus>('All');
  const [receiveTarget, setReceiveTarget] = useState<PurchaseOrder | null>(null);
  const [receiveErr,setReceiveErr] = useState<string|null>(null);
  const [receiveSaving,setReceiveSaving] = useState(false);
  const [receiveShelf, setReceiveShelf] = useState('');

  const [showPoModal, setShowPoModal] = useState(false);
  const [poTitle, setPoTitle] = useState('');
  const [poAuthor, setPoAuthor] = useState('');
  const [poIsbn, setPoIsbn] = useState('');
  const [poCategory, setPoCategory] = useState('');
  const [poVendorId, setPoVendorId] = useState<number>(vendors[0]?.id ?? 0);
  const [poQty, setPoQty] = useState('');
  const [poPrice, setPoPrice] = useState('');
  const [poExpected, setPoExpected] = useState('');
  const [poRequestedBy, setPoRequestedBy] = useState('');

  const [showVendorModal, setShowVendorModal] = useState(false);
  const [vName, setVName] = useState('');
  const [vContact, setVContact] = useState('');
  const [vPhone, setVPhone] = useState('');
  const [vEmail, setVEmail] = useState('');
  const [vCity, setVCity] = useState('');
  const [vCats, setVCats] = useState('');

  const filteredPOs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return purchaseOrders.filter((po) => {
      if (statusFilter !== 'All' && po.status !== statusFilter) return false;
      if (q) {
        const v = vendors.find((vn) => vn.id === po.vendorId);
        return (
          po.poNumber.toLowerCase().includes(q) ||
          po.bookTitle.toLowerCase().includes(q) ||
          po.isbn.toLowerCase().includes(q) ||
          (v?.name.toLowerCase().includes(q) ?? false)
        );
      }
      return true;
    });
  }, [purchaseOrders, vendors, search, statusFilter]);

  const totalSpend = purchaseOrders
    .filter((p) => p.status !== 'Cancelled')
    .reduce((s, p) => s + p.quantity * p.unitPrice, 0);

  const handleSavePO = async (e: FormEvent) => {
    e.preventDefault();
    try {
    if (!poTitle.trim()) return;
    await onAddPO({
      vendorId: poVendorId,
      bookTitle: poTitle.trim(),
      author: poAuthor.trim(),
      isbn: poIsbn.trim(),
      category: poCategory.trim(),
      quantity: Number(poQty),
      unitPrice: Number(poPrice),
      orderDate: TODAY_ISO,
      expectedDate: poExpected,
      status: 'Requested',
      requestedBy: poRequestedBy.trim(),
    });
    setShowPoModal(false);
    setPoTitle('');
    setPoAuthor('');
    } catch { /* The controller displays the server error; retain this form. */ }
  };

  const handleSaveVendor = async (e: FormEvent) => {
    e.preventDefault();
    try {
    if (!vName.trim()) return;
    await onAddVendor({
      name: vName.trim(),
      contactPerson: vContact.trim(),
      phone: vPhone.trim(),
      email: vEmail.trim(),
      city: vCity.trim(),
      categories: vCats.trim(),
      rating: 0,
    });
    setShowVendorModal(false);
    setVName('');
    setVContact('');
    } catch { /* The controller displays the server error; retain this form. */ }
  };

  return (
    <div className={styles.modulePage}>
      <div className={styles.topHeaderRow}>
        <div className={styles.pageHeadingGroup}>
          <h1 className={styles.pageTitle}>Acquisitions &amp; Vendors</h1>
          <p className={styles.pageSub}>
            Book procurement workflow from requisition to catalog intake &amp; supplier management
          </p>
        </div>
        <div className={styles.actionsWrap}>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnOutline}`}
            onClick={() => setShowVendorModal(true)}
          >
            <Building2 size={14} />
            <span>Add Vendor</span>
          </button>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnPrimary}`}
            onClick={() => setShowPoModal(true)}
          >
            <Plus size={15} />
            <span>New Purchase Order</span>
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
              placeholder="Search PO #, title, ISBN, or vendor..."
            />
          </div>
          {tab === 'orders' && (
            <select
              className={styles.filterSelect}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'All' | PurchaseOrderStatus)}
            >
              <option value="All">All PO Status</option>
              <option value="Requested">Requested</option>
              <option value="Approved">Approved</option>
              <option value="Ordered">Ordered</option>
              <option value="Received">Received</option>
            </select>
          )}
        </div>
        <GuideButton
          title="Acquisitions Workflow Guide"
          steps={[
            'Create a Purchase Order from faculty/member requests.',
            'Move POs through Requested → Approved → Ordered → Received.',
            'Click Receive & Catalog on ordered items to automatically mint Accession copies in Catalog.',
          ]}
        />
      </div>

      <div className={styles.summaryBar}>
        <span className={styles.summaryStrong}>{purchaseOrders.length} orders</span>
        <span className={styles.divider}>|</span>
        <span>
          Total PO Value: <span className={styles.summaryNavy}>{formatINR(totalSpend)}</span>
        </span>
        <span>
          Vendors: <span className={styles.summaryGreen}>{vendors.length}</span>
        </span>
      </div>

      <div className={styles.tableCard}>
        <div className={styles.viewToggleBar}>
          <div className={styles.segmented}>
            <button
              type="button"
              className={`${styles.tabBtn} ${tab === 'orders' ? styles.tabBtnActive : ''}`}
              onClick={() => setTab('orders')}
            >
              <ShoppingCart size={14} />
              <span>Purchase Orders ({purchaseOrders.length})</span>
            </button>
            <button
              type="button"
              className={`${styles.tabBtn} ${tab === 'vendors' ? styles.tabBtnActive : ''}`}
              onClick={() => setTab('vendors')}
            >
              <Building2 size={14} />
              <span>Approved Vendors ({vendors.length})</span>
            </button>
          </div>
        </div>

        {tab === 'orders' ? (
          <>
            <div className={`${styles.tableWrap} table-responsive d-none d-md-block`}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>PO #</th>
                    <th>Book Title &amp; ISBN</th>
                    <th>Vendor</th>
                    <th className={styles.numRight}>Qty × Rate</th>
                    <th className={styles.numRight}>Total</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPOs.map((po) => {
                    const vendor = vendors.find((v) => v.id === po.vendorId);
                    const tone =
                      po.status === 'Received'
                        ? 'green'
                        : po.status === 'Ordered'
                          ? 'indigo'
                          : po.status === 'Approved'
                            ? 'amber'
                            : 'slate';
                    return (
                      <tr key={po.id}>
                        <td className={styles.tabNums}>
                          <div className={styles.cellPrimary}>{po.poNumber}</div>
                          <div className={styles.cellSub}>Exp {formatShortDate(po.expectedDate)}</div>
                        </td>
                        <td>
                          <div className={styles.cellPrimary}>{po.bookTitle}</div>
                          <div className={styles.cellSub}>
                            {po.author} · {po.isbn}
                          </div>
                        </td>
                        <td>
                          <div>{vendor?.name ?? '—'}</div>
                          <div className={styles.cellSub}>Req by: {po.requestedBy}</div>
                        </td>
                        <td className={`${styles.numRight} ${styles.tabNums}`}>
                          {po.quantity} × {formatINR(po.unitPrice)}
                        </td>
                        <td className={`${styles.numRight} ${styles.tabNums} ${styles.cellPrimary}`}>
                          {formatINR(po.quantity * po.unitPrice)}
                        </td>
                        <td>
                          <span className={getPillToneClass(tone)}>{po.status}</span>
                        </td>
                        <td>
                          <div className="d-flex flex-wrap gap-1">
                            {po.status === 'Requested' && (
                              <button
                                type="button"
                                className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                                onClick={() => { void Promise.resolve(onUpdatePOStatus(po.id, 'Approved')).catch(() => {}); }}
                              >
                                <Check size={12} />
                                <span>Approve</span>
                              </button>
                            )}
                            {po.status === 'Approved' && (
                              <button
                                type="button"
                                className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                                onClick={() => { void Promise.resolve(onUpdatePOStatus(po.id, 'Ordered')).catch(() => {}); }}
                              >
                                <Truck size={12} />
                                <span>Mark Ordered</span>
                              </button>
                            )}
                            {po.status === 'Ordered' && (
                              <button
                                type="button"
                                className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
                                onClick={() => {setReceiveShelf(shelves[0]?.shelfCode ?? '');setReceiveErr(null);setReceiveTarget(po);}}
                              >
                                <PackageCheck size={12} />
                                <span>Receive &amp; Catalog</span>
                              </button>
                            )}
                            {po.status === 'Received' && (
                              <span className={styles.cellSub}>
                                Cataloged {formatShortDate(po.receivedDate || TODAY_ISO)}
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className={`${styles.mobileList} d-block d-md-none`}>
              {filteredPOs.map((po) => {
                const vendor = vendors.find((v) => v.id === po.vendorId);
                const tone =
                  po.status === 'Received'
                    ? 'green'
                    : po.status === 'Ordered'
                      ? 'indigo'
                      : po.status === 'Approved'
                        ? 'amber'
                        : 'slate';
                return (
                  <div key={po.id} className={styles.mobileCard}>
                    <div className={styles.mobileCardHeader}>
                      <div>
                        <div className={styles.cellPrimary}>{po.bookTitle}</div>
                        <div className={styles.cellSub}>
                          {po.poNumber} · {vendor?.name ?? '—'}
                        </div>
                      </div>
                      <span className={getPillToneClass(tone)}>{po.status}</span>
                    </div>
                    <div className="row g-2">
                      <div className="col-6">
                        <div className={styles.mobileMetric}>
                          <span className={styles.mobileMetricLabel}>Qty × Rate</span>
                          <span className={styles.mobileMetricVal}>
                            {po.quantity} × {formatINR(po.unitPrice)}
                          </span>
                        </div>
                      </div>
                      <div className="col-6">
                        <div className={styles.mobileMetric}>
                          <span className={styles.mobileMetricLabel}>Total Value</span>
                          <span className={styles.mobileMetricVal}>
                            {formatINR(po.quantity * po.unitPrice)}
                          </span>
                        </div>
                      </div>
                    </div>
                    {po.status !== 'Received' && (
                      <div className="d-flex justify-content-end gap-2">
                        {po.status === 'Requested' && (
                          <button
                            type="button"
                            className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                            onClick={() => { void Promise.resolve(onUpdatePOStatus(po.id, 'Approved')).catch(() => {}); }}
                          >
                            Approve
                          </button>
                        )}
                        {po.status === 'Approved' && (
                          <button
                            type="button"
                            className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                            onClick={() => { void Promise.resolve(onUpdatePOStatus(po.id, 'Ordered')).catch(() => {}); }}
                          >
                            Mark Ordered
                          </button>
                        )}
                        {po.status === 'Ordered' && (
                          <button
                            type="button"
                            className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
                            onClick={() => {setReceiveShelf(shelves[0]?.shelfCode ?? '');setReceiveErr(null);setReceiveTarget(po);}}
                          >
                            Receive &amp; Catalog
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <>
            <div className={`${styles.tableWrap} table-responsive d-none d-md-block`}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Supplier Name</th>
                    <th>Contact Person</th>
                    <th>City &amp; GST</th>
                    <th>Specialties</th>
                    <th className={styles.numRight}>Rating</th>
                  </tr>
                </thead>
                <tbody>
                  {vendors.map((v) => (
                    <tr key={v.id}>
                      <td className={`${styles.cellPrimary} ${styles.tabNums}`}>{v.code}</td>
                      <td>
                        <div className={styles.cellPrimary}>{v.name}</div>
                        <div className={styles.cellSub}>{v.email}</div>
                      </td>
                      <td>
                        <div>{v.contactPerson}</div>
                        <div className={styles.cellSub}>{v.phone}</div>
                      </td>
                      <td>
                        <div>{v.city}</div>
                        <div className={styles.cellSub}>{v.gstNo || '—'}</div>
                      </td>
                      <td>{v.categories}</td>
                      <td className={`${styles.numRight} ${styles.tabNums}`}>{v.rating.toFixed(1)} / 5</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className={`${styles.mobileList} d-block d-md-none`}>
              {vendors.map((v) => (
                <div key={v.id} className={styles.mobileCard}>
                  <div className={styles.mobileCardHeader}>
                    <div>
                      <div className={styles.cellPrimary}>{v.name}</div>
                      <div className={styles.cellSub}>
                        {v.code} · {v.city}
                      </div>
                    </div>
                    <span className={getPillToneClass('indigo')}>{v.rating.toFixed(1)} / 5</span>
                  </div>
                  <div className="row g-2">
                    <div className="col-6">
                      <div className={styles.mobileMetric}>
                        <span className={styles.mobileMetricLabel}>Contact</span>
                        <span className={styles.mobileMetricVal}>{v.contactPerson}</span>
                      </div>
                    </div>
                    <div className="col-6">
                      <div className={styles.mobileMetric}>
                        <span className={styles.mobileMetricLabel}>Specialties</span>
                        <span className={styles.mobileMetricVal}>{v.categories}</span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {showPoModal && (
        <div className={styles.backdrop} role="dialog" aria-modal="true">
          <form className={styles.modal} onSubmit={handleSavePO}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>Create Purchase Order</h3>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={() => setShowPoModal(false)}
              >
                <X size={16} />
              </button>
            </div>
            <div className={styles.modalBody}>
              <div className="row g-2">
                <div className="col-12">
                  <label className={styles.fieldLabel}>Book Title *</label>
                  <input
                    className={styles.input}
                    value={poTitle}
                    onChange={(e) => setPoTitle(e.target.value)}
                    required
                  />
                </div>
                <div className="col-6">
                  <label className={styles.fieldLabel}>Author</label>
                  <input
                    className={styles.input}
                    value={poAuthor}
                    onChange={(e) => setPoAuthor(e.target.value)}
                  />
                </div>
                <div className="col-6">
                  <label className={styles.fieldLabel}>ISBN</label>
                  <input
                    className={styles.input}
                    value={poIsbn}
                    onChange={(e) => setPoIsbn(e.target.value)}
                  />
                </div>
                <div className="col-6">
                  <label className={styles.fieldLabel}>Vendor</label>
                  <select
                    className={styles.select}
                    value={poVendorId}
                    onChange={(e) => setPoVendorId(Number(e.target.value))}
                  >
                    {vendors.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-6">
                  <label className={styles.fieldLabel}>Category</label>
                  <input
                    className={styles.input}
                    value={poCategory}
                    onChange={(e) => setPoCategory(e.target.value)}
                  />
                </div>
                <div className="col-4">
                  <label className={styles.fieldLabel}>Qty</label>
                  <input
                    type="number"
                    min={1}
                    className={styles.input}
                    required
                    value={poQty}
                    onChange={(e) => setPoQty(e.target.value)}
                  />
                </div>
                <div className="col-4">
                  <label className={styles.fieldLabel}>Unit Price (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min={1}
                    className={styles.input}
                    required
                    value={poPrice}
                    onChange={(e) => setPoPrice(e.target.value)}
                  />
                </div>
                <div className="col-4">
                  <label className={styles.fieldLabel}>Expected Date</label>
                  <input
                    type="date"
                    className={styles.input}
                    value={poExpected}
                    onChange={(e) => setPoExpected(e.target.value)}
                  />
                </div>
                <div className="col-12">
                  <label className={styles.fieldLabel}>Requested By</label>
                  <input
                    className={styles.input}
                    value={poRequestedBy}
                    onChange={(e) => setPoRequestedBy(e.target.value)}
                  />
                </div>
              </div>
            </div>
            <div className={styles.modalFooter}>
              <span className={styles.cellSub}>
                Total: {formatINR((Number(poQty) || 0) * (Number(poPrice) || 0))}
              </span>
              <div className="d-flex gap-2">
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnOutline}`}
                  onClick={() => setShowPoModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`}>
                  Create PO
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {showVendorModal && (
        <div className={styles.backdrop} role="dialog" aria-modal="true">
          <form className={styles.modal} onSubmit={handleSaveVendor}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>Register Book Supplier</h3>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={() => setShowVendorModal(false)}
              >
                <X size={16} />
              </button>
            </div>
            <div className={styles.modalBody}>
              <div className="row g-2">
                <div className="col-12">
                  <label className={styles.fieldLabel}>Vendor Name *</label>
                  <input
                    className={styles.input}
                    value={vName}
                    onChange={(e) => setVName(e.target.value)}
                    required
                  />
                </div>
                <div className="col-6">
                  <label className={styles.fieldLabel}>Contact Person</label>
                  <input
                    className={styles.input}
                    value={vContact}
                    onChange={(e) => setVContact(e.target.value)}
                  />
                </div>
                <div className="col-6">
                  <label className={styles.fieldLabel}>City</label>
                  <input
                    className={styles.input}
                    value={vCity}
                    onChange={(e) => setVCity(e.target.value)}
                  />
                </div>
                <div className="col-6">
                  <label className={styles.fieldLabel}>Phone</label>
                  <input
                    className={styles.input}
                    value={vPhone}
                    onChange={(e) => setVPhone(e.target.value)}
                  />
                </div>
                <div className="col-6">
                  <label className={styles.fieldLabel}>Email</label>
                  <input
                    className={styles.input}
                    value={vEmail}
                    onChange={(e) => setVEmail(e.target.value)}
                  />
                </div>
                <div className="col-12">
                  <label className={styles.fieldLabel}>Categories Supplied</label>
                  <input
                    className={styles.input}
                    value={vCats}
                    onChange={(e) => setVCats(e.target.value)}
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
                  onClick={() => setShowVendorModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`}>
                  Save Vendor
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
      {receiveTarget && (
        <div className={styles.backdrop} role="dialog" aria-modal="true">
          <form
            className={styles.modal}
            onSubmit={async (e) => {
              e.preventDefault();
              if(receiveSaving)return;
              if(!shelves.some(shelf=>shelf.shelfCode===receiveShelf)){setReceiveErr('Select a saved rack / shelf.');return;}
              setReceiveSaving(true);setReceiveErr(null);
              try {await onReceiveIntoCatalog(receiveTarget, receiveShelf);setReceiveTarget(null);}
              catch(error:any){setReceiveErr(error.message || 'Unable to receive this PO.');}
              finally{setReceiveSaving(false);}
            }}
          >
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>Receive PO into Catalog — {receiveTarget.poNumber}</h3>
              <button
                type="button"
                className={styles.modalCloseBtn}
                disabled={receiveSaving} onClick={() => setReceiveTarget(null)}
              >
                <X size={16} />
              </button>
            </div>
            <div className={styles.modalBody}>
              <div className={styles.mobileMetric}>
                <div className={styles.cellPrimary}>{receiveTarget.bookTitle}</div>
                <div className={styles.cellSub}>
                  {receiveTarget.quantity} copies · ISBN {receiveTarget.isbn}
                </div>
              </div>
              <div>
                <label className={styles.fieldLabel}>Target Rack / Shelf Placement *</label>
                {shelves.length > 0 ? (
                  <select
                    className={styles.select}
                    disabled={receiveSaving} value={receiveShelf}
                    onChange={(e) => setReceiveShelf(e.target.value)}
                  >
                    {shelves.map((sh) => (
                      <option key={sh.id} value={sh.shelfCode}>
                        {sh.shelfCode} ({sh.subjectFocus})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    className={styles.input}
                    disabled={receiveSaving} value={receiveShelf}
                    onChange={(e) => setReceiveShelf(e.target.value)}
                    placeholder="e.g. R-A1 / Shelf 1"
                    required
                  />
                )}
              </div>
            </div>
            {receiveErr && <div className={styles.summaryCrimson} role="alert">{receiveErr}</div>}
            <div className={styles.modalFooter}>
              <span className={styles.cellSub}>
                Creates {receiveTarget.quantity} barcoded accession copies automatically
              </span>
              <div className="d-flex gap-2">
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnOutline}`}
                  disabled={receiveSaving} onClick={() => setReceiveTarget(null)}
                >
                  Cancel
                </button>
                <button disabled={receiveSaving} type="submit" className={`${styles.btn} ${styles.btnPrimary}`}>
                  Confirm &amp; Catalog
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
