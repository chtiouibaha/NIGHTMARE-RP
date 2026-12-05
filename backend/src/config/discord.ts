export interface DiscordOAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  authorizationUrl: string;
  tokenUrl: string;
  userUrl: string;
}

export const getDiscordOAuthConfig = (): DiscordOAuthConfig => {
  const clientId = process.env.DISCORD_CLIENT_ID;
  const clientSecret = process.env.DISCORD_CLIENT_SECRET;
  const redirectUri = process.env.DISCORD_REDIRECT_URI;

  if (!clientId || !clientSecret || !redirectUri) {
    throw new Error("Discord OAuth configuration is missing.");
  }

  return {
    clientId,
    clientSecret,
    redirectUri,
    authorizationUrl: "https://discord.com/oauth2/authorize",
    tokenUrl: "https://discord.com/api/oauth2/token",
    userUrl: "https://discord.com/api/v10/users/@me"
  };
};

export const buildDiscordAuthorizationUrl = (
  state: string
): string => {
  const config = getDiscordOAuthConfig();

  const url = new URL(config.authorizationUrl);

  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("redirect_uri", config.redirectUri);
  url.searchParams.set("scope", "identify");
  url.searchParams.set("state", state);

  return url.toString();
};