import { makePipeline } from "@modules/pipeline/test/pipeline.factory";
import { Pipeline } from "./pipeline.entity";

describe("Pipeline", () => {
  it("is born with Base first and Concluído last", () => {
    expect(Pipeline.initialStages()).toEqual([
      { name: "Base", color: "gray", kind: "ENTRY", position: 0 },
      { name: "Concluído", color: "green", kind: "EXIT", position: 1 },
    ]);
  });

  it("puts the stages of a model between Base and Concluído, in order", () => {
    const stages = Pipeline.initialStages([
      { name: "Proposta", color: "blue" },
      { name: "Negociação", color: "teal" },
    ]);
    expect(stages.map(({ name, kind }) => [name, kind])).toEqual([
      ["Base", "ENTRY"],
      ["Proposta", "CUSTOM"],
      ["Negociação", "CUSTOM"],
      ["Concluído", "EXIT"],
    ]);
    expect(stages.map(({ position }) => position)).toEqual([0, 1, 2, 3]);
  });

  it("keeps an explicit minimal layout", () => {
    expect(makePipeline({ cardFields: [] }).toJSON().cardFields).toEqual([]);
  });

  it("puts its group and order on the wire", () => {
    expect(makePipeline().toJSON()).toEqual({
      id: "pipeline-1",
      groupId: "group-1",
      name: "Inbound",
      position: 0,
    });
  });
});
