import { rng } from "./rng";

/**
 * Draw the brand's pixel field into an SVG strip: red dashes fade in from the
 * left, green crosses from the right, with one bright boxed glyph each.
 *
 * @example
 *   draw(document.querySelector("svg[data-field]"));
 */
export function draw(svg: SVGSVGElement): void {
  let w = svg.clientWidth || 1280;
  let h = 72;
  let step = 24;
  let cols = Math.floor(w / step);
  let half = cols / 2;
  let rand = rng(41);
  let out = "";
  for (let c = 0; c < cols; c++) {
    let left = c < half;
    let edge = left ? 1 - c / half : (c - half) / half;
    for (let r = 0; r < 3; r++) {
      let x = c * step + 6;
      let y = r * step + 4;
      let v = rand();
      if (v > edge * 1.15) continue;
      let tone = edge > 0.75 && v < 0.25 ? 3 : edge > 0.45 && v < 0.5 ? 2 : 1;
      let color = `var(--${left ? "del" : "ins"}-dim-${tone})`;
      out += left
        ? `<rect x="${x}" y="${y + 6}" width="12" height="4" fill="${color}"/>`
        : `<path fill="${color}" d="M${x + 4} ${y + 2}h4v4h4v4h-4v4h-4v-4h-4v-4h4z"/>`;
    }
  }
  let bx = 2 * step;
  let by = step + 2;
  out += `<rect x="${bx}" y="${by}" width="20" height="20" fill="var(--del)"/><rect x="${bx + 5}" y="${by + 8}" width="10" height="4" fill="var(--bg)"/>`;
  let gx = (cols - 3) * step;
  let gy = step + 2;
  out += `<rect x="${gx}" y="${gy}" width="20" height="20" fill="var(--ins)"/><path fill="var(--bg)" d="M${gx + 8} ${gy + 4}h4v4h4v4h-4v4h-4v-4h-4v-4h4z"/>`;
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  svg.innerHTML = out;
}
