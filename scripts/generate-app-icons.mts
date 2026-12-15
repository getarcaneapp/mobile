import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { deflateSync, inflateSync } from 'node:zlib';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const chrome =
	process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
if (!existsSync(chrome)) throw new Error(`Chrome not found at ${chrome}; set CHROME_PATH`);

const SIZE = 1024;
const logo = readFileSync(join(root, 'assets/brand/logo.svg'), 'utf8');
const [, , logoWidth = 0, logoHeight = 0] = (/viewBox="([^"]+)"/.exec(logo)?.[1] ?? '')
	.split(/\s+/)
	.map(Number);
const logoGroup = (/<g\b[^>]*>[\s\S]*<\/g>/.exec(logo)?.[0] ?? '').replace(
	/\s(?:id|class|style)="[^"]*"/g,
	''
);
if (!logoGroup || !logoWidth || !logoHeight) throw new Error('Could not parse logo.svg');

type Theme = { defs?: string; body: string; markWidth?: number; opaque?: boolean };

const FULL = `x="0" y="0" width="${SIZE}" height="${SIZE}"`;
const FILTER = `filterUnits="userSpaceOnUse" ${FULL} color-interpolation-filters="sRGB"`;

const blurFilter = (deviation: number) =>
	`<filter id="blur${deviation}" ${FILTER}><feGaussianBlur stdDeviation="${deviation}"/></filter>`;

const rimFilter = (deviation: number) =>
	`<filter id="rim${deviation}" ${FILTER}>
<feGaussianBlur in="SourceAlpha" stdDeviation="${deviation}" result="b"/>
<feComponentTransfer in="b" result="core"><feFuncA type="linear" slope="12" intercept="-10.2"/></feComponentTransfer>
<feComposite in="SourceGraphic" in2="core" operator="out"/>
</filter>`;

const innerFilter = (deviation: number) =>
	`<filter id="inner${deviation}" ${FILTER}>
<feGaussianBlur in="SourceAlpha" stdDeviation="${deviation}" result="b"/>
<feComposite in="SourceGraphic" in2="b" operator="out" result="edge"/>
<feComponentTransfer in="edge"><feFuncA type="linear" slope="2"/></feComponentTransfer>
</filter>`;

const sharedDefs = [
	...[6, 12, 20, 32, 48, 70].map(blurFilter),
	...[2, 3, 5].map(rimFilter),
	...[8, 16, 28].map(innerFilter),
	`<filter id="grain" ${FILTER}>
<feTurbulence type="fractalNoise" baseFrequency="0.22" numOctaves="3" seed="11" result="n"/>
<feColorMatrix in="n" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  1.6 1.6 0 0 -1.25"/>
<feComposite in2="SourceAlpha" operator="in"/>
</filter>`,
	`<pattern id="scan" width="${SIZE}" height="8" patternUnits="userSpaceOnUse"><rect width="${SIZE}" height="3" fill="#000"/></pattern>`
].join('\n');

const rect = (fill: string, extra = '') =>
	`<rect width="${SIZE}" height="${SIZE}" fill="${fill}" ${extra}/>`;
const paint = (fill: string, extra = '') => rect(fill, `mask="url(#inside)" ${extra}`);
const glow = (fill: string, deviation: number, opacity: number, extra = '') =>
	`<use href="#mark" fill="${fill}" filter="url(#blur${deviation})" opacity="${opacity}" ${extra}/>`;
const rim = (fill: string, deviation: number, opacity = 1) =>
	`<g filter="url(#rim${deviation})" opacity="${opacity}">${paint(fill)}</g>`;
const inner = (fill: string, deviation: number, opacity = 1) =>
	`<g filter="url(#inner${deviation})" opacity="${opacity}">${paint(fill)}</g>`;
const linear = (id: string, vector: string, stops: [number, string, number?][]) =>
	`<linearGradient id="${id}" ${vector}>${stops
		.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a ?? 1}"/>`)
		.join('')}</linearGradient>`;
const radial = (id: string, shape: string, stops: [number, string, number?][]) =>
	`<radialGradient id="${id}" ${shape}>${stops
		.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a ?? 1}"/>`)
		.join('')}</radialGradient>`;

const DIAGONAL = 'x1="0.15" y1="0" x2="0.85" y2="1"';
const VERTICAL = 'x1="0" y1="0" x2="0" y2="1"';
const GLOSS = linear('gloss', 'x1="0.1" y1="0.05" x2="0.6" y2="0.75"', [
	[0, '#fff', 0.6],
	[0.45, '#fff', 0.14],
	[0.7, '#fff', 0]
]);

const arcaneDefs = (aura: string, mid: string, edge: string) =>
	[
		radial('bg', 'cx="0.5" cy="0.42" r="0.78"', [
			[0, aura],
			[0.55, mid],
			[1, edge]
		]),
		linear('fill', DIAGONAL, [
			[0, '#ddd3ff'],
			[0.35, '#a17bff'],
			[1, '#6a2be0']
		]),
		GLOSS
	].join('');

const arcaneMark = [
	glow('#000', 12, 0.45, 'transform="translate(0 14)"'),
	paint('url(#fill)'),
	inner('#3b0f8a', 16, 0.35),
	paint('url(#gloss)'),
	rim('#ede9fe', 2, 0.75)
].join('');

const arcane = (aura: string, mid: string, edge: string, halo: number): Theme => ({
	defs: arcaneDefs(aura, mid, edge),
	body: [rect('url(#bg)'), glow('#7c3aed', 70, halo), arcaneMark].join('')
});

const glass = (dark: boolean): Theme => ({
	defs: [
		linear(
			'bg',
			VERTICAL,
			dark
				? [
						[0, '#3b1d80'],
						[1, '#150a33']
					]
				: [
						[0, '#b79cff'],
						[1, '#6d28d9']
					]
		),
		radial('sheen', 'cx="0.3" cy="0.12" r="0.8"', [
			[0, '#fff', dark ? 0.16 : 0.34],
			[1, '#fff', 0]
		]),
		linear(
			'fill',
			DIAGONAL,
			dark
				? [
						[0, '#fff', 0.62],
						[0.55, '#d8ccff', 0.3],
						[1, '#b9a6ff', 0.2]
					]
				: [
						[0, '#fff', 0.98],
						[0.6, '#f3eeff', 0.82],
						[1, '#e4d9ff', 0.7]
					]
		),
		GLOSS
	].join(''),
	body: [
		rect('url(#bg)'),
		rect('url(#sheen)'),
		glow(dark ? '#05010f' : '#3b0f8a', 20, dark ? 0.6 : 0.45, 'transform="translate(0 18)"'),
		paint('url(#fill)'),
		inner('#fff', 8, dark ? 0.5 : 0.9),
		paint('url(#gloss)', `opacity="${dark ? 0.7 : 1}"`),
		rim('#fff', 2, dark ? 0.85 : 1)
	].join('')
});

const trace = (points: string, end: [number, number]) =>
	`<polyline points="${points}"/><circle cx="${end[0]}" cy="${end[1]}" r="9" fill="#060817"/>`;

const techy: Theme = {
	defs: [
		radial('bg', 'cx="0.5" cy="0.45" r="0.8"', [
			[0, '#131a45'],
			[0.6, '#090c22'],
			[1, '#04050d']
		]),
		linear('fill', 'x1="0" y1="0.1" x2="1" y2="0.9"', [
			[0, '#22d3ee'],
			[0.38, '#3b82f6'],
			[0.72, '#7c3aed'],
			[1, '#c026d3']
		]),
		GLOSS
	].join(''),
	body: [
		rect('url(#bg)'),
		`<g fill="none" stroke="#38bdf8" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" opacity="0.3">`,
		trace('0,150 120,150 190,220 300,220', [300, 220]),
		trace('0,260 90,260 150,320', [150, 320]),
		trace('250,0 250,70 320,140', [320, 140]),
		trace('1024,170 890,170 820,240 740,240', [740, 240]),
		trace('760,0 760,90 700,150', [700, 150]),
		trace('1024,300 930,300 880,350', [880, 350]),
		trace('0,860 110,860 170,800', [170, 800]),
		trace('300,1024 300,950 380,870', [380, 870]),
		trace('1024,800 900,800 840,860 760,860', [760, 860]),
		trace('720,1024 720,960 660,900', [660, 900]),
		trace('1024,930 950,930 900,880', [900, 880]),
		`</g>`,
		glow('#3b82f6', 48, 0.5),
		glow('#000', 12, 0.5, 'transform="translate(0 12)"'),
		paint('url(#fill)'),
		inner('#0b1030', 16, 0.5),
		paint('url(#gloss)', 'opacity="0.8"'),
		rim('#e0f2fe', 2, 0.8)
	].join('')
};

const blueprint: Theme = {
	defs: linear('bg', 'x1="0" y1="0" x2="1" y2="1"', [
		[0, '#4f7df0'],
		[1, '#2343b4']
	]),
	body: [
		rect('url(#bg)'),
		`<g fill="none" stroke="#fff" stroke-width="2.5" opacity="0.2">`,
		`<circle cx="512" cy="512" r="150"/><circle cx="512" cy="512" r="290"/><circle cx="512" cy="512" r="410"/>`,
		`<rect x="102" y="102" width="820" height="820" rx="150"/>`,
		`<path d="M512 0V1024M0 512H1024M0 0L1024 1024M1024 0L0 1024"/>`,
		`</g>`,
		glow('#0f1f66', 12, 0.4, 'transform="translate(0 10)"'),
		paint('#fff')
	].join('')
};

const wireframe: Theme = {
	defs: radial('bg', 'cx="0.5" cy="0.45" r="0.8"', [
		[0, '#0a1b3a'],
		[0.6, '#060c1c'],
		[1, '#03050b']
	]),
	body: [
		rect('url(#bg)'),
		glow('#0ea5e9', 48, 0.3),
		paint('#0c4a8a', 'opacity="0.42"'),
		`<g mask="url(#inside)" stroke="#38bdf8" stroke-width="1.5" opacity="0.2">${Array.from(
			{ length: 23 },
			(_, i) => `<path d="M${i * 46} 0V${SIZE}M0 ${i * 46}H${SIZE}"/>`
		).join('')}</g>`,
		`<use href="#mark" fill="none" stroke="#0ea5e9" stroke-width="3.2" stroke-linejoin="round" filter="url(#blur6)" opacity="0.9"/>`,
		rim('#38bdf8', 5, 0.35),
		`<use href="#mark" fill="none" stroke="#7dd3fc" stroke-width="1.5" stroke-linejoin="round"/>`
	].join('')
};

const ember: Theme = {
	defs: [
		radial('bg', 'cx="0.5" cy="0.5" r="0.75"', [
			[0, '#2a0f05'],
			[0.55, '#110806'],
			[1, '#060405']
		]),
		linear('fill', DIAGONAL, [
			[0, '#3a322f'],
			[0.5, '#211c1a'],
			[1, '#120f0e']
		]),
		linear('heat', VERTICAL, [
			[0, '#ffd27a'],
			[0.5, '#ff7a1a'],
			[1, '#e8320a']
		])
	].join(''),
	body: [
		rect('url(#bg)'),
		glow('#ff5a0a', 48, 0.6),
		glow('#ff7a1a', 12, 0.9),
		paint('url(#fill)'),
		`<g filter="url(#grain)" opacity="0.16">${paint('#000')}</g>`,
		inner('#ff5a0a', 16, 0.7),
		inner('#ffb347', 8, 0.55),
		rim('url(#heat)', 3)
	].join('')
};

const hologram: Theme = {
	defs: [
		radial('bg', 'cx="0.5" cy="0.45" r="0.8"', [
			[0, '#17124a'],
			[0.6, '#090823'],
			[1, '#04040f']
		]),
		linear('fill', 'x1="0" y1="0" x2="1" y2="1"', [
			[0, '#22d3ee'],
			[0.45, '#6366f1'],
			[1, '#e879f9']
		]),
		linear('edge', 'x1="0" y1="0" x2="1" y2="1"', [
			[0, '#a5f3fc'],
			[0.5, '#c7d2fe'],
			[1, '#f5d0fe']
		])
	].join(''),
	body: [
		rect('url(#bg)'),
		glow('#6366f1', 48, 0.55),
		`<g style="mix-blend-mode:screen">`,
		`<use href="#mark" fill="#e879f9" opacity="0.55" transform="translate(9 0)"/>`,
		`<use href="#mark" fill="#22d3ee" opacity="0.55" transform="translate(-9 0)"/>`,
		`</g>`,
		paint('url(#fill)', 'opacity="0.92"'),
		paint('url(#scan)', 'opacity="0.26"'),
		inner('#fff', 8, 0.45),
		rim('url(#edge)', 2)
	].join('')
};

const terminal: Theme = {
	defs: [
		radial('bg', 'cx="0.5" cy="0.45" r="0.8"', [
			[0, '#0a2a14'],
			[0.6, '#04120a'],
			[1, '#020705']
		]),
		linear('fill', VERTICAL, [
			[0, '#86efac'],
			[0.5, '#22c55e'],
			[1, '#15803d']
		])
	].join(''),
	body: [
		rect('url(#bg)'),
		glow('#22c55e', 48, 0.5),
		glow('#4ade80', 12, 0.55),
		paint('url(#fill)'),
		inner('#dcfce7', 8, 0.5),
		rect('url(#scan)', 'opacity="0.34"')
	].join('')
};

const WAVE = 92;
const waveRow = (y: number, xs: number[]) =>
	xs
		.map((x) =>
			[1, 0.76, 0.52, 0.28]
				.map(
					(k) =>
						`<circle cx="${x}" cy="${y}" r="${(WAVE / 2) * k}" fill="${k === 0.28 ? '#1e40af' : '#f8fafc'}" stroke="#1d4ed8" stroke-width="3.5"/>`
				)
				.join('')
		)
		.join('');

const porcelain: Theme = {
	defs: [
		radial('bg', 'cx="0.5" cy="0.42" r="0.8"', [
			[0, '#1d2f63'],
			[0.6, '#0e1837'],
			[1, '#070b1c']
		]),
		linear('fill', DIAGONAL, [
			[0, '#ffffff'],
			[0.6, '#f1f5f9'],
			[1, '#d5dded']
		]),
		linear('tide', VERTICAL, [
			[0.3, '#fff', 0],
			[0.62, '#fff', 1]
		]),
		`<pattern id="waves" width="${WAVE}" height="${WAVE / 2}" patternUnits="userSpaceOnUse">${[
			-0.25, 0, 0.25, 0.5, 0.75, 1
		]
			.map((row, i) => waveRow(row * WAVE, i % 2 === 0 ? [WAVE / 2] : [0, WAVE]))
			.join('')}</pattern>`,
		`<mask id="tideMask" maskUnits="userSpaceOnUse" ${FULL}>${rect('url(#tide)')}</mask>`,
		GLOSS
	].join(''),
	body: [
		rect('url(#bg)'),
		glow('#000', 20, 0.55, 'transform="translate(0 18)"'),
		paint('url(#fill)'),
		`<g mask="url(#tideMask)">${paint('url(#waves)')}</g>`,
		inner('#1e3a8a', 16, 0.3),
		paint('url(#gloss)', 'opacity="0.9"'),
		rim('#1d4ed8', 3, 0.9)
	].join('')
};

const foreground: Theme = {
	defs: [
		linear('fill', DIAGONAL, [
			[0, '#ddd3ff'],
			[0.35, '#a17bff'],
			[1, '#6a2be0']
		]),
		GLOSS
	].join(''),
	body: [glow('#7c3aed', 48, 0.5), arcaneMark].join(''),
	markWidth: 430,
	opaque: false
};

const background: Theme = {
	defs: arcaneDefs('#241446', '#0f0a1f', '#07060c'),
	body: rect('url(#bg)'),
	markWidth: 0
};

function svg(theme: Theme) {
	const width = theme.markWidth ?? 680;
	const scale = width / logoWidth;
	const x = (SIZE - width) / 2;
	const y = (SIZE - logoHeight * scale) / 2;
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">
<defs>
<g id="mark" transform="translate(${x} ${y}) scale(${scale})">${logoGroup}</g>
<mask id="inside" maskUnits="userSpaceOnUse" ${FULL}><use href="#mark" fill="#fff"/></mask>
${sharedDefs}
${theme.defs ?? ''}
</defs>
${theme.body}
</svg>`;
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const crcTable = Array.from({ length: 256 }, (_, n) => {
	let c = n;
	for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
	return c >>> 0;
});

function chunk(type: string, data: Buffer) {
	const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
	let crc = 0xffffffff;
	for (const byte of body) crc = (crcTable[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
	const out = Buffer.alloc(body.length + 8);
	out.writeUInt32BE(data.length, 0);
	body.copy(out, 4);
	out.writeUInt32BE((crc ^ 0xffffffff) >>> 0, body.length + 4);
	return out;
}

function stripAlpha(file: string) {
	const png = readFileSync(file);
	const idat: Buffer[] = [];
	let header: Buffer | undefined;
	for (let offset = 8; offset < png.length;) {
		const length = png.readUInt32BE(offset);
		const type = png.toString('ascii', offset + 4, offset + 8);
		const data = png.subarray(offset + 8, offset + 8 + length);
		if (type === 'IHDR') header = Buffer.from(data);
		if (type === 'IDAT') idat.push(data);
		offset += length + 12;
	}
	if (!header) throw new Error(`${file} has no IHDR`);
	const width = header.readUInt32BE(0);
	const height = header.readUInt32BE(4);
	const colorType = header[9];
	if (header[8] !== 8 || (colorType !== 6 && colorType !== 2)) {
		throw new Error(`${file} is not 8-bit RGB(A)`);
	}
	if (colorType === 2) return;
	const raw = inflateSync(Buffer.concat(idat));
	const stride = width * 4;
	const pixels = Buffer.alloc(stride * height);
	for (let row = 0; row < height; row++) {
		const filter = raw[row * (stride + 1)] ?? 0;
		const line = raw.subarray(row * (stride + 1) + 1, (row + 1) * (stride + 1));
		for (let i = 0; i < stride; i++) {
			const a = i >= 4 ? (pixels[row * stride + i - 4] ?? 0) : 0;
			const b = row > 0 ? (pixels[(row - 1) * stride + i] ?? 0) : 0;
			const c = row > 0 && i >= 4 ? (pixels[(row - 1) * stride + i - 4] ?? 0) : 0;
			let predicted = 0;
			if (filter === 1) predicted = a;
			else if (filter === 2) predicted = b;
			else if (filter === 3) predicted = (a + b) >> 1;
			else if (filter === 4) {
				const p = a + b - c;
				const pa = Math.abs(p - a);
				const pb = Math.abs(p - b);
				const pc = Math.abs(p - c);
				predicted = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
			}
			pixels[row * stride + i] = ((line[i] ?? 0) + predicted) & 0xff;
		}
	}
	const rgb = Buffer.alloc((width * 3 + 1) * height);
	for (let row = 0; row < height; row++) {
		const start = row * (width * 3 + 1) + 1;
		for (let col = 0; col < width; col++) {
			pixels.copy(rgb, start + col * 3, row * stride + col * 4, row * stride + col * 4 + 3);
		}
	}
	header[9] = 2;
	writeFileSync(
		file,
		Buffer.concat([
			PNG_SIGNATURE,
			chunk('IHDR', header),
			chunk('IDAT', deflateSync(rgb, { level: 9 })),
			chunk('IEND', Buffer.alloc(0))
		])
	);
}

const work = mkdtempSync(join(tmpdir(), 'arcane-icons-'));

function render(theme: Theme, output: string) {
	const source = join(work, 'icon.svg');
	writeFileSync(source, svg(theme));
	execFileSync(
		chrome,
		[
			'--headless=new',
			'--disable-gpu',
			'--hide-scrollbars',
			'--force-device-scale-factor=1',
			'--default-background-color=00000000',
			`--user-data-dir=${join(work, 'profile')}`,
			`--window-size=${SIZE},${SIZE}`,
			`--screenshot=${output}`,
			pathToFileURL(source).href
		],
		{ stdio: 'ignore' }
	);
	if (theme.opaque !== false) stripAlpha(output);
}

function preview(source: string, name: string) {
	for (const [suffix, size] of [
		['', 56],
		['@2x', 112],
		['@3x', 168]
	] as const) {
		const output = join(root, 'assets/app-icons/previews', `${name}${suffix}.png`);
		execFileSync('sips', ['-z', String(size), String(size), source, '--out', output], {
			stdio: 'ignore'
		});
	}
}

const images = join(root, 'assets/images');
const alternates: [string, string, Theme][] = [
	['AppIcon-Liquid-Glass-Light', 'arcane-liquid-glass-light-1024.png', glass(false)],
	['AppIcon-Liquid-Glass-Dark', 'arcane-liquid-glass-dark-1024.png', glass(true)],
	['AppIcon-Techy-Arcane', 'techy-arcane-1024.png', techy],
	['AppIcon-Development-Preview', 'arcane-development-1024.png', blueprint],
	['AppIcon-Blueprint', 'blueprint-1024.png', wireframe],
	['AppIcon-Ember', 'ember-1024.png', ember],
	['AppIcon-Hologram', 'hologram-1024.png', hologram],
	['AppIcon-Terminal', 'terminal-1024.png', terminal],
	['AppIcon-Porcelain', 'porcelain-1024.png', porcelain]
];

render(arcane('#2a1756', '#110b24', '#07060c', 0.5), join(images, 'icon.png'));
render(arcane('#160c30', '#08060f', '#000000', 0.4), join(images, 'icon-dark.png'));
render(foreground, join(images, 'android-icon-foreground.png'));
render(background, join(images, 'android-icon-background.png'));
const silhouette = { body: '<use href="#mark" fill="#fff"/>', opaque: false };
render(
	{ ...silhouette, markWidth: foreground.markWidth },
	join(images, 'android-icon-monochrome.png')
);
const notification = join(images, 'notification-icon.png');
render({ ...silhouette, markWidth: SIZE }, notification);
execFileSync('sips', ['-z', '560', '560', notification], { stdio: 'ignore' });
preview(join(images, 'icon.png'), 'AppIcon');
for (const [name, file, theme] of alternates) {
	const output = join(root, 'assets/app-icons', `${name}.appiconset`, file);
	render(theme, output);
	preview(output, name);
}

rmSync(work, { recursive: true, force: true });
console.log(`Wrote ${alternates.length + 6} icons`);
