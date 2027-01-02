import { afterEach, expect, it, vi } from 'vitest';
import { shellImports, stopShellImports } from './import-runtime.ts';

const mocks = vi.hoisted(() => ({
  createService: vi.fn(),
  createRunner: vi.fn(),
  recover: vi.fn(),
  dispose: vi.fn(),
  start: vi.fn(),
  stop: vi.fn(),
}));

vi.mock('./host.ts', () => ({ requireLocalProfile: async () => {} }));
vi.mock('./smrt.ts', () => ({
  runtime: {
    localRuntime: async () => ({
      db: {},
      paths: { root: '/profile' },
      createEmbeddedJobRunner: mocks.createRunner,
    }),
  },
}));
vi.mock('./import-workflow.ts', () => ({
  createShellImportService: mocks.createService,
}));

afterEach(async () => {
  await stopShellImports();
  vi.resetAllMocks();
});

it.each([
  'createRunner',
  'start',
  'recover',
] as const)('retries after %s fails, with registration closed by the document runner', async (step) => {
  const service = { recover: mocks.recover, dispose: mocks.dispose };
  mocks.createService.mockReturnValue(service);
  mocks.createRunner.mockResolvedValue({
    on: vi.fn(),
    start: mocks.start,
    stop: mocks.stop,
  });
  mocks[step].mockRejectedValueOnce(new Error('startup failed'));
  const startDocuments = vi.fn();
  await expect(shellImports(startDocuments)).rejects.toThrow('startup failed');
  expect(startDocuments).toHaveBeenCalledOnce();
  expect(mocks.dispose).not.toHaveBeenCalled();
  if (step !== 'createRunner') expect(mocks.stop).toHaveBeenCalledOnce();

  // A second runner now seals the process-wide job handler registry.
  mocks.createService.mockImplementation(() => {
    throw new Error('registration closed');
  });
  const retry = shellImports();
  expect(shellImports()).toBe(retry);
  await expect(retry).resolves.toBe(service);
  expect(startDocuments).toHaveBeenCalledOnce();
  expect(mocks.createService).toHaveBeenCalledOnce();
  expect(mocks.createRunner).toHaveBeenCalledTimes(2);
  await stopShellImports();
  expect(mocks.dispose).toHaveBeenCalledOnce();
});

it('defers the other queue until a retry registers the workbook handlers', async () => {
  const startDocuments = vi.fn();
  mocks.createService.mockImplementationOnce(() => {
    throw new Error('registration failed');
  });
  await expect(shellImports(startDocuments)).rejects.toThrow(
    'registration failed',
  );
  expect(startDocuments).not.toHaveBeenCalled();
  mocks.createService.mockReturnValue({
    recover: mocks.recover,
    dispose: mocks.dispose,
  });
  mocks.createRunner.mockResolvedValue({
    on: vi.fn(),
    start: mocks.start,
    stop: mocks.stop,
  });
  await shellImports();
  expect(startDocuments).toHaveBeenCalledOnce();

  let finish = () => {};
  const reading = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const stopping = stopShellImports(reading);
  await vi.waitFor(() => expect(mocks.stop).toHaveBeenCalledOnce());
  expect(mocks.dispose).not.toHaveBeenCalled();
  finish();
  await stopping;
  expect(mocks.dispose).toHaveBeenCalledOnce();
});

it('does not start the other queue after shutdown has begun', async () => {
  const startDocuments = vi.fn();
  mocks.createService.mockReturnValue({
    recover: mocks.recover,
    dispose: mocks.dispose,
  });
  mocks.createRunner.mockResolvedValue({
    on: vi.fn(),
    start: mocks.start,
    stop: mocks.stop,
  });
  const starting = shellImports(startDocuments);
  await stopShellImports();
  await starting;
  expect(startDocuments).not.toHaveBeenCalled();
  expect(mocks.stop).toHaveBeenCalledOnce();
  expect(mocks.dispose).toHaveBeenCalledOnce();
});
