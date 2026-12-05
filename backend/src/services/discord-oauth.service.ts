import { getDiscordOAuthConfig } from "../config/discord.js";

export interface DiscordUser {
  id: string;
  username: string;
  global_name: string | null;
  avatar: string | null;
}

interface DiscordTokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
}

const exchangeAuthorizationCode = async (
  code: string
): Promise<string> => {
  const config = getDiscordOAuthConfig();

  const credentials = Buffer.from(
    `${config.clientId}:${config.clientSecret}`
  ).toString("base64");

  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: config.redirectUri
  });

  const response = await fetch(config.tokenUrl, {
    method: "POST",
    headers: {
      Authorization: `Basic ${credentials}`,
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body
  });

  if (!response.ok) {
    throw new Error("Discord token exchange failed.");
  }

  const data: unknown = await response.json();

  if (
    typeof data !== "object" ||
    data === null ||
    !("access_token" in data) ||
    typeof data.access_token !== "string" ||
    !("token_type" in data) ||
    data.token_type !== "Bearer"
  ) {
    throw new Error("Invalid Discord token response.");
  }

  return data.access_token;
};

export const fetchDiscordUser = async (
  accessToken: string
): Promise<DiscordUser> => {
  const config = getDiscordOAuthConfig();

  const response = await fetch(config.userUrl, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  if (!response.ok) {
    throw new Error("Failed to retrieve Discord user.");
  }

  const data: unknown = await response.json();

  if (
    typeof data !== "object" ||
    data === null ||
    !("id" in data) ||
    typeof data.id !== "string" ||
    !("username" in data) ||
    typeof data.username !== "string"
  ) {
    throw new Error("Invalid Discord user response.");
  }

  return {
    id: data.id,
    username: data.username,
    global_name:
      "global_name" in data &&
      typeof data.global_name === "string"
        ? data.global_name
        : null,
    avatar:
      "avatar" in data &&
      typeof data.avatar === "string"
        ? data.avatar
        : null
  };
};

export const getDiscordUserFromCode = async (
  code: string
): Promise<DiscordUser> => {
  if (!code.trim()) {
    throw new Error("Discord authorization code is required.");
  }

  const accessToken = await exchangeAuthorizationCode(code);

  return fetchDiscordUser(accessToken);
};