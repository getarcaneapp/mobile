import type { EnvironmentID } from '@/sdk/client/environment';

export type ScheduleFieldProps = {
	title?: string;
	value: string;
	onChange: (expression: string) => void;
	environmentID?: EnvironmentID;
};
