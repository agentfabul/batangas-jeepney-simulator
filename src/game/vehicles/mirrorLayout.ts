export interface MirrorBox { x: number; y: number; w: number; h: number }

const TOP = 8, GAP = 6, WIDEST = 680, NARROWEST = 220, MINI_MAP = 135
export const INSIDE_SHAPE = 2.6

export function mirrorLayout(width: number, height: number): Record<'left' | 'inside' | 'right', MirrorBox> | undefined {
  const total = Math.min(WIDEST, width - 2 * (width >= 1100 ? 330 : 215))
  if (width < height || total < NARROWEST) return
  const w = total / 2, h = w / INSIDE_SHAPE, side = (total - w) / 2 - GAP, x = (width - total) / 2
  return { left: { x, y: TOP, w: side, h }, inside: { x: x + side + GAP, y: TOP, w, h }, right: { x: x + side + w + 2 * GAP, y: TOP, w: side, h } }
}

export function driverMirror(width: number, height: number, touch: boolean): MirrorBox | undefined {
  const box = mirrorLayout(width, height)?.right
  return box && { ...box, x: width - box.w - (touch ? MINI_MAP + GAP : 12) }
}
