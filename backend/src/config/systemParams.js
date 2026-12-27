/**
 * CampusDrive — System Parameters (Single Source of Truth)
 * Cloud Hackathon 2026 · Problem 3: CampusDrive
 *
 * All problem-statement parameters live in this single config file
 * so they are easy to inspect and update (including during the viva).
 */

const SYSTEM_PARAMS = {
  // Maximum storage quota per tenant: 15 MB
  QUOTA_MB: 15,
  QUOTA_BYTES: 15 * 1024 * 1024, // 15,728,640 bytes

  // Share-link validity duration: 10 minutes
  SHARE_LINK_EXPIRY_MINUTES: 10,

  // Maximum file versions kept per file (older versions auto-deleted)
  MAX_VERSIONS_KEPT: 3,

  // Allowed file types: PDF, PNG, JPG, and DOCX only
  ALLOWED_EXTENSIONS: ['.pdf', '.png', '.jpg', '.jpeg', '.docx'],
  ALLOWED_MIME_TYPES: {
    '.pdf': ['application/pdf'],
    '.png': ['image/png'],
    '.jpg': ['image/jpeg', 'image/jpg'],
    '.jpeg': ['image/jpeg', 'image/jpg'],
    '.docx': [
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ],
  },

  // Problem metadata for GET /health
  PROBLEM_NUMBER: 3,
  PROBLEM_NAME: 'CampusDrive',
};

module.exports = SYSTEM_PARAMS;
