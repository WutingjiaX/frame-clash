import { decodePacket } from './packet.js';

import { decodeSamples } from './samples.js';

self.onmessage = async ({ data: { ticket, kind, packed } }) => {
  try {
    if (kind === 'samples') {
      const data = decodeSamples(packed);
      self.postMessage({ ticket, data }, [data.samples.buffer]);
      return;
    }
    const { data, buffers } = await decodePacket(packed);
    self.postMessage({ ticket, data }, buffers);
  } catch (e) {
    self.postMessage({ ticket, error: String(e) });
  }
};
