export enum Environment {
  Local = "local",
  Development = "dev",
  Production = "prod",
  Staging = "staging",
}

const configuredEnvironment = import.meta.env["VITE_DEPLOYMENT_ENV"] as
  | Environment
  | "uat"
  | undefined

export const deploymentEnvironment: Environment =
  configuredEnvironment === "uat"
    ? Environment.Staging
    : configuredEnvironment ?? Environment.Local
