import { SecretsManagerClient, GetSecretValueCommand } from "@aws-sdk/client-secrets-manager";
import { SecretManagerServiceClient } from "@google-cloud/secret-manager";
import vault from "node-vault";
import { env } from "./env.js";

const cache = new Map<string, string>();

export async function getSecret(name: string): Promise<string> {
  const cached = cache.get(name);
  if (cached) {
    return cached;
  }

  let value = "";

  if (env.SECRET_PROVIDER === "env") {
    value = process.env[name] ?? "";
  }

  if (env.SECRET_PROVIDER === "aws") {
    const client = new SecretsManagerClient({ region: env.AWS_REGION });
    const out = await client.send(new GetSecretValueCommand({ SecretId: name }));
    value = out.SecretString ?? "";
  }

  if (env.SECRET_PROVIDER === "gcp") {
    if (!env.GCP_PROJECT_ID) {
      throw new Error("GCP_PROJECT_ID is required for gcp secret provider");
    }
    const client = new SecretManagerServiceClient();
    const [version] = await client.accessSecretVersion({
      name: `projects/${env.GCP_PROJECT_ID}/secrets/${name}/versions/latest`,
    });
    value = version.payload?.data?.toString() ?? "";
  }

  if (env.SECRET_PROVIDER === "vault") {
    if (!env.VAULT_ENDPOINT || !env.VAULT_TOKEN) {
      throw new Error("VAULT_ENDPOINT and VAULT_TOKEN are required for vault provider");
    }

    const vaultClient = vault({ endpoint: env.VAULT_ENDPOINT, token: env.VAULT_TOKEN });
    const secret = await vaultClient.read(env.VAULT_SECRET_PATH);
    value = String(secret.data?.data?.[name] ?? "");
  }

  if (!value) {
    throw new Error(`Secret ${name} could not be resolved`);
  }

  cache.set(name, value);
  return value;
}
