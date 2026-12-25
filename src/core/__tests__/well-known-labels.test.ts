import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';

import {
	labelValueText,
	parseWellKnownLabels,
	safeHttpUrl,
	traefikHostLinks
} from '@/core/well-known-labels';

describe('well-known labels', () => {
	it('groups known prefixes and leaves the rest as other labels', () => {
		const parsed = parseWellKnownLabels({
			'com.docker.compose.project': 'shop',
			'com.docker.compose.depends_on': 'db:service_healthy,cache:service_started',
			'org.opencontainers.image.source': 'https://github.com/acme/shop',
			'org.opencontainers.image.created': '2026-12-01T10:00:00Z',
			'com.getarcaneapp.arcane.updater': 'false',
			'com.getarcaneapp.arcane.updater.delay': '12',
			'com.getarcaneapp.arcane.icon': 'nginx',
			custom: 'value'
		});
		assert.deepEqual(
			parsed.groups.map((group) => group.id),
			['arcane', 'oci', 'compose']
		);
		assert.deepEqual(parsed.other, [{ key: 'custom', value: 'value' }]);
		const arcane = parsed.groups[0]!.fields;
		assert.deepEqual(
			arcane.map((field) => [field.label, field.value.kind]),
			[
				['Icon', 'icon'],
				['Auto-Update', 'boolean'],
				['Update Delay', 'hours']
			]
		);
		const icon = arcane[0]!.value;
		assert.equal(
			icon.kind === 'icon' ? icon.previewUrl : undefined,
			'https://cdn.jsdelivr.net/gh/selfhst/icons@main/svg/nginx.svg'
		);
		const oci = parsed.groups[1]!.fields;
		assert.deepEqual(oci[1]?.value, {
			kind: 'url',
			href: 'https://github.com/acme/shop',
			display: 'https://github.com/acme/shop'
		});
		assert.equal(oci[0]?.value.kind, 'datetime');
		const compose = parsed.groups[2]!.fields;
		assert.equal(compose[0]?.label, 'Depends On');
		assert.equal(
			labelValueText(compose[0]!.value),
			'db (service_healthy), cache (service_started)'
		);
		assert.equal(labelValueText({ kind: 'hours', hours: 12 }), '12h');
	});

	it('builds traefik routers, services and middlewares', () => {
		const parsed = parseWellKnownLabels({
			'traefik.enable': 'true',
			'traefik.http.routers.web.rule': 'Host(`shop.example.com`) || Host(`www.example.com`)',
			'traefik.http.routers.web.entrypoints': 'websecure',
			'traefik.http.routers.web.tls.certresolver': 'le',
			'traefik.http.services.web.loadbalancer.server.port': '8080',
			'traefik.http.middlewares.auth.basicauth.users': 'admin:hash'
		});
		const traefik = parsed.groups[0]!;
		assert.equal(traefik.id, 'traefik');
		assert.deepEqual(traefik.fields[0]?.value, { kind: 'boolean', value: true });
		const [router, service, middleware] = traefik.resources;
		assert.deepEqual(router?.meta, ['HTTP', 'TLS (le)']);
		assert.deepEqual(
			router?.codeBlock?.links.map((link) => link.href),
			['https://shop.example.com', 'https://www.example.com']
		);
		assert.deepEqual(service?.meta, ['HTTP', 'Port 8080']);
		assert.deepEqual(middleware?.meta, ['HTTP', 'basicauth']);
		assert.equal(middleware?.fields[0]?.label, 'users');
	});

	it('builds ofelia jobs with schedule and command', () => {
		const parsed = parseWellKnownLabels({
			'ofelia.enabled': 'true',
			'ofelia.job-exec.backup.schedule': '@daily',
			'ofelia.job-exec.backup.command': 'pg_dump',
			'ofelia.job-exec.backup.no-overlap': 'true'
		});
		const job = parsed.groups[0]!.resources[0]!;
		assert.deepEqual(job.meta, ['job-exec', '@daily']);
		assert.equal(job.codeBlock?.value, 'pg_dump');
		assert.deepEqual(job.fields[0]?.value, { kind: 'boolean', value: true });
	});

	it('keeps non-http hosts as plain text', () => {
		assert.deepEqual(traefikHostLinks('HostSNI(`db.example.com`)', 'tcp', false), [
			{ label: 'db.example.com' }
		]);
	});

	it('reads mixed case resource keys and leaves incomplete ones as plain fields', () => {
		const [traefik, ofelia] = parseWellKnownLabels({
			'Traefik.HTTP.Routers.web.tls.options': 'x',
			'traefik.http.routers.web.': 'x',
			'traefik.http.routers': 'x',
			'traefik.icmp.routers.web.rule': 'x',
			'Ofelia.Job-Exec.a.b.schedule': '@daily',
			'ofelia.job-exec.schedule': 'x'
		}).groups;
		assert.deepEqual(
			traefik?.resources.map((resource) => resource.id),
			['routers:http:web']
		);
		assert.equal(traefik?.fields.length, 3);
		assert.deepEqual(
			ofelia?.resources.map((resource) => resource.name),
			['a.b']
		);
		assert.equal(ofelia?.fields.length, 1);
	});

	it('links only complete http URLs and formats only full timestamps', () => {
		assert.equal(safeHttpUrl(' HTTPS://a.b/c '), 'HTTPS://a.b/c');
		for (const value of ['https://', 'https:///x', 'http://?q', 'http://a b', 'ftp://a'])
			assert.equal(safeHttpUrl(value), undefined);
		const kind = (value: string) =>
			parseWellKnownLabels({ 'org.opencontainers.image.created': value }).groups[0]?.fields[0]
				?.value.kind;
		assert.equal(kind('2026-01-01T00:00:00+02:00'), 'datetime');
		assert.equal(kind('2026-01-01'), 'code');
		assert.equal(kind('2026-13-01T00:00:00Z'), 'code');
	});
});
