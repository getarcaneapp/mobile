import type { Environment } from '@/sdk/models/environment/EnvironmentModel';
import type { DockerInfo } from '@/sdk/models/system/DockerInfo';

export type EnvironmentRowProps = {
	environment: Environment;
	dockerInfo: DockerInfo | undefined;
	isActive: boolean;
	allEnvironmentsPreview: boolean;
	onOpen: (environment: Environment) => void;
	onRefresh: (environmentID: string) => Promise<void>;
	onUseEnvironment: (environment: Environment) => void;
	onColor: (environment: Environment) => void;
	onUpgrade: (environmentID: string) => void;
	onPrune: (environmentID: string) => void;
};
