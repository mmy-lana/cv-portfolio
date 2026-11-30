/**
 * Geometry for the inverted-T "used in personal and portfolio projects" card (D-057).
 *
 * The silhouette is a single closed path: a stem over the middle columns (rounded top corners),
 * two concave fillets where the stem meets the base bar, and a full-width base bar whose wings
 * are rounded on every corner. Every corner of the block uses the same radius, so it reads as one
 * continuous rounded shape that interlocks with the two side cards instead of fusing into them.
 *
 * Drawing the frame as one stroked path (instead of stacking a stem surface and a base surface)
 * is what keeps the 1px border continuous: two stacked surfaces always leave a horizontal
 * hairline plus a background seam across the middle of the T.
 *
 * All coordinates are border-box CSS pixels. The path is drawn half a stroke inside the border
 * box, so the 1px stroke lands exactly where a CSS border would.
 */

/** `rounded-2xl` in the Tailwind theme — the radius of every corner of the silhouette. */
export const INVERTED_T_RADIUS = 16;

/** `border` in the Tailwind theme. */
export const INVERTED_T_STROKE = 1;

export interface InvertedTGeometry {
  /** Border-box width of the card, in CSS pixels. */
  width: number;
  /** Border-box height of the card, in CSS pixels. */
  height: number;
  /** Distance from the card's left border edge to the stem's left edge. */
  stemLeft: number;
  /** Distance from the card's left border edge to the stem's right edge. */
  stemRight: number;
  /**
   * Distance from the card's top border edge to the base bar's top edge. It includes the grid
   * row gap, so the wings' top edge sits one gutter below the side cards' bottom borders.
   */
  notchHeight: number;
}

const format = (value: number): string => `${Math.round(value * 100) / 100}`;

/**
 * Build the `d` attribute of the inverted-T frame.
 *
 * Returns an empty string for input that cannot describe a T (non-finite values, a card narrower
 * than its own stroke, a stem with no width, a notch outside the card) so a broken measurement
 * renders no frame instead of a corrupt one. Radii are clamped rather than rejected, because a
 * short card must still get a frame.
 */
export function buildInvertedTPath(geometry: InvertedTGeometry): string {
  const { width, height, stemLeft, stemRight, notchHeight } = geometry;
  if (![width, height, stemLeft, stemRight, notchHeight].every(Number.isFinite)) return '';
  if (width <= 2 * INVERTED_T_STROKE || height <= 2 * INVERTED_T_STROKE) return '';

  const half = INVERTED_T_STROKE / 2;
  // Border-box edges, inset by half a stroke: the stroke then covers [0, 1] and [w - 1, w].
  const left = half;
  const right = width - half;
  const top = half;
  const bottom = height - half;

  // The stroke centre lines, clamped inside the border box.
  const stemStart = Math.min(Math.max(stemLeft + half, left), right);
  const stemEnd = Math.min(Math.max(stemRight - half, stemStart), right);
  const notch = Math.min(Math.max(notchHeight + half, top), bottom);

  if (stemEnd - stemStart < 2 || notch - top < 2 || bottom - notch < 2) return '';

  // One radius for the whole silhouette: the stem's two top corners, both outer corners of the
  // base bar and its two bottom corners. It shrinks only when the card is too short to hold it.
  const radius = Math.max(
    0,
    Math.min(
      INVERTED_T_RADIUS,
      (stemEnd - stemStart) / 2,
      (notch - top) / 2,
      (bottom - notch) / 2,
      (right - left) / 2,
    ),
  );
  // The concave T-junctions use the same radius, clamped so both the vertical stem edge and the
  // horizontal wing edge stay long enough to hold it.
  const fillet = Math.max(
    0,
    Math.min(
      radius,
      (stemEnd - stemStart) / 4,
      (notch - top - radius) / 2,
      (right - radius - stemEnd) / 2,
      (stemStart - left - radius) / 2,
    ),
  );

  const at = (x: number, y: number): string => `${format(x)} ${format(y)}`;

  // Clockwise from the stem's left edge, just below its rounded top-left corner.
  return [
    `M ${at(stemStart, top + radius)}`,
    `Q ${at(stemStart, top)} ${at(stemStart + radius, top)}`,
    `L ${at(stemEnd - radius, top)}`,
    `Q ${at(stemEnd, top)} ${at(stemEnd, top + radius)}`,
    `L ${at(stemEnd, notch - fillet)}`,
    // Concave fillet: the arc bulges into the notch, never into the base bar.
    `Q ${at(stemEnd, notch)} ${at(stemEnd + fillet, notch)}`,
    `L ${at(right - radius, notch)}`,
    // The wings are their own rounded block, so their top corners round like every other corner.
    `Q ${at(right, notch)} ${at(right, notch + radius)}`,
    `L ${at(right, bottom - radius)}`,
    `Q ${at(right, bottom)} ${at(right - radius, bottom)}`,
    `L ${at(left + radius, bottom)}`,
    `Q ${at(left, bottom)} ${at(left, bottom - radius)}`,
    `L ${at(left, notch + radius)}`,
    `Q ${at(left, notch)} ${at(left + radius, notch)}`,
    `L ${at(stemStart - fillet, notch)}`,
    `Q ${at(stemStart, notch)} ${at(stemStart, notch - fillet)}`,
    `L ${at(stemStart, top + radius)}`,
    'Z',
  ].join(' ');
}
