// A test yard (only with ?stairtest): one of each staircase plan and style, each up to a deck 4.5 m high.
export default function stairYard(ctx, kit) {
  const M = kit.M;
  const yard = (x, z, fn) => { const B = kit.building(x, z, 0, ctx.at(x, z)); fn(B); B.done(); };
  // straight timber, to a deck with the stairwell cut out
  yard(-30, 200, (B) => { const s = B.staircase({ plan: 'straight', style: 'timber', x: 0, z: 0, y0: 0, y1: 4.5, w: 1.2, sides: ['rail', 'rail'], soffit: M.plaster });
    B.deck(6, 4, 0.3, M.wood, 0, 4.5, s.L + 2, 0); });
  // dog-leg in steel
  yard(-12, 200, (B) => { const s = B.staircase({ plan: 'dogleg', style: 'steel', x: 0, z: 0, y0: 0, y1: 4.5, w: 1.1, gap: 0.3, outer: 'rail' });
    B.deck(5, 4, 0.25, M.concrete, 0, 4.5, -2 + 0.05 + (s.well.cz - s.well.d / 2), 0); });
  // imperial in polished stone
  yard(10, 200, (B) => { const s = B.staircase({ plan: 'imperial', style: 'grand', x: 0, z: 0, y0: 0, y1: 4.5, w: 2.0, ws: 1.3, back: 'rail', outer: 'rail', base: 0, galleryMat: M.wood }); void s; });
  // spiral in steel
  yard(32, 200, (B) => { const s = B.staircase({ plan: 'spiral', style: 'steel', x: 0, z: 0, y0: 0, y1: 4.5, r: 1.2, a0: -Math.PI / 2, dir: 1 }); B.deck(4, 3, 0.25, M.concrete, 0, 4.5, 2.7, 0); void s; });
  // dog-leg in masonry with a spine wall
  yard(48, 200, (B) => { const s = B.staircase({ plan: 'dogleg', style: 'masonry', x: 0, z: 0, y0: 0, y1: 4.5, w: 1.4, gap: 0.4, outer: 'rail', base: 0 });
    B.deck(6, 4, 0.4, M.sand, 0, 4.5, -2 + (s.well.cz - s.well.d / 2), 0); });
}
