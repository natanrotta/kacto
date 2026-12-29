import { pageHeaders, numberedPage } from "@/core/http/page";
import type {
  KnowledgeFile,
  KnowledgeResult,
  KnowledgePage,
} from "@pingo/shared-types";
import { httpClient } from "@/core/http/httpClient";

export const knowledge = {
  list: (page: number, signal: AbortSignal, search: string) =>
    httpClient
      .get<never, KnowledgePage>("/knowledge-files", {
        headers: pageHeaders,
        signal,
        params: { page, search: search || undefined },
      })
      .then(numberedPage),
  search: (query: string) =>
    httpClient.post<{ query: string }, KnowledgeResult>(
      "/knowledge-files/search",
      {
        query,
      },
    ),
  save(file: File, id?: string, signal?: AbortSignal) {
    const form = new FormData();
    form.append("file", file);
    return id
      ? httpClient.put<FormData, KnowledgeFile>(
          `/knowledge-files/${id}`,
          form,
          { signal },
        )
      : httpClient.post<FormData, KnowledgeFile>("/knowledge-files", form, {
          signal,
        });
  },
  remove: (id: string) =>
    httpClient.delete<never, void>(`/knowledge-files/${id}`),
  retry: (id: string) =>
    httpClient.post<never, void>(`/knowledge-files/${id}/retry`),
  download: (id: string) =>
    httpClient.get<never, Blob>(`/knowledge-files/${id}`, {
      responseType: "blob",
    }),
};
