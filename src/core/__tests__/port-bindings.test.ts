import { describe, expect, it } from 'vite-plus/test';

import {
	displayHostIP,
	distinctPortLabels,
	hasDualStackCounterpart,
	hostAddress,
	mergePortBindings,
	type PortBinding
} from '@/core/port-bindings';

const binding = (ip: string | undefined, extra: Partial<PortBinding> = {}): PortBinding => ({
	ip,
	hostPort: 8080,
	containerPort: 80,
	protocol: 'tcp',
	...extra
});

const mergedIPs = (bindings: PortBinding[]) =>
	mergePortBindings(bindings, (item) => item).map(({ items }) => items.map((item) => item.ip));

describe('port bindings', () => {
	it('merges the IPv4 and IPv6 form of the same address with IPv4 first', () => {
		expect(mergedIPs([binding('0.0.0.0'), binding('::')])).toEqual([['0.0.0.0', '::']]);
		expect(mergedIPs([binding('::'), binding('0.0.0.0')])).toEqual([['0.0.0.0', '::']]);
		expect(mergedIPs([binding('[::1]'), binding('127.0.0.1')])).toEqual([['127.0.0.1', '[::1]']]);
		expect(mergedIPs([binding(''), binding('::')])).toEqual([['', '::']]);
	});

	it('keeps bindings that differ in more than the address family', () => {
		const separate = [
			binding('0.0.0.0'),
			binding('127.0.0.1'),
			binding('192.168.1.5'),
			binding('2001:db8::1'),
			binding('127.0.0.2'),
			binding('::', { hostPort: 8081 }),
			binding('::', { containerPort: 81 }),
			binding('::', { protocol: 'udp' })
		];
		expect(mergedIPs(separate)).toHaveLength(separate.length);
	});

	it('keeps bindings from different scopes and their order', () => {
		const items = [
			{ scope: 'b', ...binding('::') },
			{ scope: 'a', ...binding('0.0.0.0') },
			{ scope: 'b', ...binding('0.0.0.0') }
		];
		const merged = mergePortBindings(
			items,
			(item) => item,
			(item) => item.scope
		);
		expect(merged.map(({ key }) => key)).toEqual(['b:any:8080:80:tcp', 'a:any:8080:80:tcp']);
	});

	it('only expects a counterpart for published wildcard and loopback addresses', () => {
		for (const ip of ['0.0.0.0', '::', '127.0.0.1', '::1', undefined])
			expect(hasDualStackCounterpart({ ip, hostPort: 80 })).toBe(true);
		expect(hasDualStackCounterpart({ ip: '192.168.1.5', hostPort: 80 })).toBe(false);
		expect(hasDualStackCounterpart({ ip: '0.0.0.0' })).toBe(false);
		expect(hasDualStackCounterpart({ ip: '0.0.0.0', hostPort: 0 })).toBe(false);
	});

	it('formats host addresses', () => {
		expect(displayHostIP('invalid IP')).toBe('0.0.0.0');
		expect(hostAddress('::', 8080)).toBe('[::]:8080');
		expect(hostAddress('[::1]', 8080)).toBe('[::1]:8080');
		expect(hostAddress('127.0.0.1', undefined)).toBe('127.0.0.1');
	});

	it('drops repeated service port labels', () => {
		expect(distinctPortLabels(['8080:80/tcp', '8080:80/tcp', '53/udp'])).toEqual([
			'8080:80/tcp',
			'53/udp'
		]);
	});
});
