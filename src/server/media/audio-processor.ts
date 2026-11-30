import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import ffmpegPath from 'ffmpeg-static';
import ffprobePath from 'ffprobe-static';

export interface Waveform {
  peaks: number[];
  buckets: number;
  sampleRate: number;
}

export interface AudioVariant {
  label: 'aac' | 'opus';
  format: 'm4a' | 'ogg';
  data: Buffer;
}

export interface AudioProcessResult {
  durationMs: number;
  waveform: Waveform;
  variants: AudioVariant[];
}

export interface AudioClipResult {
  data: Buffer;
  format: 'm4a';
  durationMs: number;
}

const LOUDNORM = 'loudnorm=I=-16:TP=-1.5:LRA=11';
const MAX_BUFFER = 100 * 1024 * 1024;

function run(command: string, args: string[], timeoutMs = 120_000): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    execFile(
      command,
      args,
      { encoding: 'buffer', maxBuffer: MAX_BUFFER, timeout: timeoutMs, windowsHide: true },
      (error, stdout, stderr) => {
        if (error) {
          const detail = Buffer.isBuffer(stderr) ? stderr.toString('utf8') : String(stderr ?? '');
          reject(new Error(`ffmpeg falhou: ${detail.slice(-800) || error.message}`));
          return;
        }
        resolve(Buffer.isBuffer(stdout) ? stdout : Buffer.from(stdout));
      },
    );
  });
}

function requireFfmpeg(): string {
  if (!ffmpegPath) throw new Error('ffmpeg indisponível neste ambiente.');
  return ffmpegPath;
}

function requireFfprobe(): string {
  const path = ffprobePath?.path;
  if (!path) throw new Error('ffprobe indisponível neste ambiente.');
  return path;
}

async function probeDurationMs(input: string): Promise<number> {
  const output = await run(requireFfprobe(), [
    '-v',
    'error',
    '-show_entries',
    'format=duration',
    '-of',
    'default=nw=1:nk=1',
    input,
  ]);

  const seconds = Number.parseFloat(output.toString('utf8').trim());
  return Number.isFinite(seconds) ? Math.round(seconds * 1000) : 0;
}

export function buildWaveform(pcm: Buffer, buckets = 1000, sampleRate = 8000): Waveform {
  const samples = Math.floor(pcm.length / 2);
  if (samples === 0) return { peaks: [], buckets, sampleRate };

  const size = Math.max(1, Math.floor(samples / buckets));
  const peaks: number[] = [];

  for (let bucket = 0; bucket < buckets; bucket += 1) {
    const start = bucket * size;
    const end = Math.min(samples, start + size);
    let peak = 0;

    for (let index = start; index < end; index += 1) {
      const value = Math.abs(pcm.readInt16LE(index * 2));
      if (value > peak) peak = value;
    }

    peaks.push(Number((peak / 32768).toFixed(3)));
  }

  return { peaks, buckets, sampleRate };
}

/**
 * Transcodifica para AAC e Opus, normaliza em −16 LUFS e extrai a waveform
 * do PCM decodificado. Tudo em arquivos temporários isolados.
 */
export async function processAudio(buffer: Buffer): Promise<AudioProcessResult> {
  const ffmpeg = requireFfmpeg();
  const directory = await mkdtemp(join(tmpdir(), 'livro-audio-'));

  try {
    const input = join(directory, 'input.bin');
    const aacPath = join(directory, 'output.m4a');
    const opusPath = join(directory, 'output.ogg');

    await writeFile(input, buffer);

    const durationMs = await probeDurationMs(input);

    await run(ffmpeg, [
      '-y',
      '-i',
      input,
      '-vn',
      '-af',
      LOUDNORM,
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-movflags',
      '+faststart',
      aacPath,
    ]);

    await run(ffmpeg, [
      '-y',
      '-i',
      input,
      '-vn',
      '-af',
      LOUDNORM,
      '-c:a',
      'libopus',
      '-b:a',
      '96k',
      '-f',
      'ogg',
      opusPath,
    ]);

    const pcm = await run(ffmpeg, [
      '-v',
      'error',
      '-i',
      input,
      '-vn',
      '-ac',
      '1',
      '-ar',
      '8000',
      '-f',
      's16le',
      'pipe:1',
    ]);

    return {
      durationMs,
      waveform: buildWaveform(pcm),
      variants: [
        { label: 'aac', format: 'm4a', data: await readFile(aacPath) },
        { label: 'opus', format: 'ogg', data: await readFile(opusPath) },
      ],
    };
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

/**
 * Gera um trecho AAC de até 30 s para o player do álbum. O clipe é um arquivo
 * próprio: a URL assinada nunca expõe a faixa inteira.
 */
export async function clipAudio(
  buffer: Buffer,
  startMs: number,
  endMs: number,
): Promise<AudioClipResult> {
  const ffmpeg = requireFfmpeg();
  const durationMs = Math.max(1, Math.round(endMs - startMs));
  const directory = await mkdtemp(join(tmpdir(), 'livro-clip-'));

  try {
    const input = join(directory, 'input.bin');
    const output = join(directory, 'clip.m4a');

    await writeFile(input, buffer);

    await run(ffmpeg, [
      '-y',
      '-ss',
      (startMs / 1000).toFixed(3),
      '-i',
      input,
      '-t',
      (durationMs / 1000).toFixed(3),
      '-vn',
      '-af',
      LOUDNORM,
      '-c:a',
      'aac',
      '-b:a',
      '128k',
      '-movflags',
      '+faststart',
      output,
    ]);

    return { data: await readFile(output), format: 'm4a', durationMs };
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
