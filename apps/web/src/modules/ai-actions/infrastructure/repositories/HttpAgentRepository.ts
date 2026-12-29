import { INFINITE_PAGE_SIZE } from "@pingo/shared-types";
import { collection } from "@/core/http/collection";
import { pageHeaders } from "@/core/http/page";
import type { OperationInput } from "@pingo/shared-types";
import { httpClient } from "@/core/http/httpClient";
import type { AgentRepository } from "@/modules/ai-actions/domain/repositories/AgentRepository";
import type {
  Agent,
  AgentWorksPage,
  AgentAttemptsDTO,
  AgentExecutionsDTO,
  AgentWorkEventsDTO,
  CreateAgentInput,
  SavedAgent,
  UpdateAgentInput,
} from "@/modules/ai-actions/domain/entities/Agent";

export class HttpAgentRepository implements AgentRepository {
  operation(input: OperationInput, signal?: AbortSignal) {
    return httpClient.post<
      never,
      Awaited<ReturnType<AgentRepository["operation"]>>
    >("/ai/operation", input, {
      signal,
      ...(input.action === "get" && { headers: pageHeaders }),
    });
  }
  list(signal?: AbortSignal): Promise<Agent[]> {
    return collection<Agent>("/ai/agents", signal);
  }

  create(input: CreateAgentInput): Promise<SavedAgent> {
    return httpClient.post<never, SavedAgent>("/ai/agents", input);
  }

  update(id: string, input: UpdateAgentInput): Promise<SavedAgent> {
    return httpClient.patch<never, SavedAgent>(`/ai/agents/${id}`, input);
  }

  async remove(id: string): Promise<void> {
    await httpClient.delete(`/ai/agents/${id}`);
  }

  listWorks(
    id: string,
    cursor?: string,
    signal?: AbortSignal,
  ): Promise<AgentWorksPage> {
    return httpClient.get<never, AgentWorksPage>(`/ai/agents/${id}/works`, {
      params: { cursor, limit: INFINITE_PAGE_SIZE },
      signal,
    });
  }

  workEvents(id: string, workId: string, after: number, signal?: AbortSignal) {
    return httpClient.get<never, AgentWorkEventsDTO>(
      `/ai/agents/${id}/works/${workId}/events`,
      { params: { after, limit: INFINITE_PAGE_SIZE }, signal },
    );
  }
  workExecutions(
    id: string,
    workId: string,
    cursor?: string,
    signal?: AbortSignal,
  ) {
    return httpClient.get<never, AgentExecutionsDTO>(
      `/ai/agents/${id}/works/${workId}/executions`,
      { params: { cursor, limit: INFINITE_PAGE_SIZE }, signal },
    );
  }

  workAttempts(
    id: string,
    workId: string,
    cursor?: string,
    signal?: AbortSignal,
  ) {
    return httpClient.get<never, AgentAttemptsDTO>(
      `/ai/agents/${id}/works/${workId}/attempts`,
      { params: { cursor, limit: INFINITE_PAGE_SIZE }, signal },
    );
  }

  async resendWork(id: string, workId: string): Promise<void> {
    await httpClient.post(`/ai/agents/${id}/works/${workId}/resend`);
  }
}
