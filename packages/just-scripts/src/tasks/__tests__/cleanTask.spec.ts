import { describe, expect, it, jest, afterEach } from '@jest/globals';
import fsPromises from 'fs/promises';
import { cleanTask, defaultCleanPaths } from '../cleanTask';
import { callTaskForTest } from './callTaskForTest';

jest.mock('just-task/lib/logger');

jest.mock('fs/promises', () => ({
  ...jest.requireActual<typeof fsPromises>('fs/promises'),
  rm: jest.fn(() => Promise.resolve()),
}));
const removeSpy = fsPromises.rm as jest.MockedFunction<typeof fsPromises.rm>;

// Mock clearCache from just-task
jest.mock('just-task', () => {
  const actual = jest.requireActual<typeof import('just-task')>('just-task');
  return { ...actual, clearCache: jest.fn() };
});

describe('cleanTask', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('removes default paths', async () => {
    const task = cleanTask();
    await callTaskForTest(task);
    const removedPaths = removeSpy.mock.calls.map(call => call[0]);
    expect(removedPaths).toEqual(defaultCleanPaths());
    for (const cleanPath of defaultCleanPaths()) {
      expect(removeSpy).toHaveBeenCalledWith(cleanPath, { recursive: true, force: true });
    }
  });

  it('removes specified paths', async () => {
    const task = cleanTask({ paths: ['build', 'output'] });
    await callTaskForTest(task);
    const removedPaths = removeSpy.mock.calls.map(call => call[0]);
    expect(removedPaths).toEqual(['build', 'output']);
  });

  it('does not remove anything when paths is empty', async () => {
    await callTaskForTest(cleanTask({ paths: [] }));
    expect(removeSpy).not.toHaveBeenCalled();
  });
});
