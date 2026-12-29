import { useMutation, useQueryClient } from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";

import { useErrorHandler } from "@/core/query/useErrorHandler";
import type {
  MetaLoginProof,
  OfficialSignupInput,
} from "@/modules/devices/domain/entities/Device";

/**
 * The numbers that a login with Facebook reaches.
 *
 * No hook-level `onError` on purpose, here and in `useSignupOfficialDevice`:
 * the caller owns the failure, because the connect modal says it in its own
 * step instead of a toast (`useMetaSignup` catches what `mutateAsync` throws).
 */
export function useListSignupNumbersMutation() {
  return useMutation({
    mutationFn: (proof: MetaLoginProof) =>
      repositories.devices.listSignupNumbers(proof),
    // It carries what the login gave.
    gcTime: 0,
  });
}

/** A number of a login with Facebook (embedded signup). */
export function useSignupOfficialDeviceMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: OfficialSignupInput) =>
      repositories.devices.signupOfficial(input),
    // It carries the login and the webhook secret: do not keep them.
    gcTime: 0,
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: queryKeys.devices.list() }),
  });
}

/** A new login with Facebook becomes the token of the number's account. */
export function useUpdateOfficialTokenMutation(id: string) {
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (proof: MetaLoginProof) =>
      repositories.devices.updateOfficialToken(id, proof),
    // It carries the login: do not keep it.
    gcTime: 0,
    onSuccess: (device) => {
      queryClient.setQueryData(queryKeys.devices.detail(id), device);
      queryClient.invalidateQueries({ queryKey: queryKeys.devices.list() });
    },
    onError: (error) => handleError(error),
  });
}

/** Asks Meta now how the device is. Nothing checks it by the clock. */
export function useCheckOfficialHealthMutation(id: string) {
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: () => repositories.devices.checkOfficialHealth(id),
    onSuccess: (device) => {
      queryClient.setQueryData(queryKeys.devices.detail(id), device);
      queryClient.invalidateQueries({ queryKey: queryKeys.devices.list() });
    },
    onError: (error) => handleError(error),
  });
}
