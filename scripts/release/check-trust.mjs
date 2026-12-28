// Asks npm, for each package, for the permission to publish from this workflow, and shows the answer.
// `npm publish` hides it: without permission it goes on, and ends in a 404. Only works in GitHub Actions.
import { readFileSync } from "node:fs";

const { ACTIONS_ID_TOKEN_REQUEST_URL: url, ACTIONS_ID_TOKEN_REQUEST_TOKEN: token } = process.env;
if (!url || !token) {
  console.error("release-trust: GitHub gives no identity here. It needs `id-token: write`, in GitHub Actions.");
  process.exit(1);
}

async function getIdentity() {
  const response = await fetch(`${url}&audience=npm:registry.npmjs.org`, { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) throw new Error(`GitHub answered ${response.status} when asked for the identity`);
  return (await response.json()).value;
}

const { repository, workflow_ref: workflow, environment } = JSON.parse(Buffer.from((await getIdentity()).split(".")[1], "base64url").toString());
console.log(`release-trust: GitHub says repository ${repository}, workflow ${workflow}, environment ${environment ?? "none"}`);

let failed = false;
for (const directory of ["core", "effects", "gpu", "kinepix", "react"]) {
  const { name } = JSON.parse(readFileSync(`packages/${directory}/package.json`, "utf8"));
  const response = await fetch(`https://registry.npmjs.org/-/npm/v1/oidc/token/exchange/package/${name.replace("/", "%2f")}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${await getIdentity()}` }
  });
  const body = await response.json().catch(() => ({}));
  if (response.ok && body.token) console.log(`OK    ${name}`);
  else {
    failed = true;
    console.log(`FAIL  ${name}: ${response.status} ${body.message ?? body.error ?? "without a reason"}`);
  }
}
if (failed) {
  console.error("release-trust: compare the lines above with Settings > Trusted publishing of each package. See RELEASE.md.");
  process.exitCode = 1;
}
