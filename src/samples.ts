export interface Seed {
  id: string;
  file: string;
  repo: string;
  runId: number;
  job: string;
  /** short label for the chip */
  label: string;
  tool: string;
  /** golden-test expectation: which parser must win and a substring of its root line/message */
  expect: { parser: string; contains: string };
}

/**
 * Real failed GitHub Actions jobs from public repositories, saved unmodified (minus the
 * `job<TAB>step<TAB>` prefix added by `gh run view --log-failed`). Copyright belongs to
 * the respective projects; included for demonstration only.
 */
export const SEEDS: Seed[] = [
  { id: 'vue-tsc', file: 'vue-tsc-ts2322.log', repo: 'vuejs/core', runId: 46138610387, job: 'test / lint-and-test-dts', label: 'vuejs/core', tool: 'TypeScript', expect: { parser: 'tsc', contains: 'TS2322' } },
  { id: 'nextjs-pnpm', file: 'nextjs-pnpm-release-age.log', repo: 'vercel/next.js', runId: 46469484033, job: 'build-next / build', label: 'vercel/next.js', tool: 'pnpm', expect: { parser: 'pnpm', contains: 'ERR_PNPM_MINIMUM_RELEASE_AGE_VIOLATION' } },
  { id: 'pytest', file: 'pytest-windows.log', repo: 'pytest-dev/pytest', runId: 46273637594, job: 'build (windows-py310-pluggy)', label: 'pytest-dev/pytest', tool: 'pytest', expect: { parser: 'pytest', contains: 'assert not' } },
  { id: 'vite-vitest', file: 'vite-vitest.log', repo: 'vitejs/vite', runId: 46473518181, job: 'Build&Test: node-26, windows-latest', label: 'vitejs/vite', tool: 'Vitest', expect: { parser: 'vitest', contains: 'Timeout waiting for browser logs' } },
  { id: 'berry-jest', file: 'berry-jest.log', repo: 'yarnpkg/berry', runId: 46480116968, job: 'macos-latest w/ Node.js 18 (1/3)', label: 'yarnpkg/berry', tool: 'Jest', expect: { parser: 'jest', contains: 'Exceeded timeout' } },
  { id: 'node-eslint', file: 'node-eslint.log', repo: 'nodejs/node', runId: 46470327453, job: 'lint-js-and-md', label: 'nodejs/node', tool: 'ESLint', expect: { parser: 'eslint', contains: 'ArrayPrototypeFilter' } },
  { id: 'flask-mypy', file: 'flask-typing.log', repo: 'pallets/flask', runId: 37633292268, job: 'typing', label: 'pallets/flask', tool: 'mypy', expect: { parser: 'mypy', contains: 'Incompatible types' } },
  { id: 'requests-ruff', file: 'requests-ruff-format.log', repo: 'psf/requests', runId: 41486150842, job: 'lint', label: 'psf/requests', tool: 'pre-commit / ruff', expect: { parser: 'pre-commit', contains: 'ruff' } },
  { id: 'gin-golangci', file: 'gin-golangci-lint.log', repo: 'gin-gonic/gin', runId: 46436655303, job: 'lint', label: 'gin-gonic/gin', tool: 'golangci-lint', expect: { parser: 'go-panic', contains: 'requires newer Go version' } },
  { id: 'terraform-staticcheck', file: 'terraform-staticcheck.log', repo: 'hashicorp/terraform', runId: 45859254956, job: 'Code Consistency Checks', label: 'hashicorp/terraform', tool: 'staticcheck', expect: { parser: 'go-lint', contains: 'strPtr is unused' } },
  { id: 'rust-analyzer', file: 'rust-analyzer-cargo.log', repo: 'rust-lang/rust-analyzer', runId: 46400534763, job: 'publish', label: 'rust-lang/rust-analyzer', tool: 'cargo / rustc', expect: { parser: 'rustc', contains: 'cannot find derive macro' } },
  { id: 'docker-registry', file: 'docker-daemon-refused.log', repo: 'docker/build-push-action', runId: 45797225417, job: 'build (Harbor, harbor, none, local) / run (latest, moby/buildkit:buildx-stable-1)', label: 'docker/build-push-action', tool: 'Docker', expect: { parser: 'docker', contains: 'connection refused' } },
  { id: 'django-docs', file: 'django-docs.log', repo: 'django/django', runId: 46469158141, job: 'docs', label: 'django/django', tool: 'sphinx-lint', expect: { parser: 'lint-generic', contains: 'Line too long' } },
  { id: 'moby-policy', file: 'moby-milestone-policy.log', repo: 'moby/moby', runId: 46459605087, job: 'validate-milestone', label: 'moby/moby', tool: 'PR policy check', expect: { parser: 'annotation', contains: 'milestone' } },
];

export const runUrl = (s: Seed) => `https://github.com/${s.repo}/actions/runs/${s.runId}`;
