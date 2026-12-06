// Author: Marcos de Castro
// X/Twitter: @oMarcosdeCastro
export const PQC_PROFILES = {
  nginx: {
    file: 'deploy/nginx/repokeel-groups.conf', directive: 'ssl_ecdh_curve',
    hybrid: 'X25519MLKEM768', delimiter: ':', fallback: 'X25519:prime256v1', end: ';'
  },
  openssh: {
    file: 'deploy/sshd_config.d/40-repokeel-kex.conf', directive: 'KexAlgorithms',
    hybrid: 'mlkem768x25519-sha256', delimiter: ',', secondHybrid: 'sntrup761x25519-sha512@openssh.com', end: ''
  }
};

export function planPqcProfile(name, evidence) {
  if (name === undefined) return null;
  if (typeof name !== 'string' || !Object.hasOwn(PQC_PROFILES, name)) throw new Error('Choose nginx or openssh for --pqc-target.');
  const p = PQC_PROFILES[name];
  const list = p.secondHybrid ? '^' + p.hybrid + ',' + p.secondHybrid : p.hybrid + p.delimiter + p.fallback;
  return {
    relativePath: p.file, action: evidence.governanceFiles?.[p.file] ? 'noop' : 'create',
    content: '# Stage and verify both peers before including this fragment.\n' +
      p.directive + ' ' + list + p.end + '\n',
    reason: 'Prepare the selected hybrid configuration for staging. Keep an existing fragment.'
  };
}
