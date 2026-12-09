/**
 * Helper to check if a candidate's certificates are fully verified in the Certificate Verification menu.
 */
export function isCertificateFullyVerified(candidate) {
  if (!candidate) return false;
  const cert = candidate.certificateVerification || candidate.certificate_verification;
  if (!cert || typeof cert !== "object") return true;
  const statuses = cert.statuses || {};
  const rejectedCount = Object.values(statuses).filter((s) => s === "Rejected").length;
  if (cert.overallStatus === "Rejected" || rejectedCount > 0) return false;
  return true;
}

