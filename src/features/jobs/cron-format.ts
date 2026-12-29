import { useClientManager } from '@/stores/client-manager';

import { scheduleExpression, type CronFormat } from './schedule-presets';

const cronFormat = (isV3: boolean): CronFormat => (isV3 ? 'fiveFields' : 'sixFields');

export function useCronFormat(): CronFormat {
	return useClientManager((s) => cronFormat(s.apiGeneration === 'v3'));
}

export function newBackupSchedule(): string {
	const format = cronFormat(useClientManager.getState().apiGeneration === 'v3');
	return scheduleExpression({ kind: 'daily', hour: 2, minute: 0 }, format);
}
