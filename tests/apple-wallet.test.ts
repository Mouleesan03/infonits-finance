import { describe, expect, it, vi } from 'vitest';
import forge from 'node-forge';
import { unzipSync } from 'fflate';
import { createHash } from 'node:crypto';

vi.mock('server-only', () => ({}));
const { buildPkpass, walletConfig } = await import('@/lib/apple-wallet');

function testCertificate() {
  const keys = forge.pki.rsa.generateKeyPair(1024);
  const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = '01';
  cert.validity.notBefore = new Date(Date.now() - 1000);
  cert.validity.notAfter = new Date(Date.now() + 86_400_000);
  const attrs = [{ name: 'commonName', value: 'Pass Type ID: pass.test.card' }];
  cert.setSubject(attrs);
  cert.setIssuer(attrs);
  cert.sign(keys.privateKey, forge.md.sha256.create());
  return {
    cert: forge.pki.certificateToPem(cert),
    key: forge.pki.privateKeyToPem(keys.privateKey),
  };
}

describe('apple wallet', () => {
  it('stays off until every certificate setting is present', () => {
    vi.stubEnv('APPLE_PASS_TYPE_ID', 'pass.test.card');
    vi.stubEnv('APPLE_TEAM_ID', '');
    expect(walletConfig()).toBeNull();
    vi.unstubAllEnvs();
  });

  it('builds a signed pass with a manifest of every file', () => {
    const { cert, key } = testCertificate();
    const icon = new Uint8Array([1, 2, 3]);
    const bundle = buildPkpass(
      { formatVersion: 1, serialNumber: 'x' },
      { 'icon.png': icon },
      { cert, key, wwdr: cert },
    );
    const files = unzipSync(bundle);
    expect(Object.keys(files).toSorted()).toEqual([
      'icon.png',
      'manifest.json',
      'pass.json',
      'signature',
    ]);
    const manifest = JSON.parse(new TextDecoder().decode(files['manifest.json']));
    expect(manifest['icon.png']).toBe(createHash('sha1').update(icon).digest('hex'));
    expect(manifest['pass.json']).toBe(createHash('sha1').update(files['pass.json']).digest('hex'));
    const signed = forge.pkcs7.messageFromAsn1(
      forge.asn1.fromDer(Buffer.from(files.signature).toString('binary')),
    ) as forge.pkcs7.PkcsSignedData;
    expect(signed.certificates).toHaveLength(2);
  });
});
