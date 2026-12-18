import type { AppState } from '../state/appState';
import type { Store } from '../state/store';
import type { TimeRange } from '../time/timeRange';
import { dataMsPerSecond } from './speed';

export function runPlayback(store: Store<AppState>, [, end]: TimeRange): void {
  let previousFrame: number | null = null;

  const advance = (now: number) => {
    const { playing, playhead, speed, mode } = store.current;
    const active = playing && mode === 'animated';
    if (active && previousFrame !== null) {
      const next = playhead + ((now - previousFrame) / 1000) * dataMsPerSecond(speed);
      store.update(next >= end ? { playhead: end, playing: false } : { playhead: next });
    }
    previousFrame = active ? now : null;
    requestAnimationFrame(advance);
  };

  requestAnimationFrame(advance);
}
