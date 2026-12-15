import { useLocalSearchParams } from 'expo-router';
import { usePermission } from '@/core/auth/permissions';
import { Permission } from '@/sdk/models/role/Permission';
import { SettingsCategoryView } from '@/ui/components/settings-form';
import { agentCategories, automationCategories } from './environment-settings';

export function AgentSettingsScreen() {
	const { id, name, category } = useLocalSearchParams<{
		id: string;
		name?: string;
		category: string;
	}>();
	const canRead = usePermission(Permission.EnvironmentSettings.read, id);
	const canEdit = usePermission(Permission.EnvironmentSettings.update, id);
	const panel = [...agentCategories, ...automationCategories].find((item) => item.id === category);
	if (!id || !panel || !canRead) return null;
	return (
		<SettingsCategoryView
			key={`${id}:${category}`}
			category={panel}
			environmentID={id}
			environmentName={name}
			readOnly={!canEdit}
		/>
	);
}
