import 'server-only';
import { createHash } from 'node:crypto';
import forge from 'node-forge';
import { zipSync } from 'fflate';

/**
 * Apple Wallet passes (.pkpass): a zip of pass.json, images, a manifest of their SHA-1
 * hashes and a detached PKCS#7 signature of the manifest made with a Pass Type ID
 * certificate from an Apple Developer account. Without that certificate the button
 * stays hidden.
 */
export type WalletConfig = {
  passTypeId: string;
  teamId: string;
  cert: string;
  key: string;
  passphrase?: string;
  wwdr: string;
};

/** PEM text from an env var that holds either the PEM itself or its base64. */
function pem(value: string | undefined) {
  if (!value) return '';
  const text = value.includes('-----BEGIN') ? value : Buffer.from(value, 'base64').toString('utf8');
  return text.replace(/\\n/g, '\n').trim();
}

export function walletConfig(): WalletConfig | null {
  const config = {
    passTypeId: process.env.APPLE_PASS_TYPE_ID?.trim() ?? '',
    teamId: process.env.APPLE_TEAM_ID?.trim() ?? '',
    cert: pem(process.env.APPLE_PASS_CERT),
    key: pem(process.env.APPLE_PASS_KEY),
    passphrase: process.env.APPLE_PASS_KEY_PASSPHRASE || undefined,
    wwdr: pem(process.env.APPLE_WWDR_CERT),
  };
  return config.passTypeId && config.teamId && config.cert && config.key && config.wwdr
    ? config
    : null;
}

/** Detached PKCS#7 signature of the manifest, as Wallet expects. */
export function signManifest(
  manifest: Uint8Array,
  config: Pick<WalletConfig, 'cert' | 'key' | 'passphrase' | 'wwdr'>,
) {
  const certificate = forge.pki.certificateFromPem(config.cert);
  const key = config.passphrase
    ? forge.pki.decryptRsaPrivateKey(config.key, config.passphrase)
    : forge.pki.privateKeyFromPem(config.key);
  if (!key) throw new Error('Could not read the pass key. Check APPLE_PASS_KEY_PASSPHRASE.');
  const signed = forge.pkcs7.createSignedData();
  signed.content = forge.util.createBuffer(Buffer.from(manifest).toString('binary'));
  signed.addCertificate(certificate);
  signed.addCertificate(forge.pki.certificateFromPem(config.wwdr));
  signed.addSigner({
    key,
    certificate,
    digestAlgorithm: forge.pki.oids.sha256,
    authenticatedAttributes: [
      { type: forge.pki.oids.contentType, value: forge.pki.oids.data },
      { type: forge.pki.oids.messageDigest },
      { type: forge.pki.oids.signingTime, value: new Date().toISOString() },
    ],
  });
  signed.sign({ detached: true });
  return Buffer.from(forge.asn1.toDer(signed.toAsn1()).getBytes(), 'binary');
}

/** Zips pass.json and images with their manifest and signature into a .pkpass. */
export function buildPkpass(
  pass: Record<string, unknown>,
  images: Record<string, Uint8Array>,
  config: Pick<WalletConfig, 'cert' | 'key' | 'passphrase' | 'wwdr'>,
) {
  const files: Record<string, Uint8Array> = {
    'pass.json': new TextEncoder().encode(JSON.stringify(pass)),
    ...images,
  };
  const manifest = Object.fromEntries(
    Object.entries(files).map(([name, bytes]) => [
      name,
      createHash('sha1').update(bytes).digest('hex'),
    ]),
  );
  const manifestBytes = new TextEncoder().encode(JSON.stringify(manifest));
  return zipSync({
    ...files,
    'manifest.json': manifestBytes,
    signature: new Uint8Array(signManifest(manifestBytes, config)),
  });
}
