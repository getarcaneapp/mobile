import { useLocalSearchParams } from 'expo-router';
import { usePermission } from '@/core/auth/permissions';
import { isScheduleKey } from '@/features/jobs/job-schedule-keys';
import { Permission } from '@/sdk/models/role/Permission';
import { SettingsCategoryView } from '@/ui/components/settings-form';
import { categoryFields } from '@/ui/components/settings-form.types';
import { agentCategories, automationCategories } from './environment-settings';

export function AgentSettingsScreen() {
	const { id, name, category } = useLocalSearchParams<{
		id: string;
		name?: string;
		category: string;
	}>();
	const canRead = usePermission(Permission.EnvironmentSettings.read, id);
	const canEditSettings = usePermission(Permission.EnvironmentSettings.update, id);
	const canEditJobs = usePermission(Permission.Jobs.manage, id);
	const panel = [...agentCategories, ...automationCategories].find((item) => item.id === category);
	if (!id || !panel || !canRead) return null;
	const canEditSchedule =
		canEditJobs && categoryFields(panel).some((field) => isScheduleKey(field.key));
	return (
		<SettingsCategoryView
			key={`${id}:${category}`}
			category={panel}
			environmentID={id}
			environmentName={name}
			readOnly={!canEditSettings && !canEditSchedule}
		/>
	);
}
