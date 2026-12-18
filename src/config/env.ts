/**
 * Backend configuration. Same values the web app uses (frontend/.env).
 * The Cognito app-client ID is a public identifier, not a secret (it is sent
 * in every web sign-in request). Values
 * can be overridden per build with EXPO_PUBLIC_* variables (see .env.example).
 */
export const ENV = {
  apiBaseUrl: process.env.EXPO_PUBLIC_API_GATEWAY_URL ?? "https://api.dental.nurvivo.ai/v1",
  awsRegion: process.env.EXPO_PUBLIC_AWS_REGION ?? "ca-central-1",
  cognitoClientId: process.env.EXPO_PUBLIC_COGNITO_CLIENT_ID ?? "l0k3tdnfikhr1kh7cf36fggn0",
  webAppUrl: "https://dental.nurvivo.ai",
};
