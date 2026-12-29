import assert from 'node:assert/strict';
import { describe, it, vi } from 'vite-plus/test';

vi.mock('@/theme/colors', () => ({ systemColors: {} }));

import { composeFileDetail, draftFileDetailLines, envFileDetail } from '../project-draft-files';
import { defaultComposeStarter } from '../project-model';

const composeWith = (count: number) =>
	`services:\n${Array.from({ length: count }, (_, i) => `  s${i}:\n    image: img${i}\n`).join('')}`;

describe('composeFileDetail', () => {
	it('lists each service with its image', () => {
		assert.equal(
			composeFileDetail(
				'services:\n  web:\n    image: nginx:alpine\n  db:\n    image: "postgres:17"\n  api:\n    build: .\n'
			),
			'web · nginx:alpine\ndb · postgres:17\napi'
		);
		assert.equal(composeFileDetail(defaultComposeStarter), 'app');
	});

	it('counts the services that do not fit', () => {
		assert.equal(composeFileDetail(composeWith(4)), 's0 · img0\ns1 · img1\ns2 · img2\ns3 · img3');
		assert.equal(composeFileDetail(composeWith(6)), 's0 · img0\ns1 · img1\ns2 · img2\n+3 more');
	});

	it('shows the first lines when no service can be read', () => {
		const broken = 'services:\n\n  app:\n    image: nginx\n- "8080:80"\nvolumes:\n';
		const detail = composeFileDetail(broken);
		assert.equal(detail, 'services:\n  app:\n    image: nginx\n- "8080:80"');
		assert.equal(detail.split('\n').length, draftFileDetailLines);
		assert.equal(composeFileDetail('name: demo\n'), 'name: demo');
	});

	it('marks a blank file', () => {
		assert.equal(composeFileDetail(' \n\n'), 'Empty');
	});
});

describe('envFileDetail', () => {
	it('lists names and never values', () => {
		const detail = envFileDetail('# note\nDB_USER=admin\nexport DB_PASSWORD="hunter2"\r\nEMPTY=\n');
		assert.equal(detail, 'DB_USER, DB_PASSWORD, EMPTY');
	});

	it.each(['"', "'"])('hides every line of a multiline value in %s quotes', (quote) => {
		const key = `-----BEGIN KEY-----\nc2VjcmV0==\nTOKEN=hunter2\n-----END KEY-----`;
		assert.equal(
			envFileDetail(`USER=admin\nPRIVATE_KEY=${quote}${key}${quote}\nPORT=80\n`),
			'USER, PRIVATE_KEY, PORT'
		);
		assert.equal(
			envFileDetail(`USER=admin\nPRIVATE_KEY=${quote}${key}\nPORT=80\n`),
			'USER, PRIVATE_KEY'
		);
	});

	it('counts the names that do not fit', () => {
		const text = Array.from({ length: 8 }, (_, i) => `V${i}=${i}`).join('\n');
		assert.equal(envFileDetail(text), 'V0, V1, V2, V3, V4, V5 +2 more');
	});

	it('says when there are no variables', () => {
		assert.equal(envFileDetail(''), 'No variables');
		assert.equal(envFileDetail('# TOKEN=secret\n'), 'No variables');
	});
});
