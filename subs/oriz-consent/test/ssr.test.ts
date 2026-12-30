// @vitest-environment node
import { expect, it } from 'vitest';
import { createConsentController } from '../src/index.js';

it('imports, constructs and starts on the server without browser or provider access', async () => {
  const controller = createConsentController({ revision: 1, enabledPurposes: ['analytics'] });
  await controller.start();
  controller.showPreferences();
  expect(controller.snapshot()).toEqual({ revision: 1, decided: false, choices: { analytics: false, recording: false, advertising: false } });
  controller.destroy();
});
