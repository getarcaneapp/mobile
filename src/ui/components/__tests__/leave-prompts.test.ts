import { describe, expect, it, vi } from 'vite-plus/test';

import { createLeavePrompts } from '../leave-prompts';

function setup() {
	const steps: string[] = [];
	const open: { onDiscard: () => void; onClose: () => void }[] = [];
	const present = vi.fn((handlers: { onDiscard: () => void; onClose: () => void }) => {
		open.push(handlers);
		return () => {
			open.splice(open.indexOf(handlers), 1);
			handlers.onClose();
		};
	});
	const prompts = createLeavePrompts(present);
	return {
		steps,
		present,
		prompts,
		isOpen: () => open.length > 0,
		blocked: (name: string, action: object = {}) => ({
			action,
			release: () => steps.push(`release ${name}`),
			replay: () => steps.push(`replay ${name}`)
		}),
		answer: (choice: 'discard' | 'keep') => {
			const handlers = open.pop();
			if (choice === 'discard') handlers?.onDiscard();
			handlers?.onClose();
		}
	};
}

describe('leave prompts', () => {
	it('releases the form and continues after discarding', () => {
		const { prompts, blocked, answer, steps, isOpen } = setup();
		prompts.ask('form', blocked('form'));
		expect(isOpen()).toBe(true);
		answer('discard');
		expect(steps).toEqual(['release form', 'replay form']);
	});

	it('does nothing when editing continues and asks again next time', () => {
		const { prompts, blocked, answer, steps, present } = setup();
		prompts.ask('form', blocked('form'));
		answer('keep');
		expect(steps).toEqual([]);
		prompts.ask('form', blocked('form'));
		expect(present).toHaveBeenCalledTimes(2);
	});

	it('asks once for repeated attempts and follows the last one', () => {
		const { prompts, blocked, answer, steps, present } = setup();
		prompts.ask('form', blocked('first'));
		prompts.ask('form', blocked('second'));
		expect(present).toHaveBeenCalledOnce();
		answer('discard');
		expect(steps).toEqual(['release second', 'replay second']);
	});

	it('asks once when one action removes several dirty forms', () => {
		const { prompts, blocked, answer, steps, present } = setup();
		const popToTop = {};
		prompts.ask('child', blocked('child', popToTop));
		prompts.ask('parent', blocked('parent', popToTop));
		expect(present).toHaveBeenCalledOnce();
		answer('discard');
		expect(steps).toEqual(['release child', 'release parent', 'replay child']);
	});

	it('continues every action when dirty forms were blocked separately', () => {
		const { prompts, blocked, answer, steps } = setup();
		prompts.ask('child', blocked('child'));
		prompts.ask('parent', blocked('parent'));
		answer('discard');
		expect(steps).toEqual(['release child', 'release parent', 'replay child', 'replay parent']);
	});

	it('closes without leaving when the form goes away', () => {
		const { prompts, blocked, steps, isOpen } = setup();
		prompts.ask('form', blocked('form'));
		prompts.drop('form');
		expect(isOpen()).toBe(false);
		expect(steps).toEqual([]);
	});

	it('continues when a running save finishes under the prompt', () => {
		const { prompts, blocked, steps, isOpen } = setup();
		prompts.ask('form', blocked('form'));
		prompts.settle('form');
		expect(isOpen()).toBe(false);
		expect(steps).toEqual(['replay form']);
	});

	it('keeps asking while another form is still dirty', () => {
		const { prompts, blocked, answer, steps, isOpen } = setup();
		const popToTop = {};
		prompts.ask('child', blocked('child', popToTop));
		prompts.ask('parent', blocked('parent', popToTop));
		prompts.settle('child');
		expect(isOpen()).toBe(true);
		answer('discard');
		expect(steps).toEqual(['release parent', 'replay parent']);
	});

	it('ignores forms that never blocked anything', () => {
		const { prompts, blocked, steps, isOpen } = setup();
		prompts.settle('other');
		prompts.ask('form', blocked('form'));
		prompts.settle('other');
		prompts.drop('other');
		expect(isOpen()).toBe(true);
		expect(steps).toEqual([]);
	});
});
