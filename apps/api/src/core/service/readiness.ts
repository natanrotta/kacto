export function readiness(
  state: { registered: boolean; draining: boolean },
  probe: () => Promise<void>,
) {
  let pending: Promise<boolean> | undefined;
  return async () => {
    if (state.draining || !state.registered) return false;
    pending ??= probe()
      .then(
        () => true,
        () => false,
      )
      .finally(() => {
        pending = undefined;
      });
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<boolean>((resolve) => {
      timer = setTimeout(() => resolve(false), 1500);
    });
    try {
      return (
        (await Promise.race([pending, timeout])) &&
        !state.draining &&
        state.registered
      );
    } finally {
      clearTimeout(timer);
    }
  };
}
