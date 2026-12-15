export const ArcaneLogoPaths = {
	width: 112,
	height: 104,
	translateX: 0,
	translateY: 0,
	pieces: [
		{
			order: 0,
			length: 285.67,
			d: 'M4 83 32 19Q37 6 50 6H56Q69 6 74 18L80 32Q84 40 75 40H65Q59 40 57 35L53 28 28 90Q25 97 17 97H12Q-2 97 4 83Z'
		},
		{ order: 1, length: 63.59, d: 'M49 61Q49 55 54 53L62 50Q67 48 67 54V64L49 69Z' },
		{ order: 2, length: 61.91, d: 'M72 51Q72 46 77 46H85Q90 46 90 51V58L72 63Z' },
		{
			order: 3,
			length: 162.02,
			d: 'M42 76 101 60Q111 57 107 67L102 77Q98 84 88 84C72 83 62 92 49 88Q42 86 39 81Q37 77 42 76Z'
		},
		{
			order: 4,
			length: 123.06,
			d: 'M44 93C62 100 77 84 96 90Q101 92 97 96C92 101 85 96 75 98C61 101 49 104 43 96Q40 92 44 93Z'
		}
	]
} as const;

export type ArcaneLogoPiece = (typeof ArcaneLogoPaths.pieces)[number];
