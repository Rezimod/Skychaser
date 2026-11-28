// Paints the deep sky off the main thread and hands back its pixels.
import { paintSpaceSky, type SpaceSkyRequest } from '@/lib/solar-system/space-sky-paint';

self.onmessage = (e: MessageEvent<SpaceSkyRequest>) => {
  const px = paintSpaceSky(e.data);
  (self as unknown as Worker).postMessage(px, [px.buffer]);
};
