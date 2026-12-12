import { useState } from 'react';
import styles from './LibraryStyles.module.css';

export interface ChartDatum {
  label: string;
  value: number | null;
  color: string;
  subLabel?: string;
}

export const VIBRANT_PALETTE = [
  '#1e2978', // MonitorHR Deep Navy
  '#4f46e5', // Indigo
  '#0ea5e9', // Sky Blue
  '#10b981', // Emerald
  '#f59e0b', // Amber
  '#ec4899', // Rose Pink
  '#8b5cf6', // Violet
  '#14b8a6', // Teal
  '#f97316', // Orange
  '#ef4444', // Crimson
];

interface PieDonutChartProps {
  title: string;
  subtitle?: string;
  data: ChartDatum[];
  formatValue?: (val: number | null) => string;
  defaultMode?: 'donut' | 'pie';
  allowToggle?: boolean;
  centerLabel?: string;
  size?: number;
  legendPosition?: 'auto' | 'side' | 'bottom';
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArcSlice(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  startAngle: number,
  endAngle: number
): string {
  const safeEnd = endAngle - startAngle >= 359.99 ? startAngle + 359.99 : endAngle;
  const startOuter = polarToCartesian(cx, cy, outerR, safeEnd);
  const endOuter = polarToCartesian(cx, cy, outerR, startAngle);
  const largeArc = safeEnd - startAngle <= 180 ? '0' : '1';

  if (innerR <= 0) {
    return [
      'M',
      cx,
      cy,
      'L',
      endOuter.x,
      endOuter.y,
      'A',
      outerR,
      outerR,
      0,
      largeArc,
      1,
      startOuter.x,
      startOuter.y,
      'Z',
    ].join(' ');
  }

  const startInner = polarToCartesian(cx, cy, innerR, safeEnd);
  const endInner = polarToCartesian(cx, cy, innerR, startAngle);
  return [
    'M',
    startOuter.x,
    startOuter.y,
    'A',
    outerR,
    outerR,
    0,
    largeArc,
    0,
    endOuter.x,
    endOuter.y,
    'L',
    endInner.x,
    endInner.y,
    'A',
    innerR,
    innerR,
    0,
    largeArc,
    1,
    startInner.x,
    startInner.y,
    'Z',
  ].join(' ');
}

export function PieDonutChart({
  title,
  subtitle,
  data,
  formatValue = (v) => v==null?'—':String(v),
  defaultMode = 'donut',
  allowToggle = true,
  centerLabel = 'Total',
  size = 196,
  legendPosition = 'auto',
}: PieDonutChartProps) {
  const [mode, setMode] = useState<'donut' | 'pie'>(defaultMode);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const hasUnknown=data.some(d=>d.value==null);
  const nonZero = hasUnknown ? [] : data.filter((d) => d.value != null && d.value > 0);
  const total = nonZero.reduce((sum, d) => sum + d.value, 0);

  const cx = size / 2;
  const cy = size / 2;
  const outerR = size / 2 - 10;
  const innerR = mode === 'donut' ? outerR * 0.56 : 0;

  let currentAngle = 0;
  const slices = nonZero.map((d, idx) => {
    const sweep = total > 0 ? (d.value / total) * 360 : 0;
    const startAngle = currentAngle;
    const endAngle = currentAngle + sweep;
    const midAngle = startAngle + sweep / 2;
    currentAngle = endAngle;
    const pct = total > 0 ? (d.value / total) * 100 : 0;
    return { ...d, idx, startAngle, endAngle, midAngle, pct };
  });

  const activeSlice = hoveredIdx !== null ? slices[hoveredIdx] : null;

  return (
    <div className={styles.cardBox} style={{ height: '100%' }}>
      <div className={styles.cardBoxHeader}>
        <div>
          <h3 className={styles.cardBoxTitle}>{title}</h3>
          {subtitle && <div className={styles.cellSub}>{subtitle}</div>}
        </div>
        {allowToggle && (
          <div className={styles.segmented} style={{ padding: 2 }}>
            <button
              type="button"
              className={`${styles.tabBtn} ${mode === 'donut' ? styles.tabBtnActive : ''}`}
              style={{ height: 22, padding: '0 8px', fontSize: 11 }}
              onClick={() => setMode('donut')}
            >
              Donut
            </button>
            <button
              type="button"
              className={`${styles.tabBtn} ${mode === 'pie' ? styles.tabBtnActive : ''}`}
              style={{ height: 22, padding: '0 8px', fontSize: 11 }}
              onClick={() => setMode('pie')}
            >
              Pie
            </button>
          </div>
        )}
      </div>

      <div className={styles.cardBoxBody}>
        {nonZero.length === 0 ? (
          <div className={styles.emptyRow} style={{ padding: '28px 12px' }}>
            No chart data available for current records.
          </div>
        ) : (
          <div
            style={{
              display: 'flex',
              flexDirection: legendPosition === 'bottom' ? 'column' : 'row',
              flexWrap: legendPosition === 'bottom' ? 'nowrap' : 'wrap',
              justifyContent: 'center',
              alignItems: legendPosition === 'bottom' ? 'stretch' : 'center',
              gap: 14,
            }}
          >
            <div
              style={{
                flex: '0 0 auto',
                display: 'flex',
                justifyContent: 'center',
                margin: legendPosition === 'bottom' ? '0 auto' : undefined,
              }}
            >
              <div style={{ position: 'relative', width: size, height: size }}>
                <svg
                  width={size}
                  height={size}
                  viewBox={`0 0 ${size} ${size}`}
                  role="img"
                  aria-label={title}
                >
                  {slices.map((s) => {
                    const isHovered = hoveredIdx === s.idx;
                    const rOut = isHovered ? outerR + 4 : outerR;
                    const path = describeArcSlice(cx, cy, rOut, innerR, s.startAngle, s.endAngle);
                    const labelPos = polarToCartesian(
                      cx,
                      cy,
                      mode === 'donut' ? (outerR + innerR) / 2 : outerR * 0.64,
                      s.midAngle
                    );
                    return (
                      <g
                        key={s.label}
                        onMouseEnter={() => setHoveredIdx(s.idx)}
                        onMouseLeave={() => setHoveredIdx(null)}
                        style={{ cursor: 'pointer', transition: 'opacity 0.15s ease' }}
                        opacity={hoveredIdx !== null && !isHovered ? 0.62 : 1}
                      >
                        <path
                          d={path}
                          fill={s.color}
                          stroke="#ffffff"
                          strokeWidth={slices.length > 1 ? 2 : 0}
                        />
                        {s.pct >= 8 && (
                          <text
                            x={labelPos.x}
                            y={labelPos.y}
                            textAnchor="middle"
                            dominantBaseline="central"
                            fill="#ffffff"
                            fontSize={10.5}
                            fontWeight={700}
                            style={{ pointerEvents: 'none', fontVariantNumeric: 'tabular-nums' }}
                          >
                            {Math.round(s.pct)}%
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>

                {mode === 'donut' && (
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      pointerEvents: 'none',
                      padding: '0 24px',
                      textAlign: 'center',
                    }}
                  >
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 600,
                        textTransform: 'uppercase',
                        letterSpacing: '0.03em',
                        color: '#64748b',
                        maxWidth: 86,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {activeSlice ? activeSlice.label : centerLabel}
                    </span>
                    <span
                      style={{
                        fontSize: 15,
                        fontWeight: 700,
                        color: activeSlice ? activeSlice.color : '#0f172a',
                        fontVariantNumeric: 'tabular-nums',
                        lineHeight: '20px',
                      }}
                    >
                      {activeSlice ? formatValue(activeSlice.value) : formatValue(hasUnknown?null:total)}
                    </span>
                    {activeSlice && (
                      <span style={{ fontSize: 10, color: '#64748b', fontVariantNumeric: 'tabular-nums' }}>
                        {activeSlice.pct.toFixed(1)}%
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div
              style={{
                flex: legendPosition === 'bottom' ? '1 1 auto' : '1 1 220px',
                minWidth: 0,
                width: legendPosition === 'bottom' ? '100%' : undefined,
              }}
            >
              <div className="d-flex flex-column gap-1">
                {slices.map((s) => {
                  const isHovered = hoveredIdx === s.idx;
                  return (
                    <div
                      key={s.label}
                      onMouseEnter={() => setHoveredIdx(s.idx)}
                      onMouseLeave={() => setHoveredIdx(null)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        padding: '5px 8px',
                        borderRadius: 6,
                        backgroundColor: isHovered ? '#f1f5f9' : 'transparent',
                        cursor: 'pointer',
                        transition: 'background-color 0.12s ease',
                      }}
                    >
                      <div
                        className="d-flex align-items-center gap-2"
                        style={{ flex: 1, minWidth: 0 }}
                      >
                        <span
                          style={{
                            width: 10,
                            height: 10,
                            borderRadius: 3,
                            backgroundColor: s.color,
                            flexShrink: 0,
                          }}
                        />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div
                            className={styles.cellPrimary}
                            style={{
                              fontSize: 12,
                              lineHeight: '16px',
                              overflowWrap: 'anywhere',
                            }}
                          >
                            {s.label}
                          </div>
                          {s.subLabel && (
                            <div
                              className={styles.cellSub}
                              style={{ lineHeight: '14px' }}
                            >
                              {s.subLabel}
                            </div>
                          )}
                        </div>
                      </div>
                      <div
                        className="text-end"
                        style={{ flexShrink: 0, whiteSpace: 'nowrap' }}
                      >
                        <span
                          className={styles.cellPrimary}
                          style={{ fontSize: 12, fontVariantNumeric: 'tabular-nums' }}
                        >
                          {formatValue(s.value)}
                        </span>
                        <span
                          className={styles.cellSub}
                          style={{ marginLeft: 5, fontVariantNumeric: 'tabular-nums' }}
                        >
                          ({s.pct.toFixed(1)}%)
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

interface BarChartItem {
  label: string;
  value: number;
  secondaryValue?: number;
  color: string;
  secondaryColor?: string;
  meta?: string;
}

interface HorizontalBarChartProps {
  title: string;
  subtitle?: string;
  items: BarChartItem[];
  primaryLegend?: string;
  secondaryLegend?: string;
  formatValue?: (val: number | null) => string;
}

export function HorizontalBarChart({
  title,
  subtitle,
  items,
  primaryLegend,
  secondaryLegend,
  formatValue = (v) => v==null?'—':String(v),
}: HorizontalBarChartProps) {
  const maxVal = Math.max(
    1,
    ...items.map((i) => Math.max(i.value, i.secondaryValue ?? 0))
  );

  return (
    <div className={styles.cardBox} style={{ height: '100%' }}>
      <div className={styles.cardBoxHeader}>
        <div>
          <h3 className={styles.cardBoxTitle}>{title}</h3>
          {subtitle && <div className={styles.cellSub}>{subtitle}</div>}
        </div>
        {(primaryLegend || secondaryLegend) && (
          <div className="d-flex align-items-center gap-3" style={{ fontSize: 11 }}>
            {primaryLegend && (
              <span className="d-inline-flex align-items-center gap-1">
                <span style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: '#1e2978' }} />
                {primaryLegend}
              </span>
            )}
            {secondaryLegend && (
              <span className="d-inline-flex align-items-center gap-1">
                <span style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: '#10b981' }} />
                {secondaryLegend}
              </span>
            )}
          </div>
        )}
      </div>
      <div className={styles.cardBoxBody}>
        <div className="d-flex flex-column gap-2">
          {items.map((item) => {
            const pPct = Math.round((item.value / maxVal) * 100);
            const sPct =
              item.secondaryValue !== undefined
                ? Math.round((item.secondaryValue / maxVal) * 100)
                : null;
            return (
              <div key={item.label} style={{ padding: '4px 0' }}>
                <div className="d-flex justify-content-between align-items-baseline mb-1" style={{ fontSize: 12 }}>
                  <span className={styles.cellPrimary}>{item.label}</span>
                  <span className={`${styles.cellSub} ${styles.tabNums}`}>
                    <strong style={{ color: item.color }}>{formatValue(item.value)}</strong>
                    {item.secondaryValue !== undefined && (
                      <>
                        {' · '}
                        <strong style={{ color: item.secondaryColor || '#10b981' }}>
                          {formatValue(item.secondaryValue)}
                        </strong>
                      </>
                    )}
                    {item.meta ? ` · ${item.meta}` : ''}
                  </span>
                </div>
                <div className="d-flex flex-column gap-1">
                  <div
                    style={{
                      height: 8,
                      width: '100%',
                      borderRadius: 9999,
                      backgroundColor: '#f1f5f9',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: `${Math.max(item.value > 0 ? 4 : 0, pPct)}%`,
                        height: '100%',
                        backgroundColor: item.color,
                        borderRadius: 9999,
                        transition: 'width 0.25s ease',
                      }}
                    />
                  </div>
                  {sPct !== null && (
                    <div
                      style={{
                        height: 6,
                        width: '100%',
                        borderRadius: 9999,
                        backgroundColor: '#f1f5f9',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          width: `${Math.max(item.secondaryValue! > 0 ? 4 : 0, sPct)}%`,
                          height: '100%',
                          backgroundColor: item.secondaryColor || '#10b981',
                          borderRadius: 9999,
                          transition: 'width 0.25s ease',
                        }}
                      />
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface MonthlyBarPoint {
  month: string;
  issued: number;
  returned: number;
  overdue: number;
}

export function CirculationActivityChart({ data }: { data: MonthlyBarPoint[] }) {
  const maxVal = Math.max(1, ...data.map((d) => Math.max(d.issued, d.returned, d.overdue)));
  const svgH = 212;
  const barAreaH = 170;

  const totalIssued = data.reduce((sum, d) => sum + d.issued, 0);
  const totalReturned = data.reduce((sum, d) => sum + d.returned, 0);
  const totalOverdue = data.reduce((sum, d) => sum + d.overdue, 0);
  const peakPoint = data.reduce(
    (best, cur) => (cur.issued > best.issued ? cur : best),
    data[0] ?? { month: '-', issued: 0, returned: 0, overdue: 0 }
  );

  return (
    <div
      className={styles.cardBox}
      style={{ height: '100%', display: 'flex', flexDirection: 'column' }}
    >
      <div className={styles.cardBoxHeader}>
        <div>
          <h3 className={styles.cardBoxTitle}>Monthly Circulation Trend (Issues vs Returns vs Overdue)</h3>
          <div className={styles.cellSub}>Multi-series volume comparison</div>
        </div>
        <div className="d-flex flex-wrap align-items-center gap-3" style={{ fontSize: 11 }}>
          <span className="d-inline-flex align-items-center gap-1">
            <span style={{ width: 9, height: 9, borderRadius: 2, backgroundColor: '#4f46e5' }} />
            Issued
          </span>
          <span className="d-inline-flex align-items-center gap-1">
            <span style={{ width: 9, height: 9, borderRadius: 2, backgroundColor: '#10b981' }} />
            Returned
          </span>
          <span className="d-inline-flex align-items-center gap-1">
            <span style={{ width: 9, height: 9, borderRadius: 2, backgroundColor: '#ef4444' }} />
            Overdue
          </span>
        </div>
      </div>
      <div
        className={styles.cardBoxBody}
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: 14,
        }}
      >
        <div style={{ width: '100%', overflowX: 'auto', flex: '1 1 auto', display: 'flex', alignItems: 'center' }}>
          <svg
            viewBox={`0 0 ${Math.max(360, data.length * 88)} ${svgH}`}
            style={{ width: '100%', minWidth: 320, height: 245 }}
            role="img"
            aria-label="Monthly Circulation Trend Chart"
          >
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const y = 18 + barAreaH * (1 - t);
              return (
                <g key={t}>
                  <line
                    x1={28}
                    y1={y}
                    x2={Math.max(360, data.length * 88) - 10}
                    y2={y}
                    stroke="#f1f5f9"
                    strokeWidth={1}
                  />
                  <text
                    x={22}
                    y={y + 3}
                    textAnchor="end"
                    fontSize={9.5}
                    fill="#94a3b8"
                    style={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    {Math.round(maxVal * t)}
                  </text>
                </g>
              );
            })}

            {data.map((d, i) => {
              const groupX = 44 + i * 84;
              const hIss = (d.issued / maxVal) * barAreaH;
              const hRet = (d.returned / maxVal) * barAreaH;
              const hOvd = (d.overdue / maxVal) * barAreaH;
              const baseY = 18 + barAreaH;

              return (
                <g key={d.month}>
                  <rect
                    x={groupX}
                    y={baseY - hIss}
                    width={16}
                    height={Math.max(2, hIss)}
                    rx={4}
                    fill="#4f46e5"
                  />
                  <text
                    x={groupX + 8}
                    y={baseY - hIss - 5}
                    textAnchor="middle"
                    fontSize={9.5}
                    fontWeight={600}
                    fill="#4f46e5"
                  >
                    {d.issued}
                  </text>

                  <rect
                    x={groupX + 19}
                    y={baseY - hRet}
                    width={16}
                    height={Math.max(2, hRet)}
                    rx={4}
                    fill="#10b981"
                  />
                  <text
                    x={groupX + 27}
                    y={baseY - hRet - 5}
                    textAnchor="middle"
                    fontSize={9.5}
                    fontWeight={600}
                    fill="#10b981"
                  >
                    {d.returned}
                  </text>

                  <rect
                    x={groupX + 38}
                    y={baseY - hOvd}
                    width={16}
                    height={Math.max(2, hOvd)}
                    rx={4}
                    fill="#ef4444"
                  />
                  <text
                    x={groupX + 46}
                    y={baseY - hOvd - 5}
                    textAnchor="middle"
                    fontSize={9.5}
                    fontWeight={600}
                    fill="#ef4444"
                  >
                    {d.overdue}
                  </text>

                  <text
                    x={groupX + 27}
                    y={baseY + 16}
                    textAnchor="middle"
                    fontSize={10.5}
                    fontWeight={600}
                    fill="#475569"
                  >
                    {d.month}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Bottom Summary Strip so card stays balanced & informative */}
        <div className="row g-2" style={{ borderTop: '1px solid #f1f5f9', paddingTop: 10 }}>
          <div className="col-6 col-sm-3">
            <div style={{ padding: '6px 9px', borderRadius: 7, backgroundColor: '#eef2ff', border: '1px solid #c7d2fe' }}>
              <div style={{ fontSize: 10, fontWeight: 600, color: '#4338ca', textTransform: 'uppercase' }}>
                Period Issued
              </div>
              <div style={{ fontSize: 15, fontWeight: 700, color: '#4f46e5', fontVariantNumeric: 'tabular-nums' }}>
                {totalIssued}
              </div>
            </div>
          </div>
          <div className="col-6 col-sm-3">
            <div style={{ padding: '6px 9px', borderRadius: 7, backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0' }}>
              <div style={{ fontSize: 10, fontWeight: 600, color: '#047857', textTransform: 'uppercase' }}>
                Returned
              </div>
              <div style={{ fontSize: 15, fontWeight: 700, color: '#16a34a', fontVariantNumeric: 'tabular-nums' }}>
                {totalReturned}
              </div>
            </div>
          </div>
          <div className="col-6 col-sm-3">
            <div style={{ padding: '6px 9px', borderRadius: 7, backgroundColor: '#fef2f2', border: '1px solid #fecaca' }}>
              <div style={{ fontSize: 10, fontWeight: 600, color: '#b91c1c', textTransform: 'uppercase' }}>
                Overdue
              </div>
              <div style={{ fontSize: 15, fontWeight: 700, color: '#ef4444', fontVariantNumeric: 'tabular-nums' }}>
                {totalOverdue}
              </div>
            </div>
          </div>
          <div className="col-6 col-sm-3">
            <div style={{ padding: '6px 9px', borderRadius: 7, backgroundColor: '#f0f9ff', border: '1px solid #bae6fd' }}>
              <div style={{ fontSize: 10, fontWeight: 600, color: '#0369a1', textTransform: 'uppercase' }}>
                Peak Month
              </div>
              <div style={{ fontSize: 15, fontWeight: 700, color: '#0284c7', fontVariantNumeric: 'tabular-nums' }}>
                {peakPoint.month} ({peakPoint.issued})
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
