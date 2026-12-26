import type { User } from '@/sdk/models/user/User';
import { useClientManager } from '@/stores/client-manager';

export function updateCurrentUser(updated: User): boolean {
	if (useClientManager.getState().currentUser?.id !== updated.id) return false;
	useClientManager.setState({ currentUser: updated });
	return true;
}
