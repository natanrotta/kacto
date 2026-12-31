import { execFileSync } from "node:child_process";

// Dynamic loopback ports alone could be SSH tunnels. Recheck the exact local
// Docker mapping, project and one-time password before migrate, seed and boot.
export function assertE2EDatabase(env: NodeJS.ProcessEnv): void {
  const id = env["KACTO_E2E_ID"] ?? "";
  const container = env["KACTO_E2E_DB"] ?? "";
  const database = new URL(env["DATABASE_URL"] ?? "");
  if (
    !/^[a-f0-9]{32}$/.test(id) ||
    !/^[a-f0-9]{64}$/.test(container) ||
    env["NODE_ENV"] !== "local" ||
    !env["E2E_MAIL_DIR"] ||
    !/^[a-f0-9]{48}$/.test(database.password) ||
    env["DOCKER_HOST"]
  ) {
    throw new Error("Invalid isolated E2E identity");
  }
  const docker = (...args: string[]) =>
    execFileSync("docker", args, { encoding: "utf8", timeout: 5000 }).trim();
  if (
    !docker(
      "context",
      "inspect",
      "--format",
      '{{(index .Endpoints "docker").Host}}',
    ).startsWith("unix://")
  ) {
    throw new Error("E2E requires local Docker");
  }
  const [info] = JSON.parse(
    docker("inspect", "--type", "container", container),
  );
  const ports = info.NetworkSettings.Ports["5432/tcp"];
  const labels = info.Config.Labels;
  if (
    !info.State.Running ||
    info.Id !== container ||
    ports?.length !== 1 ||
    ports[0].HostIp !== "127.0.0.1" ||
    labels["kacto.e2e"] !== id ||
    labels["com.docker.compose.project"] !== "kacto-e2e-" + id ||
    labels["com.docker.compose.service"] !== "postgres-e2e" ||
    !info.Config.Env.includes("POSTGRES_PASSWORD=" + database.password) ||
    env["DATABASE_URL"] !==
      "postgresql://postgres:" +
        database.password +
        "@127.0.0.1:" +
        ports[0].HostPort +
        "/kacto_e2e?schema=public"
  ) {
    throw new Error("The E2E database does not belong to this execution");
  }
}
