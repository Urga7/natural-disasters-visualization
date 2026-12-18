import { describe, expect, it, vi } from 'vitest';
import { Store } from './store';

describe('Store', () => {
  it('merges changes and tells listeners the new and previous state', () => {
    const store = new Store({ count: 0, label: 'a' });
    const listener = vi.fn();
    store.subscribe(listener);

    store.update({ count: 1 });

    expect(store.current).toEqual({ count: 1, label: 'a' });
    expect(listener).toHaveBeenCalledWith({ count: 1, label: 'a' }, { count: 0, label: 'a' });
  });

  it('stops notifying after unsubscribing', () => {
    const store = new Store({ count: 0 });
    const listener = vi.fn();
    store.subscribe(listener)();

    store.update({ count: 1 });

    expect(listener).not.toHaveBeenCalled();
  });
});
