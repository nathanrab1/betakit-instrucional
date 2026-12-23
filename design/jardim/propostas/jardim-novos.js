// Draws the options board design/jardim/propostas/5-jardim-novos.png: three looks each for the fountain, the flowers
// with butterflies, the soap bubbles, the swing and the kite (15 numbered options). Runs in a page with GRASS (the
// garden's grass colour) and CAT (the cat's sitting art rows) defined; it returns the PNG data URL.

const INK = '#0D0E12';
const C = {
	stone: '#B9B6C2', stoneD: '#8E8A99', stoneL: '#D8D5DF', sand: '#E2CFA6', sandD: '#BFA676',
	water: '#7FC8F8', waterD: '#3E8FD6', waterL: '#D6F0FF',
	wood: '#A86A3A', woodD: '#7A4722', woodL: '#C98B55', leaf: '#3F8F3A', leafD: '#2C6B2A', leafL: '#5FB24F',
	yellow: '#FAD01D', gold: '#E8C223', blue: '#0254FF', purple: '#6D18FF', red: '#E2363A', orange: '#F29422',
	pink: '#F48FB1', lav: '#9B6BE0', lavD: '#7446C2', pot: '#C8643A', potD: '#9C4422', white: '#FFFFFF', rope: '#D9B77A',
	tire: '#2E2F38', tireL: '#4A4B57',
};

/** A small sprite drawn one world pixel at a time; `outline` rings every filled pixel with ink. */
function sprite(w, h) {
	const cells = Array.from({ length: h }, () => Array(w).fill(null));
	const s = {
		w, h, cells, late: [],
		px(x, y, c) { x = Math.round(x); y = Math.round(y); if (cells[y] && x >= 0 && x < w) cells[y][x] = c; },
		rect(x, y, rw, rh, c) { for (let j = 0; j < rh; j++) for (let i = 0; i < rw; i++) s.px(x + i, y + j, c); },
		oval(cx, cy, rx, ry, c) { for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) { const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry; if (dx * dx + dy * dy <= 1) s.px(x, y, c); } },
		line(x0, y0, x1, y1, c, target = s.px) { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1; for (let k = 0; k <= n; k++) target(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n, c); },
		poly(pts, c) { const ys = pts.map((p) => p[1]); for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) for (let x = 0; x < w; x++) { let inside = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y + 0.5) !== (yj > y + 0.5) && x + 0.5 < ((xj - xi) * (y + 0.5 - yi)) / (yj - yi) + xi) inside = !inside; } if (inside) s.px(x, y, c); } },
		outline() { const o = cells.map((r) => r.slice()); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!cells[y][x] && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => cells[y + dy]?.[x + dx] && cells[y + dy][x + dx] !== INK)) o[y][x] = INK; o.forEach((r, y) => (cells[y] = r)); },
		/** Drawn after the outline: thin things such as ropes, strings and bubbles. */
		after(x, y, c) { s.late.push([Math.round(x), Math.round(y), c]); },
	};
	return s;
}
function paint(g, s, x0, y0, k) {
	const all = [];
	s.cells.forEach((r, y) => r.forEach((c, x) => c && all.push([x, y, c])));
	for (const [x, y, c] of [...all, ...s.late]) { g.fillStyle = c; g.fillRect(x0 + x * k, y0 + y * k, k, k); }
}
function bubble(s, cx, cy, r) {
	for (let a = 0; a < 64; a++) { const t = (a / 64) * Math.PI * 2; s.after(cx + Math.cos(t) * r, cy + Math.sin(t) * r, a > 40 && a < 56 ? '#FFFFFF' : '#9FD8FF'); }
	s.after(cx - r * 0.4, cy - r * 0.4, '#FFFFFF');
}
function butterfly(s, x, y, a, b) {
	s.rect(x, y, 3, 2, a); s.rect(x + 4, y, 3, 2, a); s.rect(x + 1, y + 2, 2, 2, b); s.rect(x + 4, y + 2, 2, 2, b); s.rect(x + 3, y, 1, 4, INK);
}

// ——— fountains ———
function fountain1() { // round stone basin with a jet
	const s = sprite(56, 50);
	s.oval(28, 38, 26, 10, C.stoneD); s.oval(28, 35, 26, 10, C.stone); s.oval(28, 35, 22, 7, C.waterD); s.oval(28, 34, 20, 6, C.water);
	s.rect(25, 20, 6, 14, C.stoneL); s.oval(28, 20, 7, 3, C.stone); s.oval(28, 19, 5, 2, C.water);
	s.outline();
	for (const [x, y] of [[28, 4], [28, 6], [27, 8], [29, 8], [26, 11], [30, 11], [24, 14], [32, 14], [23, 18], [33, 18], [22, 23], [34, 23], [21, 28], [35, 28], [28, 9], [28, 12], [28, 15]]) { s.after(x, y, C.waterL); s.after(x, y + 1, C.water); }
	for (const [x, y] of [[18, 33], [36, 35], [24, 37], [33, 31]]) s.after(x, y, C.waterL);
	return s;
}
function fountain2() { // two-tier bowl fountain in sandstone
	const s = sprite(50, 54);
	s.oval(25, 44, 23, 8, C.sandD); s.oval(25, 41, 23, 8, C.sand); s.oval(25, 41, 19, 5, C.water);
	s.rect(22, 18, 6, 22, C.sand); s.rect(22, 18, 2, 22, C.sandD);
	s.oval(25, 18, 12, 4, C.sandD); s.oval(25, 16, 12, 4, C.sand); s.oval(25, 16, 9, 2, C.water);
	s.rect(23, 6, 4, 9, C.sand); s.oval(25, 6, 3, 2, C.sand);
	s.outline();
	for (let y = 20; y < 38; y += 3) { s.after(13, y, C.water); s.after(37, y, C.water); s.after(13, y + 1, C.waterL); s.after(37, y + 1, C.waterL); }
	for (const [x, y] of [[25, 2], [24, 3], [26, 3]]) s.after(x, y, C.waterL);
	return s;
}
function fountain3() { // wishing well with a little roof
	const s = sprite(48, 60);
	s.rect(6, 34, 36, 18, C.stone); s.oval(24, 52, 18, 5, C.stone); s.oval(24, 34, 18, 5, C.stoneL); s.oval(24, 34, 14, 3, C.waterD);
	for (const [x, y] of [[10, 40], [20, 42], [30, 39], [14, 47], [26, 48], [36, 45]]) s.rect(x, y, 6, 3, C.stoneD);
	s.rect(8, 14, 3, 22, C.wood); s.rect(37, 14, 3, 22, C.wood);
	s.poly([[2, 16], [24, 3], [46, 16], [40, 16], [24, 7], [8, 16]], C.purple); s.poly([[8, 16], [24, 7], [40, 16]], C.lavD);
	s.rect(10, 20, 28, 2, C.woodD);
	s.rect(19, 27, 9, 7, C.wood); s.rect(19, 27, 9, 2, C.woodD);
	s.outline();
	for (let y = 22; y < 27; y++) s.after(23, y, C.rope);
	return s;
}

// ——— flowers and butterflies ———
function flowers1() { // wooden bed with rows of flowers
	const s = sprite(64, 42);
	s.rect(2, 24, 60, 14, C.wood); s.rect(2, 24, 60, 3, C.woodL); s.rect(5, 21, 54, 5, '#6B4426');
	const cols = [C.red, C.yellow, C.purple, C.orange, C.pink];
	for (let i = 0; i < 9; i++) { const x = 7 + i * 6, c = cols[i % cols.length]; s.rect(x + 1, 15, 1, 8, C.leaf); s.px(x, 19, C.leafL); s.px(x + 2, 18, C.leafL); s.rect(x, 12, 3, 3, c); s.px(x + 1, 13, C.yellow === c ? C.orange : C.yellow); }
	butterfly(s, 10, 2, C.orange, C.yellow); butterfly(s, 44, 5, C.blue, C.waterL);
	s.outline(); return s;
}
function flowers2() { // round lavender bush
	const s = sprite(54, 46);
	s.oval(27, 32, 24, 12, C.leafD); s.oval(27, 30, 22, 11, C.leaf);
	for (let i = 0; i < 11; i++) { const x = 8 + i * 4 - (i % 2), top = 12 + (i % 3) * 3; s.rect(x, top, 2, 8, C.lav); s.px(x, top, C.lavD); s.px(x + 1, top + 3, C.lavD); s.px(x, top + 6, C.lavD); }
	for (const [x, y] of [[12, 34], [24, 36], [36, 33], [19, 28], [31, 29]]) s.px(x, y, C.leafL);
	butterfly(s, 4, 3, C.orange, INK === C.orange ? C.red : C.red); butterfly(s, 40, 1, C.yellow, C.orange); butterfly(s, 28, 7, C.white, C.pink);
	s.outline(); return s;
}
function flowers3() { // terracotta planter with sunflowers
	const s = sprite(52, 62);
	s.poly([[10, 44], [42, 44], [38, 60], [14, 60]], C.pot); s.rect(8, 42, 36, 5, C.potD);
	for (const [x, top] of [[16, 16], [27, 8], [37, 20]]) { s.rect(x, top, 2, 44 - top, C.leaf); s.oval(x - 2, top + 16, 3, 2, C.leafL); s.oval(x + 4, top + 12, 3, 2, C.leafL);
		s.oval(x + 1, top, 6, 6, C.yellow); s.oval(x + 1, top, 3, 3, C.woodD); }
	butterfly(s, 2, 4, C.blue, C.purple); butterfly(s, 42, 4, C.orange, C.yellow);
	s.outline(); return s;
}

// ——— bubbles ———
function bubbles1() { // jar and wand on a tree stump
	const s = sprite(50, 52);
	s.oval(18, 44, 14, 5, C.woodD); s.rect(4, 34, 28, 10, C.wood); s.oval(18, 34, 14, 5, C.woodL); s.oval(18, 34, 8, 2, C.sand);
	s.rect(13, 22, 9, 12, '#BDE6FF'); s.rect(14, 23, 7, 4, '#E9F7FF'); s.rect(12, 19, 11, 4, C.purple);
	s.line(25, 33, 31, 20, C.yellow); s.oval(32, 17, 4, 4, C.yellow); s.oval(32, 17, 2, 2, null);
	s.outline();
	bubble(s, 38, 8, 5); bubble(s, 44, 18, 3); bubble(s, 29, 4, 3); bubble(s, 46, 6, 2);
	return s;
}
function bubbles2() { // blue bucket with a big hoop wand
	const s = sprite(54, 56);
	s.poly([[6, 34], [30, 34], [27, 52], [9, 52]], C.blue); s.oval(18, 34, 12, 3, '#BDE6FF'); s.rect(8, 40, 20, 2, '#3D7BFF');
	s.line(28, 50, 38, 26, C.wood); s.line(29, 50, 39, 26, C.wood);
	s.outline();
	for (let a = 0; a < 48; a++) { const t = (a / 48) * Math.PI * 2; s.after(41 + Math.cos(t) * 8, 18 + Math.sin(t) * 8, C.rope); }
	bubble(s, 26, 10, 8); bubble(s, 12, 18, 5); bubble(s, 47, 5, 4);
	return s;
}
function bubbles3() { // yellow bubble machine on the grass
	const s = sprite(54, 50);
	s.rect(6, 30, 26, 16, C.yellow); s.rect(6, 30, 26, 3, C.gold); s.oval(24, 38, 6, 6, INK); s.oval(24, 38, 5, 5, C.stoneL);
	for (const [dx, dy] of [[-3, 0], [3, 0], [0, -3], [0, 3]]) s.px(24 + dx, 38 + dy, C.stoneD);
	s.rect(9, 36, 6, 2, C.purple); s.rect(9, 40, 6, 2, C.blue); s.rect(28, 26, 2, 4, INK);
	s.outline();
	for (const [x, y, r] of [[34, 30, 3], [40, 24, 4], [46, 30, 2], [44, 14, 5], [34, 16, 3], [50, 20, 2], [38, 6, 3], [48, 4, 2], [28, 10, 2]]) bubble(s, x, y, r);
	return s;
}

// ——— swings ———
function branch(s, w) { s.rect(0, 0, w, 5, C.wood); s.rect(0, 4, w, 1, C.woodD); for (let x = -2; x < w; x += 9) s.oval(x + 4, 1, 5, 3, C.leaf); }
function swing1() { // plank and ropes from a branch
	const s = sprite(44, 58);
	branch(s, 44);
	s.rect(10, 44, 24, 4, C.yellow); s.rect(10, 47, 24, 1, C.gold);
	s.outline();
	for (let y = 6; y < 44; y++) { s.after(12, y, C.rope); s.after(31, y, C.rope); }
	return s;
}
function swing2() { // tyre on a rope
	const s = sprite(40, 60);
	branch(s, 40);
	s.oval(20, 46, 11, 10, C.tire); s.oval(20, 46, 5, 4, null); s.oval(16, 42, 2, 2, C.tireL);
	s.outline();
	for (let y = 6; y < 36; y++) s.after(20, y, C.rope);
	return s;
}
function swing3() { // A-frame swing set
	const s = sprite(60, 58);
	s.rect(4, 4, 52, 5, C.wood); s.rect(4, 8, 52, 1, C.woodD);
	s.line(6, 8, 1, 55, C.woodL); s.line(7, 8, 2, 55, C.woodL); s.line(10, 8, 13, 55, C.wood); s.line(11, 8, 14, 55, C.wood);
	s.line(52, 8, 57, 55, C.woodL); s.line(53, 8, 58, 55, C.woodL); s.line(49, 8, 46, 55, C.wood); s.line(50, 8, 47, 55, C.wood);
	s.rect(20, 40, 20, 3, C.blue);
	s.outline();
	for (let y = 10; y < 40; y++) { s.after(22, y, '#5A5A66'); s.after(37, y, '#5A5A66'); }
	return s;
}

// ——— kites ———
function kite1() { // classic yellow and blue diamond with a bow tail
	const s = sprite(54, 64);
	s.poly([[16, 2], [30, 16], [16, 34], [2, 16]], C.yellow); s.poly([[16, 2], [30, 16], [16, 16]], C.blue); s.poly([[2, 16], [16, 16], [16, 34]], C.blue);
	for (const [x, y, c] of [[18, 40, C.red], [21, 47, C.purple], [25, 53, C.red]]) { s.rect(x - 2, y, 2, 2, c); s.rect(x + 1, y, 2, 2, c); }
	s.outline();
	s.line(16, 34, 27, 58, C.rope, s.after); s.line(16, 16, 52, 63, '#5A5A66', s.after);
	return s;
}
function kite2() { // purple box kite
	const s = sprite(54, 64);
	s.rect(6, 4, 22, 8, C.purple); s.rect(6, 22, 22, 8, C.purple); s.rect(6, 12, 22, 10, null);
	s.rect(6, 4, 2, 26, C.woodD); s.rect(26, 4, 2, 26, C.woodD); s.rect(14, 4, 2, 26, C.woodD);
	s.rect(8, 6, 6, 4, C.lav); s.rect(8, 24, 6, 4, C.lav);
	s.outline();
	s.line(17, 30, 52, 63, '#5A5A66', s.after);
	return s;
}
function kite3() { // colourful bird kite
	const s = sprite(58, 64);
	s.poly([[2, 14], [22, 4], [28, 14], [22, 18]], C.red); s.poly([[54, 14], [34, 4], [28, 14], [34, 18]], C.red);
	s.poly([[6, 14], [22, 8], [24, 14]], C.orange); s.poly([[50, 14], [34, 8], [32, 14]], C.orange);
	s.rect(25, 6, 6, 18, C.yellow); s.oval(28, 6, 3, 3, C.yellow); s.px(27, 5, INK); s.poly([[25, 24], [31, 24], [34, 32], [22, 32]], C.blue);
	s.outline();
	s.line(28, 20, 56, 63, '#5A5A66', s.after);
	return s;
}

const ROWS = [
	['fonte', [['chafariz de pedra', fountain1], ['taça de dois andares', fountain2], ['poço dos desejos', fountain3]]],
	['flores e borboletas', [['canteiro de madeira', flowers1], ['arbusto de lavanda', flowers2], ['vaso de girassóis', flowers3]]],
	['bolhas de sabão', [['frasco no toco', bubbles1], ['balde e varinha grande', bubbles2], ['máquina de bolhas', bubbles3]]],
	['balanço', [['tábua no galho da árvore', swing1], ['pneu no galho da árvore', swing2], ['balanço de madeira em pé', swing3]]],
	['pipa', [['losango com rabiola', kite1], ['pipa caixa roxa', kite2], ['pipa passarinho', kite3]]],
];
const CATCOL = { A: INK, C: '#FFFFFF', O: '#F29422', B: '#2E2F38', E: INK, N: '#F4A3B4' };
const K = 4, PW = 390, PH = 330, TOP = 60, LEFT = 150;
const cv = document.createElement('canvas'); cv.width = LEFT + PW * 3 + 10; cv.height = TOP + PH * ROWS.length + 10;
const g = cv.getContext('2d'); g.fillStyle = '#E8E6EE'; g.fillRect(0, 0, cv.width, cv.height);
await document.fonts.load('700 20px Montserrat');
g.fillStyle = INK; g.font = '700 22px Montserrat'; g.fillText('jardim da frente — quais números? (um por linha)', 20, 38);
let n = 0;
ROWS.forEach(([label, opts], r) => {
	const y0 = TOP + r * PH;
	g.fillStyle = INK; g.font = '700 17px Montserrat';
	label.split(' ').reduce((lines, word) => { const last = lines[lines.length - 1]; if (last && (last + ' ' + word).length <= 10) lines[lines.length - 1] = last + ' ' + word; else lines.push(word); return lines; }, []).forEach((line, i) => g.fillText(line, 18, y0 + PH / 2 + i * 22));
	opts.forEach(([name, make], c) => {
		n++;
		const x0 = LEFT + c * PW;
		g.fillStyle = GRASS; g.fillRect(x0 + 6, y0 + 6, PW - 12, PH - 12);
		g.strokeStyle = INK; g.lineWidth = 3; g.strokeRect(x0 + 6, y0 + 6, PW - 12, PH - 12);
		const s = make();
		const ground = y0 + PH - 26;
		paint(g, s, x0 + 24, ground - s.h * K, K);
		const cat = CAT.map((row) => row);
		cat.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === '.') return; g.fillStyle = CATCOL[ch]; g.fillRect(x0 + PW - 30 - row.length * K + i * K, ground - cat.length * K + j * K, K, K); }));
		g.fillStyle = C.yellow; g.fillRect(x0 + 14, y0 + 14, 38, 30); g.strokeRect(x0 + 14, y0 + 14, 38, 30);
		g.fillStyle = INK; g.font = '700 19px Montserrat'; g.textAlign = 'center'; g.fillText(String(n), x0 + 33, y0 + 36); g.textAlign = 'left';
		g.font = '700 15px Montserrat'; g.fillText(name, x0 + 62, y0 + 35);
	});
});
g.font = '400 13px Montserrat'; g.fillStyle = '#3E3C44';
g.fillText('a gatinha em cada quadro mostra o tamanho no mapa (1 lajota = 32 px; tudo ampliado 4×)', 20, 54);
return cv.toDataURL('image/png');
