import { ENGINE_VERSION } from "@mandato/engine";

export const CONTENT_ENGINE_VERSION = ENGINE_VERSION;

/** Stored in every save; bump it when events, choices or origins change in a way old saves cannot replay. */
export const CONTENT_VERSION = "0.2.0";

export * from "./schemas.js";
export * from "./validate.js";
export * from "./load.js";
