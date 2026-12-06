// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
/** Static signatures for the bounded post-quantum inventory. */
function catalogue(groups) {
  const entries = new Map();
  for (const [classification, names] of Object.entries(groups)) {
    for (const algorithm of names.split(' ')) entries.set(algorithm.toLowerCase(), { algorithm, classification });
  }
  return entries;
}

const TLS = catalogue({
  hybrid: 'X25519MLKEM768 SecP256r1MLKEM768 SecP384r1MLKEM1024',
  'post-quantum': 'MLKEM512 MLKEM768 MLKEM1024',
  'legacy-draft': 'X25519Kyber768Draft00',
  classical: 'X25519 X448 P-256 P-384 P-521 prime256v1 secp256r1 secp384r1 secp521r1 ffdhe2048 ffdhe3072 ffdhe4096 ffdhe6144 ffdhe8192',
});
const SSH = catalogue({
  hybrid: 'mlkem768x25519-sha256 sntrup761x25519-sha512 sntrup761x25519-sha512@openssh.com',
  'legacy-classical': 'diffie-hellman-group1-sha1 diffie-hellman-group14-sha1 diffie-hellman-group-exchange-sha1',
  classical: 'curve25519-sha256 curve25519-sha256@libssh.org ecdh-sha2-nistp256 ecdh-sha2-nistp384 ecdh-sha2-nistp521 diffie-hellman-group14-sha256 diffie-hellman-group16-sha512 diffie-hellman-group18-sha512 diffie-hellman-group-exchange-sha256',
});

function configFindings(content, emit, unresolved) {
  const lines = content.split(/\r\n?|\n/);
  for (let i = 0; i < lines.length; i++) {
    const text = lines[i].split('#', 1)[0].trim();
    const ssh = /^KexAlgorithms(?:\s*=\s*|\s+)(.*)$/i.exec(text);
    const tls = /^(?:ssl_ecdh_curve\s+|ssl_conf_command\s+(?:Groups|Curves)\s+|(?:Groups|Curves)\s*=\s*)(.*)$/i.exec(text);
    if (!ssh && !tls) continue;
    let value = (ssh || tls)[1].replace(/;\s*$/, '').trim().replace(/^(['"])(.*)\1$/, '$2');
    if (ssh && /^[+^-]/.test(value)) {
      unresolved(); // These modify OpenSSH defaults, which are not in this directive.
      if (value.startsWith('-')) continue;
      value = value.slice(1);
    }
    const selected = new Map();
    for (const raw of value.split(ssh ? ',' : /[:/]/)) {
      const token = ssh ? raw.trim() : raw.trim().toLowerCase();
      const prefix = ssh ? '' : /^[*?-]*/.exec(token)[0];
      const name = token.slice(prefix.length);
      if (prefix.includes('-')) {
        selected.delete(name);
        continue;
      }
      const signal = (ssh ? SSH : TLS).get(name);
      if (!signal) {
        unresolved(); // Defaults, substitutions and unknown groups need their own evidence.
        continue;
      }
      if (prefix.includes('?')) {
        unresolved(); // OpenSSL may ignore an optional group when the provider lacks it.
        selected.set(name, { ...signal, optional: true });
      } else selected.set(name, signal);
    }
    let precedingPqc = false;
    for (const signal of selected.values()) {
      const observation = precedingPqc && signal.classification === 'classical' ? { ...signal, fallback: true } : signal;
      if (!emit(i + 1, ssh ? 'ssh-kex' : 'tls-group', observation)) return;
      if (!signal.optional && ['hybrid', 'post-quantum'].includes(signal.classification)) precedingPqc = true;
    }
  }
}

const KEY_TYPES = catalogue({
  classical: 'RSA RSA-PSS DSA EC Ed25519 Ed448 X25519 X448 DH',
  'post-quantum': 'ML-DSA-44 ML-DSA-65 ML-DSA-87 ML-KEM-512 ML-KEM-768 ML-KEM-1024 ' +
    'SLH-DSA-SHA2-128f SLH-DSA-SHA2-128s SLH-DSA-SHA2-192f SLH-DSA-SHA2-192s SLH-DSA-SHA2-256f SLH-DSA-SHA2-256s ' +
    'SLH-DSA-SHAKE-128f SLH-DSA-SHAKE-128s SLH-DSA-SHAKE-192f SLH-DSA-SHAKE-192s SLH-DSA-SHAKE-256f SLH-DSA-SHAKE-256s',
});
const JCA_KEYS = catalogue({
  classical: 'RSA RSASSA-PSS EC DSA DiffieHellman EdDSA Ed25519 Ed448 XDH X25519 X448',
  'post-quantum': 'ML-KEM ML-KEM-512 ML-KEM-768 ML-KEM-1024 ML-DSA ML-DSA-44 ML-DSA-65 ML-DSA-87',
});
const WEB_KEYS = catalogue({
  classical: 'RSA-OAEP RSA-PSS RSASSA-PKCS1-v1_5 ECDH ECDSA Ed25519 X25519',
  'post-quantum': 'ML-KEM-512 ML-KEM-768 ML-KEM-1024 ML-DSA-44 ML-DSA-65 ML-DSA-87',
});
const SYMMETRIC_WEB_KEYS = new Set(['aes-gcm', 'aes-cbc', 'aes-ctr', 'aes-kw', 'hmac', 'chacha20-poly1305']);
const GO_CALLS = new Map([
  ['rsa.GenerateKey', ['key-generation', 'RSA']], ['ecdsa.GenerateKey', ['key-generation', 'ECDSA']],
  ['ed25519.GenerateKey', ['key-generation', 'Ed25519']], ['mlkem.GenerateKey768', ['key-generation', 'ML-KEM-768']],
  ['mlkem.GenerateKey1024', ['key-generation', 'ML-KEM-1024']], ['ed25519.Sign', ['signing', 'Ed25519']],
  ['rsa.SignPSS', ['signing', 'RSA-PSS']], ['rsa.SignPKCS1v15', ['signing', 'RSA']],
  ['ecdsa.Sign', ['signing', 'ECDSA']], ['ecdsa.SignASN1', ['signing', 'ECDSA']],
]);
const PYTHON_CALLS = new Map([
  ['rsa.generate_private_key', 'RSA'], ['ec.generate_private_key', 'EC'], ['dsa.generate_private_key', 'DSA'],
  ['Ed25519PrivateKey.generate', 'Ed25519'], ['Ed448PrivateKey.generate', 'Ed448'],
  ['X25519PrivateKey.generate', 'X25519'], ['X448PrivateKey.generate', 'X448'],
]);

// Preserve line numbers and simple algorithm literals. Replace other literals with a
// delimiter so contents and adjacent code cannot combine into a fictitious call.
const JS_GO_TRIVIA = /\/\*[\s\S]*?(?:\*\/|$)|\/\/[^\r\n]*|"(?:\\[\s\S]|[^"\\])*"?|'(?:\\[\s\S]|[^'\\])*'?|`(?:\\[\s\S]|[^`\\])*`?/g;
const PY_TRIVIA = /#[^\r\n]*|"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:\\[\s\S]|[^"\\])*"?|'(?:\\[\s\S]|[^'\\])*'?/g;

const JAVA_TRIVIA = new RegExp('"""[\\s\\S]*?(?:"""|$)|' + JS_GO_TRIVIA.source, 'g');
const CURVES = catalogue({ classical: 'secp256k1 prime256v1 secp384r1 secp521r1' });
const JOSE_SIGNATURES = catalogue({ classical: 'RS256 RS384 RS512 PS256 PS384 PS512 ES256 ES384 ES512 ES256K EdDSA' });
const JS_CALL = /\b(generateKeyPair(?:Sync)?|subtle\.generateKey|createECDH|setProtectedHeader)\s*\(\s*(?:(\{\s*(?:name|alg|"name"|'name'|"alg"|'alg')\s*:\s*))?(?:['"]([\w-]+)['"]\s*(?=[,})]))?/g;
const JAVA_CALL = /\bKeyPairGenerator\.getInstance\s*\(\s*(?:"([\w-]+)"\s*(?=[,)]))?/g;
const QUALIFIED_CALL = /\b(\w+\.\w+)\s*\(/g;

export function scanPqcPatterns(language, content, emit, unresolved) {
  if (language === 'config') return configFindings(content, emit, unresolved);
  if (language === 'go-settings') {
    const lines = content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const text = lines[i].trim();
      const env = /^[Ee][Nn][Vv]\s+GODEBUG=(?:"([^"]*)"|'([^']*)'|(\S+))$/.exec(text);
      const value = env && (env[1] ?? env[2] ?? env[3]);
      if (value?.split(',').includes('tlsmlkem=0') || /^godebug\s+tlsmlkem=0(?:\s*\/\/.*)?$/.test(text)) {
        if (!emit(i + 1, 'runtime-policy', { algorithm: 'tlsmlkem=0', classification: 'disabled' })) return;
      }
    }
    return;
  }
  const trivia = { python: PY_TRIVIA, java: JAVA_TRIVIA, node: JS_GO_TRIVIA, go: JS_GO_TRIVIA };
  const patterns = { python: QUALIFIED_CALL, java: JAVA_CALL, node: JS_CALL, go: QUALIFIED_CALL };
  const code = content.replace(trivia[language], token => {
    if ((language === 'node' || language === 'java') && /^(['"])[\w-]+\1$/.test(token)) return token;
    return token.replace(/[^\r\n]/g, token.startsWith('/') || token.startsWith('#') ? ' ' : '~');
  }).replace(/\r\n?/g, '\n');
  let line = 1, previous = 0;
  for (const match of code.matchAll(patterns[language])) {
    let kind = 'key-generation', signal;
    if (language === 'node') {
      if (match[1] === 'createECDH') {
        kind = 'key-agreement-selection';
        signal = CURVES.get(match[3]?.toLowerCase());
      } else if (match[1] === 'setProtectedHeader') {
        // A protected header can also describe encryption. Report explicit signature identifiers only.
        if (!match[2]?.includes('alg') || !match[3]) continue;
        signal = JOSE_SIGNATURES.get(match[3].toLowerCase());
        if (!signal || signal.algorithm !== match[3]) continue;
        kind = 'signature-selection';
      } else if (match[1] === 'subtle.generateKey') {
        if (match[2] && !match[2].includes('name')) { unresolved(); continue; }
        const name = match[3]?.toLowerCase();
        if (SYMMETRIC_WEB_KEYS.has(name)) continue;
        signal = WEB_KEYS.get(name);
      } else if (!match[2]) signal = KEY_TYPES.get(match[3]); // Node key types are case-sensitive.
    } else if (language === 'java') {
      kind = 'key-generator-selection';
      signal = JCA_KEYS.get(match[1]?.toLowerCase());
    } else {
      const call = language === 'go' ? GO_CALLS.get(match[1]) : ['key-generation', PYTHON_CALLS.get(match[1])];
      if (!call?.[1]) continue;
      kind = call[0];
      signal = KEY_TYPES.get(call[1].toLowerCase()) || { algorithm: call[1], classification: 'classical' };
    }
    if (!signal) {
      unresolved();
      continue;
    }
    for (let i = previous; i < match.index; i++) if (code[i] === '\n') line++;
    previous = match.index;
    if (!emit(line, kind, signal)) return;
  }
}
