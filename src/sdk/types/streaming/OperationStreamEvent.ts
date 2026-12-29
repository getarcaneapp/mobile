import { ArcaneError } from '../../errors/ArcaneError';
import { D } from '../../models/base/decoding';
import type { NDJSONStreamTerminalAction } from '../../streaming/NDJSONStream';

export interface OperationStreamEventProgressDetail {
	current?: number;
	total?: number;
}

export interface OperationStreamEvent {
	type?: string;
	activityId?: string;
	log?: string;
	done?: boolean;
	error?: string;
	status?: string;
	id?: string;
	progress?: string;
	progressDetail?: OperationStreamEventProgressDetail;
	stream?: string;
	phase?: string;
	service?: string;
	state?: string;
	health?: string;
}

export const OperationStreamEvent = {
	decode(this: void, raw: unknown): OperationStreamEvent {
		const o = D.object(raw, 'OperationStreamEvent');
		const detail = D.optNested(o, 'progressDetail', (value) => {
			const p = D.object(value, 'ProgressDetail');
			return { current: D.optNumber(p, 'current'), total: D.optNumber(p, 'total') };
		});
		return {
			type: D.optString(o, 'type'),
			activityId: D.optString(o, 'activityId'),
			log: D.optString(o, 'log'),
			done: D.optBoolean(o, 'done'),
			error: D.optString(o, 'error'),
			status: D.optString(o, 'status'),
			id: D.optString(o, 'id'),
			progress: D.optString(o, 'progress'),
			progressDetail: detail,
			stream: D.optString(o, 'stream'),
			phase: D.optString(o, 'phase'),
			service: D.optString(o, 'service'),
			state: D.optString(o, 'state'),
			health: D.optString(o, 'health')
		};
	},

	encode(this: void, event: OperationStreamEvent): Record<string, unknown> {
		return { ...event };
	},

	terminalAction(this: void, event: OperationStreamEvent): NDJSONStreamTerminalAction {
		const error = event.error?.trim();
		if (error !== undefined && error !== '') {
			return { kind: 'fail', error: ArcaneError.server('OPERATION_FAILED', error) };
		}
		if (event.done === true) return { kind: 'finish' };
		return { kind: 'continueStreaming' };
	}
} as const;
