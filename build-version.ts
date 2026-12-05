export function buildVersion(version: string, env: Readonly<Record<string, string | undefined>>): string {
  if (env.GITHUB_ACTIONS !== 'true') return `v${version} · local`;
  const { GITHUB_RUN_NUMBER: run, GITHUB_RUN_ATTEMPT: attempt, GITHUB_SHA: sha } = env;
  if (!run || !/^[1-9]\d*$/.test(run) || !attempt || !/^[1-9]\d*$/.test(attempt) || !sha || !/^[a-f0-9]{40}$/i.test(sha)) {
    throw new Error('Missing or invalid GitHub Actions build metadata');
  }
  return `v${version} · build ${run}.${attempt} · ${sha.slice(0, 7)}`;
}
