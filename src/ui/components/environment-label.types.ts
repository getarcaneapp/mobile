export type ListEnvironment = { id: string; name?: string };

export type EnvironmentLoadFailure = { id: string; environment: ListEnvironment; message: string };

export const environmentTitle = (environment: ListEnvironment) =>
	environment.name ?? environment.id;

export function environmentFailuresMessage(failures: readonly EnvironmentLoadFailure[]): string {
	const namesByMessage = new Map<string, string[]>();
	for (const { environment, message } of failures) {
		const names = namesByMessage.get(message);
		if (names) names.push(environmentTitle(environment));
		else namesByMessage.set(message, [environmentTitle(environment)]);
	}
	const groups = Array.from(namesByMessage, ([message, names]) =>
		message ? `${names.join(', ')} (${message})` : names.join(', ')
	);
	return `Unavailable: ${groups.join(', ')}`;
}

export type EnvironmentLabelProps = {
	name?: string;
	color?: string;
};

export type EnvironmentLoadFailuresSectionProps = {
	failures: EnvironmentLoadFailure[];
	retry: () => void;
};

export type EnvironmentActionButtonProps = {
	title: string;
	systemImage: string;
	environments: ListEnvironment[];
	action: (environmentID: string) => void;
};

export const environmentActionIsMenu = (environments: ListEnvironment[]) =>
	environments.length > 1 || environments[0]?.name !== undefined;
