import styles from './PaginationFooter.module.css';

interface PaginationFooterProps {
  currentPage: number;
  totalPages: number;
  startIndex: number;
  endIndex: number;
  totalCount: number;
  onPageChange: (page: number) => void;
}

export function PaginationFooter({
  currentPage,
  totalPages,
  startIndex,
  endIndex,
  totalCount,
  onPageChange,
}: PaginationFooterProps) {
  const pages = Array.from({ length: Math.max(1, totalPages) }, (_, i) => i + 1);

  return (
    <div className={styles.root}>
      <div className={styles.inner}>
        <div className={styles.summaryText}>
          Showing <span className={styles.numMedium}>{totalCount === 0 ? 0 : startIndex}</span> to{' '}
          <span className={styles.numMedium}>{totalCount === 0 ? 0 : endIndex}</span> of{' '}
          <span className={styles.numMedium}>{totalCount}</span> salary loans
        </div>

        <div className={styles.controls}>
          <button
            type="button"
            className={`${styles.btn} ${styles.navBtn}`}
            disabled={currentPage <= 1}
            onClick={() => onPageChange(currentPage - 1)}
          >
            Previous
          </button>

          {pages.map((page) => (
            <button
              key={page}
              type="button"
              className={`${styles.btn} ${styles.pageBtn} ${
                page === currentPage ? styles.pageBtnActive : ''
              }`}
              onClick={() => onPageChange(page)}
            >
              <span className={styles.pageLabel}>{page}</span>
            </button>
          ))}

          <button
            type="button"
            className={`${styles.btn} ${styles.navBtn}`}
            disabled={currentPage >= totalPages}
            onClick={() => onPageChange(currentPage + 1)}
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
