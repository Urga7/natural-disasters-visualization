import type { AppState } from '../state/appState';
import type { Store } from '../state/store';
import { clampZoom, panByPixels, zoomTowards, type GlobeFrame, type Rotation } from './globe';

const WHEEL_ZOOM_SPEED = 0.002;

interface Drag {
  pointerX: number;
  pointerY: number;
  rotation: Rotation;
}

interface GlobeControlsOptions {
  frame(): GlobeFrame;
  onHover(x: number, y: number): void;
  onLeave(): void;
}

export function attachGlobeControls(element: HTMLElement, store: Store<AppState>, options: GlobeControlsOptions): void {
  let drag: Drag | null = null;

  element.addEventListener('pointerdown', (event) => {
    drag = { pointerX: event.clientX, pointerY: event.clientY, rotation: store.current.view.rotation };
    element.setPointerCapture(event.pointerId);
    element.classList.add('dragging');
    store.update({ hovered: null });
  });

  element.addEventListener('pointermove', (event) => {
    if (!drag) {
      options.onHover(event.offsetX, event.offsetY);
      return;
    }
    const { scale } = options.frame();
    const rotation = panByPixels(drag.rotation, scale, event.clientX - drag.pointerX, event.clientY - drag.pointerY);
    store.update({ view: { ...store.current.view, rotation } });
  });

  const endDrag = () => {
    drag = null;
    element.classList.remove('dragging');
  };
  element.addEventListener('pointerup', endDrag);
  element.addEventListener('pointercancel', endDrag);
  element.addEventListener('pointerleave', options.onLeave);

  element.addEventListener('wheel', (event) => {
    event.preventDefault();
    const { view } = store.current;
    const zoom = clampZoom(view.zoom * Math.exp(-event.deltaY * WHEEL_ZOOM_SPEED));
    store.update({ view: zoomTowards(view, options.frame(), zoom, [event.offsetX, event.offsetY]), hovered: null });
  }, { passive: false });
}
