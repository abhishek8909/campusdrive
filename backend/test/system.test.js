const test = require('node:test');
const assert = require('node:assert/strict');
const SYSTEM_PARAMS = require('../src/config/systemParams');
const {
  validateFileType,
  computeContentHash,
  checkQuota,
  getVersionsToPrune,
  isShareLinkExpired,
} = require('../src/services/quotaLogic');

test('System parameters match Problem 3 Page 1 specification', () => {
  assert.equal(SYSTEM_PARAMS.QUOTA_MB, 15);
  assert.equal(SYSTEM_PARAMS.QUOTA_BYTES, 15 * 1024 * 1024);
  assert.equal(SYSTEM_PARAMS.SHARE_LINK_EXPIRY_MINUTES, 10);
  assert.equal(SYSTEM_PARAMS.MAX_VERSIONS_KEPT, 3);
  assert.equal(SYSTEM_PARAMS.PROBLEM_NUMBER, 3);
});

test('Allowed file types accept PDF, PNG, JPG, DOCX and reject everything else', () => {
  assert.equal(validateFileType('notes.pdf', 'application/pdf').valid, true);
  assert.equal(validateFileType('diagram.png', 'image/png').valid, true);
  assert.equal(validateFileType('photo.jpg', 'image/jpeg').valid, true);
  assert.equal(
    validateFileType(
      'report.docx',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ).valid,
    true
  );

  assert.equal(validateFileType('script.exe', 'application/octet-stream').valid, false);
  assert.equal(validateFileType('archive.zip', 'application/zip').valid, false);
  assert.equal(validateFileType('data.csv', 'text/csv').valid, false);
  assert.equal(validateFileType('fake.pdf', 'text/plain').valid, false);
});

test('Quota enforcement rejects uploads exceeding 15 MB with exact byte numbers', () => {
  const used = 14 * 1024 * 1024; // 14 MB used
  const twoMb = 2 * 1024 * 1024; // 2 MB upload -> exceeds 15 MB
  const res = checkQuota(used, twoMb, false);

  assert.equal(res.allowed, false);
  assert.equal(res.used_bytes, used);
  assert.equal(res.remaining_bytes, 1 * 1024 * 1024);
  assert.match(res.error, /Storage quota exceeded/);
});

test('Deduplication counts identical content hash once (0 extra bytes)', () => {
  const bufA = Buffer.from('ABES Cloud Hackathon 2026');
  const bufB = Buffer.from('ABES Cloud Hackathon 2026');
  assert.equal(computeContentHash(bufA), computeContentHash(bufB));

  const used = 14.5 * 1024 * 1024;
  const dupUpload = checkQuota(used, 2 * 1024 * 1024, true);
  assert.equal(dupUpload.allowed, true);
  assert.equal(dupUpload.additional_bytes, 0);
  assert.equal(dupUpload.new_used_bytes, used);
});

test('Versioning keeps only the latest 3 versions and prunes older ones', () => {
  const versions = [
    { id: 'v4', version_number: 4 },
    { id: 'v3', version_number: 3 },
    { id: 'v2', version_number: 2 },
    { id: 'v1', version_number: 1 },
  ];
  const pruned = getVersionsToPrune(versions);
  assert.equal(pruned.length, 1);
  assert.equal(pruned[0].id, 'v1');
});

test('Share link expiry detects expired links after 10 minutes', () => {
  const now = new Date('2026-12-27T12:15:00Z');
  assert.equal(isShareLinkExpired('2026-12-27T12:10:00Z', now), true);
  assert.equal(isShareLinkExpired('2026-12-27T12:20:00Z', now), false);
});
