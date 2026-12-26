import { gunzipSync } from 'fflate';

// The artist's index contains mono 32 kHz frame ranges. One allocation for
// every clip allows one transfer regardless of how many weapons are present.
export function decodeSamples(packed) {
  const data = gunzipSync(packed),
    end = data.indexOf(10);
  if (end < 0 || (data.length - end - 1) % 2) throw Error('Invalid audio bank');
  const table = JSON.parse(new TextDecoder().decode(data.subarray(0, end)));
  const pcm = new DataView(data.buffer, data.byteOffset + end + 1, data.length - end - 1);
  const samples = new Float32Array(pcm.byteLength / 2);
  for (let i = 0; i < samples.length; i++) samples[i] = pcm.getInt16(i * 2, true) / 32768;
  return { table, samples };
}
