import "dotenv/config";

const configuredFrontendUrl = process.env.FRONTEND_URL?.trim();
const firstClientUrl = process.env.CLIENT_URL?.split(",")[0]?.trim();

export const frontendBase = (
    configuredFrontendUrl || firstClientUrl || "http://localhost:5173"
).replace(/\/+$/, "");

export const frontendOrigin = configuredFrontendUrl
    ? new URL(configuredFrontendUrl).origin
    : null;
