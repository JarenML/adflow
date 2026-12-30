import { describe, expect, it } from 'vitest';
import { feedCrop, uploadedAs, versionsOf, videoContentType, videosInPanel, type RemoteVideo } from './finalVideo';

const v = (over: Partial<RemoteVideo>): RemoteVideo => ({ id: 1, version: 1, size: 100, fileName: 'final.mp4', isCurrent: true, uploadedBy: 'Jaren', createdAt: '2026-11-26T16:10:00Z', ...over });

describe('final video', () => {
  it('knows which files the admin accepts', () => {
    expect(videoContentType('La fila de las 9.MP4')).toBe('video/mp4');
    expect(videoContentType('final.mov')).toBe('video/quicktime');
    expect(videoContentType('final.webm')).toBe('video/webm');
    expect(videoContentType('final.gif')).toBeNull();
    expect(videoContentType('final')).toBeNull();
  });

  it('recognizes a render that was already uploaded (same name and size)', () => {
    const videos = [v({ id: 2, version: 2, size: 200 }), v({ id: 1, version: 1, size: 100 })];
    expect(uploadedAs({ file: 'final.mp4', size: 100 }, videos)?.version).toBe(1);
    expect(uploadedAs({ file: 'final.mp4', size: 300 }, videos)).toBeNull();
    expect(uploadedAs({ file: 'otro.mp4', size: 200 }, videos)).toBeNull();
  });
});

describe('videosInPanel', () => {
  const reel = { file: 'final.mp4', size: 100 };
  const feed = { file: 'final-4x5.mp4', size: 80 };
  const both = (version: number, isCurrent: boolean) => [v({ version, isCurrent }), v({ version, isCurrent, fileName: feed.file, size: 80, format: '4x5' })];
  it('only the current version counts, with every file', () => {
    expect(videosInPanel([reel, feed], both(1, true))).toBe(true);
    expect(videosInPanel([reel, feed], [v({ version: 2, size: 300 }), ...both(1, false)])).toBe(false);
    expect(videosInPanel([reel, feed], [v({})])).toBe(false);
    expect(videosInPanel([], both(1, true))).toBe(false);
  });
});

describe('versions with formats', () => {
  it('groups the files of one upload into a version, older ones counting as 9:16', () => {
    const rows = [
      v({ id: 3, version: 2, format: '4x5', isCurrent: true }),
      v({ id: 2, version: 2, format: '9x16', isCurrent: true }),
      v({ id: 1, version: 1, format: undefined, isCurrent: false }),
    ];
    expect(versionsOf(rows)).toEqual([
      { version: 2, isCurrent: true, createdAt: rows[0].createdAt, formats: ['4x5', '9x16'] },
      { version: 1, isCurrent: false, createdAt: rows[2].createdAt, formats: ['9x16'] },
    ]);
  });
});

describe('4:5 from a 9:16', () => {
  it('cuts the band over the safe zone, the same window the template shows', () => {
    expect(feedCrop(1080, 1920)).toEqual({ w: 1080, h: 1350, y: 184 });
    expect(feedCrop(720, 1280)).toEqual({ w: 720, h: 900, y: 122 });
    // Never past the bottom edge, always even sizes.
    const c = feedCrop(1081, 1352);
    expect(c.y + c.h).toBeLessThanOrEqual(1352);
    expect([c.w % 2, c.h % 2, c.y % 2]).toEqual([0, 0, 0]);
  });
});
