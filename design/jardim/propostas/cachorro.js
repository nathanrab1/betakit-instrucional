// Draws the options board design/jardim/propostas/4-cachorro.png (six caramel dogs; the owner chose 1).
// Runs as the body of an async function in a page of the dev server, with SHOT (a data URL of a map screenshot,
// whose grass colour is sampled at 300,785) and CAT (the cat's sitting art rows) defined; it returns the PNG data URL.

const shot = new Image(); shot.src = SHOT; await shot.decode();
const sc = document.createElement('canvas'); sc.width = shot.width; sc.height = shot.height; const sg = sc.getContext('2d'); sg.drawImage(shot, 0, 0);
const px = sg.getImageData(300, 785, 1, 1).data; const GRASS = `rgb(${px[0]},${px[1]},${px[2]})`;
const INK = '#0D0E12';
function grid(w, h) { return Array.from({ length: h }, () => Array(w).fill('.')); }
function rect(g, x0, y0, x1, y1, c, only) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (g[y] && g[y][x] !== undefined && (!only || g[y][x] !== '.')) g[y][x] = c; }
function put(g, pts, c) { for (const [x, y] of pts) if (g[y] && g[y][x] !== undefined) g[y][x] = c; }
function outline(g) { const h = g.length, w = g[0].length; const o = g.map((r) => r.slice());
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (g[y][x] === '.') { const n = [[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy]) => { const c = g[y+dy]?.[x+dx]; return c && c !== '.' && c !== 'A'; }); if (n) o[y][x] = 'A'; }
  return o; }
function side(o, frame) {
  const g = grid(32, 21);
  // tail
  if (o.tail === 'curl') { put(g, [[5,4],[6,4],[7,4],[4,5],[8,5],[4,6],[8,6],[5,7],[7,7],[8,7],[8,8]], 'F'); }
  else put(g, [[3,3],[4,4],[4,5],[5,6],[6,7],[7,8]], 'F');
  rect(g, 7, 8, 21, 13, 'F'); // body
  rect(g, 8, 7, 20, 7, 'F');
  // legs
  const legs = frame === 1 ? [[8,0],[11,0],[17,0],[20,0]] : [[7,0],[12,0],[16,0],[21,0]];
  for (const [x] of legs) rect(g, x, 14, x + 1, 17, 'F');
  rect(g, 18, 4, 22, 10, 'F'); // neck
  rect(g, 19, 2, 25, 8, 'F'); g[2][19] = '.'; g[2][25] = '.'; // head
  rect(g, 24, 5, 28, 8, 'M'); g[8][28] = '.'; // snout
  rect(g, 9, 13, 17, 13, 'L'); rect(g, 19, 9, 22, 12, 'L'); rect(g, 20, 8, 22, 8, 'L'); // belly, chest
  if (o.socks) for (const [x] of legs) rect(g, x, 16, x + 1, 17, 'W');
  if (o.collar) rect(g, 18, 8, 21, 8, 'C');
  if (o.ears === 'flop' || o.ears === 'long') rect(g, 19, 3, 20, o.ears === 'long' ? 9 : 7, 'R');
  if (o.ears === 'point') { put(g, [[20,0],[20,1],[21,1],[19,1]], 'R'); put(g, [[21,0]], 'R'); rect(g, 19, 2, 21, 2, 'R'); g[0][21]='.'; put(g,[[20,1]],'P'); }
  if (o.ears === 'fold') { put(g, [[19,1],[20,1],[21,1],[21,0],[22,1]], 'R'); }
  const out = outline(g);
  out[4][24] = 'A'; out[5][28] = 'A'; out[6][28] = 'A'; out[5][29] = 'A'; out[6][29]='A';
  if (o.tongue) { out[9][25] = 'T'; out[9][26] = 'T'; out[10][25] = 'A'; out[10][26] = 'A'; out[9][24]='A'; out[9][27] = out[9][27] === '.' ? 'A' : out[9][27]; }
  return out;
}
function sit(o) {
  const g = grid(24, 26);
  rect(g, 6, 13, 17, 23, 'F'); rect(g, 7, 12, 16, 12, 'F'); // body
  rect(g, 3, 18, 6, 23, 'F'); rect(g, 17, 18, 20, 23, 'F'); // haunches
  rect(g, 6, 4, 17, 12, 'F'); g[4][6] = '.'; g[4][17] = '.'; // head
  rect(g, 9, 9, 14, 12, 'M'); g[12][9]='F'; g[12][14]='F';
  rect(g, 9, 14, 14, 21, 'L');
  rect(g, 8, 18, 9, 23, 'F'); rect(g, 14, 18, 15, 23, 'F');
  if (o.socks) { rect(g, 8, 21, 9, 23, 'W'); rect(g, 14, 21, 15, 23, 'W'); }
  if (o.tail === 'curl') put(g, [[21,21],[22,21],[22,20],[22,19],[21,19]], 'F'); else put(g, [[21,22],[22,22],[23,21]], 'F');
  if (o.collar) rect(g, 7, 13, 16, 13, 'C');
  if (o.ears === 'flop') { rect(g, 4, 5, 6, 10, 'R'); rect(g, 17, 5, 19, 10, 'R'); }
  if (o.ears === 'long') { rect(g, 4, 5, 6, 13, 'R'); rect(g, 17, 5, 19, 13, 'R'); }
  if (o.ears === 'point') { for (let i = 0; i < 4; i++) { rect(g, 6 + (i>1?1:0), 3 - i + 0, 8 - (i>1?1:0), 3 - i, 'R'); rect(g, 15 + (i>1?1:0), 3 - i, 17 - (i>1?1:0), 3 - i, 'R'); } put(g, [[7,2],[16,2]], 'P'); }
  if (o.ears === 'fold') { rect(g, 6, 2, 8, 3, 'R'); rect(g, 15, 2, 17, 3, 'R'); put(g, [[5,4],[18,4]], 'R'); }
  const out = outline(g);
  out[7][9] = 'A'; out[7][14] = 'A'; out[8][9]='A'; out[8][14]='A';
  rect(out, 11, 10, 12, 10, 'A'); put(out, [[11,11],[12,11]], 'A');
  if (o.tongue) { put(out, [[11,12],[12,12]], 'T'); }
  return out;
}
const OPTIONS = [
  { name: 'clássico', F: '#D8893A', R: '#B06425', L: '#F3D5A4', M: '#F3D5A4', ears: 'flop', tail: 'up' },
  { name: 'orelha em pé, rabo enrolado', F: '#D27F33', R: '#D27F33', L: '#F6E2BE', M: '#F6E2BE', ears: 'point', tail: 'curl' },
  { name: 'peito branco e meias', F: '#CF7D35', R: '#A85E22', L: '#FFFFFF', M: '#FFFFFF', ears: 'flop', tail: 'up', socks: true, collar: '#E2363A' },
  { name: 'focinho preto', F: '#C98035', R: '#3B302A', L: '#EFCB95', M: '#3B302A', ears: 'point', tail: 'up' },
  { name: 'clarinho, orelhão', F: '#E8AE62', R: '#C2843F', L: '#F9E8C8', M: '#F9E8C8', ears: 'long', tail: 'up', tongue: true },
  { name: 'caramelo escuro, coleira roxa', F: '#B5652A', R: '#8A471B', L: '#E6B07A', M: '#E6B07A', ears: 'fold', tail: 'curl', collar: '#6D18FF' },
];
const COLORS = (o) => ({ A: INK, F: o.F, R: o.R, L: o.L, M: o.M, W: '#FFFFFF', C: o.collar ?? o.F, P: '#F4A3B4', T: '#F4A3B4' });
const CATCOL = { A: '#0D0E12', C: '#FFFFFF', O: '#F29422', B: '#2E2F38', E: '#0D0E12', N: '#F4A3B4' };
function draw(g, art, x, y, s, col) { art.forEach((row, j) => [...(Array.isArray(row) ? row : row)].forEach((c, i) => { if (c === '.' || !col[c]) return; g.fillStyle = col[c]; g.fillRect(x + i * s, y + j * s, s, s); })); }
const PW = 400, PH = 330, cv = document.createElement('canvas'); cv.width = PW * 3; cv.height = PH * 2 + 60;
const g = cv.getContext('2d'); g.fillStyle = '#E8E6EE'; g.fillRect(0, 0, cv.width, cv.height);
await document.fonts.load('700 20px Montserrat');
g.fillStyle = INK; g.font = '700 22px Montserrat'; g.fillText('cachorro caramelo do jardim — qual número?', 20, 38);
OPTIONS.forEach((o, k) => {
  const x0 = (k % 3) * PW, y0 = 60 + Math.floor(k / 3) * PH;
  g.fillStyle = GRASS; g.fillRect(x0 + 8, y0 + 8, PW - 16, PH - 16);
  g.strokeStyle = INK; g.lineWidth = 3; g.strokeRect(x0 + 8, y0 + 8, PW - 16, PH - 16);
  const col = COLORS(o);
  const a = side(o, 1).map((r) => r.join('')), s2 = side(o, 2).map((r) => r.join('')), b = sit(o).map((r) => r.join(''));
  draw(g, a, x0 + 24, y0 + 60, 6, col);
  draw(g, b, x0 + 236, y0 + 44, 6, col);
  // map scale (3x): two walk frames, sitting, and the cat for size
  draw(g, a, x0 + 28, y0 + 236, 3, col); draw(g, s2, x0 + 132, y0 + 236, 3, col); draw(g, b, x0 + 232, y0 + 230, 3, col);
  draw(g, CAT, x0 + 318, y0 + 254, 3, CATCOL);
  g.fillStyle = '#FCD21E'; g.fillRect(x0 + 16, y0 + 16, 34, 30); g.strokeRect(x0 + 16, y0 + 16, 34, 30);
  g.fillStyle = INK; g.font = '700 20px Montserrat'; g.fillText(String(k + 1), x0 + 27, y0 + 38);
  g.font = '700 15px Montserrat'; g.fillText(o.name, x0 + 60, y0 + 37);
  g.font = '400 12px Montserrat'; g.fillText('no mapa (andando, sentado) e a gatinha', x0 + 24, y0 + 226);
});
return cv.toDataURL('image/png');
