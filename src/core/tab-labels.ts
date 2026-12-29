import { Keys, useStoredBool } from '@/core/storage';

export function useShowTabLabels(): [boolean, (value: boolean) => void] {
	return useStoredBool(Keys.showTabLabels, true);
}
