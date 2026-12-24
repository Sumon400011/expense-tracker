import "dotenv/config";

async function main() {
  const action = process.argv[2] === "set"
    ? "set"
    : process.argv[2] === "delete"
      ? "delete"
      : "get";

  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN is required");

  const apiBase = `https://api.telegram.org/bot${token}`;

  if (action === "get") {
    const response = await fetch(`${apiBase}/getWebhookInfo`);
    const data = await response.json();
    console.log(JSON.stringify(data, null, 2));
    return;
  }

  if (action === "delete") {
    const response = await fetch(`${apiBase}/deleteWebhook`, { method: "POST" });
    const data = await response.json();
    console.log(JSON.stringify(data, null, 2));
    return;
  }

  const appUrl = process.env.APP_URL;
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!appUrl) throw new Error("APP_URL is required");
  if (!secret || secret.length < 16) {
    throw new Error("TELEGRAM_WEBHOOK_SECRET must be at least 16 characters");
  }

  const normalizedAppUrl = /^https?:\/\//i.test(appUrl)
    ? appUrl.replace(/\/+$/, "")
    : `https://${appUrl.replace(/\/+$/, "")}`;

  const response = await fetch(`${apiBase}/setWebhook`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      url: `${normalizedAppUrl}/api/telegram/webhook`,
      secret_token: secret,
      allowed_updates: ["message", "callback_query"],
    }),
  });
  const data = await response.json();
  console.log(JSON.stringify(data, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
