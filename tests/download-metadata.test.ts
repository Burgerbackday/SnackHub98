import assert from 'node:assert/strict';
import { inferDownloadMetadata } from '../src/lib/download-metadata.ts';

assert.deepEqual(
  inferDownloadMetadata('https://example.test/get', 'application/pdf', 'attachment; filename="manual.pdf"', '', 123),
  { name: 'manual.pdf', extension: '.pdf', mime: 'application/pdf' },
);
assert.deepEqual(
  inferDownloadMetadata('https://example.test/get?filename=song', 'audio/mpeg', '', '', 123),
  { name: 'song.mp3', extension: '.mp3', mime: 'audio/mpeg' },
);
assert.deepEqual(
  inferDownloadMetadata('https://example.test/download', 'image/png', '', 'diagram', 123),
  { name: 'diagram.png', extension: '.png', mime: 'image/png' },
);
assert.deepEqual(
  inferDownloadMetadata('https://example.test/download', '', '', '', 123),
  { name: 'download-123.bin', extension: '.bin', mime: '' },
);
console.log('PASS download metadata naming and extension fallbacks');
