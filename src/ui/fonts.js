/**
 * OWNER: WP10。Lilita One 和 Montserrat，OFL，见 assets/fonts 与 LICENSES。
 */

export const FAMILIES = Object.freeze({
  display: 'Lilita One',
  ui: 'Montserrat',
});

const FACES = [
  { family: FAMILIES.display, weight: '400', url: new URL('../../assets/fonts/LilitaOne-Regular.woff2', import.meta.url) },
  { family: FAMILIES.ui, weight: '700', url: new URL('../../assets/fonts/Montserrat-700.woff2', import.meta.url) },
  { family: FAMILIES.ui, weight: '900', url: new URL('../../assets/fonts/Montserrat-900.woff2', import.meta.url) },
];

export async function loadFonts() {
  if (typeof FontFace === 'undefined' || typeof document === 'undefined') {
    return { ready: true, families: [] };
  }
  const faces = FACES.map((face) => new FontFace(face.family, `url(${face.url})`, { weight: face.weight }));
  await Promise.all(faces.map(async (face) => {
    await face.load();
    document.fonts.add(face);
  }));
  await document.fonts.ready;
  return { ready: true, families: [FAMILIES.display, FAMILIES.ui] };
}
