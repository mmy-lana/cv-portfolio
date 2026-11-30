import {
  buildInvertedTPath,
  INVERTED_T_RADIUS,
  type InvertedTGeometry,
} from './inverted-t-geometry';

/**
 * The frame is one continuous stroked path, so these tests pin the silhouette itself: every
 * corner is rounded with the same radius as the cards it interlocks with, the wings start below
 * the notch (which already includes the grid's row gap), and no horizontal segment ever runs
 * between the stem's two edges — that would show up as a border line cutting through the middle
 * of the card.
 */

interface Point {
  x: number;
  y: number;
}

/** Sample the `d` attribute into points, flattening each quadratic over `curveSamples` steps. */
function toPoints(path: string, curveSamples = 24): Point[] {
  const tokens = path.split(' ');
  const points: Point[] = [];
  let current: Point = { x: 0, y: 0 };
  let index = 0;

  while (index < tokens.length) {
    const command = tokens[index];
    if (command === 'Z') break;
    if (command === 'M' || command === 'L') {
      current = { x: Number(tokens[index + 1]), y: Number(tokens[index + 2]) };
      points.push(current);
      index += 3;
    } else if (command === 'Q') {
      const control: Point = { x: Number(tokens[index + 1]), y: Number(tokens[index + 2]) };
      const end: Point = { x: Number(tokens[index + 3]), y: Number(tokens[index + 4]) };
      for (let step = 1; step <= curveSamples; step += 1) {
        const t = step / curveSamples;
        const inverse = 1 - t;
        points.push({
          x: inverse * inverse * current.x + 2 * t * inverse * control.x + t * t * end.x,
          y: inverse * inverse * current.y + 2 * t * inverse * control.y + t * t * end.y,
        });
      }
      current = end;
      index += 5;
    } else {
      index += 1;
    }
  }

  return points;
}

/** Numbers of a `d` attribute, in command order. */
function numbersOf(path: string): number[] {
  return path
    .replace(/[A-Za-z]/g, ' ')
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(Number);
}

/**
 * A 4 / 4 / 4 desktop layout: 314px side cards, a 314px stem between them, and the wings one row
 * gap (16px) below the 129px side row.
 */
const representative: InvertedTGeometry = {
  width: 976,
  height: 263,
  stemLeft: 331,
  stemRight: 645,
  notchHeight: 145,
};

/** Half a stroke, i.e. how far the drawn path sits inside the border box. */
const HALF_STROKE = 0.5;
const right = representative.width - HALF_STROKE;
const top = HALF_STROKE;
const bottom = representative.height - HALF_STROKE;
const notch = representative.notchHeight + HALF_STROKE;

describe('buildInvertedTPath', () => {
  it('draws the exact inverted-T silhouette for a representative card', () => {
    // Every corner is a 16px quadratic: the stem's top pair, both outer corners of the base bar,
    // both bottom corners and the two concave T-junctions.
    expect(buildInvertedTPath(representative)).toBe(
      [
        'M 331.5 16.5',
        'Q 331.5 0.5 347.5 0.5',
        'L 628.5 0.5',
        'Q 644.5 0.5 644.5 16.5',
        'L 644.5 129.5',
        'Q 644.5 145.5 660.5 145.5',
        'L 959.5 145.5',
        'Q 975.5 145.5 975.5 161.5',
        'L 975.5 246.5',
        'Q 975.5 262.5 959.5 262.5',
        'L 16.5 262.5',
        'Q 0.5 262.5 0.5 246.5',
        'L 0.5 161.5',
        'Q 0.5 145.5 16.5 145.5',
        'L 315.5 145.5',
        'Q 331.5 145.5 331.5 129.5',
        'L 331.5 16.5',
        'Z',
      ].join(' '),
    );
  });

  it('rounds every corner with the rounded-2xl radius', () => {
    expect(INVERTED_T_RADIUS).toBe(16);
    const steps = numbersOf(buildInvertedTPath(representative)).map(
      (value) => Math.round(value * 100) / 100,
    );
    // The card is tall enough and its notch sits far enough from every edge that the full radius
    // survives on the stem and on the wings: no corner may be clamped smaller.
    expect(steps).toContain(top + INVERTED_T_RADIUS);
    expect(steps).toContain(right - INVERTED_T_RADIUS);
    expect(steps).toContain(bottom - INVERTED_T_RADIUS);
    expect(steps).toContain(notch + INVERTED_T_RADIUS);
    // The two concave T-junctions use the same radius as every outer corner, once per stem edge.
    expect(steps.filter((value) => value === notch - INVERTED_T_RADIUS).length).toBe(2);
  });

  it('never draws a horizontal segment between the stem edges', () => {
    const stemStart = representative.stemLeft + HALF_STROKE;
    const stemEnd = representative.stemRight - HALF_STROKE;
    // Only the stem's own vertical edges may live inside the stem, between its rounded top
    // corners and the concave fillets above the notch.
    const insideStem = toPoints(buildInvertedTPath(representative)).filter(
      (point) =>
        point.y > top + INVERTED_T_RADIUS + 2 &&
        point.y < notch - INVERTED_T_RADIUS - 2 &&
        point.x > stemStart + 2 &&
        point.x < stemEnd - 2,
    );

    expect(insideStem.map((point) => [point.x, point.y])).toEqual([]);
  });

  it('keeps every coordinate inside the border box', () => {
    const geometries: InvertedTGeometry[] = [
      representative,
      { width: 640, height: 300, stemLeft: 160, stemRight: 480, notchHeight: 150 },
      { width: 1200, height: 500, stemLeft: 300, stemRight: 900, notchHeight: 300 },
      // Degenerate but finite: stem wider than the card and a notch two pixels high.
      { width: 320, height: 200, stemLeft: 0, stemRight: 2000, notchHeight: 2 },
      // Values outside the card entirely: clamped, not rejected.
      { width: 320, height: 200, stemLeft: -50, stemRight: 400, notchHeight: 100 },
    ];

    for (const geometry of geometries) {
      const path = buildInvertedTPath(geometry);
      expect(path.length, JSON.stringify(geometry)).toBeGreaterThan(0);
      const numbers = numbersOf(path);
      for (let i = 0; i < numbers.length; i += 2) {
        expect(numbers[i]).toBeGreaterThanOrEqual(0);
        expect(numbers[i]).toBeLessThanOrEqual(geometry.width);
        expect(numbers[i + 1]).toBeGreaterThanOrEqual(0);
        expect(numbers[i + 1]).toBeLessThanOrEqual(geometry.height);
      }
    }
  });

  it('clamps the corner radii instead of dropping the frame on a short card', () => {
    const path = buildInvertedTPath({
      width: 200,
      height: 60,
      stemLeft: 70,
      stemRight: 130,
      notchHeight: 30,
    });
    // This card cannot hold a 16px radius above and below a 30px notch, so the radius shrinks;
    // the frame must still be a closed, flush silhouette.
    expect(path.startsWith('M ')).toBe(true);
    expect(path.endsWith('Z')).toBe(true);
    expect(numbersOf(path).every(Number.isFinite)).toBe(true);
  });

  it('returns an empty path for geometry that cannot describe a card', () => {
    expect(buildInvertedTPath({ ...representative, width: 0 })).toBe('');
    expect(buildInvertedTPath({ ...representative, width: Number.NaN })).toBe('');
    expect(buildInvertedTPath({ ...representative, stemRight: Number.POSITIVE_INFINITY })).toBe('');
    // A stem with no width and a notch outside the card are both degenerate.
    expect(buildInvertedTPath({ ...representative, stemLeft: 400, stemRight: 400 })).toBe('');
    expect(buildInvertedTPath({ ...representative, notchHeight: 0 })).toBe('');
    expect(buildInvertedTPath({ ...representative, notchHeight: 263 })).toBe('');
    // A base bar with no room for its own corners is not a base bar.
    expect(buildInvertedTPath({ ...representative, notchHeight: 262.5 })).toBe('');
  });
});
