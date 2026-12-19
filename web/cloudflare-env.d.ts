declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    VOLT_ORIGIN?: string;
    VOLT_DRIVER_EMAIL?: string;
    VOLT_PILOT_EMAILS?: string;
    VOLT_LIVE_PAYMENTS?: string;
    VOLT_VAULT_V1?: string;
    VOLT_ASAAS_WEBHOOK_TOKEN?: string;
    VOLT_ASAAS_ENV?: string;
    BUCKET?: R2Bucket;
  }
}
