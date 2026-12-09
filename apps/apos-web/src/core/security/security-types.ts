/** Shared contracts for the APOS local security and repair service. */

export type SecurityOperation =
  | "protect"
  | "unlock"
  | "sign"
  | "repair"
  | "optimize"
  | "flatten";

export type SecurityMode = "local-service";

export interface SecurityWarning {
  code: string;
  message: string;
}

export interface SecurityCertificate {
  subject: string;
  issuer: string;
  serialNumber: string;
  notBefore: string;
  notAfter: string;
  expired: boolean;
  notYetValid: boolean;
  selfSigned: boolean;
  signatureAlgorithm: string;
  additionalCertificates?: number;
  hasPrivateKey?: boolean;
}

export interface CertificateInspection {
  certificate: SecurityCertificate;
}

export interface SecurityOutput {
  name: string;
  mimeType: string;
  size: number;
  blob: Blob;
  objectUrl: string;
}

export interface SecurityOperationResult {
  operation: SecurityOperation;
  mode: SecurityMode;
  output: SecurityOutput;
  warnings: SecurityWarning[];
  summary: Record<string, unknown>;
  durationMs: number;
  serverDurationMs: number;
}

export interface SignatureVerification {
  signatureCount: number;
  valid: boolean;
  trusted: boolean;
  signatures: Array<{
    intact?: boolean;
    valid?: boolean;
    trusted?: boolean;
    summary?: string;
    modificationLevel?: string;
    docmdpOk?: boolean;
    coverage?: string;
    signatureMechanism?: string;
    digestAlgorithm?: string;
    certificate?: SecurityCertificate | null;
    trustProblems?: string[];
  }>;
  warnings: SecurityWarning[];
}

export interface SecurityProgress {
  phase: "preparing" | "uploading" | "processing" | "finalizing";
  percent: number;
  message: string;
}

export type SecurityProgressListener = (progress: SecurityProgress) => void;

export interface SignaturePlacement {
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ProtectOptions {
  user_password: string;
  owner_password: string;
  allow_print: boolean;
  allow_copy: boolean;
  allow_modify: boolean;
  allow_annotations: boolean;
  allow_forms: boolean;
}

export interface SignOptions extends SignaturePlacement {
  certificate_password: string;
  signer_name: string;
  reason: string;
  location: string;
  field_name: string;
}

export interface OptimizeOptions {
  profile: "lossless" | "compact";
}
