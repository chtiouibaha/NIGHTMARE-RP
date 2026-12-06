// Checks the settings the server cannot run safely without.
// Called first at startup: the server refuses to start and lists every problem.

const NODE_ENVS = ["development", "production", "test"];
const MIN_JWT_SECRET_LENGTH = 32;
const MAX_TRUST_PROXY_HOPS = 5;

const DEFAULT_FRONTEND_URL = "http://localhost:4200";

// FRONTEND_URL reduced to its origin ("https://site.com"), the exact form browsers
// send in the Origin header: a trailing slash or a path in .env no longer matters.
// Used by CORS, requireTrustedOrigin and the login redirect.
const parseFrontendOrigin = (): string | null => {
  try {
    const url = new URL(process.env.FRONTEND_URL?.trim() || DEFAULT_FRONTEND_URL);
    return url.protocol === "http:" || url.protocol === "https:" ? url.origin : null;
  } catch {
    return null;
  }
};

// An invalid value gives the local default here; checkEnvironment() then stops the server.
export const getFrontendOrigin = (): string => parseFrontendOrigin() ?? DEFAULT_FRONTEND_URL;

// Number of proxies (Nginx, Cloudflare, host load balancer) in front of the API.
// 0 (default) = no proxy: the IP of the connection is used.
// Always a number, never "true": "true" would let anyone fake their IP
// with an X-Forwarded-For header and escape the rate limits.
// An invalid value gives 0 here; checkEnvironment() then stops the server.
export const getTrustProxyHops = (): number => {
  const raw = process.env.TRUST_PROXY_HOPS?.trim();
  return raw && isValidHops(raw) ? Number(raw) : 0;
};

function isValidHops(raw: string | undefined): boolean {
  const value = raw?.trim();
  if (!value) return true;
  if (!/^\d+$/.test(value)) return false;
  return Number(value) <= MAX_TRUST_PROXY_HOPS;
}

export const checkEnvironment = (): void => {
  const problems: string[] = [];

  const nodeEnv = process.env.NODE_ENV;
  if (!nodeEnv || !NODE_ENVS.includes(nodeEnv)) {
    problems.push(
      `NODE_ENV must be one of ${NODE_ENVS.join(", ")} (now: ${nodeEnv ? `"${nodeEnv}"` : "missing"}). ` +
        "Use production on the real server: it turns on secure cookies."
    );
  }

  // Only the length is shown, never the secret itself.
  const secret = process.env.JWT_ACCESS_SECRET ?? "";
  if (secret.length < MIN_JWT_SECRET_LENGTH || secret.startsWith("replace_with")) {
    problems.push(
      `JWT_ACCESS_SECRET must be a random value of at least ${MIN_JWT_SECRET_LENGTH} characters ` +
        `(now: ${secret ? `${secret.length} characters${secret.startsWith("replace_with") ? ", still the example value" : ""}` : "missing"}). ` +
        `Generate one with: node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`
    );
  }

  if (!parseFrontendOrigin()) {
    problems.push(
      `FRONTEND_URL must be a full http or https address, for example https://nightmare-rp.com (now: "${process.env.FRONTEND_URL}").`
    );
  }

  if (!isValidHops(process.env.TRUST_PROXY_HOPS)) {
    problems.push(
      `TRUST_PROXY_HOPS must be a whole number from 0 to ${MAX_TRUST_PROXY_HOPS} ` +
        `(now: "${process.env.TRUST_PROXY_HOPS}"). Use 0 without a proxy, 1 behind one proxy. Never true.`
    );
  }

  for (const name of ["JWT_ISSUER", "JWT_AUDIENCE"]) {
    if (!process.env[name]?.trim()) {
      problems.push(`${name} is missing.`);
    }
  }

  if (problems.length > 0) {
    throw new Error(
      `Unsafe or missing settings in backend/.env:\n  - ${problems.join("\n  - ")}`
    );
  }
};
