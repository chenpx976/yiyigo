import { attachmentRoot, wholeConnectionSection } from '../../src/connection-envelope';
import type { WholeConnection } from '../../src/connection-envelope';
import { cutEnvelope } from '../../src/connection-motion';

// Exact upper intersection of the existing elliptical section with a vertical
// ray. This changes the intersection algorithm, not the field or its roots.
export function connectionTopAt(point: readonly [number, number], edge: WholeConnection, breath = 1): number | null {
  const lifeA = edge.lifeA ?? 1, lifeB = edge.lifeB ?? 1, visibility = edge.visibility ?? 1;
  if (Math.min(lifeA, lifeB, visibility) < .001) return null;
  const dx = edge.b[0] - edge.a[0], dy = edge.b[1] - edge.a[1], length = Math.hypot(dx, dy);
  if (!length) return null;
  const qx = point[0] - edge.a[0], qy = point[1] - edge.a[1];
  const x = (qx * dx + qy * dy) / length, across = (-qx * dy + qy * dx) / length;
  const root = attachmentRoot(edge.solid, visibility);
  if (x < root * lifeA || x > length - root * lifeB) return null;
  const section = wholeConnectionSection(x, length, edge.solid, edge.strength ?? 1, lifeA, lifeB, visibility, edge.pressure ?? 0);
  const offset = x - (edge.cut ?? .5) * length;
  const sever = edge.solid ? { neck: 1, opening: 0 } : cutEnvelope(edge.gap ?? 0, offset, length);
  if (!edge.solid && sever.opening > 0 && sever.opening - Math.abs(offset) - .015 > 0) return null;
  let crossingNeck = 1;
  for (const c of edge.solid ? [] : edge.crossings ?? []) {
    const delta = Math.abs(x - c.t * length), amount = Math.max(0, Math.min(1, c.amount));
    if (.025 * amount * amount - delta > 0) return null;
    crossingNeck = Math.min(crossingNeck, 1 - amount * Math.exp(-((delta / .11) ** 2)));
  }
  const endpoint = x <= length / 2 ? lifeA : lifeB, local = Math.min(x, length - x);
  const u = Math.max(0, Math.min(1, (local - root * endpoint) / Math.max(.00001, length / 2 - root * endpoint)));
  const scale = Math.max(.001, 1 - u * u * (3 - 2 * u) * (1 - sever.neck * crossingNeck));
  const width = section.width * scale * breath, halfHeight = section.halfHeight * scale;
  const square = 1 - (across / width) ** 2;
  return square < 0 ? null : section.centerHeight + halfHeight * Math.sqrt(square);
}
