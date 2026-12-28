import { describe, expect, it } from 'vite-plus/test';

import {
	chartScale,
	chartWindow,
	indexedPoints,
	lineFillOpacity,
	timeLabels,
	type ChartLine
} from '../chart-math';

const line = (...timestamps: number[]): ChartLine => ({
	id: 'line',
	tint: '#000000',
	points: timestamps.map((timestamp) => ({ timestamp, value: 1 }))
});

describe('chartScale', () => {
	it('fits a rounded scale around the values', () => {
		const { low, high, ticks } = chartScale([80_000_000, 86_000_000], 'fit');
		expect(low).toBeLessThanOrEqual(80_000_000);
		expect(high).toBeGreaterThanOrEqual(86_000_000);
		expect(low).toBeGreaterThan(60_000_000);
		expect(ticks[0]).toBe(low);
		expect(ticks.at(-1)).toBe(high);
	});

	it('starts at zero and covers the largest value', () => {
		expect(chartScale([3, 42], 'zero').ticks).toEqual([0, 20, 40, 60]);
		expect(chartScale([30], 'zero').ticks).toEqual([0, 10, 20, 30]);
		expect(chartScale([0.02], 'zero').high).toBeGreaterThanOrEqual(0.02);
	});

	it('keeps a fixed range', () => {
		expect(chartScale([500], [0, 100])).toEqual({
			low: 0,
			high: 100,
			step: 50,
			ticks: [0, 50, 100]
		});
	});

	it('stays usable for flat, zero, missing and non-finite values', () => {
		for (const domain of ['fit', 'zero'] as const)
			for (const values of [[], [0], [0, 0], [500, 500], [Number.NaN, 5]]) {
				const { low, high, ticks } = chartScale(values, domain);
				expect(high).toBeGreaterThan(low);
				expect(low).toBeGreaterThanOrEqual(0);
				expect(ticks.every((tick) => Number.isFinite(tick))).toBe(true);
			}
	});
});

describe('chartWindow', () => {
	it('stretches a live window until it is full', () => {
		expect(chartWindow([line(100_000)], 60_000)).toEqual({ start: 94_000, length: 6_000 });
		expect(chartWindow([line(100_000, 120_000)], 60_000)).toEqual({
			start: 100_000,
			length: 20_000
		});
		expect(chartWindow([line(100_000, 165_000)], 60_000)).toEqual({
			start: 105_000,
			length: 60_000
		});
	});

	it('snaps several live lines to a shared step', () => {
		const { start, length } = chartWindow([line(0, 20_100), line(0, 21_900)], 60_000);
		expect(start + length).toBe(20_000);
	});

	it('spans every point of a static chart', () => {
		expect(chartWindow([{ id: 'a', tint: '#000000', points: indexedPoints([5, 6, 7]) }])).toEqual({
			start: 0,
			length: 2
		});
		expect(chartWindow([]).length).toBeGreaterThan(0);
	});
});

describe('chart details', () => {
	it('fades fills as lines are added', () => {
		expect([1, 2, 3].map(lineFillOpacity)).toEqual([0.24, 0.12, 0]);
	});

	it('hides repeated time labels', () => {
		const minute = (timestamp: number) => String(Math.floor(timestamp / 60_000));
		expect(timeLabels({ start: 0, length: 6_000 }, minute)).toHaveLength(1);
		expect(timeLabels({ start: 0, length: 300_000 }, minute).map((time) => time.text)).toEqual([
			'0',
			'2',
			'4'
		]);
	});
});
