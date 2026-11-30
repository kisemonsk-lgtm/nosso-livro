import { describe, expect, it } from 'vitest';
import { buildWaveform, clipAudio, processAudio } from '@/server/media/audio-processor';

function makeWav(seconds = 1, sampleRate = 8000, frequency = 440): Buffer {
  const total = seconds * sampleRate;
  const data = Buffer.alloc(total * 2);

  for (let index = 0; index < total; index += 1) {
    const value = Math.round(Math.sin((2 * Math.PI * frequency * index) / sampleRate) * 12000);
    data.writeInt16LE(value, index * 2);
  }

  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);

  return Buffer.concat([header, data]);
}

describe('buildWaveform', () => {
  it('normaliza picos e devolve o número de buckets', () => {
    const pcm = Buffer.alloc(2000 * 2);
    pcm.writeInt16LE(16384, 0);
    pcm.writeInt16LE(-32768, 1000 * 2);

    const waveform = buildWaveform(pcm, 10);
    expect(waveform.peaks).toHaveLength(10);
    expect(Math.max(...waveform.peaks)).toBe(1);
    expect(waveform.sampleRate).toBe(8000);
  });

  it('lida com PCM vazio', () => {
    expect(buildWaveform(Buffer.alloc(0), 10).peaks).toEqual([]);
  });
});

describe('processAudio', () => {
  it('gera AAC e Opus normalizados e waveform', async () => {
    const result = await processAudio(makeWav(1));

    expect(result.durationMs).toBeGreaterThanOrEqual(900);
    expect(result.durationMs).toBeLessThanOrEqual(1100);
    expect(result.variants).toHaveLength(2);
    expect(result.variants.map((variant) => variant.format)).toEqual(['m4a', 'ogg']);

    for (const variant of result.variants) {
      expect(variant.data.length).toBeGreaterThan(500);
    }

    expect(result.waveform.peaks).toHaveLength(1000);
    expect(Math.max(...result.waveform.peaks)).toBeGreaterThan(0.2);
  }, 60_000);

  it('gera um clipe AAC do trecho pedido', async () => {
    const result = await clipAudio(makeWav(3), 500, 2500);

    expect(result.format).toBe('m4a');
    expect(result.durationMs).toBe(2000);
    expect(result.data.length).toBeGreaterThan(500);
  }, 60_000);
});
