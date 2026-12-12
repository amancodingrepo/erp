// Code 39 encodes the stored barcode itself; start/stop and quiet zones are included.
const symbols = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-. $/+%';
const patterns = [0x034,0x121,0x061,0x160,0x031,0x130,0x070,0x025,0x124,0x064,0x109,0x049,0x148,0x019,0x118,0x058,0x00d,0x10c,0x04c,0x01c,0x103,0x043,0x142,0x013,0x112,0x052,0x007,0x106,0x046,0x016,0x181,0x0c1,0x1c0,0x091,0x190,0x0d0,0x085,0x184,0x0c4,0x0a8,0x0a2,0x08a,0x02a];
export function encodeLibraryBarcode(value: string): {bars:Array<{x:number;width:number}>;width:number}|null {
  if (!value || [...value].some(char => !symbols.includes(char))) return null;
  const codes = [0x094, ...[...value].map(char => patterns[symbols.indexOf(char)]), 0x094];
  let x = 10;
  const bars: Array<{ x: number; width: number }> = [];
  for (const code of codes) {
    for (let bit = 8; bit >= 0; bit--) {
      const width = code & (1 << bit) ? 3 : 1;
      if (bit % 2 === 0) bars.push({ x, width });
      x += width;
    }
    x += 1;
  }
  return {bars,width:x+9};
}
export function LibraryBarcode({ value, height = 28, width = '84%', margin = '6px auto' }: { value: string; height?: number; width?: number | string; margin?: number | string }) {
  const encoded=encodeLibraryBarcode(value);
  if(!encoded)return <span role="alert">Barcode requires uppercase Code 39 characters.</span>;
  return <svg role="img" aria-label={`Barcode ${value}`} viewBox={`0 0 ${encoded.width} 28`} preserveAspectRatio="none" style={{ height, margin, width, display: 'block', background: 'white' }}>{encoded.bars.map((bar, i) => <rect key={i} x={bar.x} width={bar.width} height={28} fill="#0f172a" />)}</svg>;
}
