import { useEffect } from "react";
import { useAuth } from "@/modules/auth";
import { useFeature } from "@/core/access/FeatureContext";
import { useCalendarMembersQuery } from "../application/queries/useCalendar";
export function useCalendarOptions(loadPeople = true) {
  const { user } = useAuth();
  const admin = user?.active?.role === "ADMIN";
  const contacts = useFeature("CONTACTS");
  const members = useCalendarMembersQuery(admin && loadPeople);
  const { hasNextPage, isFetching, isError, fetchNextPage } = members;
  useEffect(() => {
    if (loadPeople && hasNextPage && !isFetching && !isError)
      void fetchNextPage();
  }, [loadPeople, hasNextPage, isFetching, isError, fetchNextPage]);
  const people = members.data?.pages.flatMap((p) => p.members) ?? [];
  const others = people.filter((p) => p.id !== user?.id);
  return { admin, contacts, self: user?.id ?? "", others, members };
}
